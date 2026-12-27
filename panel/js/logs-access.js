let visitResize;
const renderLogs = async () => {
  const root = $('#logs');
  if (!root) return;
  root.innerHTML = `
    <section class="page-intro logs-intro">
      <h1>Journal d’activité</h1>
      <button type="button" class="btn" data-action="logs-refresh">Actualiser</button>
    </section>
    <section class="card logs-card">
      <header class="card-head"><h2>Dernières activités</h2><p>Les 200 entrées les plus récentes.</p></header>
      <div class="card-body"><div class="logs-state"><span class="spinner" aria-hidden="true"></span> Chargement du journal…</div></div>
    </section>`;
  try {
    const data = await api.post('/logs/list');
    const logs = Array.isArray(data.logs) ? data.logs : [];
    const body = root.querySelector('.logs-card .card-body');
    if (!body) return;
    if (!logs.length) {
      body.innerHTML =
        '<div class="logs-empty"><strong>Aucune activité enregistrée</strong><span>Les actions apparaîtront ici lorsqu’elles seront effectuées.</span></div>';
      return;
    }
    body.innerHTML =
      '<div class="logs-table-wrap"><table class="logs-table" aria-label="Dernières activités"><thead><tr><th scope="col">Date</th><th scope="col">Compte</th><th scope="col">Action</th><th scope="col">Cible</th></tr></thead><tbody>' +
      logs
        .map(
          (log) =>
            '<tr><td class="logs-date" data-label="Date">' +
            esc(dateTimeLabel(log.created_at)) +
            '</td><td data-label="Compte"><strong>' +
            esc(log.actor_username || 'Système') +
            '</strong><small class="logs-grade">' +
            esc(log.actor_grade || '—') +
            '</small></td><td data-label="Action"><span class="logs-action">' +
            esc(log.action || 'Action') +
            '</span></td><td class="logs-target" data-label="Cible">' +
            esc(log.target || '—') +
            '</td></tr>',
        )
        .join('') +
      '</tbody></table></div><div class="logs-count">' +
      logs.length +
      ' entrée' +
      (logs.length > 1 ? 's' : '') +
      ' affichée' +
      (logs.length > 1 ? 's' : '') +
      '</div>';
  } catch (error) {
    const body = root.querySelector('.logs-card .card-body');
    if (body)
      body.innerHTML =
        '<div class="logs-error"><strong>Impossible de charger les logs</strong><span>' +
        esc(error?.message || 'Une erreur est survenue.') +
        '</span><button type="button" class="btn" data-action="logs-refresh">Réessayer</button></div>';
  }
};

function accreditationPicker(user, selected, allowed) {
  if (user.role === 'owner') return '<small>Toutes les accréditations sont attribuées.</small>';
  if (!user.active || Number(user.id) === Number(currentUser.id)) return '';
  const options = Object.keys(ACCREDITATION_META).map((name) => {
    const locked = !allowed.includes(name);
    return `<label class="accreditation-option">
      <input type="checkbox" name="accreditations" value="${esc(name)}" ${selected.includes(name) ? 'checked' : ''} ${locked ? 'disabled' : ''}>
      <span>${esc(name)}</span>
      ${locked ? '<span class="accreditation-lock" title="Indisponible à ce grade">' + icon('lock') + '<span class="sr-only">Indisponible à ce grade</span></span>' : ''}
    </label>`;
  });
  return `<details class="accreditation-manager" name="access-accreditations" data-user-id="${esc(user.id)}">
    <summary><span>Accréditations<span class="sr-only"> de ${esc(user.username)}</span></span>
      <span class="accreditation-count"></span>${icon('down')}
    </summary>
    <div class="accreditation-options">${options.join('')}</div>
    <div class="accreditation-editor-footer">
      <button type="button" class="btn sm" data-reset>Annuler</button>
      <button type="button" class="btn primary sm" data-save disabled>Enregistrer</button>
    </div>
  </details>`;
}

