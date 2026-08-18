// Snapback design tokens, transcribed from the web app's src/styles.css @theme.
// src/theme/tokens.ts is the TS mirror — keep both in sync when tokens change.
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        brand: '#f7df02',
        ink: '#141410',
        'ink-soft': '#222222',
        cream: '#fffdf6',
        paper: '#f4f4f1',
        tip: '#faf7e8',
        muted: '#6b6b6b',
        'muted-dark': '#8a8a7c',
        gold: '#b6a900',
        danger: '#e2483d',
        live: '#e8362c',
        line: '#e4e2d9',
      },
      // RN needs the exact loaded font name per weight — fontWeight doesn't
      // select faces like on web, hence one family utility per Barlow weight.
      fontFamily: {
        display: ['Anton_400Regular'],
        sans: ['Barlow_400Regular'],
        'sans-md': ['Barlow_500Medium'],
        'sans-semi': ['Barlow_600SemiBold'],
        'sans-bold': ['Barlow_700Bold'],
        'sans-x': ['Barlow_800ExtraBold'],
      },
    },
  },
  plugins: [],
}
