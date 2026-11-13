// Keys embedded in native apps must be restricted to the application/signing identity.
// Never put backend credentials or tokens in Expo public configuration.
module.exports = ({ config }) => {
  const mapsKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY || config.android?.config?.googleMaps?.apiKey;
  const android = {
    ...config.android,
    ...(mapsKey ? { config: { ...config.android?.config, googleMaps: { apiKey: mapsKey } } } : {}),
  };
  return {
    ...config,
    ...(process.env.WSON_ANDROID_TEST === '1' ? { name: 'WSON Test' } : {}),
    android: { ...android, ...(process.env.WSON_ANDROID_TEST === '1' ? { package: 'com.wson.testing' } : {}) },
    extra: { ...config.extra, nativeMapsConfigured: !!mapsKey },
  };
};
