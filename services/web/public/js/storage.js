// localStorage can be unavailable (private mode, blocked site data): the page must keep
// working, it just won't remember anything across reloads.

export function readItem(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeItem(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignored on purpose, see above
  }
}
