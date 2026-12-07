/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{html,ts}",
  ],
  theme: {
    extend: {
      colors: {
        blue: {
          50: 'rgb(var(--brand-50) / <alpha-value>)',
          100: 'rgb(var(--brand-100) / <alpha-value>)',
          200: 'rgb(var(--brand-200) / <alpha-value>)',
          300: 'rgb(var(--brand-300) / <alpha-value>)',
          400: 'rgb(var(--brand-400) / <alpha-value>)',
          500: 'rgb(var(--brand-500) / <alpha-value>)',
          600: 'rgb(var(--brand-600) / <alpha-value>)',
          700: 'rgb(var(--brand-700) / <alpha-value>)',
          800: 'rgb(var(--brand-800) / <alpha-value>)',
          900: 'rgb(var(--brand-900) / <alpha-value>)',
          950: 'rgb(var(--brand-950) / <alpha-value>)',
        },
      },
      textColor: {
        slate: {
          400: '#5f6f86',
          500: '#516074',
        },
        rose: {
          500: '#e11d48',
        },
        red: {
          500: '#c81e1e',
        },
        cyan: {
          600: '#0e7490',
        },
      },
      placeholderColor: {
        slate: {
          400: '#5f6f86',
        },
      },
      fontSize: {
        base: ['15px', '1.5'],
      },
      fontFamily: {
        sans: ['Barlow', 'sans-serif'],
      },
      keyframes: {
        'slide-in-right': {
          '0%':   { transform: 'translateX(100%)', opacity: '0' },
          '100%': { transform: 'translateX(0)',    opacity: '1' }
        }
      },
      animation: {
        'slide-in-right': 'slide-in-right 0.22s cubic-bezier(0.25, 0.46, 0.45, 0.94) both'
      }
    },
  },
  plugins: [],
}

