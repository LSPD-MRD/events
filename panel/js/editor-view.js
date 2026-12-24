const field = (path, label, { rows = 0, placeholder = '', hint = '' } = {}) => {
  const id = 'field-' + path.replace(/[^a-zA-Z0-9_-]/g, '-');
  const required = ['meta.title', 'meta.date', 'slug'].includes(path);
  const props = `id="${id}" name="${path}" data-p="${path}" placeholder="${esc(placeholder)}"${required ? ' required' : ''}${hint ? ` aria-describedby="${id}-hint"` : ''}${path === 'slug' ? ' maxlength="60" autocapitalize="off" spellcheck="false"' : ''}`;
  const control = rows ? `<textarea ${props} rows="${rows}"></textarea>` : `<input ${props}>`;
  return `<div class="field"><label for="${id}">${label}</label>${control}${hint ? `<small id="${id}-hint">${hint}</small>` : ''}</div>`;
};

const segment = (action, path, options, current) =>
  `<div class="seg" role="group" aria-label="Statut">${Object.entries(options)
    .map(
      ([value, label]) =>
        `<button type="button" class="${value === current ? 'active' : ''}" aria-pressed="${value === current}" data-action="${action}" data-path="${path}" data-value="${value}">${label}</button>`,
    )
    .join('')}</div>`;

const toggle = (key, label, on) =>
  `<label class="switch"><input type="checkbox" data-s="${key}"${on ? ' checked' : ''}>${label}</label>`;

function sectionHtml(s, i) {
  const input = (key, label, placeholder = '') =>
    `<label>${label}<input data-s="${key}" value="${esc(s[key] || '')}" placeholder="${esc(placeholder)}"></label>`;
  const controls = [
    ['up', 'Monter'],
    ['down', 'Descendre'],
    ['dup', 'Dupliquer'],
    ['del', 'Supprimer'],
  ];
  return `<div class="sec" data-i="${i}">
  <details ${s._c ? '' : 'open'}>
    <summary><span class="sec-title"><b>${esc(s.title) || 'Sans titre'}</b><small>${TYPES[s.type].label}</small></span></summary>
    <div class="sec-body">
      ${input('title', 'Titre')}
      <label>Type de bloc<select data-s="type">${Object.entries(TYPES)
        .map(
          ([k, v]) => `<option value="${k}"${k === s.type ? ' selected' : ''}>${v.label}</option>`,
        )
        .join('')}</select></label>
      ${input('lead', 'Introduction')}
      <label>Contenu<textarea data-s="body" aria-describedby="hint-${i}" rows="5">${esc(s.body || '')}</textarea></label>
      <small id="hint-${i}">${esc(TYPES[s.type].hint)}</small>
      ${input('box', 'Encadré', 'Total = **A + B**')}
      ${input('note', 'Note')}
      ${s.type === 'text' ? toggle('italic', 'Texte en italique', s.italic) : ''}
      ${s.type === 'list' ? toggle('variant', 'Liste d’interdictions', s.variant) : ''}
    </div>
  </details>
  <div class="sec-actions">${controls.map(([action, label]) => `<button class="icon ${action === 'del' ? 'danger' : ''}" data-action="${action}" title="${label}" aria-label="${label} le bloc ${i + 1}" ${(action === 'up' && !i) || (action === 'down' && i === ev.sections.length - 1) ? 'disabled' : ''}>${icon({ del: 'trash', dup: 'copy' }[action] || action)}</button>`).join('')}</div>
 </div>`;
}
const renderSections = () => {
  $('#secs').innerHTML =
    ev.sections.map(sectionHtml).join('') || '<p class="empty">Aucune section pour le moment.</p>';
  sheets.prepare($('#edit'));
};

