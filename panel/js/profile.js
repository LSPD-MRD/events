let profileImageRevision = 0;
async function applyProfileAvatar() {
  const revision = ++profileImageRevision;
  const image = $('#profile-avatar');
  const user = currentUser;
  // The account button is always in view. Keep the fallback until decoding succeeds.
  const src = user?.avatarData || (user?.hasAvatar ? await fetchAvatarData(user.id) : null);
  if (revision !== profileImageRevision) return;
  if (src && image.getAttribute('src') === src && !image.hidden) return;
  image.hidden = true;
  if (!src) {
    image.removeAttribute('src');
    return;
  }
  image.src = src;
  try {
    await image.decode();
    if (revision === profileImageRevision) image.hidden = false;
  } catch {
    if (revision === profileImageRevision) image.removeAttribute('src');
  }
}
const renderProfile = () => {
  const root = $('#profile');
  root.innerHTML = `
    <section class="page-intro"><h1>Mon compte</h1></section>
    <section class="card" id="profile-identity">
      <header class="card-head"><h2>Identité & photo de profil</h2><p>Ton nom d’affichage et ta photo sont visibles par les autres membres de la MRD.</p></header>
      <div class="card-body">
        <form novalidate id="display-profile-form" class="ws-profile-form">
          <div class="profile-edit-row">
            <div class="profile-avatar-control"><button type="button" class="profile-preview-avatar profile-avatar-edit" id="profile-preview-avatar" data-action="choose-avatar" aria-label="Choisir une photo de profil" title="Choisir une photo de profil"></button></div>
            <div class="profile-edit-identity"><strong>${esc(wsName(currentUser))}</strong><small>@${esc(currentUser?.username || '')} · ${esc(currentUser?.grade || '')}</small><div class="accreditation-tags profile-accreditation-tags">${accreditationTags(currentUser?.accreditations || [])}</div><small class="profile-avatar-hint">La photo est optimisée automatiquement avant son envoi.</small></div>
          </div>
          <div class="profile-display-fields"><label>Prénom d’affichage<input name="first" maxlength="40" value="${esc(currentUser?.displayFirstName || '')}" placeholder="Prénom"></label><label>Nom d’affichage<input name="last" maxlength="40" value="${esc(currentUser?.displayLastName || '')}" placeholder="Nom"></label></div>
          <small>Le CO peut aussi gérer ces informations depuis l’espace Effectif.</small>
          <button class="btn primary profile-save-button" type="submit">Enregistrer le profil</button>
        </form>
      </div>
    </section>
    <section class="card" id="profile-security">
      <header class="card-head"><h2>Changer le mot de passe</h2><p>Ton mot de passe actuel sera vérifié avant l'enregistrement.</p></header>
      <div class="card-body">
        <form novalidate id="change-password-form">
          <div class="field"><label for="current-password">Mot de passe actuel</label><input id="current-password" name="currentPassword" type="password" autocomplete="current-password" required minlength="1" maxlength="128"></div>
          <div class="field"><label for="profile-password">Nouveau mot de passe</label><input id="profile-password" name="newPassword" type="password" autocomplete="new-password" required minlength="12" maxlength="128"><small>12 caractères minimum.</small></div>
          <div class="field"><label for="confirm-password">Confirmer le nouveau mot de passe</label><input id="confirm-password" name="confirmPassword" type="password" autocomplete="new-password" required minlength="12" maxlength="128"></div>
          <div class="actions"><button class="btn primary" type="submit">Mettre à jour le mot de passe</button></div>
        </form>
      </div>
    </section>`;
  panelSections(root, [
    ['profile-identity', 'Profil'],
    ['profile-security', 'Mot de passe'],
  ]);
  const preview = $('#profile-preview-avatar');
  const src =
    pendingProfileAvatar !== undefined ? pendingProfileAvatar : currentUser?.avatarData || null;
  if (src) {
    preview.innerHTML = '<img src="' + src + '" alt="Photo de profil">';
  } else if (currentUser?.hasAvatar) {
    preview.innerHTML =
      '<span class="profile-avatar-placeholder">' +
      icon('person') +
      '</span><img class="avatar-lazy" data-avatar-user="' +
      esc(currentUser.id) +
      '" alt="" loading="lazy" decoding="async">';
  } else {
    preview.innerHTML = '<span class="profile-avatar-placeholder">' + icon('person') + '</span>';
  }
  sheets.prepare($('#profile'));
  hydrateAvatars(preview);
  pendingProfileAvatar = undefined;
  profileAvatarChanged = false;
  applyProfileAvatar();
};
