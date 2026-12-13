const { withPodfile } = require('expo/config-plugins');

const SNIPPET = `    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |build_config|
        if build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'].to_f < 15.1
          build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '15.1'
        end
      end
    end
    installer.generated_projects.each do |project|
      project.targets.each do |target|
        target.build_configurations.each do |build_config|
          if build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'].to_f < 15.1
            build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '15.1'
          end
        end
      end
    end`;

/** Clamp all CocoaPods targets to iOS >= 15.1 so Xcode 26/27 accepts older podspecs. */
module.exports = function withIosMinDeploymentTarget(config) {
  return withPodfile(config, (cfg) => {
    const contents = cfg.modResults.contents;
    if (contents.includes("build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '15.1'")) {
      return cfg;
    }
    const anchor = 'post_install do |installer|';
    if (!contents.includes(anchor)) {
      throw new Error('Could not find `post_install do |installer|` in Podfile');
    }
    cfg.modResults.contents = contents.replace(anchor, `${anchor}\n${SNIPPET}`);
    return cfg;
  });
};
