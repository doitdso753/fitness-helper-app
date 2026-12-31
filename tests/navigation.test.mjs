import test from 'node:test';
import assert from 'node:assert/strict';
import {
  embeddedHome,
  isHomeRequest,
} from '../apps/mobile/src/navigation/web-home.ts';
import { redirectSystemPath } from '../apps/mobile/app/+native-intent.ts';

const home = 'http://127.0.0.1:5173/';
test('웹 홈은 최상위 문서와 현재 루트 해시만 허용한다', () => {
  assert.equal(isHomeRequest(home, { url: home }), true);
  assert.equal(
    isHomeRequest(home, { url: home + '#/', isTopFrame: true }),
    true,
  );
  assert.equal(isHomeRequest(home, { url: home, isTopFrame: false }), false);
  for (const url of [
    'https://example.org/',
    home + 'timer',
    home + '#/timer',
    home + '?redirect=x',
    'http://127.0.0.1:51730/',
    'local.fitnesshelper.mobile://timer',
    'file:///index.html',
  ]) {
    assert.equal(isHomeRequest(home, { url }), false, url);
  }
});
test('외부 링크는 최초 실행 시 홈으로 보내고 실행 중에는 무시한다', () => {
  for (const path of [
    '/timer',
    'local.fitnesshelper.mobile:///timer',
    '/_sitemap',
  ]) {
    assert.equal(redirectSystemPath({ path, initial: true }), '/');
    assert.equal(redirectSystemPath({ path, initial: false }), null);
  }
});

test('내장 화면은 개발 서버, 외부 주소, 서브프레임을 거부한다', () => {
  for (const url of [embeddedHome, embeddedHome + '#/']) {
    assert.equal(isHomeRequest(embeddedHome, { url, isTopFrame: true }), true);
    assert.equal(
      isHomeRequest(embeddedHome, { url, isTopFrame: false }),
      false,
    );
  }
  for (const url of [
    home,
    'http://10.0.2.2:5173/',
    'https://fitness-helper.invalid.example/',
    'https://fitness-helper.invalid@other.invalid/',
    'about:blank',
    'file:///index.html',
    'data:text/html,test',
    'javascript:void(0)',
    embeddedHome + 'path',
    embeddedHome + '?x',
    embeddedHome + '#/timer',
  ]) {
    assert.equal(isHomeRequest(embeddedHome, { url }), false, url);
  }
});
