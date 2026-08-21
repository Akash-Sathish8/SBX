const { getDefaultConfig } = require('expo/metro-config');
const { withNativewind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// v5 reads the CSS entry from postcss.config.mjs — no `input` argument.
// inlineRem: 16 overrides react-native-css's RN-flavoured default of 14, which
// would make Tailwind's rem-based scales resolve off-grid (`gap-2.5` -> 8.75px,
// `px-3.5` -> 12.25px). At 16 the spacing scale is the familiar 4px grid the
// design is drawn on and matches apps/web: `p-4` = 16px, `gap-2.5` = 10px.
module.exports = withNativewind(config, { inlineRem: 16 });