const renderEditor = () => {
  $('#edit').innerHTML = `
<section class="page-intro">
      <h1>Événements</h1>
      <button class="btn primary" id="publish" data-action="publish">Enregistrer & poster</button>
    </section>
    <div class="editor-tools">
      <div class="editor-pages-dropdown">
        <button class="btn" id="editor-pages-trigger" type="button" data-action="toggle-editor-pages" aria-expanded="false" aria-controls="editor-pages-menu">${icon('folder')}Mes pages ${icon('down')}</button>
        <div class="popover editor-pages-menu" id="editor-pages-menu" hidden>
          <button type="button" data-action="editor-new">${icon('plus')} Nouvelle page</button>
          <div class="editor-pages-menu-head"><strong>Mes événements</strong><small id="editor-pages-count"></small></div>
          <div id="editor-pages-list"></div>
        </div>
      </div>
      <div class="file-dropdown">
        <button class="btn" id="file-trigger" data-action="toggle-file" aria-controls="file-menu" aria-expanded="false">${icon('file')}Fichier ${icon('down')}</button>
        <div id="file-menu" class="popover" hidden>
          <button data-action="import">Importer un fichier JSON</button>
          <button data-action="export">Exporter en JSON</button>
          <button data-action="download-page">Télécharger la page HTML</button>
          <button data-action="copy-entry">Copier l’entrée du portail</button>
          <button data-action="sample">Charger un exemple</button>
        </div>
      </div>
      <button class="btn preview-toggle" type="button" data-action="toggle-preview" aria-controls="preview">${icon('preview')}Aperçu</button>
    </div>
    <section class="card">
      <header class="card-head"><h2>Page</h2><p>Le titre et la date figurent en tête de la fiche.</p></header>
      <div class="card-body">
        ${field('meta.title', 'Titre', { rows: 2, hint: 'Un retour à la ligne crée un saut de ligne dans le titre.' })}
        ${field('meta.date', 'Date et heure', { placeholder: '12 juin 2026 · 21h00' })}
        ${field('slug', 'Adresse', { placeholder: 'mon-evenement' })}
      </div>
    </section>
    <details class="card">
      <summary>Personnalisation avancée</summary>
      <div class="card-body">
        <div class="grid2">${field('meta.badge', 'Badge')}${field('meta.divider', 'Séparateur')}</div>
        ${field('meta.pageTitle', "Titre de l'onglet", { hint: 'Vide : « Event - » suivi du titre.' })}
        ${field('meta.logo', 'Chemin du logo')}
        <div class="grid2">${field('meta.fl', 'Pied de page gauche')}${field('meta.fr', 'Pied de page droit')}</div>
      </div>
    </details>
    <section class="card">
      <header class="card-head"><h2>Carte du portail</h2><p>Ce qui s'affiche sur la page d'accueil.</p></header>
      <div class="card-body">
        <div class="field"><span class="label">Statut</span>${segment('seg', 'card.status', STATUS, ev.card.status)}</div>
        <div class="card-identity">
          ${field('card.icon', 'Emoji', { placeholder: 'Facultatif' })}
          ${field('card.title', 'Titre de la carte', { placeholder: 'Par défaut, titre de la page' })}
        </div>
        ${field('card.desc', 'Description', { rows: 2 })}
        ${field('card.date', 'Date affichée', { placeholder: 'Vendredi 12/06/26' })}
      </div>
    </section>
    <section class="card">
      <header class="card-head"><h2>Sections</h2><p>Les blocs de contenu, dans l'ordre d'affichage.</p></header>
      <div class="card-body">
        <div id="secs"></div>
        <div>
          <span class="label">Ajouter un bloc</span>
          <div class="add-grid">${Object.entries(TYPES)
            .map(
              ([k, v]) =>
                `<button class="chip" data-action="add" data-type="${k}">+ ${v.label}</button>`,
            )
            .join('')}</div>
        </div>
      </div>
    </section>`;
  $$('[data-p]').forEach((x) => {
    x.value = get(ev, x.dataset.p) ?? '';
  });
  updateMenus();
  renderSections();
  syncPreviewButton();
};
