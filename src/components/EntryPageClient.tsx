'use client';

import React from 'react';
import { useAuth } from '@/components/AuthProvider';
import { TownshipEntryForm } from '@/components/TownshipEntryForm';

export function EntryPageClient({
  initialDate,
  initialTownship,
}: {
  initialDate?: string;
  initialTownship?: string;
}) {
  const { profile } = useAuth();
  return (
    <TownshipEntryForm
      profile={profile}
      initialDate={initialDate}
      initialTownship={initialTownship}
    />
  );
}
