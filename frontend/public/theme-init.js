// Runs before first paint (a blocking script in <head>) so the page never flashes the wrong theme.
// External file on purpose: the CSP has script-src 'self', no inline scripts.
try {
  var saved = localStorage.getItem('codekeys-theme')
  var dark = window.matchMedia('(prefers-color-scheme: dark)').matches
  document.documentElement.dataset.theme = saved === 'light' || saved === 'dark' ? saved : dark ? 'dark' : 'light'
} catch {
  document.documentElement.dataset.theme = 'dark'
}
