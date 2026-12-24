/* Visiteur anonyme : aucun cookie, aucune adresse IP enregistrée. */
(() => {
  const endpoint = 'https://mrd-panel-test.biscuitytb2102.workers.dev/stats/visit';
  function reportVisit() {
    let id;
    try {
      id = localStorage.getItem('mrd-portal-visitor');
      if (!/^[a-f0-9-]{36}$/.test(id || '')) {
        id = crypto.randomUUID();
        localStorage.setItem('mrd-portal-visitor', id);
      }
    } catch {
      return;
    }
    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitor: id }),
      keepalive: true,
    }).catch(() => {});
  }
  // Avoid competing with the first render or blocking a visitor’s first interaction.
  const schedule = () => {
    if ('requestIdleCallback' in window) requestIdleCallback(reportVisit, { timeout: 2000 });
    else setTimeout(reportVisit, 500);
  };
  if (document.readyState === 'complete') schedule();
  else addEventListener('load', schedule, { once: true });
})();
