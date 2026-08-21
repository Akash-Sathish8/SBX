// Snapback palette + type faces — the TS mirror of the `@theme` block in
// src/global.css (which itself transcribes the web app's src/styles.css).
// Keep all three in sync when tokens change.
//
// Components style with Tailwind classes (`bg-brand`, `text-ink`,
// `font-body-bold`), NOT these values. What's left here is the escape hatch for
// the places a class cannot reach: props that take a colour rather than a style
// (lucide icons, ActivityIndicator, placeholderTextColor, react-native-svg
// fills) and react-navigation's header/tab-bar option objects.

export const colors = {
  brand: '#f7df02',
  ink: '#141410',
  inkSoft: '#222222',
  cream: '#fffdf6',
  paper: '#f4f4f1',
  tip: '#faf7e8',
  muted: '#6b6b6b',
  mutedDark: '#8a8a7c',
  gold: '#b6a900',
  danger: '#e2483d',
  live: '#e8362c',
  line: '#e4e2d9',
} as const;

// Exact loaded face names (expo-google-fonts) — RN selects fonts by family
// name, not fontWeight, so each Barlow weight is its own family. The Tailwind
// side of this is the `--font-body*` scale; see the note in global.css for why
// it is NOT called `--font-sans`.
export const font = {
  display: 'Anton_400Regular',
  sans: 'Barlow_400Regular',
  sansMedium: 'Barlow_500Medium',
  sansSemi: 'Barlow_600SemiBold',
  sansBold: 'Barlow_700Bold',
  sansX: 'Barlow_800ExtraBold',
} as const;
