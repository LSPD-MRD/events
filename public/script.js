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
  const cleanHtml = (value) =>
    window.DOMPurify && typeof value === 'string'
      ? window.DOMPurify.sanitize(value, {
          USE_PROFILES: { html: true },
          FORBID_TAGS: ['style', 'form', 'meta', 'link', 'base', 'iframe', 'object', 'embed'],
          FORBID_ATTR: ['srcdoc', 'formaction'],
        })
      : '';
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
        <span class="event-copy">
          ${e.date ? `<span class="event-date">${esc(text(e.date))}</span>` : ''}
          <strong>${esc(text(e.title) || 'Événement MRD')}</strong>
          <span class="event-desc">${esc(text(e.desc) || 'Informations à venir.')}</span>
        </span><span class="round-btn">${icon('next')}</span>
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
  function showEvent(ev) {
    const data = window.EVENT_CONTENT || {};
    const key = slug(ev);
    const html =
      data[key] ||
      data[Object.keys(data).find((k) => k.toLowerCase() === key.toLowerCase())] ||
      ev.content;
    content.innerHTML =
      cleanHtml(
        typeof html === 'string'
          ? html.replaceAll('./public/Logo MRD V2.png', './public/mrd.webp')
          : html,
      ) ||
      `<article class="page"><div class="header"><h1>${esc(text(ev.title))}</h1><p>${esc(text(ev.desc) || 'Informations à venir.')}</p></div></article>`;
    MRD.cleanEventCopy(content);
    content.querySelectorAll('img.header-logo').forEach((img) => {
      if (/\/(?:Logo(?:%20| )MRD(?:%20| )V2\.png|mrd\.webp)$/i.test(img.getAttribute('src') || ''))
        img.src = './public/mrd.webp';
    });
    document.title = text(ev.title) + ' · MRD';
    document.body.classList.add('event-view');
    root.hidden = true;
    $('#space-events .section-head').hidden = true;
    detail.hidden = false;
    scrollTo(0, 0);
    back.focus({ preventScroll: true });
  }
  function card(p, category) {
    const title = esc(text(p.title) || 'Publication MRD'),
      file = esc(encodeURI(p.file));
    return `<article class="publication-card">
      <button type="button" class="publication-thumb" data-preview="${esc(p.id)}" aria-haspopup="dialog" aria-label="Aperçu de ${title}">
        ${p.mime === 'application/pdf' ? `<span aria-hidden="true">${icon('file')} PDF</span>` : `<img src="${file}" alt="" loading="lazy" decoding="async">`}
      </button>
      <div class="publication-copy">
        <div class="publication-meta"><span class="publication-label">${esc(titles[p.kind] || text(category.name))}</span>${p.date ? `<span>${esc(formatPublicationDate(p.date))}</span>` : ''}</div>
        <h3>${title}</h3>
        ${p.summary ? `<p>${esc(text(p.summary))}</p>` : ''}
        <a href="${file}" target="_blank" rel="noopener">Ouvrir le document <span class="sr-only">${title} (nouvel onglet)</span>${icon('open')}</a>
      </div>
    </article>`;
  }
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
    const title = text(pub.title) || 'Publication MRD';
    dialog.querySelector('h2').textContent = title;
    dialog.querySelector('a').href = pub.file;
    const pdf = pub.mime === 'application/pdf';
    const node = document.createElement(pdf ? 'iframe' : 'img');
    node[pdf ? 'title' : 'alt'] = title;
    node.src = pub.file;
    media.replaceChildren(node);
    dialog.showModal();
  });
  for (const category of categories) {
    const { id } = category;
    const button = document.createElement('button');
    button.dataset.space = id;
    button.id = 'tab-' + id;
    button.setAttribute('role', 'tab');
    button.textContent = text(category.name);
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
      tabs.parentElement.append(space);
    }
    space.querySelector('h2').textContent = button.textContent;
    panels.set(id, space);
    button.addEventListener('click', () => activate(id));
  }
  if (!visible.length) {
    tabs.hidden = true;
    tabs.insertAdjacentHTML(
      'afterend',
      '<p class="empty-state">Aucune rubrique disponible pour le moment.</p>',
    );
    return;
  }
  function activate(id, save = true) {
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
