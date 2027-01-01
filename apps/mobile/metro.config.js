/* eslint-disable @typescript-eslint/no-require-imports -- Metro 설정의 CommonJS 로딩 방식 유지 */
const { execFileSync } = require('node:child_process');
const { getDefaultConfig } = require('expo/metro-config');

// Metro 의존성 분석 전에 내장 홈과 001 이행 모듈 생성
execFileSync(process.execPath, [
  require.resolve('../../scripts/bundle-web.mjs'),
]);
execFileSync(process.execPath, [
  require.resolve('../../scripts/bundle-migration.mjs'),
]);
module.exports = getDefaultConfig(__dirname);
