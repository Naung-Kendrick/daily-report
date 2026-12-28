import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

// Lightweight cooldown to prevent abuse when CRON_SECRET is not configured
let lastUnauthenticatedPingMs = 0;
const UNAUTH_COOLDOWN_MS = 30_000;

/**
 * Lightweight Vercel Cron endpoint to keep Supabase PostgreSQL warm
 * during 7+ day holidays on the free tier.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = request.headers.get('authorization');
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
  } else {
    const now = Date.now();
    if (now - lastUnauthenticatedPingMs < UNAUTH_COOLDOWN_MS) {
      return NextResponse.json(
        { ok: true, throttled: true, timestamp: new Date().toISOString() },
        { status: 200 }
      );
    }
    lastUnauthenticatedPingMs = now;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const key = serviceKey || anonKey;

  if (!url || !key || !url.startsWith('http')) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      timestamp: new Date().toISOString(),
    });
  }

  try {
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error } = await supabase.from('fee_settings').select('id').limit(1);

    // Note: After Migration 010 revokes `anon` table privileges, an anon-key fallback
    // query receives PostgreSQL 42501 (permission denied), which proves the database
    // is awake and reachable without exposing any row data.
    if (error && !(!serviceKey && error.code === '42501')) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Service unavailable',
          timestamp: new Date().toISOString(),
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: 'Service unavailable',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
