import React from 'react';
import { redirect } from 'next/navigation';
import { TownshipEntryForm } from '@/components/TownshipEntryForm';
import { getCurrentUserAndProfile } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function DailyEntryPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; township?: string }>;
}) {
  const session = await getCurrentUserAndProfile();
  if (!session) redirect('/login');
  if (session.profile.role === 'viewer') redirect('/viewer/dashboard');

  const params = await searchParams;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">
          နေ့စဉ်လုပ်ငန်းအစီရင်ခံစာ ထည့်သွင်းရန်
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Township Daily Report Entry — အပိုင်း (၁) လူဦးရေ၊ အပိုင်း (၂) လူမျိုးနှင့် အပိုင်း (၃)
          Smart Card ကောက်ခံရရှိငွေ
        </p>
      </div>

      <TownshipEntryForm
        profile={session.profile}
        initialDate={params.date}
        initialTownship={params.township}
      />
    </div>
  );
}