function bindAccreditations(picker) {
  const id = picker.dataset.userId;
  const inputs = $$('input', picker);
  const summary = $('summary', picker);
  const save = $('[data-save]', picker);
  const cancel = $('[data-reset]', picker);
  const editable = inputs.filter((input) => !input.disabled);
  function update(message, dirty) {
    $('.accreditation-count', picker).textContent = String(
      inputs.filter((el) => el.checked).length,
    );
    summary.classList.toggle('has-draft', dirty);
    summary.title = message;
    save.disabled = !dirty;
  }
  update('', false);
  const draft = sheets.trackDraft(picker, 'accreditations', id, update);
  function collapse() {
    picker.open = false;
    summary.focus({ preventScroll: true });
  }
  cancel.onclick = () => {
    draft.reset();
    collapse();
  };
  picker.addEventListener('toggle', () => {
    if (picker.open) picker.scrollIntoView({ block: 'nearest' });
  });
  picker.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && picker.open) {
      event.preventDefault();
      collapse();
    }
  });
  save.onclick = async () => {
    if (!canManageAccessUser(currentUser)) return;
    const accreditations = editable.filter((el) => el.checked).map((el) => el.value);
    const controls = [...editable, save, cancel];
    for (const control of controls) control.disabled = true;
    try {
      const result = await api.post('/users/accreditations', { id, accreditations });
      const saved = result.user?.accreditations ?? accreditations;
      for (const input of inputs) input.checked = saved.includes(input.value);
      $('.accreditation-tags', picker.closest('article')).innerHTML = accreditationTags(saved);
      draft.commit();
      if (picker.open) collapse();
      toast('Accréditations mises à jour.', 'ok');
    } catch (error) {
      save.disabled = false;
      toast(error.message, 'err');
    } finally {
      for (const control of [...editable, cancel]) control.disabled = false;
    }
  };
}

