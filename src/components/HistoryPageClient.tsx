'use client';

import React from 'react';
import { useAuth } from '@/components/AuthProvider';
import { HistoryArchiveClient } from '@/components/HistoryArchiveClient';

export function HistoryPageClient({
  initialTownship,
  initialFrom,
  initialTo,
}: {
  initialTownship?: string;
  initialFrom?: string;
  initialTo?: string;
}) {
  const { profile } = useAuth();
  return (
    <HistoryArchiveClient
      profile={profile}
      initialTownship={initialTownship}
      initialFrom={initialFrom}
      initialTo={initialTo}
    />
  );
}
