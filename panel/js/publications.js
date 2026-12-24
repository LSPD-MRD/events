let publicationPreviewUrl = '';
function releasePublicationPreview() {
  if (publicationPreviewUrl) URL.revokeObjectURL(publicationPreviewUrl);
  publicationPreviewUrl = '';
}
async function renderPublications() {
  try {
    await loadPortalSettings();
  } catch (error) {
    console.warn('Paramètres des catégories indisponibles', error);
  }
  releasePublicationPreview();
  $('#publications').innerHTML =
    `<section class="page-intro"><h1>Publications</h1></section><section class="card" id="pub-create"><header class="card-head"><h2>Nouvelle publication</h2><p>Actualités, comptes rendus et communiqués officiels.</p></header><form novalidate class="card-body" id="publication-form"><div class="field"><label for="pub-kind">Catégorie</label><div class="select-wrap"><select id="pub-kind" required aria-describedby="pub-destination">${portalSettings.categories
      .filter((c) => c.id !== 'events')
      .map((c) => {
        if (c.id === 'news')
          return '<option value="news">Media Relations</option><option value="comm-presse">Communiqué de presse</option>';
        if (c.id === 'documents') return '<option value="comm-interne">Interagency</option>';
        return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>';
      })
      .join(
        '',
      )}</select></div><small id="pub-destination" aria-live="polite"></small></div><div class="field"><label for="pub-title">Titre</label><input id="pub-title" required maxlength="120" placeholder="Titre de la publication"></div><div class="field"><label for="pub-summary">Description (facultative)</label><textarea id="pub-summary" rows="3" maxlength="500"></textarea></div><div class="field"><label for="pub-date">Date</label><input id="pub-date" type="date" autocomplete="off" aria-label="Date de publication"></div><div class="field"><span class="label">Fichier</span><button type="button" class="file-dropzone" id="publication-dropzone" aria-controls="pub-file"><span class="file-dropzone-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 15.5v3A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-3"/></svg></span><strong>Choisir un fichier</strong><span>ou dépose-le ici</span><small class="file-dropzone-status" id="pub-file-status">PDF, PNG, JPG ou WEBP · 10 Mo maximum</small></button><input id="pub-file" hidden aria-label="Fichier" type="file" accept="application/pdf,image/png,image/jpeg,image/webp" required></div><div id="pub-preview" class="publication-preview" hidden></div><div class="publication-file-actions"><button type="button" class="btn sm publication-file-clear" id="pub-file-clear" hidden>Retirer le fichier</button></div><button class="btn primary" id="pub-submit" type="submit">Publier sur le portail</button></form></section><section class="card" id="pub-online"><header class="card-head"><h2>Publications en ligne</h2></header><div class="card-body" id="pub-list">Chargement…</div></section>`;
  panelSections($('#publications'), [
    ['pub-create', 'Créer'],
    ['pub-online', 'En ligne'],
  ]);
  const kind = $('#pub-kind');
  const updateDestination = () => {
    const id = MRD.categoryOf(kind.value);
    const category = portalSettings.categories.find((item) => item.id === id);
    $('#pub-destination').textContent = category
      ? 'Rubrique « ' +
        category.name +
        ' »' +
        (portalSettings.visible[id] ? '' : ' · Masquée sur le portail')
      : 'Aucune rubrique disponible. Ajoute une catégorie dans Portail.';
    $('#pub-submit').disabled = !category;
  };
  kind.addEventListener('change', updateDestination);
  updateDestination();
  const fileInput = $('#pub-file'),
    preview = $('#pub-preview'),
    dropzone = $('#publication-dropzone'),
    fileStatus = $('#pub-file-status'),
    clearFileButton = $('#pub-file-clear');
  const clearPublicationFile = () => {
    releasePublicationPreview();
    fileInput.value = '';
    preview.replaceChildren();
    preview.hidden = true;
    fileStatus.textContent = 'PDF, PNG, JPG ou WEBP · 10 Mo maximum';
    dropzone.classList.remove('has-file', 'is-dragging');
    clearFileButton.hidden = true;
  };
  clearFileButton.addEventListener('click', clearPublicationFile);
  const acceptPublicationFile = (file) => {
    if (!file) return;
    if (
      !/^(application\/pdf|image\/(png|jpeg|webp))$/.test(file.type) ||
      file.size > 10 * 1024 * 1024
    ) {
      clearPublicationFile();
      fileStatus.textContent = 'Format invalide ou fichier supérieur à 10 Mo.';
      toast('Choisis un PDF, PNG, JPG ou WEBP de 10 Mo maximum.', 'err');
      return;
    }
    releasePublicationPreview();
    const transfer = new DataTransfer();
    transfer.items.add(file);
    fileInput.files = transfer.files;
    fileStatus.textContent =
      file.name +
      ' · ' +
      (file.size / (1024 * 1024) < 1
        ? Math.max(1, Math.round(file.size / 1024)) + ' Ko'
        : (file.size / (1024 * 1024)).toFixed(1) + ' Mo');
    dropzone.classList.add('has-file');
    publicationPreviewUrl = URL.createObjectURL(file);
    clearFileButton.hidden = false;
    clearFieldError(fileInput);
    preview.hidden = false;
    preview.innerHTML =
      file.type === 'application/pdf'
        ? '<iframe title="Aperçu PDF" src="' + publicationPreviewUrl + '"></iframe>'
        : '<img alt="Aperçu" src="' + publicationPreviewUrl + '">';
  };
  fileInput.onchange = () => acceptPublicationFile(fileInput.files[0]);
  dropzone.addEventListener('click', () => fileInput.click());
  ['dragenter', 'dragover'].forEach((type) =>
    dropzone.addEventListener(type, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.add('is-dragging');
    }),
  );
  ['dragleave', 'dragend'].forEach((type) =>
    dropzone.addEventListener(type, (e) => {
      e.preventDefault();
      dropzone.classList.remove('is-dragging');
    }),
  );
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.remove('is-dragging');
    acceptPublicationFile(e.dataTransfer?.files?.[0]);
  });
  sheets.prepare($('#publications'));
  await loadPublicationsList();
}
async function loadPublicationsList() {
  try {
    const r = await fetch('../public/publications-data.js', { cache: 'no-cache' });
    if (!r.ok) throw new Error('Publications indisponibles');
    const t = await r.text();
    const a = t.indexOf('['),
      z = t.lastIndexOf(']');
    const data = a >= 0 && z > a ? JSON.parse(t.slice(a, z + 1)) : [];
    const formatDate = (value) => {
      const d = mrdDateUTC(value);
      return d ? mrdDateFmt.format(d) : value;
    };
    $('#pub-list').innerHTML =
      data
        .map(
          (p) =>
            '<div class="row-item"><div class="meta"><b>' +
            esc(p.title) +
            '</b><small>' +
            esc(
              portalSettings.categories.find((c) => c.id === p.kind)?.name ||
                {
                  news: 'Media Relations',
                  'comm-presse': 'Public Information (PIO)',
                  'comm-interne': 'Interagency',
                  'compte-rendu': 'Interagency',
                }[p.kind] ||
                p.kind,
            ) +
            ' · ' +
            esc(formatDate(p.date) || 'Sans date') +
            '</small></div><a class="btn sm" target="_blank" rel="noopener" href="../' +
            esc(encodeURI(p.file)) +
            '">Ouvrir</a><a class="btn sm" download href="../' +
            esc(encodeURI(p.file)) +
            '">Télécharger</a><button type="button" class="btn sm danger publication-delete" data-publication-delete="' +
            esc(p.id) +
            '">Supprimer</button></div>',
        )
        .join('') || '<p class="empty">Aucune publication en ligne.</p>';
  } catch {
    $('#pub-list').textContent = 'Impossible de charger les publications.';
  }
}
document.addEventListener('click', async (e) => {
  const button = e.target.closest('[data-publication-delete]');
  if (!button) return;
  const id = button.dataset.publicationDelete;
  if (!id) return;
  const accepted = await confirmDialog(
    'Cette action retirera définitivement la publication du portail et supprimera son fichier associé du dépôt. Cette opération est irréversible.',
    {
      title: 'Supprimer cette publication ?',
      confirmText: 'Supprimer la publication',
      danger: true,
    },
  );
  if (!accepted) return;
  button.disabled = true;
  button.textContent = 'Suppression…';
  try {
    await api.post('/publication/delete', { id });
    toast('Publication supprimée du portail.', 'ok');
    await loadPublicationsList();
  } catch (error) {
    toast(error.message || 'Impossible de supprimer la publication.', 'err');
    button.disabled = false;
    button.textContent = 'Supprimer';
  }
});
document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'publication-form') return;
  e.preventDefault();
  const f = $('#pub-file').files[0];
  if (!f) return toast('Choisis un fichier.', 'err');
  if (f.size > 10 * 1024 * 1024) return toast('Maximum 10 Mo par fichier.', 'err');
  if (!$('#pub-title').value.trim()) {
    $('#pub-title').focus();
    return toast('Indique un titre pour la publication.', 'warn');
  }
  const b = $('#pub-submit');
  b.disabled = true;
  b.textContent = 'Publication…';
  try {
    const data = await new Promise((ok, no) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).split(',')[1]);
      r.onerror = no;
      r.readAsDataURL(f);
    });
    await api.post('/publication/publish', {
      kind: $('#pub-kind').value,
      title: $('#pub-title').value.trim(),
      summary: $('#pub-summary').value.trim(),
      date: $('#pub-date').value,
      mime: f.type,
      data,
    });
    sheets.done(e.target);
    toast('Publication envoyée. Le portail sera actualisé dans environ une minute.', 'ok');
    await renderPublications();
  } catch (err) {
    toast(err.message || 'Échec de publication.', 'err');
  } finally {
    b.disabled = false;
    b.textContent = 'Publier sur le portail';
  }
});
