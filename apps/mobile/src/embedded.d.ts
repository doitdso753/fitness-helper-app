// 웹 빌드 결과를 담은 내장 홈 모듈의 타입 선언
declare module '*.embedded.json' {
  const document: { readonly html: string };
  export default document;
}
