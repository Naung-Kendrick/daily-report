import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // Inspired by taang-land-portal-frontend (img_informative):
        // Primary Royal Navy (#1e3a8a), Brand Civic Blue (#1A5B9C), Official Gold (#D4AF37),
        // Forest Green (#228B22), and Admin Obsidian Dark (#070b14 / #0c1322 / #090e1a)
        navy: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#4a85c5',
          500: '#1a5b9c',
          600: '#1d4ed8',
          700: '#1e3a8a',
          800: '#172e6e',
          900: '#112252',
          950: '#0c1322',
        },
        seal: {
          400: '#e0c158',
          500: '#d4af37',
          600: '#b59022',
        },
        brand: {
          blue: '#1a5b9c',
          navy: '#1e3a8a',
          gold: '#d4af37',
          green: '#228b22',
          obsidian: '#070b14',
          panel: '#0c1322',
          chrome: '#090e1a',
        },
      },
      fontFamily: {
        sans: [
          'var(--font-myanmar)',
          'Pyidaungsu',
          'Noto Sans Myanmar',
          'Myanmar Text',
          'system-ui',
          'sans-serif',
        ],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
