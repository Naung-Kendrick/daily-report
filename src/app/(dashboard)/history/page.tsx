import React from 'react';
import { HistoryPageClient } from '@/components/HistoryPageClient';

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ township?: string; from?: string; to?: string }>;
}) {
  const params = await searchParams;

  return (
    <HistoryPageClient
      initialTownship={params.township}
      initialFrom={params.from}
      initialTo={params.to}
    />
  );
}
