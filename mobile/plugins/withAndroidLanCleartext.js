const { withAndroidManifest } = require('expo/config-plugins');

/** Allow cleartext HTTP traffic on Android so the app can sign in via local LAN first. */
module.exports = function withAndroidLanCleartext(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (app) {
      app.$['android:usesCleartextTraffic'] = 'true';
    }
    return cfg;
  });
};
