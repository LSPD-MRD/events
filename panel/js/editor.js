const loadList = async () => {
  const response = await fetch('../public/events-data.js', { cache: 'no-cache' });
  if (!response.ok) throw new Error('Liste des événements indisponible.');
  return parse(await response.text());
};
function load(x) {
  const b = blank();
  const sections = (x.sections || []).map((section) => {
    if (!section || !Object.hasOwn(TYPES, section.type))
      throw new Error('Type de section inconnu.');
    const s = { ...newSec(section.type), ...section };
    for (const key of ['title', 'lead', 'body', 'note', 'box']) {
      if (typeof s[key] !== 'string') throw new Error('Contenu de section invalide.');
    }
    if (s.type !== 'html') {
      for (const key of ['title', 'lead', 'body', 'note', 'box']) s[key] = MRD.text(s[key]);
    }
    return s;
  });
  ev = { ...b, ...x, meta: { ...b.meta, ...x.meta }, card: { ...b.card, ...x.card }, sections };
  restoreCardIcon();
  for (const key of ['date', 'divider', 'title', 'badge']) ev.meta[key] = MRD.text(ev.meta[key]);
  if (ev.meta.logo === '../public/Logo MRD V2.png') ev.meta.logo = '../public/mrd.webp';
  slugTouched = !!ev.slug;
  previewFrame.contentWindow?.scrollTo(0, 0);
  renderEditor();
  refresh();
  updateEventSaveAction();
}
// Drafts saved before the emoji field was restored may lack the key altogether.
// An explicit empty string is the author's choice to remove the icon.
function restoreCardIcon() {
  if (!ev.slug || ev.card.icon != null) return;
  const saved = list.find((entry) => entry.href === ev.slug + '/')?.icon;
  if (saved) ev.card.icon = saved;
}
function mutate(origin, f) {
  const index = Number(origin.closest('.sec')?.dataset.i);
  f();
  renderSections();
  refresh();
  const action = origin.dataset.action;
  const next = index + ({ up: -1, down: 1, dup: 1 }[action] || 0);
  const section =
    action === 'add'
      ? $('#secs .sec:last-child')
      : $$('#secs .sec')[Math.min(next, ev.sections.length - 1)];
  const target =
    action === 'add'
      ? section?.querySelector('[data-s=title]')
      : section?.querySelector('[data-action="' + action + '"]:enabled');
  (target || section?.querySelector('summary') || $('.add-grid button'))?.focus();
}

const openMenuTrigger = () =>
  $$('[data-action^=toggle-][aria-expanded=true][aria-controls]').find((el) => el.offsetWidth);
const fullNav = matchMedia('(min-width: 1040px)');
function closeMenus() {
  for (const button of $$(
    '[aria-controls][data-action^=toggle-]:not(.preview-toggle):not([hidden])',
  )) {
    const menu = document.getElementById(button.getAttribute('aria-controls'));
    const inline = menu.id === 'pages-menu' && fullNav.matches;
    menu.hidden = !inline;
    button.setAttribute('aria-expanded', String(inline));
  }
}
function toggleMenu(button) {
  const menu = document.getElementById(button.getAttribute('aria-controls'));
  const open = menu.hidden;
  closeMenus();
  menu.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  return open;
}
fullNav.addEventListener('change', closeMenus);
closeMenus();
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const opened = openMenuTrigger();
    if (opened) {
      closeMenus();
      opened.focus();
    }
  }
});
document.addEventListener('focusin', (e) => {
  const opened = openMenuTrigger();
  if (opened && !opened.parentElement.contains(e.target)) closeMenus();
});
const canViewLogs = (user) =>
  ['owner', 'admin'].includes(user?.role) ||
  ['Commanding Officer', 'Assistant Commanding Officer'].includes(user?.grade);

