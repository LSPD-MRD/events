// Keep controls in their original panel so validation, delegated actions and file inputs survive.
const sheets = (() => {
  let active,
    serial = 0;
  const records = new WeakMap();
  const native = typeof HTMLElement.prototype.showPopover === 'function';
  const fields = (node) =>
    $$('input,textarea,select', node).filter(
      (el) =>
        !el.disabled &&
        !['password', 'file', 'hidden', 'submit', 'button'].includes(el.type) &&
        (el.name || el.id || el.dataset.accreditationUser),
    );
  const keyOf = (el) => (el.type === 'checkbox' ? el.value : el.name || el.id);
  const valueOf = (el) => (el.type === 'checkbox' ? el.checked : el.value);
  function close(focus = true) {
    if (!active) return;
    const { box, trigger, node } = active;
    active = null;
    if (native && box.matches(':popover-open')) box.hidePopover();
    box.hidden = true;
    trigger?.setAttribute('aria-expanded', 'false');
    for (const password of $$('input[type=password]', node)) password.value = '';
    if (focus && trigger?.isConnected) trigger.focus({ preventScroll: true });
  }
  function show(record) {
    close(false);
    active = record;
    const { box, trigger } = record;
    record.fold(false);
    box.hidden = false;
    if (native) box.showPopover();
    trigger?.setAttribute('aria-expanded', 'true');
    $('.sheet-dismiss', box).focus({ preventScroll: true });
  }
  function attach(node, title, trigger, kind, instance = '') {
    if (!node || records.has(node)) return records.get(node);
    const box = document.createElement('div');
    box.className = 'form-sheet';
    box.id = 'form-sheet-' + ++serial;
    box.hidden = true;
    if (native) box.popover = 'manual';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-labelledby', box.id + '-title');
    box.innerHTML =
      '<header><h2></h2><button class="round-btn sheet-fold" type="button"></button><button class="round-btn sheet-dismiss" type="button" aria-label="Fermer et revenir à la page">' +
      icon('close') +
      '</button></header><div class="form-scroll"></div>';
    const heading = $('h2', box);
    heading.textContent = title;
    heading.id = box.id + '-title';
    node.before(box);
    $('.form-scroll', box).append(node);
    node.hidden = false;
    const record = { box, node, trigger };
    const toggle = $('.sheet-fold', box);
    record.fold = (folded) => {
      box.classList.toggle('folded', folded);
      toggle.setAttribute('aria-expanded', String(!folded));
      toggle.setAttribute('aria-label', folded ? 'Reprendre la saisie' : 'Réduire le formulaire');
      toggle.textContent = folded ? '+' : '−';
    };
    toggle.onclick = () => record.fold(!box.classList.contains('folded'));
    records.set(node, record);
    $('.sheet-dismiss', box).onclick = () => close();
    if (trigger) {
      trigger.setAttribute('aria-haspopup', 'dialog');
      trigger.setAttribute('aria-expanded', 'false');
      trigger.setAttribute('aria-controls', box.id);
      trigger.onclick = () => (active === record ? close() : show(record));
    }
    if (!kind || !currentUser?.id) return record;
    const key = JSON.stringify(['mrd-form-v1', currentUser.id, kind, instance]);
    const controls = fields(node);
    const initial = new Map(controls.map((el) => [el, valueOf(el)]));
    const footer = document.createElement('footer');
    footer.innerHTML =
      '<small role="status"></small><button type="button" hidden>Effacer le brouillon</button>';
    box.append(footer);
    const status = $('small', footer),
      clear = $('button', footer);
    function mark(message, dirty) {
      status.textContent = message;
      clear.hidden = !dirty;
      trigger?.classList.toggle('has-draft', dirty);
    }
    function forget() {
      try {
        sessionStorage.removeItem(key);
      } catch {}
      mark('', false);
    }
    record.forget = forget;
    function save() {
      const changes = controls.filter((el) => valueOf(el) !== initial.get(el));
      if (!changes.length) return forget();
      try {
        sessionStorage.setItem(key, JSON.stringify(changes.map((el) => [keyOf(el), valueOf(el)])));
        mark('Brouillon dans cet onglet', true);
      } catch {
        mark('Stockage indisponible', true);
      }
    }
    function apply(values) {
      for (const el of controls) {
        if (!values.has(keyOf(el))) continue;
        const value = values.get(keyOf(el));
        if (el.type === 'checkbox') el.checked = value === true;
        else if (
          el.tagName !== 'SELECT' ||
          [...el.options].some((o) => !o.disabled && o.value === value)
        )
          el.value = value;
        clearFieldError(el);
      }
      if (node.id === 'publication-form') $('#pub-kind', node).dispatchEvent(new Event('change'));
    }
    try {
      const raw = sessionStorage.getItem(key);
      if (raw) {
        apply(new Map(JSON.parse(raw)));
        save();
      }
    } catch {
      mark('Stockage indisponible', false);
    }
    node.addEventListener('input', save);
    node.addEventListener('change', save);
    node.addEventListener('reset', forget);
    clear.onclick = () => {
      apply(new Map(controls.map((el) => [keyOf(el), initial.get(el)])));
      forget();
      controls[0]?.focus();
    };
    return record;
  }
  function launch(node, title, kind, trigger, instance, action = 'edit') {
    if (!node || records.has(node)) return;
    if (!trigger) {
      trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'form-launch';
      trigger.innerHTML = icon(action);
      trigger.append(document.createTextNode(title));
      node.before(trigger);
    }
    attach(node, title, trigger, kind, instance);
  }
  function prepare(root) {
    for (const d of $$('details.ws-edit-details,details.ws-report,#edit details', root)) {
      const summary = $('summary', d),
        node = summary.nextElementSibling;
      const holder = document.createElement('div');
      holder.className = d.className;
      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'form-launch';
      const title = summary.textContent.trim();
      trigger.innerHTML = icon('edit');
      trigger.append(...summary.childNodes);
      holder.append(trigger, node);
      d.replaceWith(holder);
      launch(
        node,
        title,
        node.tagName === 'FORM' ? node.classList[0] : null,
        trigger,
        node.dataset.id,
      );
    }
    launch($('#user-create-form', root), 'Créer un compte', 'account', null, '', 'plus');
    launch($('.portal-category-add', root), 'Nouvelle catégorie', 'category', null, '', 'plus');
    launch($('#display-profile-form', root), 'Modifier mon profil', 'profile');
    launch($('#change-password-form', root), 'Modifier le mot de passe');
    launch($('#publication-form', root), 'Créer une publication', 'publication', null, '', 'plus');
    for (const node of $$('[data-accreditation-editor]', root)) {
      const trigger = $('.accreditation-add', node.parentElement);
      trigger.removeAttribute('data-action');
      launch(
        node,
        trigger.getAttribute('aria-label'),
        'accreditations',
        trigger,
        node.dataset.accreditationEditor,
      );
    }
  }
  function editor(node, trigger) {
    const title = $('h3', node).textContent;
    const record = attach(node, title, null, node.id, node.dataset.id);
    record.trigger = trigger;

    show(record);
  }
  function done(node) {
    const record = records.get(node);
    record?.forget?.();
    if (record && active === record) close();
  }
  document.addEventListener('keydown', (e) => {
    if (
      e.key === 'Escape' &&
      active &&
      !e.defaultPrevented &&
      (!$('dialog:modal') || active.box.closest('dialog:modal'))
    ) {
      e.preventDefault();
      close();
    }
  });
  document.addEventListener(
    'click',
    (e) => {
      if (
        active &&
        !active.box.classList.contains('folded') &&
        !active.box.contains(e.target) &&
        !active.trigger?.contains(e.target) &&
        e.target.closest('button,a,summary,input,select,textarea')
      )
        close(false);
    },
    true,
  );
  new MutationObserver(() => {
    if (
      active &&
      (!active.box.isConnected ||
        active.box.closest('[hidden],dialog:not([open])') ||
        active.box.closest('.inactive-section')?.getClientRects().length === 0)
    )
      close(false);
  }).observe($('#workspace'), {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['hidden', 'open', 'class'],
  });
  return {
    prepare,
    editor,
    close,
    done,
    open: (node) => show(records.get(node)),
    remove: (node) => records.get(node)?.box.remove(),
  };
})();
