export function navigateToExternal(url) {
  if (!url) return false;
  window.location.assign(url);
  return true;
}

export default navigateToExternal;
