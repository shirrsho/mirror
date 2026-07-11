/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#0a0c10',
          900: '#0f131a',
          800: '#161c26',
          700: '#1e2836',
          600: '#2a3648',
        },
        accent: {
          DEFAULT: '#4f8cff',
          soft: '#8fb4ff',
        },
        danger: '#ff5c5c',
        good: '#3ecf8e',
        warn: '#ffb020',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
}
