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

async function setupRenderer(t) {
  const { createServer } = await import(resolveWeb.resolve('vite'));
  const server = await createServer({
    root: fileURLToPath(web),
    configFile: false,
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => server.close());
  const { createElement } = resolveWeb('react');
  const { renderToStaticMarkup } = resolveWeb('react-dom/server');
  const render = (component, props) =>
    renderToStaticMarkup(createElement(component, props));
  return { server, render };
}

test('TC-M0-14-01 웹 입력 오류·토글·비활성 표시', async (t) => {
  const { server, render } = await setupRenderer(t);
  const { Field, Button } = await server.ssrLoadModule(
    '/src/components/Controls.tsx',
  );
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

test('TC-M1-05-01·TC-M1-08-01 Web 편집 폼은 활성 시간과 유효한 마지막 휴식 선택만 표시한다', async (t) => {
  const { server, render } = await setupRenderer(t);
  const { TimerTimeForm } = await server.ssrLoadModule(
    '/src/components/TimerTimeForm.tsx',
  );
  for (const [work, rest, finalRestEnabled] of [
    [false, true, false],
    [true, false, false],
    [true, true, true],
    [true, true, false],
  ]) {
    const html = render(TimerTimeForm, {
      config: {
        workMode: work ? 'COUNTDOWN' : 'OFF',
        workDurationMs: work ? 45000 : null,
        restEnabled: rest,
        restDurationMs: rest ? 90000 : null,
        targetCount: work ? 4 : null,
        finalRestEnabled,
        prepMode: 'OFF',
        prepDurationMs: null,
        notificationSettings: {
          soundEnabled: true,
          voiceEnabled: false,
          vibrationEnabled: true,
          preAlertSeconds: 0,
          notificationVolumePercent: 100,
        },
      },
    });
    if (work) assert.match(html, /목표 세트 수<input[^>]*value="4"/);
    else assert.doesNotMatch(html, /세트|마지막 휴식/);
    if (work && rest) {
      assert.match(
        html,
        new RegExp(
          'aria-checked="' + finalRestEnabled + '"[^>]*>마지막 세트 휴식',
        ),
      );
    } else assert.doesNotMatch(html, /마지막 세트 휴식/);
    assert.equal(html.includes('운동 시간(초)'), work);
    assert.equal(html.includes('휴식 시간(초)'), rest);
    assert.equal(html.includes('value="45"'), work);
    assert.equal(html.includes('value="90"'), rest);
    assert.doesNotMatch(html, /disabled=""/);
  }
});
