import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          teal: '#009EAA',
          'teal-dark': '#007B85',
          'teal-deep': '#005F68',
          'teal-soft': '#E6F6F7',
          orange: '#FF6700',
          'orange-dark': '#E05A00',
          'orange-soft': '#FFF0E6',
          gray: '#EAEAEA',
          ink: '#1C2529',
          muted: '#526066',
        },
      },
      fontFamily: {
        sans: ['var(--font-montserrat)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(0, 95, 104, 0.06), 0 4px 16px rgba(0, 95, 104, 0.04)',
        modal: '0 20px 50px rgba(0, 50, 56, 0.22)',
      },
    },
  },
  plugins: [],
};

export default config;
