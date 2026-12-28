import { type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except static assets, fonts, icons, PWA manifest/SW,
     * and image/font extensions so middleware never runs on non-page assets.
     */
    '/((?!_next/static|_next/image|favicon\\.ico|fonts/|icons/|manifest\\.webmanifest|sw\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|ttf|woff|woff2|css|js|map)$).*)',
  ],
};
