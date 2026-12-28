/**
 * Sanitizes PostgreSQL / PostgREST / Supabase errors before displaying them in the UI
 * so internal schema names, constraint identifiers, or SQL diagnostics are never leaked
 * to end users while domain-specific error codes remain clear and actionable in Burmese.
 */

const DOMAIN_ERROR_MESSAGES: Array<[string, string]> = [
  [
    'ERROR_PERIOD_LOCKED',
    'ဤလချုပ်စာရင်းကို ရုံးချုပ်မှ ပိတ်သိမ်းပြီးဖြစ်၍ ပြင်ဆင်/ပေးပို့၍မရပါ။ ဦးစွာ HQ Settings မှ ယာယီပြန်ဖွင့်ပေးပါ။',
  ],
  [
    'CONFLICT_ALREADY_SUBMITTED',
    'ဤရက်စွဲအတွက် စာရင်းပေးပို့ပြီးဖြစ်၍ ထပ်မံပြင်ဆင်၍မရပါ။',
  ],
  [
    'CONFLICT_STALE_VERSION',
    'အခြားစက်မှ စာရင်းကို ပြင်ဆင်သိမ်းဆည်းပြီးဖြစ်ပါသည်။ စာမျက်နှာကို ပြန်လည်ဖွင့်၍ စစ်ဆေးပါ။',
  ],
  [
    'VALIDATION_MISMATCH',
    'လူဦးရေ၊ အသက်အုပ်စု၊ ဘာသာနှင့် လူမျိုး စုစုပေါင်းများ မကိုက်ညီပါ။ ဂဏန်းများကို ပြန်လည်စစ်ဆေးပါ။',
  ],
  [
    'INVALID_NEGATIVE_VALUE',
    'အနှုတ်ဂဏန်းများ ထည့်သွင်းခွင့်မပြုပါ။ ၀ နှင့်အထက် ဂဏန်းများသာ ထည့်သွင်းပါ။',
  ],
  [
    'INVALID_LENGTH',
    'ထည့်သွင်းထားသော စာသားသည် ခွင့်ပြုထားသည့် အရှည်ထက် ကျော်လွန်နေပါသည်။',
  ],
  [
    'TOO_MANY_ENTRIES',
    'တစ်ရက်စာ စာရင်းကြောင်းရေသည် အများဆုံး (၅၀၀) ကြောင်းထက် ကျော်လွန်၍မရပါ။',
  ],
  [
    'REASON_REQUIRED',
    'ပြန်ဖွင့်ရသည့် အကြောင်းရင်းကို အနည်းဆုံး စာလုံး (၅) လုံး ထည့်သွင်းပေးပါ။',
  ],
  [
    'UNAUTHORIZED',
    'ဤလုပ်ဆောင်ချက်အတွက် ခွင့်ပြုချက် မရှိပါ။',
  ],
  [
    'INVALID_TOWNSHIP',
    'မြို့နယ်အမည် မမှန်ကန်ပါ။',
  ],
  [
    'INVALID_STATUS',
    'စာရင်းအခြေအနေ (Status) မမှန်ကန်ပါ။',
  ],
  [
    'INVALID_PERIOD',
    'ရွေးချယ်ထားသော လ/နှစ် မမှန်ကန်ပါ။',
  ],
];

export function sanitizeClientErrorMessage(
  err: unknown,
  fallbackMm = 'လုပ်ဆောင်ချက် မအောင်မြင်ပါ။ ခေတ္တစောင့်ပြီး ထပ်မံကြိုးစားပါ။'
): string {
  const raw =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string'
        ? (err as { message: string }).message
        : '';

  if (!raw) return fallbackMm;

  for (const [code, msg] of DOMAIN_ERROR_MESSAGES) {
    if (raw.includes(code)) {
      return msg;
    }
  }

  // Permission / RLS denial from PostgreSQL
  if (
    raw.includes('permission denied') ||
    raw.includes('row-level security') ||
    raw.includes('42501')
  ) {
    return 'ဤလုပ်ဆောင်ချက်အတွက် ခွင့်ပြုချက် မရှိပါ။';
  }

  // Network / offline failures
  if (
    raw.includes('Failed to fetch') ||
    raw.includes('NetworkError') ||
    raw.includes('fetch failed')
  ) {
    return 'အင်တာနက်ချိတ်ဆက်မှု ပြတ်တောက်နေပါသည်။ ချိတ်ဆက်မှုကို စစ်ဆေးပြီး ထပ်မံကြိုးစားပါ။';
  }

  // Preserve already-localized Burmese UI validation messages
  if (/[\u1000-\u109F]/.test(raw) && !/(relation|column|constraint|syntax|postgres|rpc)/i.test(raw)) {
    return raw;
  }

  return fallbackMm;
}
