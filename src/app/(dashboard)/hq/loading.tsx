import React from 'react';
import { DashboardPageSkeleton } from '@/components/ui/DashboardPageSkeleton';

export default function HqLoading() {
  return <DashboardPageSkeleton showKpis={true} />;
}
