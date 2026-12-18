/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        cream: {
          DEFAULT: '#FFFBF7',
          50: '#FFFDFB',
          100: '#FFF8F2',
          200: '#FBEFE6',
        },
        blush: {
          50: '#FFF1F2',
          100: '#FFE4E6',
          200: '#FECDD3',
          300: '#FDA4AF',
          400: '#FB7185',
          500: '#F43F5E',
          600: '#E11D48',
        },
        lilac: {
          50: '#F5F3FF',
          100: '#EDE9FE',
          200: '#DDD6FE',
          300: '#C4B5FD',
          400: '#A78BFA',
          500: '#8B5CF6',
        },
        cocoa: {
          50: '#F8F3F0',
          100: '#F0E7E2',
          200: '#E1D3CC',
          300: '#C8B4A9',
          400: '#A9968C',
          500: '#8A7269',
          600: '#6F5A52',
          700: '#5B4A44',
          800: '#41332F',
          900: '#2F2421',
        },
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'system-ui', 'Segoe UI', 'sans-serif'],
        display: ['Quicksand', '"Be Vietnam Pro"', 'system-ui', 'sans-serif'],
        hand: ['Caveat', 'Quicksand', 'cursive'],
      },
      borderRadius: {
        '4xl': '2rem',
        '5xl': '2.5rem',
      },
      boxShadow: {
        soft: '0 18px 45px -24px rgba(180, 120, 130, 0.55)',
        card: '0 10px 30px -20px rgba(150, 110, 120, 0.5)',
        glow: '0 0 0 1px rgba(255,255,255,0.7), 0 20px 50px -30px rgba(251, 113, 133, 0.6)',
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'none' },
        },
        cardIn: {
          '0%': { opacity: '0', transform: 'translateY(18px) rotate(-2deg) scale(0.97)' },
          '100%': { opacity: '1', transform: 'none' },
        },
        pop: {
          '0%': { opacity: '0', transform: 'scale(0.92)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        floaty: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        heartFloat: {
          '0%': { opacity: '0', transform: 'translateY(0) scale(0.6)' },
          '20%': { opacity: '1' },
          '100%': { opacity: '0', transform: 'translateY(-150px) scale(1.15)' },
        },
        rise: {
          '0%': { opacity: '0', transform: 'translateY(26px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fadeUp 0.45s ease-out both',
        'card-in': 'cardIn 0.5s cubic-bezier(0.22, 1, 0.36, 1) both',
        pop: 'pop 0.3s ease-out both',
        floaty: 'floaty 6s ease-in-out infinite',
        'heart-float': 'heartFloat 2.6s ease-out forwards',
        rise: 'rise 0.6s ease-out both',
      },
    },
  },
  plugins: [],
};
