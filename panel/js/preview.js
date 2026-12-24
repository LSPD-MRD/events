let previewPreference = true;
const compactEditor = matchMedia('(max-width: 1039px)');
const preview = $('#preview'),
  previewFrame = $('#pv'),
  previewStage = $('#device-frame'),
  previewFeedback = $('.preview-feedback'),
  expandButton = $('[data-action=expand-preview]'),
  portalRoot = new URL('../', document.baseURI);
let previewShell;

function syncPreviewButton() {
  const button = $('.preview-toggle');
  if (!button) return;
  button.setAttribute('aria-pressed', String(!preview.hidden));
  button.title = preview.hidden ? 'Afficher l’aperçu' : 'Masquer l’aperçu';
  const expanded = preview.matches(':modal');
  expandButton.hidden = compactEditor.matches;
  expandButton.innerHTML = icon(expanded ? 'shrink' : 'expand');
  expandButton.title = expanded ? 'Réduire l’aperçu' : 'Agrandir l’aperçu';
  expandButton.setAttribute('aria-label', expandButton.title);
}

function setPreview(show, remember = true) {
  const layout = $('.layout');
  const visible = !!(show && !layout.hidden && layout.dataset.activeTab === 'edit' && ev);
  if (remember && !compactEditor.matches) previewPreference = visible;
  if (preview.open) preview.close();
  preview.hidden = !visible;
  layout.classList.toggle('preview-open', visible && !compactEditor.matches);
  if (visible && compactEditor.matches) preview.showModal();
  else preview.open = visible;
  syncPreviewButton();
  if (visible) resizePreview();
  schedulePreview();
}

// Keep the same browsing context when switching between split view and full screen.
function toggleExpandedPreview() {
  if (compactEditor.matches) return;
  const expanded = preview.matches(':modal');
  preview.close();
  if (expanded) preview.open = true;
  else preview.showModal();
  syncPreviewButton();
  resizePreview();
  expandButton.focus({ preventScroll: true });
}

function dismissPreview() {
  if (!compactEditor.matches && preview.matches(':modal')) toggleExpandedPreview();
  else setPreview(false);
}
preview.addEventListener('cancel', (e) => {
  e.preventDefault();
  dismissPreview();
});
compactEditor.addEventListener('change', () =>
  setPreview(!compactEditor.matches && previewPreference, false),
);

// Resize the viewport first. Scaling the result preserves the real CSS breakpoints.
function resizePreview() {
  const available = previewStage.clientWidth;
  if (preview.hidden || !available) return;
  const width = Number($('[data-action=device][aria-pressed=true]').dataset.width) || available;
  const scale = Math.min(1, available / width);
  previewFrame.style.width = width + 'px';
  previewFrame.style.height = Math.ceil(previewStage.clientHeight / scale) + 'px';
  previewFrame.style.transform = `scale(${scale})`;
  $('#preview-size').textContent =
    width + ' px' + (scale < 1 ? ' · ' + Math.round(100 * scale) + ' %' : '');
}
new ResizeObserver(resizePreview).observe(previewStage);

