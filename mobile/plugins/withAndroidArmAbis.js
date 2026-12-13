const { withGradleProperties } = require('expo/config-plugins');

/** Restrict Android native builds to ARM ABIs so release AAB stays under 50 MiB. */
module.exports = function withAndroidArmAbis(config) {
  return withGradleProperties(config, (cfg) => {
    const key = 'reactNativeArchitectures';
    const value = 'armeabi-v7a,arm64-v8a';
    const existing = cfg.modResults.find(
      (item) => item.type === 'property' && item.key === key
    );
    if (existing) {
      existing.value = value;
    } else {
      cfg.modResults.push({ type: 'property', key, value });
    }
    return cfg;
  });
};
