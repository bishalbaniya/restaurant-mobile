const { withAppBuildGradle } = require("expo/config-plugins");
module.exports = (config) =>
  withAppBuildGradle(config, (config) => {
    const gradle = config.modResults;
    if (gradle.contents.includes("BARESTO_SIGNING_STORE")) return config;
    const start = gradle.contents.indexOf("buildTypes {");
    const release = gradle.contents.indexOf("release {", start);
    const debug = "signingConfig signingConfigs.debug";
    const index = gradle.contents.indexOf(debug, release);
    if (start < 0 || release < 0 || index < 0)
      throw Error("Inspect Android signing configuration before shipping");
    gradle.contents =
      gradle.contents.slice(0, index) +
      "signingConfig signingConfigs.release" +
      gradle.contents.slice(index + debug.length);
    gradle.contents = gradle.contents.replace(
      "signingConfigs {",
      `signingConfigs {
        release {
            if (System.getenv("BARESTO_SIGNING_STORE")) {
                storeFile file(System.getenv("BARESTO_SIGNING_STORE"))
                storePassword System.getenv("BARESTO_STORE_PASSWORD")
                keyAlias System.getenv("BARESTO_KEY_ALIAS")
                keyPassword System.getenv("BARESTO_KEY_PASSWORD")
            }
        }`,
    );
    return config;
  });
