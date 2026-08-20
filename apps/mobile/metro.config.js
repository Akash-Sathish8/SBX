const { getDefaultConfig } = require('expo/metro-config');
const { withNativewind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// v5 reads the CSS entry from postcss.config.mjs — no `input` argument.
module.exports = withNativewind(config);
