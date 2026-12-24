import { redirect } from 'next/navigation';
import { getCurrentUserAndProfile } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = await getCurrentUserAndProfile();
  if (!session) {
    redirect('/login');
  }

  if (session.profile.role === 'hq_admin') {
    redirect('/hq/dashboard');
  }

  redirect('/township/entry');
}
