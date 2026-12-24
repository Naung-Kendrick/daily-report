Place your self-hosted Myanmar font binaries in this folder (public/fonts/) for 100% offline & cross-device rendering:

1. Pyidaungsu (Recommended Official Font):
   - Pyidaungsu-Regular.woff2   (and/or Pyidaungsu-Regular.ttf)
   - Pyidaungsu-Bold.woff2      (and/or Pyidaungsu-Bold.ttf)

2. Noto Sans Myanmar (Fallback Font):
   - NotoSansMyanmar-Regular.woff2 (and/or NotoSansMyanmar-Regular.ttf)
   - NotoSansMyanmar-Bold.woff2    (and/or NotoSansMyanmar-Bold.ttf)

Once copied here, globals.css @font-face rules, Service Worker Cache-First caching (/fonts/*),
and pdfExport.ts base64 fontEmbedCSS automatically pick them up with zero code changes.
