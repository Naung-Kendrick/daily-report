import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'တအာင်းပြည် လဝက နေ့စဉ်စာရင်းစနစ်',
    short_name: 'Daily Report',
    description:
      'မြို့နယ် ၇ ခုနှင့် ရုံးချုပ် နေ့စဉ်လုပ်ငန်းဆောင်ရွက်မှုနှင့် Smart Card စာရင်းတင်ပြမှုစနစ်',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#FFFFFF',
    theme_color: '#1B365D',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
