// Apply the last used theme before the first paint, so there is no flash of the wrong colours.
try {
  var t = localStorage.getItem('thinker.theme')
  if (t === 'dark' || t === 'light' || t === 'light-red') document.documentElement.dataset.theme = t
} catch (e) {
  /* storage unavailable: keep the default */
}
