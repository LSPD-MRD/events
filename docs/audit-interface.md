# Portail et administration MRD

L’audit couvre le portail public, les six fiches d’événements en ligne, les publications et leur aperçu, la connexion et les sept espaces du panel. La référence de départ est le commit `ea7f7eb`.

## Problèmes observés et corrections

| Priorité | Parcours | Constat initial | Correction |
| --- | --- | --- | --- |
| Haute | Profil | La photo et le pictogramme de compte se superposaient dans la barre du haut. | Le bouton réserve 44 px. Le pictogramme reste visible jusqu’au décodage de la photo et sert de repli en cas d’échec. |
| Haute | Menus de gestion | Les menus se disputaient le haut de l’écran sur téléphone. | Barre de navigation en bas, menus dans une fenêtre dédiée et commandes de l’éditeur réparties en trois colonnes. Les actions passent sur plusieurs lignes si le texte est agrandi. |
| Moyenne | Catégories publiques | Le contour de focus débordait de l’onglet et les intitulés pouvaient passer sur deux lignes. | Le trait doré suit la largeur du texte. Le sélecteur de rubrique prend le relais sur téléphone et dès que les onglets manquent de place. |
| Haute | Accueil et lecture | Le titre sortait du cadre à 320 et 390 px. En thème clair, une partie du texte se confondait avec le fond. | Taille fluide, bandeau bleu nuit dans les deux thèmes, typographie locale et contrastes revus. |
| Haute | Événements | Un lien direct pouvait laisser la fiche invisible si une autre rubrique était mémorisée. Le retour après rechargement pouvait afficher une liste vide. | Résolution du lien à l’ouverture, liste initialisée dans tous les cas, historique et retour du focus. |
| Haute | Formulaires | Un gestionnaire de clic tentait d’appeler `forEach` sur un élément absent. Les sélecteurs et calendriers dupliqués restaient dans le document. Des champs n’avaient pas de libellé et des boutons étaient imbriqués. | Contrôles natifs stylisés, actions séparées, libellés, messages d’erreur liés au champ et focus sur la première erreur. |
| Haute | Division | Des rendez-vous débordaient des cases sur téléphone. Annuler une modification puis créer un rendez-vous pouvait rouvrir le précédent. | Agenda chronologique sous 940 px, grille mensuelle au-delà, création et modification distinctes. Les notes sont intégrées aux fiches des membres. Le suivi personnel compte les tâches attribuées au membre et les tâches ouvertes à tous. |
| Haute | Navigation au clavier | Les rubriques étaient incomplètement exposées comme onglets. Le glisser-déposer constituait le seul moyen de changer l’ordre. Le focus pouvait sortir des fenêtres. | Onglets reliés à leurs panneaux, flèches et touches Début et Fin, lien d’évitement, boutons de déplacement et dialogues natifs. |
| Moyenne | Éditeur | L’aperçu était généré dès la connexion et recalculé alors qu’il était masqué. Plusieurs rangées d’actions réduisaient la surface de saisie. | Initialisation à la première visite, rendu uniquement lorsque l’aperçu est affiché, vue plein écran sur petit écran et menu Fichier. |
| Moyenne | Accès et journal | Le tableau débordait sur mobile. Les détails des courbes reposaient sur le survol. | Lignes libellées sur mobile, courbes distinctes et tableau des valeurs horaires consultable au clavier. |
| Moyenne | Cohérence | Plusieurs feuilles se contredisaient. Les anciennes fiches utilisaient des icônes et polices différentes. | Thèmes, couleurs, niveaux de titres et composants communs. Les pictogrammes décoratifs des anciennes fiches sont retirés au rendu. Les originaux et leurs identifiants sont conservés. |

## Poids des ressources

Tailles source en octets, avant compression HTTP. Les lignes incluent les fichiers partagés utilisés par chaque interface et ne s’additionnent pas.

| Ressource | Avant | Après | Réduction |
| --- | ---: | ---: | ---: |
| Styles de l’administration | 147 179 | 52 215 | 65 % |
| Styles publics et fiches | 37 657 | 23 734 | 37 % |
| Scripts admin, générateur et utilitaires partagés | 175 230 | 163 236 | 7 % |
| Écusson servi dans l’interface | 1 283 238 | 27 426 | 98 % |

