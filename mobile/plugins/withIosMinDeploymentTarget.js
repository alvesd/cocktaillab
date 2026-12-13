const { withPodfile } = require('expo/config-plugins');

const DEPLOYMENT_TARGET_MARKER = "build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '15.1'";
const FMT_CONSTEVAL_MARKER = 'FMT_USE_CONSTEVAL';

const DEPLOYMENT_TARGET_SNIPPET = String.raw`    installer.pods_project.targets.each do |target|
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

const FMT_CONSTEVAL_SNIPPET = String.raw`    %w[base.h core.h].each do |header|
      fmt_header = File.join(installer.sandbox.root, 'fmt', 'include', 'fmt', header)
      if File.exist?(fmt_header)
        content = File.read(fmt_header)
        patched = content.gsub(/(#\s*define\s+FMT_USE_CONSTEVAL)\s+1\b/, '\1 0')
        if patched != content
          File.chmod(0644, fmt_header)
          File.write(fmt_header, patched)
        end
      end
    end`;

/** Clamp CocoaPods iOS targets to >= 15.1 and disable fmt consteval on Xcode 26/27. */
module.exports = function withIosMinDeploymentTarget(config) {
  return withPodfile(config, (cfg) => {
    const anchor = 'post_install do |installer|';
    let contents = cfg.modResults.contents;
    if (!contents.includes(anchor)) {
      throw new Error('Could not find `post_install do |installer|` in Podfile');
    }

    const additions = [];
    if (!contents.includes(DEPLOYMENT_TARGET_MARKER)) {
      additions.push(DEPLOYMENT_TARGET_SNIPPET);
    }
    if (!contents.includes(FMT_CONSTEVAL_MARKER)) {
      additions.push(FMT_CONSTEVAL_SNIPPET);
    }
    if (additions.length > 0) {
      contents = contents.replace(anchor, `${anchor}\n${additions.join('\n')}`);
      cfg.modResults.contents = contents;
    }
    return cfg;
  });
};
