const { withAndroidManifest } = require('@expo/config-plugins');

const PERMISSIONS = [
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
];

module.exports = function withAudioPermissions(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    const permissions = manifest['uses-permission'] || (manifest['uses-permission'] = []);
    for (const permission of PERMISSIONS) {
      const exists = permissions.some((item) => item?.$?.['android:name'] === permission);
      if (!exists) {
        permissions.push({ $: { 'android:name': permission } });
      }
    }
    return config;
  });
};
