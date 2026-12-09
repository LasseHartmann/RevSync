/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/**/*.{html,js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        asphalt: {
          950: '#07090D',
          900: '#090B10',
          850: '#0D1018',
          800: '#11151E',
          750: '#161B27',
          700: '#1F2636',
          600: '#2A3347'
        },
        ember: {
          400: '#FF5C52',
          500: '#FF3B30',
          600: '#DC2626'
        },
        amberx: {
          400: '#FBBF24',
          500: '#FFB020'
        },
        signal: {
          400: '#34D399',
          500: '#1DB954',
          600: '#16A34A'
        }
      },
      fontFamily: {
        display: ['"Space Grotesk"', '"Bahnschrift"', '"Segoe UI Variable Display"', '"Segoe UI"', 'sans-serif'],
        sans: ['"Inter"', '"Segoe UI Variable Text"', '"Segoe UI"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Cascadia Mono"', '"Consolas"', 'monospace']
      },
      boxShadow: {
        cockpit: '0 10px 30px -12px rgba(0, 0, 0, 0.75), inset 0 1px 0 0 rgba(255, 255, 255, 0.04)',
        glowRed: '0 0 24px -6px rgba(255, 59, 48, 0.55)',
        glowGreen: '0 0 24px -6px rgba(29, 185, 84, 0.45)',
        glowCyan: '0 0 24px -6px rgba(56, 189, 248, 0.45)'
      }
    }
  },
  plugins: []
};