const renderAccess = async () => {
  const c = api.cfg();
  const owner = currentUser?.role === 'owner' && currentUser?.grade === 'Commanding Officer';
  const accessManager = canManageAccessUser(currentUser);
  if (!accessManager) {
    $('#access').innerHTML =
      '<section class="card"><div class="card-body">L’espace Accès est réservé au CO et à l’ACO.</div></section>';
    return;
  }
  $('#access').innerHTML = `
    <section class="page-intro"><h1>Accès et sécurité</h1></section>
    <div class="access-grid">
      ${
        owner
          ? `      <section class="card access-worker" id="access-worker">
        <header class="card-head"><span class="access-kicker">CONNEXION API</span><h2>Serveur MRD</h2><p>Adresse du Worker qui traite les demandes du panel.</p></header>
        <div class="card-body">
          <div class="field"><label for="worker-url">URL du Worker</label><input id="worker-url" data-g="url" value="${esc(c.url)}" spellcheck="false" placeholder="https://votre-worker.workers.dev"></div>
          <div class="actions access-worker-actions"><button class="btn primary" data-action="save-access" type="button">Enregistrer l’URL</button><button class="btn" data-action="test-access" type="button">Tester la connexion</button></div>
        </div>
      </section>`
          : ''
      }
      <section class="card access-stats" id="access-stats">
        <header class="card-head"><div><span class="access-kicker">FRÉQUENTATION</span><h2>Visiteurs uniques</h2><p>Portail public et panel · périodes glissantes</p></div><div class="visit-range" role="group" aria-label="Période"><button type="button" class="visit-range-btn active" data-hours="24" aria-pressed="true">24h</button><button type="button" class="visit-range-btn" data-hours="48" aria-pressed="false">48h</button><button type="button" class="visit-range-btn" data-hours="72" aria-pressed="false">72h</button></div></header>
        <div class="card-body"><div id="access-visit-stats" class="visit-stats">Chargement des statistiques…</div></div>
      </section>
      <section class="card access-accounts" id="access-accounts">
        <header class="card-head access-card-head"><div><span class="access-kicker">GESTION DE L’ÉQUIPE</span><h2>Comptes & autorisations</h2></div></header>
        <div class="card-body">
          <form novalidate id="user-create-form" class="user-create access-create-form">
            <div class="field"><label for="new-username">Identifiant</label><input id="new-username" name="username" required minlength="3" maxlength="32" pattern="[A-Za-z0-9._-]+" autocomplete="off" placeholder="ex. media.officer"></div>
            <div class="field"><label for="new-grade">Grade</label><div class="select-wrap"><select id="new-grade" name="grade" required><option value="Certified Officer">Certified Officer (CtO)</option><option value="Expert Officer">Expert Officer (EO)</option><option value="Assistant Commanding Officer" ${owner ? '' : 'disabled hidden'}>Assistant Commanding Officer (ACO)</option></select></div></div>
            <div class="field"><label for="new-password">Mot de passe temporaire</label><input id="new-password" name="password" required minlength="12" type="password" autocomplete="new-password" placeholder="12 caractères minimum"><small>Le mot de passe initial doit être communiqué en privé.</small></div>
            <div class="access-create-footer"><button class="btn primary create-account-btn" type="submit">${icon('plus')} Créer le compte</button></div>
          </form>
        </div>
        <div class="access-list-head"><div><h3>Comptes existants</h3></div><span id="access-user-count" class="access-user-count">—</span></div>
        <div class="card-body access-users-body"><div id="users-list" class="user-admin"><div class="access-loading"><span class="loading-dot"></span> Chargement des comptes…</div></div></div>
      </section>
    </div>`;
  sheets.prepare($('#access'));
  panelSections($('#access'), [
    ['access-accounts', 'Comptes'],
    ['access-stats', 'Visites'],
    ['access-worker', 'Serveur'],
  ]);
  const statsRoot = $('#access-visit-stats');
  if (statsRoot) {
    let selectedHours = 24;
    let latestStats = null;
    const renderChart = () => {
      if (!statsRoot.isConnected || !statsRoot.clientWidth || !latestStats) return;
      const { stats, updatedAt } = latestStats;
      const sites = [
        { key: 'portal', label: 'Portail public', color: 'var(--positive)' },
        { key: 'panel', label: 'Panel admin', color: 'var(--blue)' },
      ];
      const width = Math.max(260, Math.min(statsRoot.clientWidth, 890));
      const height = width < 560 ? 190 : 232;
      const left = 34;
      const right = 14;
      const top = 20;
      const bottom = 32;
      const plotWidth = width - left - right;
      const plotHeight = height - top - bottom;
      const hour = 3600000;
      const currentHour = Math.floor((Number(updatedAt) || Date.now()) / hour) * hour;
      const series = sites.map((site) => {
        const raw = Array.isArray(stats?.[site.key]?.hourly) ? stats[site.key].hourly : [];
        const lookup = new Map(raw.map((point) => [Number(point.time), Number(point.count) || 0]));
        return Array.from({ length: selectedHours }, (_, i) => {
          const time = currentHour - (selectedHours - 1 - i) * hour;
          return { time, count: lookup.get(time) || 0 };
        });
      });
      const maximum =
        Math.ceil(Math.max(4, ...series.flatMap((data) => data.map((point) => point.count))) / 4) *
        4;
      const x = (index) => left + (index * plotWidth) / (selectedHours - 1);
      const y = (count) => top + plotHeight * (1 - count / maximum);
      const grid = [0, 1, 2, 3, 4]
        .map((i) => {
          const yy = top + (plotHeight * i) / 4;
          return (
            '<line x1="' +
            left +
            '" y1="' +
            yy +
            '" x2="' +
            (width - right) +
            '" y2="' +
            yy +
            '" stroke="currentColor" opacity=".12"/>' +
            '<text x="' +
            (left - 8) +
            '" y="' +
            (yy + 4) +
            '" text-anchor="end" fill="currentColor" font-size="12">' +
            Math.round(maximum * (1 - i / 4)) +
            '</text>'
          );
        })
        .join('');
      const paths = sites
        .map((site, i) => {
          const d = series[i]
            .map(
              (point, index) =>
                (index ? 'L' : 'M') + x(index).toFixed(2) + ' ' + y(point.count).toFixed(2),
            )
            .join(' ');
          return (
            '<path d="' +
            d +
            '" fill="none" stroke="' +
            site.color +
            '" ' +
            (i ? 'stroke-dasharray="6 4" ' : '') +
            'stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>' +
            '<circle class="visit-focus-dot" data-site="' +
            site.key +
            '" r="5" fill="' +
            site.color +
            '" stroke="var(--surface)" stroke-width="2" visibility="hidden"/>'
          );
        })
        .join('');
      const totals = sites
        .map((site) => {
          const total = Number(stats?.[site.key]?.['h' + selectedHours] || 0);
          return (
            '<div class="visit-chart-total"><span>' +
            site.label +
            '</span><strong>' +
            total +
            '</strong><small>visiteurs uniques</small></div>'
          );
        })
        .join('');
      const validUpdatedAt = Number(updatedAt);
      const dateLabel =
        Number.isFinite(validUpdatedAt) && validUpdatedAt > 0
          ? new Date(validUpdatedAt).toLocaleTimeString('fr-FR', {
              hour: '2-digit',
              minute: '2-digit',
            })
          : 'non communiquée par le Worker';
      statsRoot.innerHTML =
        '<section class="visit-combined">' +
        '<div class="visit-combined-legend"><span><i style="background:var(--positive)"></i>Portail public</span>' +
        '<span><i style="background:var(--blue)"></i>Panel admin</span></div>' +
        '<div class="visit-chart-wrap"><svg class="visit-chart" viewBox="0 0 ' +
        width +
        ' ' +
        height +
        '" role="img" aria-label="Visiteurs uniques par heure sur le portail public et le panel">' +
        grid +
        paths +
        '<line class="visit-crosshair" y1="' +
        top +
        '" y2="' +
        (height - bottom) +
        '" stroke="currentColor" opacity=".4" stroke-dasharray="4 4" visibility="hidden"/>' +
        '<rect class="visit-hit-area" x="' +
        left +
        '" y="' +
        top +
        '" width="' +
        plotWidth +
        '" height="' +
        plotHeight +
        '" fill="transparent"/>' +
        '<text x="' +
        left +
        '" y="' +
        (height - 7) +
        '" fill="currentColor" font-size="12">' +
        selectedHours +
        'h auparavant</text><text x="' +
        (width - right) +
        '" y="' +
        (height - 7) +
        '" text-anchor="end" fill="currentColor" font-size="12">Maintenant</text></svg>' +
        '<div class="visit-tooltip" hidden></div></div>' +
        '<div class="visit-combined-totals">' +
        totals +
        '</div>' +
        '<div class="visit-chart-foot"><small>Mis à jour à ' +
        dateLabel +
        '</small></div>' +
        '<details class="visit-table"><summary>Données par heure</summary><table><thead><tr><th scope="col">Heure</th><th scope="col">Portail</th><th scope="col">Panel</th></tr></thead><tbody>' +
        series[0]
          .map(
            (p, i) =>
              '<tr><th scope="row">' +
              esc(dateTimeLabel(p.time)) +
              '</th><td>' +
              p.count +
              '</td><td>' +
              series[1][i].count +
              '</td></tr>',
          )
          .reverse()
          .join('') +
        '</tbody></table></details></section>';
      const svg = statsRoot.querySelector('svg');
      const area = statsRoot.querySelector('.visit-hit-area');
      const dots = statsRoot.querySelectorAll('.visit-focus-dot');
      const line = statsRoot.querySelector('.visit-crosshair');
      const tip = statsRoot.querySelector('.visit-tooltip');
      const clear = () => {
        dots.forEach((dot) => dot.setAttribute('visibility', 'hidden'));
        line.setAttribute('visibility', 'hidden');
        tip.hidden = true;
      };
      const inspect = (event) => {
        const rect = svg.getBoundingClientRect();
        const relativeX = ((event.clientX - rect.left) / rect.width) * width;
        const index = Math.max(
          0,
          Math.min(
            selectedHours - 1,
            Math.round(((relativeX - left) / plotWidth) * (selectedHours - 1)),
          ),
        );
        dots.forEach((dot, i) => {
          dot.setAttribute('cx', x(index));
          dot.setAttribute('cy', y(series[i][index].count));
          dot.setAttribute('visibility', 'visible');
        });
        line.setAttribute('x1', x(index));
        line.setAttribute('x2', x(index));
        line.setAttribute('visibility', 'visible');
        const time = new Date(series[0][index].time).toLocaleString('fr-FR', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        });
        tip.textContent =
          time + ' · Portail : ' + series[0][index].count + ' · Panel : ' + series[1][index].count;
        tip.hidden = false;
        tip.style.left = Math.max(20, Math.min(80, (x(index) / width) * 100)) + '%';
      };
      area.addEventListener('pointermove', inspect);
      area.addEventListener('pointerdown', inspect);
      area.addEventListener('pointerleave', clear);
    };
    const buttons = $$('.visit-range-btn', $('#access'));
    buttons.forEach((button) =>
      button.addEventListener('click', () => {
        selectedHours = Number(button.dataset.hours);
        buttons.forEach((item) => {
          const active = item === button;
          item.classList.toggle('active', active);
          item.setAttribute('aria-pressed', String(active));
        });
        renderChart();
      }),
    );
    const loadStats = () =>
      api
        .post('/stats/summary', {})
        .then((data) => {
          latestStats = data;
          renderChart();
        })
        .catch(() => {
          if (statsRoot.isConnected)
            statsRoot.textContent = 'Statistiques indisponibles pour le moment.';
        });
    loadStats();
    if (typeof ResizeObserver === 'function') {
      visitResize?.disconnect();
      let previous = statsRoot.clientWidth;
      visitResize = new ResizeObserver(() => {
        if (previous !== statsRoot.clientWidth) {
          previous = statsRoot.clientWidth;
          if (previous) requestAnimationFrame(renderChart);
        }
      });
      visitResize.observe(statsRoot);
    }
  }
  try {
    const data = await api.post('/users/list', {});
    if (!$('#users-list')) return;
    const users = data.users || [];
    const count = $('#access-user-count');
    if (count) count.textContent = String(users.length).padStart(2, '0');
    $('#users-list').innerHTML =
      users
        .map((u) => {
          const allowed = ACCREDITATIONS_BY_GRADE[u.grade] || [];
          const selected = Array.isArray(u.accreditations)
            ? u.accreditations
            : typeof u.accreditations === 'string'
              ? (() => {
                  try {
                    const parsed = JSON.parse(u.accreditations);
                    return Array.isArray(parsed) ? parsed : [];
                  } catch {
                    return [];
                  }
                })()
              : [];
          return `<article class="user-row access-user-row access-user-card">
          <span class="avatar-stack access-avatar-stack"><span class="access-user-avatar small avatar-fallback">${esc((u.displayName || u.username || 'M').slice(0, 1).toUpperCase())}</span>${u.hasAvatar ? '<img class="access-user-avatar small avatar-lazy" data-avatar-user="' + esc(u.id) + '" loading="lazy" decoding="async" alt="">' : ''}</span>
          <div class="access-user-details">
            <b>${esc(u.displayName || u.username)}</b>
            <small>@${esc(u.username)} <span>·</span> ${esc(u.grade)} <span>·</span> ${esc(u.role)} <span>·</span> <i class="${u.active ? 'status-active' : 'status-disabled'}">${u.active ? 'Actif' : 'Désactivé'}</i></small>
            <div class="accreditation-tags">${accreditationTags(selected)}</div>
            <small class="access-last-login">${u.last_login_at ? 'Dernière connexion · ' + esc(dateTimeLabel(u.last_login_at)) : 'Aucune connexion enregistrée'}</small>
            ${accreditationPicker(u, selected, allowed)}
          </div>
          <button class="btn danger access-user-action ${u.active ? '' : 'access-user-delete'}" data-action="${u.active ? 'user-disable' : 'user-delete-inactive'}" data-user-id="${esc(u.id)}" data-user-name="${esc(u.username)}" ${Number(u.id) === Number(currentUser.id) || u.role === 'owner' ? 'disabled' : ''}>${u.active ? 'Désactiver' : u.role === 'owner' ? 'Compte protégé' : 'Supprimer définitivement'}</button>
        </article>`;
        })
        .join('') || '<p class="empty">Aucun compte n’a été créé.</p>';
    $$('.accreditation-manager', $('#users-list')).forEach(bindAccreditations);
    hydrateAvatars($('#users-list'));
  } catch (e) {
    if ($('#users-list')) $('#users-list').textContent = e.message;
  }
};
