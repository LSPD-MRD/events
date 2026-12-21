let previewPreference = true;
const compactEditor = matchMedia('(max-width: 1039px)');
const preview = $('#preview'),
  previewDialog = $('#mobile-preview');
function syncPreviewButton() {
  const button = $('.preview-toggle');
  if (!button) return;
  button.setAttribute('aria-pressed', String(!preview.hidden));
  button.title = preview.hidden ? 'Afficher l’aperçu' : 'Masquer l’aperçu';
}
function setPreview(show, remember = true) {
  const layout = $('.layout');
  const visible = !!(show && !layout.hidden && layout.dataset.activeTab === 'edit' && ev);
  if (remember && !compactEditor.matches) previewPreference = visible;
  preview.hidden = !visible;
  layout.classList.toggle('preview-open', visible && !compactEditor.matches);
  const modal = visible && compactEditor.matches;
  if (modal && !previewDialog.open) {
    previewDialog.append(preview);
    previewDialog.showModal();
  } else if (!modal && previewDialog.open) {
    previewDialog.close();
    layout.append(preview);
  }
  syncPreviewButton();
  schedulePreview();
}
previewDialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  setPreview(false);
});
compactEditor.addEventListener('change', () =>
  setPreview(!compactEditor.matches && previewPreference, false),
);
document.addEventListener('mrd-theme', () => schedulePreview());
function schedulePreview() {
  clearTimeout(previewTimer);
  if (preview.hidden || !ev) return;
  const frame = $('#pv');
  $('#url').textContent = ev.slug ? '/' + ev.slug + '/' : 'Brouillon';
  previewTimer = setTimeout(() => {
    if (preview.hidden || !ev) return;
    try {
      const html = page(ev, true).replace(
        '<html lang="fr">',
        '<html lang="fr" data-theme="' + document.documentElement.dataset.theme + '">',
      );
      frame.srcdoc = html.replace('</body>', PREVIEW_HOOK + '</body>');
    } catch (error) {
      console.error('Aperçu indisponible', error);
      frame.srcdoc =
        '<!DOCTYPE html><html lang="fr"><p>Impossible de générer l’aperçu. Vérifie les sections.</p></html>';
    }
  }, 160);
}
function refresh() {
  if (!ev) return;
  schedulePreview();
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    try {
      localStorage.setItem(KEY.draft, json(ev));
    } catch {
      toast('Brouillon non enregistré. Vérifie l’espace de stockage.', 'warn');
    }
  }, 500);
}
