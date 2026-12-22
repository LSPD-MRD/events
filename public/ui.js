// Shared by the two classic-script entry points. Keep the saved MRD theme across them.
const MRD = (() => {
  const paths = {
    sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    moon: 'M20.5 14A8.6 8.6 0 0 1 10 3.5 8.6 8.6 0 1 0 20.5 14Z',
    next: 'M9 5l7 7-7 7',
    back: 'M19 12H5m6-6-6 6 6 6',
    open: 'M6 18 18 6M7 6h11v11',
    close: 'M6 6l12 12M18 6 6 18',
    down: 'm6 9 6 6 6-6',
    up: 'm6 15 6-6 6 6',
    plus: 'M5 12h14M12 5v14',
    edit: 'm14 5 5 5M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z',
    copy: 'M9 9h12v12H9zM15 5V3H3v12h2',
    trash: 'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7',
    preview: 'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
    shrink: 'M4 9h5V4m6 0v5h5M9 20v-5H4m16 0h-5v5',
    calendar:
      'M7 3v4m10-4v4M3 10h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
    person: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
    file: 'M5 3h9l5 5v13H5ZM14 3v6h5M9 13h6m-6 4h4',
    check: 'M5 12l5 5L19 7',
  };
  const icon = (name) =>
    `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
  const read = (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const remember = (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* Optional display preference. */
    }
  };
  const setTheme = (theme) => {
    const light = theme === 'light';
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
    const button = document.getElementById('theme-toggle');
    if (button) {
      button.innerHTML = icon(light ? 'moon' : 'sun');
      button.title = light ? 'Activer le thème sombre' : 'Activer le thème clair';
      button.setAttribute('aria-label', button.title);
    }
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.content = light ? '#ffffff' : '#151d29';
  };
  setTheme(read('mrd-theme'));
  document.addEventListener('DOMContentLoaded', () => {
    setTheme(document.documentElement.dataset.theme);
    document.getElementById('theme-toggle')?.addEventListener('click', () => {
      setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
      remember('mrd-theme', document.documentElement.dataset.theme);
      document.dispatchEvent(new Event('mrd-theme'));
    });
  });
  // Strip decorative pictograms in legacy display copy without changing stored publications.
  const text = (value) =>
    String(value ?? '')
      .replace(
        /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|[\u200d\ufe0f\u20e3★✦])+/gu,
        '',
      )
      .trim();
  const defaults = [
    {
      id: 'events',
      name: 'Événements',
      type: 'events',
      description: 'Fiches et cartes des événements',
    },
    {
      id: 'news',
      name: 'News & actualités',
      type: 'publications',
      description: 'Actualités et communiqués',
    },
    {
      id: 'documents',
      name: 'Communication interne',
      type: 'publications',
      description: 'Documents et communications officielles',
    },
  ];
  function settings(value = {}) {
    const incoming = Array.isArray(value?.categories) ? value.categories : defaults;
    const ids = new Set();
    const categories = [];
    for (const c of incoming) {
      if (
        !c ||
        typeof c.id !== 'string' ||
        ids.has(c.id) ||
        !/^(events|news|documents|custom-[a-z0-9-]{1,64})$/.test(c.id) ||
        typeof c.name !== 'string' ||
        !c.name.trim() ||
        c.type !== (c.id === 'events' ? 'events' : 'publications')
      )
        continue;
      ids.add(c.id);
      categories.push({
        id: c.id,
        name: c.name.trim().slice(0, 48),
        type: c.type,
        description: String(c.description || '')
          .trim()
          .slice(0, 100),
      });
    }
    const saved = Array.isArray(value?.order) ? value.order : ['events', 'documents', 'news'];
    return {
      categories,
      order: [...new Set([...saved, ...ids])].filter((id) => ids.has(id)),
      visible: Object.fromEntries(
        [...ids].map((id) => [
          id,
          typeof value?.visible?.[id] === 'boolean' ? value.visible[id] : id !== 'news',
        ]),
      ),
    };
  }
  function cleanEventCopy(content) {
    // Keep historical files intact. Normalize legacy display text only after sanitization.
    content
      .querySelectorAll('.icon,.round-emoji,.prize-medal,.choice-icon,.sc-icon')
      .forEach((el) => {
        if (!text(el.textContent)) el.remove();
      });
    const walker = content.ownerDocument.createTreeWalker(content, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const value = text(node.data);
      if (value !== node.data.trim()) node.data = node.data.replace(node.data.trim(), () => value);
    }
    content.querySelectorAll('div.section-title').forEach((el) => {
      el.setAttribute('role', 'heading');
      el.setAttribute('aria-level', '2');
    });
  }
  // The portal and editor use the same sanitization, legacy markup and asset paths.
  function renderEvent(content, html, portalRoot = document.baseURI) {
    if (!window.DOMPurify || typeof html !== 'string') return false;
    const fragment = window.DOMPurify.sanitize(html, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: ['style', 'form', 'meta', 'link', 'base', 'iframe', 'object', 'embed'],
      FORBID_ATTR: ['srcdoc', 'formaction'],
      RETURN_DOM_FRAGMENT: true,
    });
    if (!fragment.hasChildNodes()) return false;
    cleanEventCopy(fragment);
    for (const img of fragment.querySelectorAll('img.header-logo')) {
      if (/\/(?:Logo(?:%20| )MRD(?:%20| )V2\.png|mrd\.webp)$/i.test(img.getAttribute('src') || ''))
        img.setAttribute('src', './public/mrd.webp');
    }
    if (portalRoot !== document.baseURI) {
      for (const el of fragment.querySelectorAll('[src], [poster]')) {
        for (const attr of ['src', 'poster']) {
          if (!el.hasAttribute(attr)) continue;
          try {
            el.setAttribute(attr, new URL(el.getAttribute(attr), portalRoot).href);
          } catch {
            el.removeAttribute(attr);
          }
        }
      }
    }
    content.replaceChildren(fragment);
    return true;
  }
  const categoryOf = (kind) =>
    ({ 'comm-presse': 'news', 'comm-interne': 'documents', 'compte-rendu': 'documents' })[kind] ||
    kind;
  return { icon, categoryOf, cleanEventCopy, renderEvent, text, read, remember, settings };
})();
