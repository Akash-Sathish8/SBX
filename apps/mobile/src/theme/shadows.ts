import type { ViewStyle } from 'react-native';
import { colors } from './tokens';

// The web's signature "punch" shadows: hard offset, zero blur. RN's New
// Architecture supports the CSS-style boxShadow prop, which is the only way
// to get a truly hard shadow on both platforms (iOS shadow* props blur on
// Android's elevation, and elevation always blurs).
export const punch: ViewStyle = { boxShadow: `3px 3px 0 0 ${colors.ink}` };
export const punchLg: ViewStyle = { boxShadow: `6px 6px 0 0 ${colors.ink}` };
export const punchBrand: ViewStyle = { boxShadow: `5px 5px 0 0 ${colors.brand}` };
export const punchNone: ViewStyle = { boxShadow: '0 0 0 0 rgba(0,0,0,0)' };
