// P0 does not expose native commands or timer routes via external URLs.
export function redirectSystemPath({ initial }: { initial: boolean }) {
  return initial ? '/' : null;
}
