const WORKER_URL = 'https://mrd-panel-test.biscuitytb2102.workers.dev';
try {
  localStorage.removeItem('mrdpanel-session');
} catch {}
const KEY = {
  get draft() {
    return 'mrdpanel-draft:' + currentUser?.id;
  },
  access: 'mrdpanel-config',
  token: 'mrdpanel-session',
  activeTab: 'mrdpanel-active-tab',
};
const PAGE_LABELS = {
  edit: 'Événements',
  publications: 'Publications',
  portal: 'Portail',
  logs: 'Journal',
  access: 'Accès',
  profile: 'Mon compte',
  effectif: 'Division',
};
const ACCREDITATION_META = {
  'Media Relations': { className: 'accred-media' },
  Interagency: { className: 'accred-interagency' },
  'Public Information': { className: 'accred-public-info' },
  'Community Affairs': { className: 'accred-community' },
};
const ACCREDITATIONS_BY_GRADE = {
  'Commanding Officer': Object.keys(ACCREDITATION_META),
  'Assistant Commanding Officer': Object.keys(ACCREDITATION_META),
  'Expert Officer': ['Media Relations', 'Community Affairs', 'Interagency'],
  'Certified Officer': ['Media Relations', 'Community Affairs'],
};
const accreditationTags = (items = []) =>
  (Array.isArray(items) ? items : [])
    .map((name) => {
      const meta = ACCREDITATION_META[name];
      return meta
        ? '<span class="accreditation-tag ' + meta.className + '">' + esc(name) + '</span>'
        : '';
    })
    .join('');
let currentUser = null;
let pendingProfileAvatar;
let profileAvatarChanged = false;

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const { icon } = MRD;
const shortDateTime = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
const dateTimeLabel = (value) => {
  const date = new Date(Number(value));
  return Number.isFinite(date.getTime()) ? shortDateTime.format(date) : 'Date inconnue';
};
const mrdDateFmt = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const mrdDateUTC = (value) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
    ? date
    : null;
};

const setPressed = (button, active) => {
  button.classList.toggle('active', active);
  button.setAttribute('aria-pressed', String(active));
};
const markActive = (el) => $$('button', el.parentElement).forEach((b) => setPressed(b, b === el));
const setPanelVisible = (visible) => {
  for (const node of $$('.pages-dropdown,.profile-dropdown,.layout')) node.hidden = !visible;
  $('#login-screen').hidden = visible;
  document.title = visible ? 'Administration · MRD' : 'Connexion · MRD';
};
const isSessionExpiredError = (message) =>
  /session absente ou expirée|session invalide|reconnecte-toi/i.test(String(message || ''));

const clearLocalSession = (message = '') => {
  sessionStorage.removeItem(KEY.token);
  sheets.close(false);
  flushEditorDraft();
  currentUser = null;
  navigation++;
  visitResize?.disconnect();
  closeMenus();
  setPreview(false, false);
  clearTimeout(previewTimer);
  $('#pv').removeAttribute('srcdoc');
  $$('dialog[open]').forEach((node) => node.close());
  releasePublicationPreview();
  $$('.panel').forEach((p) => {
    p.replaceChildren();
    delete p.dataset.section;
  });
  avatarObserver?.disconnect();
  avatarDataCache.clear();
  applyProfileAvatar();
  $('#toasts').replaceChildren();
  list = [];
  ev = null;
  wsMembers = [];
  ws = { roster: {}, calendar: [], tasks: [] };
  pendingProfileAvatar = undefined;
  profileAvatarChanged = false;
  portalSettingsLoaded = false;
  portalSettings = MRD.settings();
  $('#login-pass').value = '';
  $('#login-error').textContent = message;
  setPanelVisible(false);
  $('#login-user').focus();
};
const get = (o, p) => p.split('.').reduce((a, k) => a[k], o);
const set = (o, p, v) => {
  const k = p.split('.'),
    l = k.pop();
  k.reduce((a, x) => a[x], o)[l] = v;
};
const move = (a, i, d) => {
  const j = i + d;
  if (j >= 0 && j < a.length) [a[i], a[j]] = [a[j], a[i]];
};
const slugify = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-|-$/g, '');
const json = (o) => JSON.stringify(o, (k, v) => (k === '_c' ? undefined : v), 2);
const serialize = (l) => 'const EVENTS = ' + JSON.stringify(l, null, 2) + ';\n';
const parse = (t) => JSON.parse(t.slice(t.indexOf('['), t.lastIndexOf(']') + 1));
const download = (name, text) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

