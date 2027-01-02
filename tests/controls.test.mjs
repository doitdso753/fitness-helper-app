import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { tokens } from '../packages/shared/src/index.ts';

const web = new URL('../apps/web/', import.meta.url);
const resolveWeb = createRequire(new URL('package.json', web));

test('TC-M0-14-01 양 테마의 공통 색상과 크기 토큰', () => {
  for (const key of [
    'space',
    'gap',
    'fontSize',
    'titleSize',
    'radius',
    'touchSize',
    'focusWidth',
  ])
    assert.ok(tokens[key] > 0);
  assert.ok(tokens.titleSize > tokens.fontSize);
  for (const palette of [tokens.light, tokens.dark]) {
    for (const role of [
      'surface',
      'text',
      'work',
      'rest',
      'pressed',
      'muted',
      'error',
    ])
      assert.match(palette[role], /^#[0-9a-f]{6}$/i);
    assert.notEqual(palette.pressed, palette.rest);
  }
  assert.notEqual(tokens.light.surface, tokens.dark.surface);
});

test('TC-M0-14-01 웹 입력 오류·토글·비활성 표시', async (t) => {
  const { createServer } = await import(resolveWeb.resolve('vite'));
  const server = await createServer({
    root: fileURLToPath(web),
    configFile: false,
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => server.close());
  const { Field, Button } = await server.ssrLoadModule(
    '/src/components/Controls.tsx',
  );
  const { createElement } = resolveWeb('react');
  const { renderToStaticMarkup } = resolveWeb('react-dom/server');
  const render = (component, props) =>
    renderToStaticMarkup(createElement(component, props));
  const input = render(Field, {
    label: '이름',
    error: '필수',
    'aria-describedby': 'help',
  });
  const id = input.match(/role="alert" id="([^"]+)"/)?.[1];
  assert.ok(id);
  assert.ok(input.includes('aria-describedby="help ' + id + '"'));
  assert.match(input, /aria-invalid="true"/);
  assert.match(input, /이름/);
  assert.match(input, /오류 · 필수/);
  assert.doesNotMatch(render(Field, { label: '이름' }), /오류 ·/);
  assert.match(render(Field, { label: '이름', disabled: true }), /사용 불가/);
  for (const checked of [true, false]) {
    const html = render(Button, { checked, children: '알림' });
    assert.match(html, /role="switch"/);
    assert.ok(html.includes('aria-checked="' + checked + '"'));
    assert.ok(html.includes(checked ? 'ON' : 'OFF'));
  }
  const disabled = render(Button, { disabled: true, children: '저장' });
  assert.match(disabled, /disabled=""/);
  assert.match(disabled, /사용 불가/);
});

test('TC-M1-04-02 양 테마의 컨트롤 대비와 최소 터치 크기', () => {
  function luminance(hex) {
    const [r, g, b] = hex
      .slice(1)
      .match(/../g)
      .map((value) => {
        // 상대 휘도 계산을 위해 sRGB 채널을 정규화한 뒤 선형 값으로 변환
        const channel = parseInt(value, 16) / 255;
        return channel <= 0.04045
          ? channel / 12.92
          : ((channel + 0.055) / 1.055) ** 2.4;
      });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  assert.ok(tokens.touchSize >= 48);
  for (const palette of [tokens.light, tokens.dark]) {
    const bg = luminance(palette.surface);
    for (const role of ['text', 'work', 'rest', 'pressed', 'muted', 'error']) {
      const fg = luminance(palette[role]);
      assert.ok(
        (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05) >= 4.5,
        role,
      );
    }
  }
});
