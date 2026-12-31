// 내장 HTML의 출처 구분에만 사용하는 가상 URL
export const embeddedHome = 'https://fitness-helper.invalid/';

// 하위 프레임 이동을 차단하고 현재 홈 주소와 루트 해시 경로만 허용
export function isHomeRequest(
  home: string,
  request: { url: string; isTopFrame?: boolean },
) {
  return (
    request.isTopFrame !== false &&
    (request.url === home || request.url === home + '#/')
  );
}
