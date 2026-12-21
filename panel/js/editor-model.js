const blank = () => ({
  slug: '',
  meta: {
    title: '',
    badge: 'LSPD · Vespucci Police Station',
    date: '',
    divider: 'Règlement',
    pageTitle: '',
    logo: '../public/mrd.webp',
    fl: 'Media Relations Division',
    fr: 'Los Santos Police Department',
  },
  card: { status: 'soon', title: '', desc: '', date: '' },
  sections: [],
});
const newSec = (type) => ({
  type,
  title: 'Nouvelle section',
  body: '',
  lead: '',
  note: '',
  box: '',
  italic: false,
  variant: false,
});

const SAMPLE = {
  slug: 'exemple-hide-and-seek',
  meta: { title: 'Hide & Seek\nLSPD', date: '03 juin 2026 · 21h15 (après RC)' },
  card: {
    status: 'live',
    desc: 'Cache-cache en 3 rounds dans le poste Vespucci.',
    date: 'Mercredi 03/06/26',
  },
  sections: [
    {
      type: 'text',
      title: 'Présentation',
      body: 'Cache-cache organisé par la **Media Relations Division**, en **3 rounds**.',
    },
    {
      type: 'list',
      title: 'Zones Interdites',
      body: "Se cacher !!à l'air libre!!\nSe cacher !!dans les escaliers!!",
      lead: '',
      note: 'Cachette invalide = élimination du round.',
      box: '',
      italic: false,
      variant: true,
    },
    {
      type: 'cards',
      title: 'Les 3 Rounds',
      body: 'ROUND 1 | Sous-sol et parking | -1\nROUND 2 | Rez-de-chaussée | 0\nROUND 3 | Premier étage | 1',
    },
    {
      type: 'list',
      title: 'Notation',
      body: 'Un classement par **round**\nClassement final = **moyenne des 3 rounds**',
      lead: '',
      note: '',
      box: 'Score final = **(R1 + R2 + R3) ÷ 3**',
      italic: false,
      variant: false,
    },
    {
      type: 'prizes',
      title: 'Classement - Top 3',
      body: '1ère place | À définir\n2ème place | À définir\n3ème place | À définir',
    },
  ],
};

const TYPES = {
  text: {
    label: 'Texte',
    hint: 'Paragraphes séparés par une ligne vide. **doré** et !!rouge!! disponibles.',
  },
  list: { label: 'Liste', hint: 'Un point par ligne. **doré** et !!rouge!! disponibles.' },
  cards: { label: 'Cartes', hint: 'Numéro | libellé | gros texte (optionnel)' },
  info: { label: 'Infos', hint: 'titre | valeur' },
  timeline: { label: 'Planning', hint: 'horaire | activité | responsable' },
  roles: { label: 'Colonnes', hint: 'Titre puis un point par ligne. Colonnes séparées par ---' },
  choices: {
    label: 'Choix',
    hint: 'Texte seul, ou texte | wait (bleu) ou hunt (doré).',
  },
  prizes: { label: 'Podium', hint: 'Rang | gain | gold, silver ou bronze' },
  stands: {
    label: 'Stands',
    hint: 'Nom, puis : jeu | description, + bonus | description, score: barème. Stands séparés par ---',
  },
  html: {
    label: 'HTML libre',
    hint: 'HTML inséré tel quel dans la section. Les scripts sont refusés.',
  },
};
const STATUS = { live: 'Actif', soon: 'À venir', archived: 'Archivé' };
const PREVIEW_HOOK =
  '<script>addEventListener("scroll",()=>parent.postMessage(scrollY,"*"));addEventListener("message",e=>scrollTo(0,e.data))<\/script>';

let ev,
  list = [],
  portalSettingsLoaded = false,
  portalSettings = MRD.settings(),
  slugTouched = false,
  lastScroll = 0,
  previewTimer,
  draftTimer;
const canManageAccessUser = (user) =>
  (user?.role === 'owner' && user.grade === 'Commanding Officer') ||
  (user?.role === 'admin' && user.grade === 'Assistant Commanding Officer');

async function loadPortalSettings() {
  if (portalSettingsLoaded) return;
  const response = await fetch('../public/portal-settings.js', { cache: 'no-cache' });
  if (!response.ok) throw new Error('Paramètres du portail indisponibles.');
  const source = await response.text();
  portalSettings = MRD.settings(
    JSON.parse(source.slice(source.indexOf('{'), source.lastIndexOf('}') + 1)),
  );
  portalSettingsLoaded = true;
}

const api = {
  cfg() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY.access) || '{}');
      return { url: String(saved.url || WORKER_URL).replace(/\/$/, '') };
    } catch {
      return { url: WORKER_URL };
    }
  },

  async post(path, body = {}) {
    const token = sessionStorage.getItem(KEY.token);

    const headers = {
      'Content-Type': 'application/json',
    };

    if (token) {
      headers.Authorization = 'Bearer ' + token;
    }

    let response;

    try {
      response = await fetch(api.cfg().url.replace(/\/$/, '') + path, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
    } catch {
      throw new Error('Le serveur MRD est indisponible. Réessaie dans un instant.');
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (response.status === 401 && isSessionExpiredError(data.error)) {
        clearLocalSession('Ta session a expiré. Reconnecte-toi.');
      }

      throw new Error(response.status + ' · ' + (data.error || 'Erreur inconnue du serveur'));
    }

    return data;
  },
};
