const path = require('path');
const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withNativeWind } = require('nativewind/metro');

// Expo's default config plus Sentry's serializer, which stamps each bundle and its
// source map with a debug id so crash stack traces can be symbolicated.
const config = getSentryExpoConfig(__dirname);

// 3D body models (assets/models/*.glb) are bundled as assets.
config.resolver.assetExts.push('glb');

// three's CommonJS entry (picked by require('three') in @react-three/fiber/native) calls
// Node's process.emitWarning, which React Native lacks: always use the ES module build.
const threeModule = path.resolve(__dirname, 'node_modules/three/build/three.module.js');
const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'three') return { type: 'sourceFile', filePath: threeModule };
  return (defaultResolve ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = withNativeWind(config, { input: './global.css' });
