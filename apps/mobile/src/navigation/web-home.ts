// This shell has one web route. Only a top-level reload of that document is valid.
export function isHomeRequest(
  home: string,
  request: { url: string; isTopFrame?: boolean },
) {
  return (
    request.isTopFrame !== false &&
    (request.url === home || request.url === home + '#/')
  );
}
