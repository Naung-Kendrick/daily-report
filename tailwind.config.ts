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
        navy: {
          50: '#ebf3fa',
          100: '#d5e4f3',
          200: '#aecae7',
          300: '#7ea8d6',
          400: '#4e82bf',
          500: '#2d5f9c',
          600: '#22497a',
          700: '#1b365d',
          800: '#152a49',
          900: '#0f1f36',
          950: '#0a1424',
        },
        seal: {
          500: '#b8860b',
          600: '#996f08',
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
