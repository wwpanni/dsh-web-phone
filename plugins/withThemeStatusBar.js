const { withAndroidStyles } = require('@expo/config-plugins');

module.exports = function withThemeStatusBar(config) {
  return withAndroidStyles(config, (config) => {
    const styles = config.modResults.resources.style || [];
    for (const style of styles) {
      if (style?.$?.name !== 'AppTheme') continue;
      const items = style.item || (style.item = []);
      const existing = items.find((item) => item?.$?.name === 'android:statusBarColor');
      if (existing) {
        existing._ = '@android:color/transparent';
      } else {
        items.push({ $: { name: 'android:statusBarColor' }, _: '@android:color/transparent' });
      }
      const windowBackground = items.find((item) => item?.$?.name === 'android:windowBackground');
      if (windowBackground) {
        windowBackground._ = '@color/splashscreen_background';
      } else {
        items.push({ $: { name: 'android:windowBackground' }, _: '@color/splashscreen_background' });
      }
    }
    return config;
  });
};
