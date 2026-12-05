/** Group tabs share one page so switching tabs animates inside it rather than as a page change. */
export function pageKey(pathname: string): string {
  const m = /^\/g\/([^/]+)\/(expenses|balances|settle)\/?$/.exec(pathname);
  return m ? `/g/${m[1]}` : pathname;
}
