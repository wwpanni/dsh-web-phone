const { withAndroidManifest } = require('@expo/config-plugins');

const PERMISSION = 'android.permission.REQUEST_INSTALL_PACKAGES';

module.exports = function withInstallPermission(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    const permissions = manifest['uses-permission'] || (manifest['uses-permission'] = []);
    const exists = permissions.some((item) => item?.$?.['android:name'] === PERMISSION);
    if (!exists) {
      permissions.push({ $: { 'android:name': PERMISSION } });
    }
    return config;
  });
};
