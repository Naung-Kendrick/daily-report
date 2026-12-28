'use client';

import React from 'react';
import { RequireHqAdmin, useAuth } from '@/components/AuthProvider';
import { HqDashboardClient } from '@/components/HqDashboardClient';

export default function HqDashboardPage() {
  const { profile } = useAuth();
  return (
    <RequireHqAdmin>
      <HqDashboardClient profile={profile} />
    </RequireHqAdmin>
  );
}
