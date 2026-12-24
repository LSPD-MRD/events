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
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
  function bounds(box) {
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft || 0,
      top = viewport?.offsetTop || 0;
    const width = Math.min(document.documentElement.clientWidth, viewport?.width || innerWidth);
    const height = viewport?.height || innerHeight;
    const margin = width < 700 ? 6 : 12;
    const bar = $('.site-bar').getBoundingClientRect().bottom;
    const y = height > 540 ? Math.max(top, bar) + margin : top + margin;
    const rect = box.getBoundingClientRect();
    const x = left + margin;
    const dock =
      parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dock')) || 0;
    return {
      x,
      y,
      right: Math.max(x, left + width - margin - rect.width),
      bottom: Math.max(y, Math.min(top + height, innerHeight - dock) - margin - rect.height),
    };
  }
  function move(box, x, y, b = bounds(box)) {
    box.style.inset = clamp(y, b.y, b.bottom) + 'px auto auto ' + clamp(x, b.x, b.right) + 'px';
  }
  const mobile = matchMedia(
    '(max-width: 699px), (max-width: 1024px) and (orientation: portrait), (max-height: 520px) and (pointer: coarse)',
  );
  function fitMobile(box) {
    const viewport = window.visualViewport;
    const height = viewport?.height || innerHeight;
    box.style.inset = '';
    box.style.setProperty('--visible-height', height + 'px');
    box.style.setProperty(
      '--keyboard-gap',
      Math.max(0, innerHeight - height - (viewport?.offsetTop || 0)) + 'px',
    );
  }
  function place({ box, trigger }) {
    if (mobile.matches) return fitMobile(box);
    const source = trigger?.getBoundingClientRect();
    const b = bounds(box);
    const { width, height } = box.getBoundingClientRect();
    const card = trigger?.closest('article,.sec,.card')?.getBoundingClientRect();
    // Read layout once on opening, never while dragging.
    const areas = [];
    for (const el of document.querySelectorAll(
      '#workspace :is(button,input,textarea,select,h1,h2,h3,p,td,iframe,img,strong)',
    )) {
      if (el.closest('.form-sheet,[hidden]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width && r.bottom > b.y && r.top < b.bottom + height) areas.push(r);
    }
    const xs = [b.right, b.x, (b.x + b.right) / 2],
      ys = [b.y, b.bottom, (b.y + b.bottom) / 2];
    if (source?.width) {
      xs.push(source.left - width - 16, source.right + 16);
      ys.push(source.top - height - 16, source.bottom + 16);
    }
    let best = Infinity,
      position;
    for (const x of xs)
      for (const y of ys) {
        if (x < b.x || x > b.right || y < b.y || y > b.bottom) continue;
        const overlap = (r) =>
          r
            ? Math.max(0, Math.min(x + width, r.right) - Math.max(x, r.left)) *
              Math.max(0, Math.min(y + height, r.bottom) - Math.max(y, r.top))
            : 0;
        const cost =
          areas.reduce((sum, r) => sum + overlap(r), 0) +
          overlap(card) * 0.65 +
          overlap(source) * 100 +
          (source?.width
            ? Math.hypot(
                x + width / 2 - source.left - source.width / 2,
                y + height / 2 - source.top - source.height / 2,
              ) * 4
            : 0);
        if (cost < best) {
          best = cost;
          position = { x, y };
        }
      }
    move(box, position.x, position.y, b);
  }
  function constrain() {
    if (!active) return;
    const { box } = active;
    if (mobile.matches) return fitMobile(box);
    const rect = box.getBoundingClientRect();
    move(box, rect.left, rect.top);
    if (!box.classList.contains('folded')) {
      const handle = $('.sheet-resize', box);
      const height = Math.round(rect.height);
      handle.setAttribute('aria-valuenow', String(height));
      handle.setAttribute(
        'aria-valuemax',
        String(
          Math.max(
            height,
            document.documentElement.clientHeight - 12 - parseInt(box.style.top, 10),
          ),
        ),
      );
      handle.setAttribute('aria-valuetext', height + ' pixels');
    }
  }
  const resize = new ResizeObserver(constrain);
  window.addEventListener('resize', constrain);
  window.visualViewport?.addEventListener('resize', constrain);
  window.visualViewport?.addEventListener('scroll', () => {
    if (active && mobile.matches) fitMobile(active.box);
  });
  mobile.addEventListener('change', () => {
    if (!active) return;
    active.box.style.inset = '';

    if (!active.box.classList.contains('folded')) place(active);
  });
  function enableHeight(box) {
    const handle = document.createElement('div');
    handle.className = 'sheet-resize';
    handle.tabIndex = 0;
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-label', 'Hauteur du formulaire');
    handle.title = 'Glisser pour ajuster la hauteur · Double-clic pour réinitialiser';
    box.append(handle);
    let drag;
    function limits() {
      const r = box.getBoundingClientRect();
      const max = Math.floor(
        Math.min(
          parseFloat(getComputedStyle(box).maxHeight),
          document.documentElement.clientHeight - r.top - 12,
        ),
      );
      return { height: r.height, max, min: Math.min(240, max) };
    }
    function setHeight(height, range) {
      box.style.setProperty('--sheet-height', clamp(height, range.min, range.max) + 'px');
    }
    handle.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      handle.setPointerCapture(e.pointerId);
      drag = { ...limits(), id: e.pointerId, y: e.clientY };
    };
    handle.onpointermove = (e) => {
      if (drag?.id === e.pointerId) setHeight(drag.height + e.clientY - drag.y, drag);
    };
    handle.onlostpointercapture = () => {
      drag = null;
    };
    handle.ondblclick = () => box.style.removeProperty('--sheet-height');
    handle.onkeydown = (e) => {
      if (!['ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter'].includes(e.key)) return;
      e.preventDefault();
      if (e.key === 'Enter') return handle.ondblclick();
      const range = limits();
      setHeight(
        {
          ArrowUp: range.height - 24,
          ArrowDown: range.height + 24,
          Home: range.min,
          End: range.max,
        }[e.key],
        range,
      );
    };
  }
  function enableMove(box) {
    const header = $('header', box);
    const grip = $('.sheet-grip', header);
    let drag, moved;
    header.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0 || e.target.closest('.sheet-fold,.sheet-dismiss')) return;
      const r = box.getBoundingClientRect();
      moved = false;
      e.target.setPointerCapture(e.pointerId);
      drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        left: r.left,
        top: r.top,
        b: mobile.matches ? null : bounds(box),
      };
    };
    header.onpointermove = (e) => {
      if (!drag || drag.id !== e.pointerId || !e.buttons) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (!drag.started && Math.hypot(dx, dy) < 4) return;
      if (!drag.started) {
        moved = true;
        drag.started = true;
        header.classList.add('moving');
      }
      if (!drag.b) {
        const distance = box.classList.contains('folded') ? Math.min(0, dy) : Math.max(0, dy);
        box.style.translate = '0 ' + distance + 'px';
        return;
      }
      move(box, drag.left + dx, drag.top + dy, drag.b);
    };
    header.onpointerup =
      header.onpointercancel =
      header.onlostpointercapture =
        (e) => {
          if (!drag || drag.id !== e.pointerId) return;
          const delta = e.clientY - drag.y;
          const toggle =
            !drag.b &&
            e.type === 'pointerup' &&
            (box.classList.contains('folded') ? delta < -36 : delta > 52);
          drag = null;
          header.classList.remove('moving');
          box.style.translate = '';
          if (toggle) $('.sheet-fold', box).click();
        };
    grip.onclick = (e) => {
      if (moved && e.detail) return;
      const b = bounds(box),
        r = box.getBoundingClientRect();
      if (b.right - b.x > 60) move(box, r.left > (b.x + b.right) / 2 ? b.x : b.right, r.top, b);
      else move(box, r.left, r.top > (b.y + b.bottom) / 2 ? b.y : b.bottom, b);
    };
    grip.onkeydown = (e) => {
      const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
        e.key
      ];
      if (!delta) return;
      e.preventDefault();
      const r = box.getBoundingClientRect();
      move(box, r.left + delta[0] * 32, r.top + delta[1] * 32);
    };
  }
  function close(focus = true) {
    if (!active) return;
    const { box, trigger, node } = active;
    if (!mobile.matches && box.isConnected) active.position = box.style.inset;
    resize.disconnect();
    box.style.translate = '';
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
    box.style.inset = '';
    record.fold(false);
    box.hidden = false;
    if (native) box.showPopover();
    if (!mobile.matches && record.position) {
      box.style.inset = record.position;
      constrain();
    } else place(record);
    resize.observe(box);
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
      '<header><button type="button" class="sheet-grip" title="Glisser ou cliquer pour changer de côté" aria-label="Déplacer le formulaire avec les flèches ou changer de côté"></button><h2></h2><button class="round-btn sheet-fold" type="button"></button><button class="round-btn sheet-dismiss" type="button" aria-label="Fermer et revenir à la page">' +
      icon('close') +
      '</button></header><div class="form-scroll"></div>';
    enableMove(box);
    enableHeight(box);
    const heading = $('h2', box);
    heading.textContent = title;
    heading.id = box.id + '-title';
    node.before(box);
    $('.form-scroll', box).append(node);
    node.hidden = false;
    const record = { box, node, trigger };
    const toggle = $('.sheet-fold', box);
    record.fold = (folded) => {
      if (folded && box.contains(document.activeElement)) toggle.focus({ preventScroll: true });
      box.classList.toggle('folded', folded);
      toggle.setAttribute('aria-expanded', String(!folded));
      toggle.setAttribute('aria-label', folded ? 'Reprendre la saisie' : 'Réduire le formulaire');
      toggle.textContent = folded ? '+' : '−';
    };
    toggle.onclick = () => {
      const folded = !box.classList.contains('folded');

      record.fold(folded);

      constrain();
    };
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
