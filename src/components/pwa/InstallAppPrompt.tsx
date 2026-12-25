'use client';

import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'taang_pwa_install_dismissed_v1';

export function InstallAppPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [iosModalOpen, setIosModalOpen] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone) return;

    if (window.localStorage.getItem(DISMISS_KEY) === '1') return;
    setDismissed(false);

    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    if (isIos && isSafari) {
      setIsIosSafari(true);
    }

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    };
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    setIosModalOpen(false);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DISMISS_KEY, '1');
    }
  };

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        handleDismiss();
      }
      setDeferredPrompt(null);
      return;
    }
    if (isIosSafari) {
      setIosModalOpen(true);
    }
  };

  if (dismissed || (!deferredPrompt && !isIosSafari)) {
    return null;
  }

  return (
    <>
      <div className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-lg print:hidden dark:border-slate-700 dark:bg-[#0c1322]">
        <button
          type="button"
          onClick={handleInstallClick}
          className="inline-flex items-center gap-1.5 rounded-lg bg-navy-700 px-3 py-1.5 font-semibold text-white hover:bg-navy-800"
        >
          <Download className="h-3.5 w-3.5" />
          <span>App အဖြစ် ထည့်သွင်းမည် (Install App)</span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install prompt"
          className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {iosModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm print:hidden">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#0c1322]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5 dark:border-slate-700">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                iPhone / iPad တွင် App ထည့်သွင်းနည်း
              </h3>
              <button
                type="button"
                onClick={() => setIosModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
              <li className="flex items-center gap-2">
                <Share className="h-4 w-4 shrink-0 text-navy-600 dark:text-navy-300" />
                <span>
                  ၁။ Safari အောက်ခြေရှိ <strong>Share</strong> ခလုတ်ကို နှိပ်ပါ။
                </span>
              </li>
              <li>
                ၂။ <strong>Add to Home Screen</strong> ကို ရွေးချယ်ပြီး <strong>Add</strong>{' '}
                နှိပ်ပါ။
              </li>
            </ol>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={handleDismiss}
                className="rounded-lg bg-navy-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
              >
                နားလည်ပါပြီ
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
