/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eefbf6',
          100: '#d5f5e7',
          200: '#aeead2',
          300: '#79d8b7',
          400: '#43bd97',
          500: '#20a17e',
          600: '#138166',
          700: '#106753',
          800: '#105244',
          900: '#0e4439',
          950: '#05261f',
        },
        accent: {
          50: '#fff8ed',
          100: '#ffefd4',
          200: '#ffdca8',
          300: '#ffc270',
          400: '#ff9d37',
          500: '#fd7f11',
          600: '#ee6207',
          700: '#c54908',
          800: '#9c3a0f',
          900: '#7e3210',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 23, 42, 0.04), 0 10px 30px -18px rgba(15, 23, 42, 0.25)',
        lift: '0 20px 45px -20px rgba(5, 38, 31, 0.45)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.35s ease-out both',
      },
    },
  },
  plugins: [],
};
