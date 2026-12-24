'use client';

import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setOffline(!window.navigator.onLine);
    const goOnline = () => setOffline(false);
    const goOffline = () => setOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-semibold text-amber-950 print:hidden dark:border-amber-800 dark:bg-amber-950/80 dark:text-amber-200">
      <div className="mx-auto flex max-w-[1600px] items-center justify-center gap-2">
        <WifiOff className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>
          အင်တာနက် ပြတ်တောက်နေပါသည် — စာရင်းကို ဤစက်ထဲတွင် Auto-Save ဆက်လက်သိမ်းဆည်းနေပါမည်။
          လိုင်းပြန်ရမှ Submit တင်ပါ။
        </span>
      </div>
    </div>
  );
}
