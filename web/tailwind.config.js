/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        sob: {
          bg: '#000000',
          panel: '#070709',
          card: '#0c0c10',
          red: '#ff002b',
          redDim: '#7f0016',
          cyan: '#00d8ff',
          amber: '#ff9d00',
          green: '#00e676',
        },
      },
      fontFamily: {
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
        sans: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};