Le fichier Inter variable de 48 368 octets est hébergé avec le site et sa licence. Le portail charge les vignettes à l’ouverture de la rubrique. Les fichiers d’origine des publications restent disponibles en pleine résolution.

Pour la fréquentation, D1 renvoie les agrégats par site et par heure. Le Worker reçoit au plus deux totaux et 144 lignes horaires pour les deux sites. La forme de la réponse reste identique. Un test SQLite vérifie les doublons, les heures incomplètes, les bornes glissantes et les périodes sans visites.

## Vérification

Les contrôles ont été exécutés dans Chromium et WebKit avec Playwright, en français et avec la réduction des animations activée. La suite vérifie les parcours, les erreurs JavaScript, les débordements, les pictogrammes visibles et les règles automatisables d’axe-core. Elle exerce également les comptes CO, ACO et éditeur avec des réponses simulées. Les requêtes vers le Worker sont interceptées.

| Largeur | Thème | Contrôles par moteur sur le contenu actuel |
| --- | --- | ---: |
| 320 px | Clair | 31 |
| 390 px | Sombre | 31 |
| 820 px | Sombre | 30 |
| 1 440 px | Clair | 30 |
| Menus, rotation et intitulés longs | Sombre | 4 |

Les essais ciblés vérifient également le changement d’orientation avec un menu ouvert, le retour du focus, les profils avec ou sans photo, l’alignement du trait doré et les droits des utilisateurs. À 320 px, la barre d’outils et les commandes de tri sont testées avec le texte à 200 %. La réduction de la zone visible à l’ouverture du clavier est simulée.

## Navigation sur petit écran

Sur téléphone, la barre du bas affiche **Division**, **Publications**, **Événements** et **Plus**. À partir de 700 px, elle montre directement toutes les rubriques autorisées. À partir de 1 040 px, les liens remontent dans l’en-tête. Le compte reste accessible à côté du thème.

Sous 950 px, les écrans Publications, Portail, Accès et Mon compte répartissent leurs actions par tâche. Passer de **Créer** à **En ligne** conserve les champs de la publication et le fichier choisi.

Ces contrôles ne certifient pas la conformité WCAG. Les lecteurs d’écran sur matériel réel, les PDF et images fournis par les auteurs et les écritures en production restent hors du périmètre automatisé.

## Vérification de l’aperçu des événements

L’aperçu reprend la structure et les feuilles de style du portail. Le mode **Ajusté** utilise la largeur disponible. Les modes **Bureau** et **Mobile** calculent la mise en page à 1 280 et 390 px avant de réduire l’affichage si nécessaire. Sur ordinateur, le bouton d’agrandissement étend l’aperçu à toute la fenêtre.

La suite intercepte la demande de publication et ouvre une copie locale du portail avec la même fiche. Elle compare le texte, le logo, la police chargée, les couleurs, les dimensions, les espacements et les grilles aux valeurs de l’aperçu. Elle vérifie aussi la conservation des emojis des cartes. Les symboles sont affichés sans fond avec le dessin natif de l’appareil.

## Reproduire les tests

Depuis la racine du dépôt, avec Node.js 24 et une copie de travail dédiée aux tests. Les dépendances de test ne font pas partie du site publié.

```sh
npm run check --prefix worker
npm test --prefix worker
npm install --no-save --no-package-lock playwright@1.57.0 axe-core@4.14.1
npx playwright install chromium webkit
node tests/ui.cjs
BROWSER=webkit node tests/ui.cjs
```

La suite utilise les rubriques et les fiches actuellement versionnées. Elle suppose que les deux premières rubriques visibles sont les événements et les communications avec au moins une publication. Le nombre d’écrans contrôlés évolue avec le catalogue.

GitHub Pages publie l’interface après fusion dans `main`. La mise à jour des statistiques dans `worker/worker.js` se déploie séparément dans Cloudflare. L’interface reste compatible avec la réponse existante. Aucune migration de données n’est nécessaire.
