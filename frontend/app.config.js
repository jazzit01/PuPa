// Separate test identity. Production application IDs remain a launch decision.
module.exports = ({ config }) => process.env.WSON_ANDROID_TEST === '1' ? {
  ...config,
  name: 'WSON Test',
  android: { ...config.android, package: 'com.wson.testing' },
} : config;