// Read only the trusted static shell. No portal scripts, analytics or draft HTML
// enter srcdoc. The parent updates the article in a sandbox without script execution.
async function loadPreviewShell() {
  const response = await fetch(new URL('index.html', portalRoot), { cache: 'no-cache' });
  if (!response.ok) throw new Error('Portail indisponible');
  const template = document.createElement('template');
  template.innerHTML = await response.text();
  const root = template.content;
  const styles = $$('link[rel=stylesheet]', root).map((link) => {
    link.href = new URL(link.getAttribute('href'), portalRoot).href;
    return link.outerHTML;
  });
  const bar = $('.site-bar', root);
  for (const img of $$('img', bar)) img.src = new URL(img.getAttribute('src'), portalRoot).href;
  for (const link of $$('a', bar)) link.inert = true;
  const main = $('main', root);
  const catalogue = $('#catalogue', main);
  const events = $('#space-events', catalogue);
  const detail = $('#event-detail', events);
  main.replaceChildren(catalogue);
  catalogue.replaceChildren(events);
  events.replaceChildren(detail);
  events.hidden = detail.hidden = false;
  $('#back-events', main).insertAdjacentHTML('afterbegin', icon('back'));
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https:">
    <title>Aperçu de l’événement</title>${styles.join('')}</head>
    <body class="event-view">${bar.outerHTML}${main.outerHTML}${$('.app-footer', root).outerHTML}</body></html>`;
}

function previewError(error) {
  console.error('Aperçu indisponible', error);
  previewFeedback.hidden = false;
  $('span', previewFeedback).textContent = 'Impossible d’afficher l’aperçu.';
  $('button', previewFeedback).hidden = false;
}

function syncPreviewTheme() {
  const doc = previewFrame.contentDocument;
  const toggle = doc?.getElementById('theme-toggle');
  if (!toggle) return;
  doc.documentElement.dataset.theme = document.documentElement.dataset.theme;
  toggle.innerHTML = $('#theme-toggle').innerHTML;
  toggle.title = $('#theme-toggle').title;
  toggle.setAttribute('aria-label', toggle.title);
}
document.addEventListener('mrd-theme', syncPreviewTheme);

previewFrame.addEventListener('load', () => {
  const doc = previewFrame.contentDocument;
  if (!doc || !previewFrame.hasAttribute('srcdoc')) return;
  try {
    // Both engines can keep a CSSStyleSheet object after a failed request.
    // All portal styles are local, so their rules should be readable.
    const sheets = $$('link[rel=stylesheet]', doc);
    if (!sheets.length || sheets.some((link) => !link.sheet?.cssRules.length))
      throw new Error('Styles du portail indisponibles');
  } catch (error) {
    previewFrame.removeAttribute('srcdoc');
    previewShell = null;
    previewError(error);
    return;
  }
  doc.addEventListener('click', (e) => {
    if (e.target.closest('a')) e.preventDefault();
    if (e.target.closest('#theme-toggle')) $('#theme-toggle').click();
    if (e.target.closest('#back-events')) dismissPreview();
  });
  doc.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      dismissPreview();
    }
  });
  renderPreview();
});

async function renderPreview() {
  if (preview.hidden || !ev) return;
  try {
    if (!previewFrame.hasAttribute('srcdoc')) {
      previewFeedback.hidden = false;
      $('span', previewFeedback).textContent = 'Chargement de l’aperçu…';
      $('button', previewFeedback).hidden = true;
      const shell = await (previewShell ||= loadPreviewShell());
      if (!preview.hidden && ev && !previewFrame.hasAttribute('srcdoc'))
        previewFrame.srcdoc = shell;
      return;
    }
    const content = previewFrame.contentDocument?.getElementById('event-content');
    if (!content) return;
    syncPreviewTheme();
    // Mirror the Worker's path normalization before applying the public renderer.
    const html = eventContentForPublication(ev, true).replaceAll('../public/', './public/');
    // WebKit can reset the scroll position while the article is replaced.
    const scroll = previewFrame.contentWindow.scrollY;
    if (!MRD.renderEvent(content, html, portalRoot)) throw new Error('Fiche invalide');
    previewFrame.contentWindow.scrollTo(0, scroll);
    previewFeedback.hidden = true;
  } catch (error) {
    previewShell = null;
    previewError(error);
  }
}

function schedulePreview() {
  clearTimeout(previewTimer);
  if (preview.hidden || !ev) return;
  previewTimer = setTimeout(renderPreview, 100);
}

function refresh() {
  if (!ev) return;
  schedulePreview();
  clearTimeout(draftTimer);
  draftTimer = setTimeout(flushEditorDraft, 500);
}

function flushEditorDraft() {
  if (!draftTimer || !currentUser || !ev) return;
  clearTimeout(draftTimer);
  draftTimer = null;
  try {
    localStorage.setItem(KEY.draft, json(ev));
  } catch {
    toast('Brouillon non enregistré. Vérifie l’espace de stockage.', 'warn');
  }
}
window.addEventListener('pagehide', flushEditorDraft);
