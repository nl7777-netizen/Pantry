/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        cream: '#f7f1e8',
        creamdark: '#efe5d6',
        ink: '#33302b',
        terra: {
          50: '#fdf3ec',
          100: '#fae4d3',
          200: '#f5c8a4',
          300: '#efa573',
          400: '#e98a52',
          500: '#e07a3f',
          600: '#c9632c',
          700: '#a74e23',
          800: '#833d1e',
          900: '#66321a',
        },
      },
      fontFamily: {
        sans: [
          'ui-rounded',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 1px 2px rgba(80,60,30,0.06), 0 4px 14px rgba(80,60,30,0.08)',
        pop: '0 8px 30px rgba(60,40,15,0.18)',
      },
      keyframes: {
        fadeup: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        popin: {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      },
      animation: {
        fadeup: 'fadeup 0.22s ease-out both',
        popin: 'popin 0.16s ease-out both',
      },
    },
  },
  plugins: [],
}
