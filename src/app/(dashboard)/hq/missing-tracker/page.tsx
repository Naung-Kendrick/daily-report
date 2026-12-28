'use client';

import React from 'react';
import { RequireHqAdmin } from '@/components/AuthProvider';
import { MissingTrackerClient } from '@/components/MissingTrackerClient';

export default function MissingTrackerPage() {
  return (
    <RequireHqAdmin>
      <MissingTrackerClient />
    </RequireHqAdmin>
  );
}
