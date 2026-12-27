module.exports = ({ config }) => ({
  ...config,
  name: process.env.EXPO_PUBLIC_RESTAURANT_NAME || "Restaurant Manager",
  android: {
    ...config.android,
    package: process.env.RESTAURANT_PACKAGE || config.android.package,
  },
  ...(process.env.RESTAURANT_ICON ? { icon: process.env.RESTAURANT_ICON } : {}),
});