let navigation = 0;
async function setTab(name) {
  if (!currentUser) return;
  if (
    !Object.hasOwn(PAGE_LABELS, name) ||
    (name === 'access' && !canManageAccessUser(currentUser)) ||
    (name === 'logs' && !canViewLogs(currentUser))
  )
    name = 'edit';
  const generation = ++navigation;
  if (name !== 'access') visitResize?.disconnect();
  const layout = $('.layout');
  const panel = document.getElementById(name);
  for (const button of $$('[data-action=tab]')) {
    if (button.dataset.tab === name) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  for (const p of $$('.panel')) p.hidden = p !== panel;
  $('#active-page-label').textContent = PAGE_LABELS[name];
  layout.dataset.activeTab = name;
  document.title = PAGE_LABELS[name] + ' · Administration MRD';
  MRD.remember(KEY.activeTab, name);
  closeMenus();
  setPreview(false, false);
  window.scrollTo(0, 0);
  $('#workspace').focus({ preventScroll: true });
  panel.setAttribute('aria-busy', 'true');
  try {
    if (name === 'edit') {
      if (!['owner', 'admin', 'editor'].includes(currentUser.role)) {
        panel.innerHTML =
          '<section class="card"><h1>Consultation seule</h1><p>Ton compte ne dispose pas des droits de modification.</p></section>';
        return;
      }
      if (!ev) {
        try {
          load(JSON.parse(MRD.read(KEY.draft)) || {});
        } catch {
          load({});
        }
      }
      setPreview(!compactEditor.matches && previewPreference, false);
      try {
        const entries = await loadList();
        if (generation === navigation) {
          list = entries;
          restoreCardIcon();
          $('[data-p="card.icon"]').value = ev.card.icon ?? '';
          updateEventSaveAction();
        }
      } catch (error) {
        toast(error.message, 'warn');
      }
    } else if (name === 'portal') {
      const [entries] = await Promise.all([
        loadList(),
        canManageAccessUser(currentUser) && loadPortalSettings(),
      ]);
      if (generation !== navigation) return;
      list = entries;
      renderPortal();
    } else if (name === 'publications') await renderPublications();
    else if (name === 'logs') await renderLogs();
    else if (name === 'access') await renderAccess();
    else if (name === 'effectif') await loadWorkspace();
    else if (name === 'profile') renderProfile();
  } catch (error) {
    if (generation === navigation) {
      panel.innerHTML = `<section class="card"><h1>${esc(PAGE_LABELS[name])}</h1><p role="alert">${esc(error.message)}</p><button class="btn" data-action="tab" data-tab="${name}">Réessayer</button></section>`;
    }
  } finally {
    panel.removeAttribute('aria-busy');
  }
}
const isPublishedEvent = () => !!ev?.slug && list.some((entry) => entry.href === ev.slug + '/');

const updateEventSaveAction = () => {
  const button = $('#publish');
  if (!button || button.disabled) return;
  const published = isPublishedEvent();
  button.textContent = published ? 'Enregistrer' : 'Enregistrer & poster';
};
const eventContentForPublication = (event, forPreview = false) => {
  const document = new DOMParser().parseFromString(page(event, forPreview), 'text/html');
  const content = document.querySelector('.page');
  if (!content) throw new Error('Impossible de générer le contenu de la page.');
  // Le Worker publie uniquement .page : ne pas lui envoyer le <head>
  // (link/style), refusé à juste titre par sa validation HTML.
  return content.outerHTML;
};

const publish = async () => {
  for (const [path, message] of [
    ['meta.title', 'Indique le titre de l’événement.'],
    ['meta.date', 'Indique la date de l’événement.'],
    ['slug', 'Indique l’adresse de la page.'],
  ]) {
    if (!get(ev, path)?.trim()) {
      $('[data-p="' + path + '"]').focus();
      return toast(message, 'warn');
    }
  }
  if (
    !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(ev.slug) ||
    ev.slug.length > 60 ||
    ['panel', 'public', 'worker', 'api'].includes(ev.slug)
  ) {
    $('[data-p="slug"]').focus();
    return toast(
      'Choisis une adresse unique de 60 caractères maximum avec des minuscules, chiffres et tirets.',
      'warn',
    );
  }
  const button = $('#publish');
  button.disabled = true;
  button.textContent = 'Publication…';
  try {
    const snapshot = { slug: ev.slug, config: json(ev), card: cardOf(ev) };
    await api.post('/publish', {
      ...snapshot,
      html: eventContentForPublication(ev),
    });
    let draftSaved = true;
    try {
      await api.post('/draft/save', snapshot);
    } catch {
      draftSaved = false;
    }
    const card = snapshot.card;
    const existingIndex = list.findIndex((entry) => entry.href === card.href);
    if (existingIndex < 0) list.unshift(card);
    else list[existingIndex] = card;
    if (draftSaved) toast('Événement publié. Mise à jour en cours.', 'ok');
    else toast('Événement publié, mais le brouillon serveur n’a pas pu être enregistré.', 'warn');
  } finally {
    button.disabled = false;
    updateEventSaveAction();
  }
};

const renderEditorPageMenu = () => {
  const target = $('#editor-pages-list');
  const count = $('#editor-pages-count');
  if (!target) return;
  if (!list.length) {
    target.innerHTML = '<div class="editor-pages-empty">Aucune page trouvée.</div>';
    if (count) count.textContent = '0 page';
    return;
  }
  const currentSlug = String(ev?.slug || '').replace(/^\/+|\/+$/g, '');
  target.innerHTML = list
    .map((entry, i) => {
      const slug = String(entry.href || '').replace(/^\/+|\/+$/g, '');
      const isCurrent = slug && slug === currentSlug;
      const title = MRD.text(entry.title) || slug || 'Événement sans titre';
      const status = STATUS[entry.status] || 'À venir';
      return `<button type="button" class="editor-page-option${isCurrent ? ' is-current' : ''}" aria-current="${isCurrent ? 'page' : 'false'}" data-action="editor-open" data-index="${i}" title="Ouvrir ${esc(title)}">
      <span class="editor-page-copy"><strong>${esc(title)}</strong><small>${esc(slug || 'adresse non définie')}</small></span>
      <span class="editor-page-status status-${esc(entry.status || 'soon')}">${esc(status)}</span>
    </button>`;
    })
    .join('');
  if (count) count.textContent = list.length + (list.length > 1 ? ' pages' : ' page');
};
