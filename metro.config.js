const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

if (!config.resolver.assetExts.includes('wasm')) {
  config.resolver.assetExts.push('wasm');
}

config.resolver.extraNodeModules = {
  ...(config.resolver.extraNodeModules || {}),
  '@teledrive/domain': path.resolve(__dirname, 'packages/domain/src'),
  '@teledrive/shared-utils': path.resolve(__dirname, 'packages/shared-utils/src'),
  '@teledrive/backup-format': path.resolve(__dirname, 'packages/backup-format/src'),
};

module.exports = config;
