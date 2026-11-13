// Keys embedded in native apps must be restricted to the application/signing identity.
// Never put backend credentials or tokens in Expo public configuration.
module.exports = ({ config }) => {
  const staging = process.env.WSON_ANDROID_STAGING === '1';
  let versionCode;
  if (staging) {
    require('./tools/staging-config.cjs').apiOrigin(process.env.EXPO_PUBLIC_API_URL);
    versionCode = Number(process.env.WSON_ANDROID_VERSION_CODE);
    if (!Number.isSafeInteger(versionCode) || versionCode < 1 || versionCode > 2100000000) throw new Error('Set a positive staging Android version code.');
  }
  const mapsKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY || config.android?.config?.googleMaps?.apiKey;
  const android = {
    ...config.android,
    ...(mapsKey ? { config: { ...config.android?.config, googleMaps: { apiKey: mapsKey } } } : {}),
  };
  return {
    ...config,
    ...(process.env.WSON_ANDROID_TEST === '1' ? { name: 'WSON Test' } : {}),
    ...(staging ? { name: 'WSON Staging', plugins: [...(config.plugins || []), './plugins/withStagingAndroid.cjs'] } : {}),
    android: { ...android, ...(process.env.WSON_ANDROID_TEST === '1' ? { package: 'com.wson.testing' } : {}), ...(staging ? { package: 'com.wson.staging', versionCode } : {}) },
    extra: { ...config.extra, nativeMapsConfigured: !!mapsKey, ...(staging ? { appEnvironment: 'staging', apiOrigin: process.env.EXPO_PUBLIC_API_URL } : {}) },
  };
};
