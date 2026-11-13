const { withAndroidManifest, withAppBuildGradle } = require('expo/config-plugins');
module.exports = function withStagingAndroid(config) {
  config = withAndroidManifest(config, mod => {
    mod.modResults.manifest.application[0].$['android:usesCleartextTraffic'] = 'false';
    return mod;
  });
  return withAppBuildGradle(config, mod => {
    const marker = '// WSON persistent staging signing';
    if (!mod.modResults.contents.includes(marker)) mod.modResults.contents += `
${marker}
android {
    signingConfigs {
        wsonStaging {
            storeFile file(System.getenv('WSON_ANDROID_KEYSTORE_PATH') ?: 'MISSING_STAGING_KEYSTORE')
            storePassword System.getenv('WSON_ANDROID_SIGNING_PASSWORD')
            keyAlias 'wson-staging'
            keyPassword System.getenv('WSON_ANDROID_SIGNING_PASSWORD')
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.wsonStaging
            debuggable false
        }
    }
}
`;
    return mod;
  });
};
