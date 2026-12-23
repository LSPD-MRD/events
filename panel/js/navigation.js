const phoneNav = matchMedia('(max-width: 699px)');
const menuSheet = MRD.createMenuSheet('menu-sheet');
const extraPages = $('#pages-more');
const menuTitles = {
  'pages-more': 'Autres rubriques',
  'profile-menu': 'Profil',
  'file-menu': 'Fichier',
  'editor-pages-menu': 'Mes pages',
};
for (const el of $$('#pages-menu [data-icon]'))
  el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));

let activeMenu = null;
function closeMenus() {
  if (activeMenu) {
    const { button, menu, original } = activeMenu;
    activeMenu = null;
    button.setAttribute('aria-expanded', 'false');
    menu.hidden = true;
    original?.replaceWith(menu);
    if (menuSheet.dialog.open) menuSheet.dialog.close();
  }
  extraPages.hidden = phoneNav.matches;
}
function toggleMenu(button) {
  const opening = activeMenu?.button !== button;
  closeMenus();
  if (!opening) return false;
  const menu = document.getElementById(button.getAttribute('aria-controls'));
  activeMenu = { button, menu };
  button.setAttribute('aria-expanded', 'true');
  menu.hidden = false;
  if (compactEditor.matches) {
    // Move the existing controls so that roles, current selection and pending requests survive.
    activeMenu.original = document.createComment(menu.id);
    menu.before(activeMenu.original);
    menuSheet.body.append(menu);
    menuSheet.title.textContent = menuTitles[menu.id];
    menuSheet.dialog.showModal();
  }
  return true;
}
menuSheet.dialog.addEventListener('close', () => {
  if (!menuSheet.dialog.open && activeMenu?.original) closeMenus();
});
function outsideMenu(target) {
  return (
    activeMenu &&
    !activeMenu.original &&
    !activeMenu.button.contains(target) &&
    !activeMenu.menu.contains(target)
  );
}
document.addEventListener('focusin', (event) => {
  if (outsideMenu(event.target)) closeMenus();
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !activeMenu || activeMenu.original) return;
  const { button } = activeMenu;
  closeMenus();
  button.focus();
});
function updateMenus() {
  closeMenus();
  for (const id of Object.keys(menuTitles)) {
    const button = $('[aria-controls="' + id + '"]');
    if (!button) continue;
    if (compactEditor.matches) button.setAttribute('aria-haspopup', 'dialog');
    else button.removeAttribute('aria-haspopup');
  }
}
compactEditor.addEventListener('change', updateMenus);
phoneNav.addEventListener('change', updateMenus);
updateMenus();

// Match the reserved space to the real bar, including larger text and the safe area.
const dock = $('#pages-menu');
new ResizeObserver(() => {
  const height = compactEditor.matches ? dock.offsetHeight : 0;
  document.documentElement.style.setProperty('--dock', height + 'px');
}).observe(dock);
function updateKeyboard() {
  const viewport = window.visualViewport;
  const editing = document.activeElement?.matches('input, textarea, [contenteditable=true]');
  const keyboard =
    compactEditor.matches &&
    editing &&
    viewport &&
    viewport.scale === 1 &&
    window.innerHeight - viewport.height > 100;
  document.body.classList.toggle('keyboard-open', !!keyboard);
}
window.visualViewport?.addEventListener('resize', updateKeyboard);
document.addEventListener('focusin', updateKeyboard);
document.addEventListener('focusout', () => requestAnimationFrame(updateKeyboard));

// On narrow screens show one task at a time. The forms remain mounted, including file inputs.
function panelSections(panel, sections) {
  const available = sections.filter(([id]) => panel.querySelector('#' + id));
  if (available.length < 2) return;
  const group = document.createElement('div');
  group.className = 'seg panel-sections';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', $('h1', panel).textContent);
  $('.page-intro', panel).after(group);
  function select(id) {
    panel.dataset.section = id;
    for (const button of group.children) {
      const current = button.dataset.section === id;
      setPressed(button, current);
      for (const target of button.getAttribute('aria-controls').split(' ')) {
        document.getElementById(target).classList.toggle('inactive-section', !current);
      }
    }
  }
  for (const [id, label, related] of available) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.section = id;
    button.textContent = label;
    button.setAttribute('aria-controls', related ? id + ' ' + related : id);
    button.onclick = () => select(id);
    group.append(button);
  }
  select(
    available.some(([id]) => id === panel.dataset.section)
      ? panel.dataset.section
      : available[0][0],
  );
}
