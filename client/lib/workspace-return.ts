const key = "axios.console.return";
export function rememberWorkspaceLocation() {
  const { pathname, search, hash } = location;
  if (pathname.startsWith("/workspace/"))
    sessionStorage.setItem(key, pathname + search + hash);
}
export function workspaceDestination() {
  const saved = sessionStorage.getItem(key);
  sessionStorage.removeItem(key);
  if (!saved) return "/workspace";
  try {
    const url = new URL(saved, location.origin);
    if (
      url.origin === location.origin &&
      url.pathname.startsWith("/workspace/")
    )
      return url.pathname + url.search + url.hash;
  } catch {}
  return "/workspace";
}
