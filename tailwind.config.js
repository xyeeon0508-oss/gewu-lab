/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        lab: {
          bg: '#f4f6f9',
          surface: '#ffffff',
          border: '#e2e8f0',
          ink: '#0f172a',
          muted: '#64748b',
          accent: '#2563eb',
          darkroom: '#0b1120'
        }
      },
      fontFamily: {
        sans: ['"Microsoft YaHei UI"', '"PingFang SC"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'Consolas', 'monospace']
      }
    }
  },
  plugins: []
}