function toast(message, kind = 'info') {
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.setAttribute('role', kind === 'err' ? 'alert' : 'status');
  const close = document.createElement('button');
  close.className = 'toast-close';
  close.type = 'button';
  close.setAttribute('aria-label', 'Fermer la notification');
  close.innerHTML = icon('close');
  close.addEventListener('click', () => el.remove());
  const copy = document.createElement('span');
  copy.textContent = message;
  el.append(copy, close);
  const modal = $('.form-sheet:not([hidden])') || $('dialog:modal');
  let container = modal?.querySelector('.toasts') || $('#toasts');
  if (modal && !modal.contains(container)) {
    container = document.createElement('div');
    container.className = 'toasts';
    modal.append(container);
  }
  if (container.childElementCount >= 3) container.firstElementChild.remove();
  container.append(el);
  const hide = () => {
    if (el.matches(':hover,:focus-within')) setTimeout(hide, 2000);
    else el.remove();
  };
  setTimeout(hide, kind === 'err' || message.length > 72 ? 7000 : 4400);
}
function clearFieldError(field) {
  if (!field.matches('[aria-invalid=true]')) return;
  document.getElementById(field.getAttribute('aria-errormessage'))?.remove();
  field.removeAttribute('aria-invalid');
  field.removeAttribute('aria-errormessage');
}
let validationId = 0;
document.addEventListener('input', (e) => clearFieldError(e.target));
document.addEventListener('change', (e) => clearFieldError(e.target));
document.addEventListener(
  'submit',
  (event) => {
    const form = event.target;
    const field = [...form.elements].find((f) => f.willValidate && !f.validity.valid);
    if (!field) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    clearFieldError(field);
    const target = field.id === 'pub-file' ? $('#publication-dropzone') : field;
    const error = document.createElement('small');
    error.className = 'field-error';
    error.id = 'validation-' + ++validationId;
    error.setAttribute('role', 'alert');
    const label = field.labels?.[0]?.firstChild?.textContent?.trim() || 'Ce champ';
    error.textContent = field.validity.valueMissing
      ? label + ' est obligatoire.'
      : field.validationMessage;
    target.after(error);
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-errormessage', error.id);
    target.focus();
    target.scrollIntoView({ block: 'center' });
  },
  true,
);

function confirmDialog(
  message,
  { title = 'Confirmer cette action', confirmText = 'Confirmer', danger = false } = {},
) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirm-dialog';
    dialog.setAttribute('aria-labelledby', 'confirm-title');
    dialog.setAttribute('aria-describedby', 'confirm-copy');
    dialog.innerHTML = `<h2 id="confirm-title"></h2><p id="confirm-copy"></p>
      <form method="dialog" class="actions"><button class="btn" autofocus value="cancel">Annuler</button>
      <button class="btn ${danger ? 'destructive' : 'primary'}" value="accept"></button></form>`;
    dialog.querySelector('h2').textContent = title;
    dialog.querySelector('p').textContent = message;
    dialog.querySelector('[value=accept]').textContent = confirmText;
    dialog.addEventListener(
      'close',
      () => {
        dialog.remove();
        resolve(dialog.returnValue === 'accept');
      },
      { once: true },
    );
    document.body.append(dialog);
    dialog.showModal();
  });
}
