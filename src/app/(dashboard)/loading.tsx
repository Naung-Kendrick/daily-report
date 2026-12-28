import React from 'react';
import { DashboardPageSkeleton } from '@/components/ui/DashboardPageSkeleton';

export default function DashboardLoading() {
  return <DashboardPageSkeleton showKpis={false} />;
}
