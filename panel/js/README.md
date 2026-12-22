# Panel JavaScript architecture

The panel uses ordered classic scripts and no build step. Keep the load order in `../index.html`: later files rely on shared helpers and state declared earlier.

1. `core.js` — DOM helpers, validation, feedback and native dialogs. The common theme, icons and portal settings parser live in `../../public/ui.js`.
2. `editor-model.js` — event editor model, defaults, constants, API client and shared editor state.
3. `avatars.js` — avatar request queue, lazy loading and avatar rendering.
4. `publications.js` — publication management UI and upload/delete actions.
5. `portal.js` — public portal settings and category management.
6. `logs-access.js` — audit logs and account/access management.
7. `profile.js` — account profile and avatar editing.
8. `editor-view.js` — field, section and toolbar rendering.
9. `preview.js` — live event preview. The editor reads the static public shell once, loads its styles in a scriptless sandbox and calls the same `MRD.renderEvent` helper as the portal. The iframe keeps its document while editing or switching sizes. The local DOMPurify build must be loaded before rendering either view.
10. `editor.js` — editor state loading, navigation, draft/publish controls, theme and event-page selector.
11. `actions.js` — delegated action map.
12. `auth.js` — login/logout, session restoration, permissions and panel event listeners.
13. `workspace.js` — division roster, calendar, tasks and final startup initialization.

These files intentionally use classic `<script defer>` tags, not `type="module"`. Top-level declarations share the browser's global lexical environment; changing the order or converting to modules requires explicit imports/exports and a dedicated startup entry point.

The panel and portal use the tokens, theme and local Inter font from `../../public/base.css`. The specific management views use `../panel.css`. Both entry points load the common theme before the first paint. The preview loads the public event stylesheet only while visible.
