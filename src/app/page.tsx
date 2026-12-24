import React from 'react';
import { redirect } from 'next/navigation';
import { LandingHero } from '@/components/LandingHero';
import { getCurrentUserAndProfile } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = await getCurrentUserAndProfile();
  if (session) {
    if (session.profile.role === 'hq_admin' || session.profile.role === 'viewer') {
      redirect('/hq/dashboard');
    }
    redirect('/township/entry');
  }

  return <LandingHero />;
}
