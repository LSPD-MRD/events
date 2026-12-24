(() => {
  const { icon, text, settings, remember, read } = MRD;
  const $ = (selector) => document.querySelector(selector);
  const groups = { live: 'En cours', soon: 'À venir', archived: 'Archives' };
  const root = $('#events-root'),
    detail = $('#event-detail'),
    content = $('#event-content'),
    tabs = $('.portal-tabs'),
    back = $('#back-events');
  const events = typeof EVENTS !== 'undefined' && Array.isArray(EVENTS) ? EVENTS : [];
  let filter = read('mrd-event-filter');
  if (!Object.hasOwn(groups, filter)) filter = 'all';
  const esc = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const formatter = new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const formatPublicationDate = (value) => {
    if (!value) return '';
    const raw = String(value).trim();
    let match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|T|\s)/);
    let date = match
      ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
      : null;
    if (!date) {
      match = raw.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/);
      if (match) {
        let year = Number(match[3]);
        if (year < 100) year += 2000;
        date = new Date(Date.UTC(year, Number(match[2]) - 1, Number(match[1])));
      }
    }
    if (!date || Number.isNaN(date.getTime())) return raw;
    return formatter.format(date);
  };

  const slug = (ev) => String(ev.href || ev.title || '').replace(/^\/+|\/+$/g, '');
  const portal = settings(window.MRD_PORTAL_SETTINGS);
  const visible = portal.order.filter((id) => portal.visible[id]);
  const categories = visible.map((id) => portal.categories.find((c) => c.id === id));
  const pubs = Array.isArray(window.MRD_PUBLICATIONS) ? window.MRD_PUBLICATIONS : [];
  const titles = {
    news: 'Media Relations',
    'compte-rendu': 'Interagency',
    'comm-interne': 'Interagency',
    'comm-presse': 'Public Information · PIO',
  };

  const panels = new Map();
  function renderEvents() {
    document
      .querySelectorAll('[data-filter]')
      .forEach((button) =>
        button.setAttribute('aria-pressed', String(filter === button.dataset.filter)),
      );
    const html = [];
    let count = 0;
    for (const [status, label] of Object.entries(groups)) {
      if (filter !== 'all' && filter !== status) continue;
      const items = events.filter((e) => e.status === status);
      if (!items.length) continue;
      count += items.length;
      const cards = items
        .map(
          (e) => `<a class="event-card" href="#event/${encodeURIComponent(slug(e))}">
        <span class="event-heading">
          ${e.icon?.trim() ? `<span class="event-card-icon" aria-hidden="true">${esc(e.icon.trim())}</span>` : ''}
          <strong>${esc(e.title || 'Événement MRD')}</strong>
          ${icon('next')}
        </span>
        <span class="event-desc">${esc(e.desc || 'Informations à venir.')}</span>
        ${e.date ? `<span class="event-date">${icon('calendar')}${esc(e.date)}</span>` : ''}
      </a>`,
        )
        .join('');
      html.push(
        `<section class="event-group status-${status}"><h3 class="group-label">${label} <small>${items.length}</small></h3><div class="event-grid">${cards}</div></section>`,
      );
    }
    root.innerHTML =
      html.join('') || '<p class="empty-state">Aucun événement dans cette catégorie.</p>';
    $('#results').textContent = count + ' événement' + (count === 1 ? '' : 's');
  }
  $('#filters').addEventListener('click', (e) => {
    const button = e.target.closest('[data-filter]');
    if (!button) return;
    filter = button.dataset.filter;
    remember('mrd-event-filter', filter);
    renderEvents();
  });
  const docTitle = document.title;
  let previousCard = null;
  // The initial catalogue does not need article HTML or the sanitizer.
  // Load both only when opening a fiche; never render unsanitized content.
  let eventAssets;
  const loadScript = (url) =>
    new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error('Ressource indisponible'));
      };
      document.head.append(script);
    });
  const loadEventAssets = () =>
    (eventAssets ||= Promise.all([
      window.EVENT_CONTENT ? Promise.resolve() : loadScript('./public/events-content.js'),
      window.DOMPurify ? Promise.resolve() : loadScript('./public/vendor/purify.min.js?v=3.4.17'),
    ]).catch((error) => {
      eventAssets = null;
      throw error;
    }));
  let eventRequest = 0;
  async function showEvent(ev) {
    const request = ++eventRequest;
    document.title = text(ev.title) + ' · MRD';
    document.body.classList.add('event-view');
    root.hidden = true;
    $('#space-events .section-head').hidden = true;
    detail.hidden = false;
    content.setAttribute('aria-busy', 'true');
    content.innerHTML = '<p class="empty-state" role="status">Chargement de la fiche…</p>';
    scrollTo(0, 0);
    back.focus({ preventScroll: true });
    try {
      await loadEventAssets();
    } catch {
      if (request !== eventRequest) return;
      content.removeAttribute('aria-busy');
      content.innerHTML =
        '<div class="empty-state"><p>Impossible de charger cette fiche.</p><button class="retry-event" type="button">Réessayer</button></div>';
      content.querySelector('button').onclick = () => showEvent(ev);
      return;
    }
    if (request !== eventRequest) return;
    content.removeAttribute('aria-busy');
    const data = window.EVENT_CONTENT || {};
    const key = slug(ev);
    const html =
      data[key] ||
      data[Object.keys(data).find((k) => k.toLowerCase() === key.toLowerCase())] ||
      ev.content;
    if (!MRD.renderEvent(content, html)) {
      content.innerHTML = `<article class="page"><div class="header"><h1>${esc(text(ev.title))}</h1><p>${esc(text(ev.desc) || 'Informations à venir.')}</p></div></article>`;
    }
  }
  function thumbnail(file) {
    const match = /^public\/uploads\/([a-z0-9._-]+\.(?:png|jpe?g|webp|gif))$/i.exec(file);
    if (!match) return '';
    return './public/thumbnails/' + encodeURIComponent(match[1]);
  }
  function card(p, category) {
    const title = esc(String(p.title ?? '').trim() || 'Publication MRD'),
      file = esc(encodeURI(p.file)),
      thumb = thumbnail(p.file);
    return `<article class="publication-card">
      <button type="button" class="publication-thumb" data-preview="${esc(p.id)}" aria-haspopup="dialog" aria-label="Aperçu de ${title}">
        ${p.mime === 'application/pdf' ? `<span aria-hidden="true">${icon('file')} PDF</span>` : `<img src="${thumb ? esc(thumb + '-480.webp') : file}" ${thumb ? `srcset="${esc(thumb + '-480.webp')} 480w, ${esc(thumb + '-960.webp')} 960w" sizes="(max-width: 700px) calc(100vw - 32px), (max-width: 980px) 46vw, 390px" data-original="${file}"` : ''} alt="" width="480" height="270" loading="lazy" decoding="async">`}
        <span class="preview-hint" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/></svg></span>
      </button>
      <div class="publication-copy">
        <div class="publication-meta"><span class="publication-label">${esc(titles[p.kind] || text(category.name))}</span>${p.date ? `<span>${esc(formatPublicationDate(p.date))}</span>` : ''}</div>
        <h3>${title}</h3>
        ${p.summary ? `<p>${esc(p.summary)}</p>` : ''}
        <a href="${file}" target="_blank" rel="noopener">Ouvrir le document <span class="sr-only">${title} (nouvel onglet)</span>${icon('open')}</a>
      </div>
    </article>`;
  }
  // A local preview or a historical deployment may lack the generated thumbnails.
  $('#catalogue').addEventListener(
    'error',
    (event) => {
      const image = event.target;
      if (!image.matches?.('img[data-original]')) return;
      const original = image.dataset.original;
      delete image.dataset.original;
      image.removeAttribute('srcset');
      image.removeAttribute('sizes');
      image.src = original;
    },
    true,
  );
  const dialog = $('#publication-preview-modal'),
    media = $('#publication-modal-content');
  dialog.querySelector('button').innerHTML = icon('close');
  dialog.addEventListener('close', () => media.replaceChildren());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('button')) dialog.close();
  });
  $('#catalogue').addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-preview]');
    if (!trigger) return;
    const pub = pubs.find((item) => String(item.id) === trigger.dataset.preview);
    if (!pub) return;
    const title = String(pub.title ?? '').trim() || 'Publication MRD';
    dialog.querySelector('h2').textContent = title;
    dialog.querySelector('a').href = pub.file;
    const pdf = pub.mime === 'application/pdf';
    const node = document.createElement(pdf ? 'iframe' : 'img');
    node[pdf ? 'title' : 'alt'] = title;
    node.src = pub.file;
    media.replaceChildren(node);
    dialog.showModal();
  });
  const categoryNav = $('#category-nav');
  const categoryTrigger = $('#category-trigger');
  const categoryName = $('#category-name');
  const choices = MRD.createMenuSheet('categories');
  choices.title.textContent = 'Rubriques';
  categoryTrigger.insertAdjacentHTML('beforeend', icon('folder'));
  categoryTrigger.addEventListener('click', () => {
    categoryTrigger.setAttribute('aria-expanded', 'true');
    choices.dialog.showModal();
  });
  choices.dialog.addEventListener('close', () =>
    categoryTrigger.setAttribute('aria-expanded', 'false'),
  );
  for (const category of categories) {
    const { id } = category;
    const button = document.createElement('button');
    button.dataset.space = id;
    button.id = 'tab-' + id;
    button.setAttribute('role', 'tab');
    const label = document.createElement('span');
    label.textContent = text(category.name);
    button.append(label);
    const option = document.createElement('button');
    option.dataset.category = id;
    option.textContent = label.textContent;
    option.insertAdjacentHTML('beforeend', icon('check'));
    option.addEventListener('click', () => {
      activate(id);
      choices.dialog.close();
      categoryTrigger.focus({ preventScroll: true });
    });
    choices.body.append(option);
    tabs.append(button);
    const space = id === 'events' ? $('#space-events') : document.createElement('section');
    space.id = 'space-' + id;
    space.setAttribute('role', 'tabpanel');
    space.setAttribute('aria-labelledby', button.id);
    button.setAttribute('aria-controls', space.id);
    space.tabIndex = 0;
    space.hidden = true;
    if (id !== 'events') {
      space.innerHTML =
        '<div class="section-head"><div><h2></h2></div></div><div class="publication-grid"></div>';
      $('#catalogue').append(space);
    }
    space.querySelector('h2').textContent = button.textContent;
    panels.set(id, space);
    button.addEventListener('click', () => activate(id));
  }
  if (!visible.length) {
    categoryNav.hidden = true;
    categoryNav.insertAdjacentHTML(
      'afterend',
      '<p class="empty-state">Aucune rubrique disponible pour le moment.</p>',
    );
    return;
  }
  // A single visible category already has its own heading.
  if (visible.length === 1) {
    categoryNav.hidden = true;
    const space = panels.get(visible[0]);
    space.removeAttribute('role');
    space.removeAttribute('aria-labelledby');
    space.removeAttribute('tabindex');
  }
  // Measure the real label widths, including custom categories and font zoom.
  // Keep the tab strip measurable even when the compact control is shown.
  const compact = matchMedia('(max-width: 700px)');
  function fitCategories() {
    if (!categoryNav.clientWidth) return;
    const collapsed = compact.matches || tabs.offsetWidth > categoryNav.clientWidth;
    if (collapsed === categoryNav.classList.contains('compact')) return;
    const focused = categoryNav.contains(document.activeElement) || choices.dialog.open;
    if (choices.dialog.open) choices.dialog.close();
    categoryNav.classList.toggle('compact', collapsed);
    for (const [id, space] of panels) {
      if (collapsed) {
        space.removeAttribute('role');
        space.removeAttribute('aria-labelledby');
        space.removeAttribute('tabindex');
      } else {
        space.setAttribute('role', 'tabpanel');
        space.setAttribute('aria-labelledby', 'tab-' + id);
        space.tabIndex = 0;
      }
    }
    if (focused)
      (collapsed ? categoryTrigger : tabs.querySelector('[aria-selected=true]'))?.focus();
  }
  function activate(id, save = true) {
    for (const option of choices.body.children) {
      if (option.dataset.category === id) {
        option.setAttribute('aria-current', 'page');
        categoryName.textContent = option.textContent;
      } else option.removeAttribute('aria-current');
    }
    for (const button of tabs.children) {
      const active = button.dataset.space === id;
      button.tabIndex = active ? 0 : -1;
      button.setAttribute('aria-selected', String(active));
      panels.get(button.dataset.space).hidden = !active;
    }
    const grid = panels.get(id).querySelector('.publication-grid');
    if (grid && !grid.childElementCount) {
      const category = categories.find((c) => c.id === id);
      grid.innerHTML =
        pubs
          .filter((p) => MRD.categoryOf(p.kind) === id)
          .map((p) => card(p, category))
          .join('') || '<p class="empty-state">Aucune publication pour le moment.</p>';
    }
    if (save) remember('mrd-portal-space', id);
  }
  tabs.addEventListener('keydown', (e) => {
    const i = visible.indexOf(e.target.dataset.space),
      n = visible.length;
    const j = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (j == null) return;
    e.preventDefault();
    tabs.children[j].click();
    tabs.children[j].focus();
  });
  const saved = read('mrd-portal-space');
  activate(visible.includes(saved) ? saved : visible[0], false);
  fitCategories();
  const resizeCategories = new ResizeObserver(() => requestAnimationFrame(fitCategories));
  resizeCategories.observe(tabs);
  resizeCategories.observe(categoryNav);
  compact.addEventListener('change', fitCategories);
  if (panels.has('events')) renderEvents();
  back.insertAdjacentHTML('afterbegin', icon('back'));
  root.addEventListener('click', (e) => {
    const a = e.target.closest('.event-card');
    if (!a || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || e.button !== 0) return;
    e.preventDefault();
    previousCard = a;
    history.pushState({ mrdEventView: true }, '', a.hash);
    route();
  });
  function route() {
    if (location.hash.startsWith('#event/') && panels.has('events')) {
      let key;
      try {
        key = decodeURIComponent(location.hash.slice(7));
      } catch {
        key = '';
      }
      const ev = events.find((e) => slug(e) === key);
      if (ev) {
        activate('events', false);
        showEvent(ev);
        return;
      }
    }
    if (!detail.hidden) {
      eventRequest++;
      content.removeAttribute('aria-busy');
      detail.hidden = true;
      root.hidden = false;
      content.replaceChildren();
      $('#space-events .section-head').hidden = false;
      document.body.classList.remove('event-view');
      document.title = docTitle;
      if (previousCard?.isConnected) previousCard.focus({ preventScroll: true });
      else $('#catalogue').focus();
    }
  }
  back.addEventListener('click', () => {
    if (history.state?.mrdEventView) history.back();
    else {
      history.replaceState(null, '', '#home');
      route();
      scrollTo(0, 0);
    }
  });
  addEventListener('hashchange', route);
  route();
})();
