/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        bg: '#F7F6FB',
        ink: '#1B1740',
        body: '#3A3566',
        muted: '#5B5780',
        accent: '#5B3FF0',
        tint: '#ECE8FF',
        coral: '#FF7A59',
        mint: '#2BC7A0',
        sun: '#FFC857',
        keep: {
          default: '#ffffff',
          coral: '#faafa8',
          peach: '#f39f76',
          sand: '#fff8b8',
          mint: '#e2f6d3',
          sage: '#b4ddd3',
          fog: '#d4e4ed',
          storm: '#aeccdc',
          dusk: '#d3bfdb',
          blossom: '#f6e2dd',
          clay: '#e9e3d4',
          chalk: '#efeff1',
        }
      },
      borderRadius: {
        card: '24px',
        editor: '28px',
        article: '32px',
      },
      transitionTimingFunction: {
        'out-soft': 'cubic-bezier(.2,.8,.2,1)',
        pop: 'cubic-bezier(.2,1.4,.4,1)',
      },
    },
  },
  plugins: [],
}
