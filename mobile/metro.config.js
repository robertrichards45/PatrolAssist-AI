// Ship the built-in law pack (*.lawpack, generated at build time) as an app asset.
const { getDefaultConfig } = require("expo/metro-config");
const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push("lawpack");
module.exports = config;
