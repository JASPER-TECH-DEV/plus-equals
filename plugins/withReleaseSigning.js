// Signs Android release builds with your own key instead of the shared debug key.
//
// The key and its passwords never live in the repo. Put them in
// ~/.gradle/gradle.properties (see docs/android-release.md):
//   CALC_UPLOAD_STORE_FILE, CALC_UPLOAD_STORE_PASSWORD,
//   CALC_UPLOAD_KEY_ALIAS, CALC_UPLOAD_KEY_PASSWORD
// Without them a release build comes out unsigned, so it can't be installed by mistake.
const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_CONFIG = `
        release {
            if (project.hasProperty('CALC_UPLOAD_STORE_FILE')) {
                storeFile file(CALC_UPLOAD_STORE_FILE)
                storePassword CALC_UPLOAD_STORE_PASSWORD
                keyAlias CALC_UPLOAD_KEY_ALIAS
                keyPassword CALC_UPLOAD_KEY_PASSWORD
            }
        }`;

function addReleaseSigning(gradle) {
  if (gradle.includes('CALC_UPLOAD_STORE_FILE')) return gradle;

  const signing = gradle.indexOf('signingConfigs {');
  if (signing === -1) throw new Error('withReleaseSigning: no signingConfigs block in app/build.gradle');
  const debugEnd = gradle.indexOf('\n        }', gradle.indexOf('debug {', signing));
  const withConfig =
    gradle.slice(0, debugEnd + '\n        }'.length) + RELEASE_CONFIG + gradle.slice(debugEnd + '\n        }'.length);

  const buildTypes = withConfig.indexOf('buildTypes {');
  const release = withConfig.indexOf('release {', buildTypes);
  const line = withConfig.indexOf('signingConfig signingConfigs.debug', release);
  if (buildTypes === -1 || release === -1 || line === -1) {
    throw new Error('withReleaseSigning: release build type not found in app/build.gradle');
  }
  return (
    withConfig.slice(0, line) +
    "signingConfig project.hasProperty('CALC_UPLOAD_STORE_FILE') ? signingConfigs.release : null" +
    withConfig.slice(line + 'signingConfig signingConfigs.debug'.length)
  );
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    mod.modResults.contents = addReleaseSigning(mod.modResults.contents);
    return mod;
  });
};
