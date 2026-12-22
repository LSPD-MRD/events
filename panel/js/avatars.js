const avatarDataCache = new Map();
const avatarRequestQueue = new Map();
let avatarBatchScheduled = false;

async function flushAvatarQueue() {
  avatarBatchScheduled = false;
  const entries = [...avatarRequestQueue.entries()];
  avatarRequestQueue.clear();
  for (let offset = 0; offset < entries.length; offset += 50) {
    const batch = entries.slice(offset, offset + 50);
    try {
      const result = await api.post('/users/avatars', { ids: batch.map(([id]) => Number(id)) });
      const avatars = result.avatars || {};
      batch.forEach(([id, resolve]) => resolve(avatars[id] || null));
    } catch {
      batch.forEach(([, resolve]) => resolve(null));
    }
  }
  if (avatarRequestQueue.size && !avatarBatchScheduled) {
    avatarBatchScheduled = true;
    queueMicrotask(flushAvatarQueue);
  }
}

function fetchAvatarData(id) {
  const key = String(id || '');
  if (!key) return Promise.resolve(null);
  if (avatarDataCache.has(key)) return avatarDataCache.get(key);
  const promise = new Promise((resolve) => {
    avatarRequestQueue.set(key, resolve);
    if (!avatarBatchScheduled) {
      avatarBatchScheduled = true;
      queueMicrotask(flushAvatarQueue);
    }
  });
  avatarDataCache.set(key, promise);
  return promise;
}

function revealLoadedAvatar(image) {
  image.classList.add('is-loaded');
  image.hidden = false;
  if (image.id === 'profile-avatar') {
    const placeholder = $('#profile-avatar-placeholder');
    if (placeholder) placeholder.hidden = true;
    return;
  }
  const previous = image.previousElementSibling;
  if (
    previous?.classList.contains('avatar-fallback') ||
    previous?.classList.contains('profile-avatar-placeholder')
  ) {
    previous.classList.add('is-hidden');
  }
  const next = image.nextElementSibling;
  if (next?.classList.contains('profile-avatar-placeholder')) next.hidden = true;
}

async function loadDeferredAvatar(image) {
  const id = image.dataset.avatarUser;
  const src = await fetchAvatarData(id);
  if (!image.isConnected || image.dataset.avatarUser !== id) return;
  if (!src) {
    image.classList.add('is-missing');
    if (image.id === 'profile-avatar') {
      image.hidden = true;
      const placeholder = $('#profile-avatar-placeholder');
      if (placeholder) placeholder.hidden = false;
    }
    return;
  }
  image.addEventListener('load', () => revealLoadedAvatar(image), { once: true });
  image.addEventListener(
    'error',
    () => {
      image.classList.add('is-missing');
      image.removeAttribute('src');
      if (image.id === 'profile-avatar') {
        image.hidden = true;
        const placeholder = $('#profile-avatar-placeholder');
        if (placeholder) placeholder.hidden = false;
      }
    },
    { once: true },
  );
  image.src = src;
  if (image.complete && image.naturalWidth) revealLoadedAvatar(image);
}

const avatarObserver =
  typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            avatarObserver.unobserve(entry.target);
            loadDeferredAvatar(entry.target);
          });
        },
        { rootMargin: '160px' },
      )
    : null;

function hydrateAvatars(root = document) {
  if (!root?.querySelectorAll) return;
  const images = [
    ...(root.matches?.('img[data-avatar-user]') ? [root] : []),
    ...root.querySelectorAll('img[data-avatar-user]'),
  ];
  images.forEach((image) => {
    if (image.dataset.avatarReady === 'true') return;
    image.dataset.avatarReady = 'true';
    if (avatarObserver) avatarObserver.observe(image);
    else loadDeferredAvatar(image);
  });
}
