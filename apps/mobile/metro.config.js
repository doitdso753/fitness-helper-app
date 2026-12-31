/* eslint-disable @typescript-eslint/no-require-imports -- Metro 설정의 CommonJS 로딩 방식 유지 */
const { execFileSync } = require('node:child_process');
const { getDefaultConfig } = require('expo/metro-config');

// Metro의 의존성 분석 전에 최신 웹 번들 생성
execFileSync(process.execPath, [
  require.resolve('../../scripts/bundle-web.mjs'),
]);
module.exports = getDefaultConfig(__dirname);
