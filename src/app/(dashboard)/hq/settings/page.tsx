'use client';

import React from 'react';
import { RequireHqAdmin, useAuth } from '@/components/AuthProvider';
import { HqFeeSettingsClient } from '@/components/HqFeeSettingsClient';

export default function HqSettingsPage() {
  const { profile } = useAuth();
  return (
    <RequireHqAdmin>
      <HqFeeSettingsClient profile={profile} />
    </RequireHqAdmin>
  );
}
