/* Runs before first paint (loaded synchronously in <head>) so the saved theme
 * is applied without a flash. Kept tiny and dependency-free on purpose. */
(function () {
  try {
    var m = JSON.parse(localStorage.getItem('dha.theme'));
    var dark = m === 'dark' || (m !== 'light' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  } catch (e) { /* storage blocked: settings.js applies the system theme */ }
})();
