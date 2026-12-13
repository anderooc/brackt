// Sentry's Expo config is Expo's default plus debug IDs on bundles and source
// maps, so crash reports can be matched to the code that produced them.
const path = require("path");
const { getSentryExpoConfig } = require("@sentry/react-native/metro");

const config = getSentryExpoConfig(__dirname);

const webSrcRoot = path.resolve(__dirname, "../src");
config.watchFolders = [...(config.watchFolders ?? []), webSrcRoot];

const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith("@/")) {
    const rewritten = path.join(webSrcRoot, moduleName.slice(2));
    return (defaultResolveRequest ?? context.resolveRequest)(
      context,
      rewritten,
      platform
    );
  }
  return (defaultResolveRequest ?? context.resolveRequest)(
    context,
    moduleName,
    platform
  );
};

module.exports = config;
