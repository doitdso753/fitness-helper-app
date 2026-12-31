import { createHash } from 'node:crypto';

function digest(source) {
  return (
    "'sha256-" + createHash('sha256').update(source).digest('base64') + "'"
  );
}

// Vite 진입 문서에 로컬 JS와 CSS가 하나씩 있는지 확인하고 추가 리소스 참조 차단
export function embedWeb(html, readAsset) {
  const script = /<script defer src="\.\/assets\/([\w-]+\.js)"><\/script>/;
  const style =
    /<link rel="stylesheet" href="\.\/assets\/([\w-]+\.css)"\s*\/?\s*>/;
  const jsFile = html.match(script)?.[1];
  const cssFile = html.match(style)?.[1];
  const shell = html.replace(script, '').replace(style, '');
  if (
    !jsFile ||
    !cssFile ||
    !shell.includes('</body>') ||
    !shell.includes('<head>') ||
    /<(script|style|link|iframe|base|object|embed|form)\b|\b(src|href|http-equiv)\s*=/i.test(
      shell,
    )
  ) {
    throw new Error('WEB_ENTRY_INVALID');
  }
  // 브라우저의 HTML 파싱 결과와 CSP 해시 계산에 쓰는 줄바꿈 형식 통일
  const js = readAsset(jsFile).replace(/\r\n?/g, '\n');
  const css = readAsset(cssFile).replace(/\r\n?/g, '\n');
  if (
    !js.trim() ||
    !css.trim() ||
    /<\/script|@vite\/client|(?:localhost|127\.0\.0\.1):5173/i.test(js) ||
    /<\/style|@import|url\(/i.test(css)
  ) {
    throw new Error('WEB_ASSET_INVALID');
  }
  // 외부 통신을 차단하고 해시가 일치하는 인라인 스크립트와 스타일만 허용
  const policy = [
    "default-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "connect-src 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    'script-src ' + digest(js),
    'style-src ' + digest(css),
  ].join('; ');
  return shell
    .replace(
      '<head>',
      () =>
        `<head><meta http-equiv="Content-Security-Policy" content="${policy}"><style>${css}</style>`,
    )
    .replace('</body>', () => `<script>${js}</script></body>`);
}
