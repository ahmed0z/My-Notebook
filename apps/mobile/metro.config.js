const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');
const mobileReactNativeDir = path.dirname(
  require.resolve('react-native/package.json', { paths: [projectRoot] }),
);

const config = getDefaultConfig(projectRoot);

config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];
config.resolver.extraNodeModules = {
  ...(config.resolver.extraNodeModules || {}),
  'react-native': mobileReactNativeDir,
};
config.resolver.blockList = [
  /node_modules\/expo\/node_modules\/react-native\/.*/,
];

module.exports = config;
