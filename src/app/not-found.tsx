import React from 'react';
import Link from 'next/link';
import { FileQuestion } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f4f6f9] px-4 text-center dark:bg-[#0b1220]">
      <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-[#111b2e]">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-navy-50 text-navy-700 dark:bg-navy-900/60 dark:text-navy-200">
          <FileQuestion className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">
          စာမျက်နှာ သို့မဟုတ် အစီရင်ခံစာ မတွေ့ရှိပါ (404)
        </h1>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          သင်ရှာဖွေနေသော စာရင်းမရှိတော့ခြင်း သို့မဟုတ် ကြည့်ရှုခွင့်မရှိခြင်း ဖြစ်နိုင်ပါသည်။
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex items-center justify-center rounded-lg bg-navy-700 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800"
        >
          ပင်မစာမျက်နှာသို့ ပြန်သွားမည်
        </Link>
      </div>
    </div>
  );
}
