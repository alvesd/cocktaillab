jest.mock('expo/config-plugins', () => ({
  withGradleProperties: (config, fn) => {
    const cfg = { ...config, modResults: config._gradle || [] };
    return fn(cfg);
  },
  withAndroidManifest: (config, fn) => {
    const cfg = { ...config, modResults: config._manifest };
    return fn(cfg);
  },
  withPodfile: (config, fn) => {
    const cfg = { ...config, modResults: { contents: config._podfile } };
    return fn(cfg);
  },
}));

const withAndroidArmAbis = require('../withAndroidArmAbis');
const withAndroidLanCleartext = require('../withAndroidLanCleartext');
const withIosMinDeploymentTarget = require('../withIosMinDeploymentTarget');

describe('Expo config plugins', () => {
  it('withAndroidArmAbis sets and updates reactNativeArchitectures', () => {
    const added = withAndroidArmAbis({ _gradle: [] });
    expect(added.modResults).toEqual([
      { type: 'property', key: 'reactNativeArchitectures', value: 'armeabi-v7a,arm64-v8a' },
    ]);

    const updated = withAndroidArmAbis({
      _gradle: [{ type: 'property', key: 'reactNativeArchitectures', value: 'x86,x86_64' }],
    });
    expect(updated.modResults).toEqual([
      { type: 'property', key: 'reactNativeArchitectures', value: 'armeabi-v7a,arm64-v8a' },
    ]);
  });

  it('withAndroidLanCleartext sets android:usesCleartextTraffic=true on application', () => {
    const res = withAndroidLanCleartext({
      _manifest: { manifest: { application: [{ $: {} }] } },
    });
    expect(res.modResults.manifest.application[0].$['android:usesCleartextTraffic']).toBe('true');
  });

  it('withIosMinDeploymentTarget patches Podfile idempotently and throws if post_install missing', () => {
    expect(() => withIosMinDeploymentTarget({ _podfile: 'target "App" do\nend' })).toThrow(
      'post_install'
    );

    const basePodfile = 'target "App" do\n  post_install do |installer|\n    react_native_post_install(installer)\n  end\nend\n';
    const once = withIosMinDeploymentTarget({ _podfile: basePodfile });
    expect(once.modResults.contents).toContain("build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '15.1'");
    expect(once.modResults.contents).toContain('FMT_USE_CONSTEVAL');

    const twice = withIosMinDeploymentTarget({ _podfile: once.modResults.contents });
    expect(twice.modResults.contents).toBe(once.modResults.contents);
  });
});
