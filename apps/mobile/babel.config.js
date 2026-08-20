// NativeWind v5 needs no Babel config — its plugin is applied automatically by
// withNativewind() in metro.config.js. The v4 `jsxImportSource: 'nativewind'`
// option and the 'nativewind/babel' preset are both removed.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
  };
};
