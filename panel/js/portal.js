function renderPortal(origin, index) {
  const draftName = $('#p-category-name')?.value || '',
    draftDescription = $('#p-category-description')?.value || '';
  const categoryControls = canManageAccessUser(currentUser)
    ? `
    <section class="card portal-category-card" id="portal-categories">
      <header class="card-head"><h2>Catégories du portail public</h2><p>Les flèches permettent de modifier l’ordre des rubriques.</p></header>
      <div class="card-body portal-category-list" id="portal-category-list">${portalSettings.order
        .map((key, i) => {
          const category = portalSettings.categories.find((c) => c.id === key);
          if (!category) return '';
          return `
        <div class="portal-category-row" data-category-row="${esc(key)}" draggable="true" data-category-grip="${esc(key)}">
          <div class="order-tools">
          ${[-1, 1].map((delta) => `<button class="icon" data-action="p-reorder" data-delta="${delta}" data-category-key="${esc(key)}" aria-label="${delta < 0 ? 'Monter' : 'Descendre'} ${esc(category.name)}" ${i + delta < 0 || i + delta >= portalSettings.order.length ? 'disabled' : ''}>${icon(delta < 0 ? 'up' : 'down')}</button>`).join('')}
          </div>
          <div class="meta"><b>${esc(category.name)}</b><small>${esc(category.description || (category.type === 'events' ? 'Fiches d’événements' : 'Publications classiques'))}</small></div>
          <span class="portal-visibility ${portalSettings.visible[key] ? 'is-visible' : 'is-hidden'}">${portalSettings.visible[key] ? 'Affichée' : 'Masquée'}</span>
          <div class="row-tools">
            <button type="button" class="btn sm ${portalSettings.visible[key] ? '' : 'primary'}" data-action="p-category-toggle" data-category-key="${esc(key)}">${portalSettings.visible[key] ? 'Masquer' : 'Afficher'}</button>
            ${key === 'events' ? '' : `<button type="button" class="icon danger" data-action="p-category-delete" data-category-key="${esc(key)}" aria-label="Supprimer ${esc(category.name)}">${icon('trash')}</button>`}
          </div>
        </div>`;
        })
        .join('')}</div>
      <div class="portal-category-add">
        <div class="portal-category-add-fields">
          <label>Nouvelle catégorie<input id="p-category-name" maxlength="48" placeholder="Ex. Communiqués, Partenariats…" autocomplete="off"></label>
          <label>Description courte (facultative)<input id="p-category-description" maxlength="100" placeholder="Ex. Informations et annonces de la division" autocomplete="off"></label>
        </div>
        <button type="button" class="btn" data-action="p-category-add">${icon('plus')} Ajouter</button>
      </div>
      <div class="card-body portal-category-footer"><small>Les catégories personnalisées accueillent les publications classiques (PDF et images).</small><button type="button" class="btn primary" data-action="p-categories-save">Enregistrer les catégories</button></div>
    </section>`
    : '';
  $('#portal').innerHTML = `
    <section class="page-intro"><h1>Portail public</h1></section>
    ${categoryControls}
    <section class="card" id="portal-events">
      <header class="card-head"><h2>Événements</h2><p>Statut et ordre des cartes d’événements sur le portail.</p></header>
      <div class="card-body">${
        list
          .map(
            (x, i) => `
        <div class="row-item" data-i="${i}">
          <div class="meta"><b>${esc(x.title)}</b><small>${esc(x.href || 'sans lien')}</small></div>
          <div class="seg" role="group" aria-label="Statut de ${esc(x.title)}">${Object.entries(
            STATUS,
          )
            .map(
              ([v, l]) =>
                `<button class="${v === x.status ? 'active' : ''}" aria-pressed="${v === x.status}" data-action="p-status" data-value="${v}">${l}</button>`,
            )
            .join('')}</div>
          <div class="row-tools">
            ${[
              ['up', 'Monter'],
              ['down', 'Descendre'],
              ['edit', 'Modifier'],
              ['del', 'Retirer'],
            ]
              .map(
                ([action, label]) =>
                  `<button class="icon ${action === 'del' ? 'danger' : ''}" data-action="p-${action}" title="${label}" aria-label="${label} ${esc(x.title)}" ${(action === 'up' && !i) || (action === 'down' && i === list.length - 1) ? 'disabled' : ''}>${icon(action === 'del' ? 'trash' : action)}</button>`,
              )
              .join('')}
          </div>
        </div>`,
          )
          .join('') || '<p class="empty">Aucun événement.</p>'
      }</div>
    </section>
    <div class="actions" id="portal-actions">
      <button class="btn primary" data-action="p-save">Enregistrer les événements</button>
      <button class="btn" data-action="p-download">Télécharger events-data.js</button>
    </div>`;
  panelSections($('#portal'), [
    ['portal-categories', 'Catégories'],
    ['portal-events', 'Événements', 'portal-actions'],
  ]);
  sheets.prepare($('#portal'));
  const categoryList = $('#portal-category-list');
  if (Number.isInteger(index)) {
    const row = $('.row-item[data-i="' + index + '"]');
    (
      row?.querySelector('[data-action="' + origin.dataset.action + '"]:enabled') ||
      row?.querySelector('.row-tools button:enabled')
    )?.focus({ preventScroll: true });
  }
  if (categoryList) {
    if (origin) {
      $('#p-category-name').value = draftName;
      $('#p-category-description').value = draftDescription;
      const row = $$('[data-category-row]').find(
        (n) => n.dataset.categoryRow === origin.dataset.categoryKey,
      );
      const target = $$('button:enabled', row || categoryList).find(
        (b) =>
          b.dataset.action === origin.dataset.action && b.dataset.delta === origin.dataset.delta,
      );
      (target || row?.querySelector('button:enabled'))?.focus({ preventScroll: true });
    }
    let dragged = null;
    categoryList.querySelectorAll('[data-category-grip]').forEach((grip) => {
      grip.addEventListener('dragstart', (event) => {
        dragged = grip.dataset.categoryGrip;
        event.dataTransfer?.setData('text/plain', dragged);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
        grip.closest('.portal-category-row')?.classList.add('is-dragging');
      });
      grip.addEventListener('dragend', () => {
        categoryList
          .querySelectorAll('.portal-category-row')
          .forEach((row) => row.classList.remove('is-dragging', 'is-drop-target'));
        dragged = null;
      });
    });
    categoryList.querySelectorAll('[data-category-row]').forEach((row) => {
      row.addEventListener('dragover', (event) => {
        if (!dragged || dragged === row.dataset.categoryRow) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        categoryList
          .querySelectorAll('.portal-category-row')
          .forEach((item) => item.classList.toggle('is-drop-target', item === row));
      });
      row.addEventListener('drop', (event) => {
        event.preventDefault();
        const from = dragged,
          to = row.dataset.categoryRow;
        if (!from || !to || from === to) return;
        const fromIndex = portalSettings.order.indexOf(from),
          toIndex = portalSettings.order.indexOf(to);
        if (fromIndex < 0 || toIndex < 0) return;
        const insertionIndex = toIndex;
        portalSettings.order.splice(fromIndex, 1);
        portalSettings.order.splice(insertionIndex, 0, from);
        renderPortal(row);
      });
    });
  }
}
