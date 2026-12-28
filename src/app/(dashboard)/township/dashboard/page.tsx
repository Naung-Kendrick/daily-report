'use client';

import React from 'react';
import { useAuth } from '@/components/AuthProvider';
import { TownshipDashboardClient } from '@/components/TownshipDashboardClient';

export default function TownshipDashboardPage() {
  const { profile } = useAuth();
  return <TownshipDashboardClient profile={profile} />;
}
