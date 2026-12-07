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
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"SF Pro Display"', 'Inter', '"Segoe UI"', 'system-ui', 'sans-serif'],
      },
      colors: {
        notebook: {
          canvas: 'var(--notebook-canvas)',
          surface: 'var(--notebook-surface)',
          border: 'var(--notebook-border)',
          ink: 'var(--notebook-ink)',
          muted: 'var(--notebook-muted)',
          focus: 'var(--notebook-focus)',
          panel: 'var(--panel)',
          solid: 'var(--solid)',
          line: 'var(--line)',
          soft: 'var(--soft)',
          accent: 'var(--accent)',
        },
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
      }
    },
  },
  plugins: [],
}
