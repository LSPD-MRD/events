// Use BROWSER=webkit to run the same suite in WebKit. See docs/audit-interface.md.
// All network requests are intercepted. No real user, publication or API is used.
const engine = require("playwright")[process.env.BROWSER || "chromium"],
  fs = require("node:fs"),
  path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const today = new Date(),
  date = today.toLocaleDateString("sv-SE"),
  members = [
    "Commanding Officer",
    "Assistant Commanding Officer",
    "Expert Officer",
    "Certified Officer",
    "Certified Officer",
  ].map((grade, i) => ({
    id: i + 1,
    username: ["alex.durand", "amelie.martin", "benedict.dupont", "julia.hart", "max.valor"][i],
    role: ["owner", "admin", "editor", "editor", "editor"][i],
    displayFirstName: ["Alex", "Amélie", "Bénédict", "Julia", "Max"][i],
    displayLastName: ["Durand", "Martin", "Dupont", "Hart", "Valor"][i],
    grade,
    active: true,
    accreditations:
      i === 0
        ? ["Interagency", "Media Relations", "Community Affairs", "Public Information"]
        : ["Media Relations"],
    last_login_at: Date.now(),
  }));
// Exercise both the inline and deferred avatar paths.
const avatar =
  "data:image/webp;base64," +
  fs.readFileSync(path.join(root, "public/mrd.webp")).toString("base64");
members[0].hasAvatar = true;
members[1].avatarData = avatar;
const example = {
  id: "a",
  title: "Opération de communication à Vespucci",
  date,
  time: "20:15",
  location: "Vespucci Police Station",
  description: "Rendez-vous au briefing pour la répartition des équipes.",
  signups: [{ userId: 1 }, { userId: 3 }],
};
const workspace = {
  roster: {
    1: {
      arrivalDate: "2026-01-15",
      promotionDate: "2026-01-29",
      publicNotes: "Disponible à partir de 21 h pour les validations.",
    },
  },
  calendar: [
    example,
    { ...example, id: "b", title: "Réunion hebdomadaire", time: "22:00", signups: [] },
  ],
  tasks: [
    {
      id: "one",
      title: "Préparer le compte rendu de cérémonie",
      description: "Sélectionner les photos et faire valider le communiqué.",
      dueDate: date,
      progress: { 1: { status: "doing" } },
    },
    { id: "two", title: "Planifier la prochaine séance photo", assignedTo: 2, progress: {} },
  ],
};
const stats = Object.fromEntries(
  ["panel", "portal"].map((k, j) => [
    k,
    {
      hourly: Array.from({ length: 72 }, (_, i) => ({
        time: (Math.floor(Date.now() / 3600000) - i) * 3600000,
        count: (i * 17 + j * 3) % 11,
      })),
    },
  ]),
);
const base = "https://mrd.test/events/";
async function setup(browser, width = 390, theme = "dark", login = false, role = 0) {
  const ctx = await browser.newContext({
    viewport: { width, height: width < 600 ? 844 : 920 },
    isMobile: width < 600,
    hasTouch: width < 600,
    locale: "fr-FR",
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const faults = [],
    apiCalls = [],
    requests = [];
  page.on("request", (request) => requests.push(new URL(request.url()).pathname));
  page.on("console", (msg) => {
    if (msg.type() === "error") faults.push(msg.text());
  });
  page.on("pageerror", (err) => faults.push(err.message));
  await page.route("**/*", async (r) => {
    const u = new URL(r.request().url()),
      p = u.pathname;
    if (u.protocol === "blob:") return r.continue();
    if (u.host.endsWith(".workers.dev")) {
      if (r.request().method() === "POST") apiCalls.push(p);
      const payload =
        {
          "/auth/me": { user: members[role] },
          "/auth/login": { token: "test", user: members[role] },
          "/workspace/get": {
            workspace,
            members,
            canManageRoster: role === 0,
            canManageCalendar: role < 2,
            canManageTasks: role < 2,
          },
          "/logs/list": {
            logs: [
              {
                actor_username: "alex.durand",
                actor_grade: "Commanding Officer",
                action: "PUBLICATION_CREATE",
                created_at: Date.now(),
                target: "ceremonie-vespucci-police-station-20-12-26-mv2390525",
              },
            ],
          },
          "/stats/summary": { stats, updatedAt: Date.now() },
          "/users/list": { users: members },
          "/users/avatars": { avatars: { 1: avatar } },
        }[p] || {};
      return r.fulfill({
        json: payload,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "Content-Type, Authorization",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
        },
      });
    }
    if (u.origin !== new URL(base).origin) return r.abort();
    const file = path.resolve(
      root,
      decodeURIComponent(p.slice(8)) + (p.endsWith("/") ? "index.html" : ""),
    );
    // Local checkout has no generated Pages artifact. Mock a responsive thumbnail
    // using the original fixture; the build script is verified independently.
    const thumbnail = p.match(/\/public\/thumbnails\/([a-z0-9._-]+)-(?:480|960)\.webp$/i);
    if (thumbnail && !fs.existsSync(file)) {
      const original = path.join(root, "public/uploads", thumbnail[1]);
      return r.fulfill({ path: original });
    }
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) {
      faults.push("404 " + p);
      return r.fulfill({ status: 404, body: "" });
    }
    return r.fulfill({ path: file });
  });
  await page.addInitScript(
    ({ theme, login }) => {
      if (window.top !== window) return;
      localStorage.setItem("mrd-theme", theme);
      if (login) sessionStorage.setItem("mrdpanel-session", "test");
    },
    { theme, login },
  );
  return { page, ctx, faults, apiCalls, requests };
}

let scans = 0;
async function audit(page, label) {
  if (!(await page.evaluate(() => !!window.axe))) await page.evaluate(require("axe-core").source);
  await page.evaluate(() => document.fonts.ready);
  const result = await page.evaluate(async () => {
    const flags = await axe.run(document, {
      iframes: false,
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"],
      },
      resultTypes: ["violations"],
    });
    return {
      violations: flags.violations.map((v) => [v.id, v.nodes.slice(0, 2).map((n) => n.target)]),
      overflow: document.documentElement.scrollWidth > innerWidth,
      clipped: [
        ...document.querySelectorAll(
          "button,h1,h2,h3,.card,.panel,.row-item,.ws-member-card,dialog",
        ),
      ]
        .filter((el) => el.clientWidth && el.scrollWidth - el.clientWidth > 2)
        .map((el) => el.outerHTML.slice(0, 100)),
    };
  });
  assert.deepEqual(
    result,
    { violations: [], overflow: false, clipped: [] },
    label + " " + JSON.stringify(result),
  );
  scans++;
}

// Compare the actual public page to the editor at the same CSS viewport.
async function eventLayout(view) {
  return view.locator("#event-content .page").evaluate(async (article) => {
    const doc = article.ownerDocument;
    await doc.fonts.ready;
    await doc.querySelector(".header-logo").decode();
    return {
      width: innerWidth,
      theme: doc.documentElement.dataset.theme,
      text: article.innerText,
      logo: doc.querySelector(".header-logo").src,
      fonts: [...doc.fonts].map((font) => [font.family, font.status]),
      layout: [
        ".site-bar",
        "#back-events",
        ".page",
        ".page h1",
        ".date-banner",
        ".section-title",
        ".highlight",
        ".rounds-grid",
        ".prize-card",
        ".page .footer",
      ].map((selector) => {
        const el = doc.querySelector(selector);
        const style = getComputedStyle(el);
        return [
          selector,
          el.offsetWidth,
          el.offsetHeight,
          style.color,
          style.fontSize,
          style.padding,
          style.backgroundColor,
          style.gridTemplateColumns,
        ];
      }),
    };
  });
}

async function comparePublication(browser, layout, publication) {
  const { page, ctx, faults } = await setup(browser, layout.width, layout.theme);
  try {
    const { card, slug, html } = publication;
    assert.equal(card.icon, "🎙️");
    const contents = { [slug]: html.replaceAll("../public/", "./public/") };
    for (const [file, code] of [
      ["events-data", "const EVENTS = " + JSON.stringify([card])],
      ["events-content", "window.EVENT_CONTENT = " + JSON.stringify(contents)],
    ]) {
      await page.route("**/public/" + file + ".js", (route) =>
        route.fulfill({ contentType: "application/javascript", body: code }),
      );
    }
    await page.goto(base);
    assert.equal(await page.locator(".event-card-icon").textContent(), card.icon);
    await page.click(".event-card");
    assert.deepEqual(await eventLayout(page), layout);
    assert.deepEqual(faults, []);
  } finally {
    await ctx.close();
  }
}
async function checkAccountButton(page, hasPhoto) {
  await page.waitForSelector(hasPhoto ? "#profile-avatar" : "#profile-avatar-placeholder");
  const valid = await page.evaluate((photo) => {
    const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
    const button = rect("#profile-trigger");
    const theme = rect("#theme-toggle");
    const image = rect("#profile-avatar");
    const fallback = rect("#profile-avatar-placeholder");
    const shown = photo ? image : fallback;
    return (
      (photo ? fallback : image).width === 0 &&
      theme.right + 8 <= button.left &&
      button.right <= innerWidth &&
      button.width >= 44 &&
      button.height >= 44 &&
      shown.width > 0 &&
      shown.left >= button.left &&
      shown.right <= button.right &&
      shown.top >= button.top &&
      shown.bottom <= button.bottom &&
      Math.abs(shown.left + shown.right - button.left - button.right) < 1
    );
  }, hasPhoto);
  assert.ok(valid, "Only the avatar or the fallback should be centered inside the account button");
}

async function check(browser, width, theme) {
  const { page, ctx, faults, apiCalls, requests } = await setup(browser, width, theme);
  const see = async (name) => {
    await audit(page, width + " " + name);
    assert.deepEqual(await page.locator(".toast.err").allTextContents(), []);
    assert.deepEqual(faults, []);
  };
  const click = async (selector) => page.locator(selector).first().click();
  const wait = async (selector) => page.locator(selector).first().waitFor({ state: "visible" });
  const section = async (id) => {
    const button = page.locator('button[data-section="' + id + '"]');
    if (await button.isVisible()) await button.click();
  };
  const nav = async (tab) => {
    if (!(await page.locator('[data-tab="' + tab + '"]').isVisible()))
      await click("#pages-trigger");
    await click('[data-tab="' + tab + '"]');
    await wait("#" + tab + ":not([aria-busy]) h1");
  };
  try {
    await page.goto(base);
    await see("home");
    assert.ok(
      !requests.some((url) => /events-content\.js|purify\.min\.js/.test(url)),
      "Event-only assets must not load on the catalogue",
    );
    if (width <= 700)
      assert.ok(
        !requests.some((url) => url.endsWith("inter-latin.woff2")),
        "Mobile should use the native system font without downloading Inter",
      );
    assert.ok(
      await page.locator(".event-card").evaluateAll((cards) =>
        cards.every((card) => {
          const source = EVENTS.find(
            (item) => card.hash === "#event/" + encodeURIComponent(item.href.replace(/\/$/, "")),
          );
          const symbol = card.querySelector(".event-card-icon");
          if (!source?.icon) return !symbol;
          const style = getComputedStyle(symbol);
          return (
            symbol.textContent === source.icon &&
            !symbol.children.length &&
            style.backgroundColor === "rgba(0, 0, 0, 0)" &&
            style.borderRadius === "0px"
          );
        }),
      ),
    );
    await click("[data-filter=soon]");
    assert.equal(await page.locator("[aria-pressed=true][data-filter=soon]").count(), 1);
    await click("[data-filter=all]");
    await click(".event-card");
    await wait("#event-content .page");
    assert.ok(requests.some((url) => url.endsWith("events-content.js")));
    assert.ok(requests.some((url) => url.endsWith("purify.min.js")));
    const hash = new URL(page.url()).hash;
    await see("event");
    await click("#back-events");
    await wait(".event-card");
    const links = await page
      .locator(".event-card")
      .evaluateAll((cards) => cards.map((a) => a.hash));
    for (const hash of links.slice(1)) {
      await page.goto(base + hash);
      await wait("#event-content .page");
      await see(hash);
      await click("#back-events");
      await wait(".event-card");
    }
    if (width <= 700) {
      await click("#category-trigger");
      await see("category picker");
      await click("[data-category=documents]");
    } else {
      await page.locator("[data-space=events]").focus();
      await page.keyboard.press("ArrowRight");
      const aligned = await page.locator(".portal-tabs [aria-selected=true]").evaluate((tab) => {
        const label = tab.querySelector("span").getBoundingClientRect();
        const line = getComputedStyle(tab, "::after");
        const bounds = tab.getBoundingClientRect();
        return (
          Math.abs(parseFloat(line.left)) < 1 &&
          Math.abs(parseFloat(line.width) - bounds.width) < 1 &&
          parseFloat(line.height) === 2 &&
          parseFloat(line.bottom) === 0 &&
          Math.abs(bounds.bottom - tab.closest("#category-nav").getBoundingClientRect().bottom) <
            1 &&
          Math.abs(label.top + label.bottom - bounds.top - bounds.bottom) < 6
        );
      });
      assert.ok(aligned, "Selected tab must align its label and underline with the baseline");
    }
    await wait(".publication-thumb");
    await see("documents");
    const thumb = page.locator(".publication-thumb img").first();
    await thumb.evaluate((image) => image.decode());
    assert.match(
      await thumb.evaluate((image) => image.currentSrc),
      /thumbnails\/.+-(480|960)\.webp$/,
    );
    const original = await thumb.getAttribute("data-original");
    assert.ok(!requests.some((url) => url.endsWith("/" + original)));
    await click(".publication-thumb");
    assert.ok(
      (await page.locator("#publication-modal-content img").getAttribute("src")) === original,
    );
    await see("publication dialog");
    await page.keyboard.press("Escape");
    assert.equal(
      await page.evaluate(() => document.activeElement.matches(".publication-thumb")),
      true,
    );
    await page.goto(base + hash);
    await wait("#event-content .page");
    await page.reload();
    await wait("#event-content .page");
    await click("#back-events");
    await wait(".event-card");
    await page.goto(base + "panel/");
    await see("login");
    assert.equal(await page.locator("#pv").getAttribute("srcdoc"), null);
    await click("#login-submit");
    await wait("#login-user[aria-invalid=true]");
    await page.fill("#login-user", "test");
    await page.fill("#login-pass", "testing-only");
    await click("#login-submit");
    await wait("#edit:not([aria-busy]) h1");
    await see("editor");
    await checkAccountButton(page, true);
    assert.ok(apiCalls.includes("/users/avatars"));
    if (width === 320) {
      await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
      const fits = await page
        .locator(".editor-tools")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
      assert.ok(fits, "The event toolbar must reflow at 200% text size.");
      await page.evaluate(() => (document.documentElement.style.fontSize = ""));
    }
    await click("#file-trigger");
    await click("[data-action=sample]");
    await wait("#secs .sec");
    await see("blocks");
    await click("[data-action=seg][data-value=soon]");
    assert.equal(
      await page.locator("[data-action=seg][aria-pressed=true]").getAttribute("data-value"),
      "soon",
    );
    await click("[data-action=dup]");
    assert.equal(await page.locator("#secs .sec").count(), 6);
    await click("[data-action=del]");
    assert.equal(await page.locator("#secs .sec").count(), 5);
    await page.fill('[data-p="meta.title"]', "Cérémonie de la division");
    await page.fill('[data-p="card.icon"]', "🎙️");
    if (width < 1040) await click(".preview-toggle");
    const preview = page.frameLocator("#pv");
    await preview.locator(".page h1").filter({ hasText: "Cérémonie" }).waitFor();
    assert.equal(await page.locator("#pv").getAttribute("sandbox"), "allow-same-origin");
    assert.equal(await preview.locator("script").count(), 0);
    if (width >= 1040) {
      const heading = preview.locator(".page h1");
      await heading.evaluate(() => window.scrollTo(0, 400));
      await page.fill('[data-p="meta.title"]', "Cérémonie de la division MRD");
      await heading.filter({ hasText: "MRD" }).waitFor();
      assert.equal(await heading.evaluate(() => scrollY), 400);
      await heading.evaluate(() => window.scrollTo(0, 0));
      await click("[data-action=expand-preview]");
      await wait("#preview:modal");
      await click('[data-width="390"]');
      assert.equal((await eventLayout(preview)).width, 390);
      await page.keyboard.press("Escape");
      await wait("#preview:not(:modal)");
      await click('[data-width="1280"]');
    }
    const layout = await eventLayout(preview);
    assert.equal(layout.width, width >= 1040 ? 1280 : width);
    assert.equal(layout.theme, theme);
    assert.deepEqual(layout.fonts, [["Inter", layout.width <= 700 ? "unloaded" : "loaded"]]);
    if (width < 1040) await page.keyboard.press("Escape");
    else await click("#preview [data-action=toggle-preview]");
    await page.waitForSelector("#preview", { state: "hidden" });
    await click("#editor-pages-trigger");
    await wait("[data-action=editor-open]");
    await see("page picker");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#editor-pages-menu").isVisible(), false);
    const publication = page.waitForRequest(
      (r) => r.method() === "POST" && r.url().endsWith("/publish"),
    );
    await click("#publish");
    await page.waitForSelector("#publish:enabled");
    assert.ok(apiCalls.includes("/publish"));
    await comparePublication(browser, layout, (await publication).postDataJSON());
    await nav("publications");
    await see("publications");
    await click("#pub-create .form-launch");
    await page.fill("#pub-title","Essai de reprise");
    await page.setInputFiles("#pub-file", {
      name: "exemple.webp",
      mimeType: "image/webp",
      buffer: fs.readFileSync(path.join(root, "public/mrd.webp")),
    });
    await wait("#pub-preview img");
    await click(".form-sheet:visible .sheet-dismiss");
    await section("pub-online");
    await click("[data-tab=publications]");
    await see("online publications");
    await section("pub-create");
    await click("#pub-create .form-launch");
    assert.equal(await page.inputValue("#pub-title"),"Essai de reprise");
    assert.equal(await page.locator("#pub-preview img").isVisible(), true);
    await click("#pub-file-clear");
    await click(".form-sheet:visible .sheet-dismiss");
    await section("pub-online");
    await click(".publication-delete");
    await see("confirmation");
    await click(".confirm-dialog button[value=cancel]");
    assert.ok(!apiCalls.includes("/publication/delete"));
    await nav("portal");
    await see("portal");
    assert.equal(await page.locator("#portal-actions").isVisible(), width >= 950);
    if (width === 320) {
      await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
      const fits = await page.evaluate(() => {
        if (document.documentElement.scrollWidth > innerWidth) return false;
        return [...document.querySelectorAll(".portal-category-row")].every((row) => {
          const order = row.querySelector(".order-tools").getBoundingClientRect();
          const actions = row.querySelector(".row-tools").getBoundingClientRect();
          return order.bottom <= actions.top || order.right <= actions.left;
        });
      });
      assert.ok(fits, "Reordering and visibility controls must be separate at double text size");
      await page.evaluate(() => (document.documentElement.style.fontSize = ""));
    }
    const key = await page.locator("[data-category-row]").first().getAttribute("data-category-row");
    await click('[data-delta="1"]');
    assert.equal(
      await page.locator("[data-category-row]").nth(1).getAttribute("data-category-row"),
      key,
    );
    await section("portal-events");
    await see("portal events");
    assert.equal(await page.locator("#portal-actions").isVisible(), true);
    await click("[data-action=p-edit]");
    await wait("#edit .sec");
    assert.equal(
      await page.inputValue('[data-p="card.icon"]'),
      await page.evaluate(() => list[0].icon ?? ""),
    );
    await see("legacy editor");
    await nav("access");
    await section("access-stats");
    await wait(".visit-chart");
    await see("statistics");
    await click('[data-hours="72"]');
    await section("access-accounts");
    const picker = page.locator('.accreditation-manager[data-user-id="3"]');
    const toggle = picker.locator("summary");
    const save = picker.locator("[data-save]");
    const interagency = picker.getByText("Interagency", { exact: true });
    const accounts = apiCalls.filter((p) => p === "/users/list").length;
    await toggle.click();
    assert.equal(await page.locator(".form-sheet:visible").count(), 0);
    assert.equal(await picker.locator("input:visible").count(), 4);
    assert.ok(await picker.locator('input[value="Public Information"]').isDisabled());
    assert.ok(await save.isDisabled());
    await interagency.click();
    assert.equal(await picker.locator(".accreditation-count").textContent(), "2");
    await see("access");
    await page.keyboard.press("Escape");
    assert.ok(await toggle.evaluate((el) => el === document.activeElement));
    await toggle.press("Enter");
    await picker.locator("[data-reset]").click();
    await toggle.click();
    assert.ok(await save.isDisabled());
    assert.equal(await picker.locator("input:checked").count(), 1);
    await interagency.click();
    const sent = page.waitForRequest(
      (r) => r.method() === "POST" && r.url().endsWith("/users/accreditations"),
    );
    await save.click();
    assert.deepEqual((await sent).postDataJSON(), {
      id: "3",
      accreditations: ["Media Relations", "Interagency"],
    });
    await save.waitFor({ state: "hidden" });
    assert.equal(apiCalls.filter((p) => p === "/users/list").length, accounts);
    assert.equal(apiCalls.filter((p) => p === "/users/accreditations").length, 1);
    const account = page.locator(".access-user-card").filter({ has: picker });
    assert.equal(await account.locator(".accreditation-tag").count(), 2);
    await toggle.click();
    await interagency.click();
    await picker.locator("[data-reset]").click();
    assert.equal(await picker.locator("input:checked").count(), 2);
    await nav("logs");
    await see("logs");
    await nav("effectif");
    await click(".ws-edit-details .form-launch");
    await see("division");
    const sheet = page.locator(".form-sheet:visible");
    const grip = sheet.locator(".sheet-grip");
    if (width <= 820) {
      assert.equal(await grip.isVisible(), false);
      const submit = sheet.locator("button[type=submit]");
      await submit.scrollIntoViewIfNeeded();
      const bounds = await sheet.boundingBox();
      assert(bounds.width <= width && bounds.y >= 0);
      await sheet.locator(".sheet-fold").click();
      await wait(".form-sheet.folded");
      await sheet.locator(".sheet-fold").click();
    } else {
      const start = await sheet.boundingBox();
      await grip.click();
      const moved = await sheet.boundingBox();
      assert(moved.x !== start.x || moved.y !== start.y);
      assert(moved.x >= 0 && moved.x + moved.width <= width + 1);
      const handle = sheet.locator(".sheet-resize");
      const edge = await handle.boundingBox();
      await page.mouse.move(edge.x + 80, edge.y + 10);
      await page.mouse.down();
      await page.mouse.move(edge.x + 80, edge.y - 150);
      await page.mouse.up();
      const shorter = await sheet.boundingBox();
      assert.equal(shorter.height, moved.height - 160);
      await sheet.locator(".sheet-fold").click();
      const collapsed = await sheet.boundingBox();
      assert.equal(collapsed.x, shorter.x);
      assert.equal(collapsed.y, shorter.y);
      await grip.press("ArrowDown");
      await sheet.locator(".sheet-fold").click();
      const restored = await sheet.boundingBox();
      assert.equal(restored.y, shorter.y + 32);
      assert.equal(restored.height, shorter.height);
      await handle.press("ArrowUp");
      assert.equal((await sheet.boundingBox()).height, shorter.height - 24);
    }
    await click(".form-sheet:visible .sheet-dismiss");
    await click(".ws-tab[data-ws-tab=calendar]");
    await see("calendar");
    await click("[data-ws-action=view-event]:visible");
    await see("appointment");
    await click("[data-ws-action=edit-event]");
    await click(".form-sheet:visible .sheet-fold");
    await page.locator(".form-sheet.folded").waitFor();
    await click(".form-sheet.folded .sheet-fold");
    await click(".form-sheet:visible .sheet-dismiss");
    await click("[data-ws-action=new-event]");
    assert.equal(await page.locator("#ws-event-form [name=title]").inputValue(), "");
    await see("new appointment");
    await click("#ws-event-form button[type=submit]");
    await wait("#ws-event-form [aria-invalid=true]");
    await page.fill("#ws-event-form [name=title]","À reprendre");
    await page.keyboard.press("Escape");
    await click("[data-ws-action=new-event]");
    assert.equal(await page.inputValue("#ws-event-form [name=title]"),"À reprendre");
    await click(".form-sheet:visible footer button");
    assert.equal(await page.inputValue("#ws-event-form [name=title]"),"");
    await click(".form-sheet:visible .sheet-dismiss");
    await click(".ws-tab[data-ws-tab=tasks]");
    await click("[data-ws-action=new-task]");
    await click(".form-sheet:visible .sheet-dismiss");
    await click(".ws-report .form-launch");
    await see("tasks");
    await click(".form-sheet:visible .sheet-dismiss");
    await click("#profile-trigger");
    await click("[data-tab=profile]");
    await see("profile");
    await section("profile-security");
    await click("#profile-security .form-launch");
    await wait("#change-password-form");
    await see("password");
    await click(".form-sheet:visible .sheet-dismiss");
    await click("#theme-toggle");
    assert.notEqual(await page.locator("html").getAttribute("data-theme"), theme);
    await click("#profile-trigger");
    await click("[data-action=logout]");
    await wait("#login-screen");
    await see("logout");
    assert.deepEqual(faults, []);
    console.log("OK", width, theme);
  } finally {
    await ctx.close();
  }
}
async function checkPreviewRetry(browser) {
  const { ctx, page, apiCalls } = await setup(browser, 1280, "dark", true);
  try {
    await page.route(/\/public\/style\.css/, (route) => route.abort(), { times: 1 });
    await page.goto(base + "panel/");
    await page.waitForSelector("[data-action=retry-preview]");
    await page.click("[data-action=retry-preview]");
    await page.frameLocator("#pv").locator(".page h1").waitFor();
    await page.fill('[data-p="meta.title"]', "Nouvelle fiche");
    const title = page.frameLocator("#pv").locator(".page h1");
    await title.filter({ hasText: "Nouvelle fiche" }).waitFor();
    assert.equal(await title.evaluate((el) => getComputedStyle(el.parentElement).display), "grid");
    assert.ok(!apiCalls.includes("/stats/visit") && !apiCalls.includes("/publish"));
    console.log("OK preview recovery");
  } finally {
    await ctx.close();
  }
}
async function checkResponsiveMenus(browser) {
  const { ctx, page, faults } = await setup(browser, 390, "dark", true);
  try {
    await page.goto(base + "panel/");
    await page.waitForSelector("#edit h1");
    await page.focus('[data-p="meta.title"]');
    // Simulate the visual viewport shrinking above an on-screen keyboard.
    await page.evaluate(() => {
      Object.defineProperty(visualViewport, "height", {
        value: innerHeight - 300,
        configurable: true,
      });
      visualViewport.dispatchEvent(new Event("resize"));
    });
    assert.equal(await page.locator("#pages-menu").isVisible(), false);
    await page.evaluate(() => {
      delete visualViewport.height;
      visualViewport.dispatchEvent(new Event("resize"));
      document.activeElement.blur();
    });
    await page.tap("#pages-trigger");
    await page.waitForSelector("#menu-sheet:modal #pages-more");
    await audit(page, "phone more menu");
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForSelector("#menu-sheet", { state: "hidden" });
    assert.equal(await page.locator("#pages-menu [data-tab]:visible").count(), 6);
    await page.tap("#editor-pages-trigger");
    await page.waitForSelector("[data-action=editor-open]");
    await audit(page, "landscape page picker");
    await page.locator("[data-action=editor-open]").last().scrollIntoViewIfNeeded();
    await page.tap("#menu-sheet .round-btn");
    await page.waitForSelector("#editor-pages-menu", { state: "hidden" });
    await page.tap("#profile-trigger");
    await page.waitForSelector("#menu-sheet:modal #profile-menu");
    await page.setViewportSize({ width: 1040, height: 720 });
    await page.waitForSelector("#menu-sheet", { state: "hidden" });
    await checkAccountButton(page, true);
    await page.click("#profile-trigger");
    await page.waitForSelector(".profile-dropdown #profile-menu");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#profile-trigger").getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator("#profile-trigger:focus").count(), 1);
    // A failed download should always leave a working account button.
    await page.evaluate(async () => {
      currentUser.hasAvatar = true;
      avatarDataCache.set(String(currentUser.id), Promise.resolve(null));
      await applyProfileAvatar();
    });
    await checkAccountButton(page, false);
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [667, 375],
      [700, 400],
      [768, 1024],
      [1024, 768],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(
        () => getComputedStyle(document.getElementById("pages-menu")).position === "fixed",
      );
      const targets = page.locator("#pages-menu button:visible");
      await page.waitForFunction(
        (n) =>
          [...document.querySelectorAll("#pages-menu button")].filter((el) => el.offsetWidth)
            .length === n,
        width < 700 ? 4 : 6,
      );
      const ok = await targets.evaluateAll((items) =>
        items.every((button, i) => {
          const b = button.getBoundingClientRect();
          return (
            b.width >= 44 &&
            b.height >= 44 &&
            b.bottom <= innerHeight &&
            b.left >= 0 &&
            b.right <= innerWidth &&
            (!i || items[i - 1].getBoundingClientRect().right <= b.left) &&
            button.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
          );
        }),
      );
      assert.ok(ok, "Navigation targets must not overlap at width " + width);
    }
    const categories = Array.from({ length: 12 }, (_, i) => ({
      id: "custom-" + i,
      type: "publications",
      name: "Communications de la division et actualités " + i,
    }));
    await page.route("**/public/portal-settings.js", (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: "window.MRD_PORTAL_SETTINGS=" + JSON.stringify({ categories }),
      }),
    );
    await page.goto(base);
    await page.tap("#category-trigger");
    await page.waitForSelector("#categories:modal");
    await audit(page, "long category names");
    await page.tap("[data-category=custom-11]");
    assert.equal(await page.textContent("#category-name"), categories[11].name);
    await page.setViewportSize({ width: 320, height: 480 });
    await audit(page, "long selected category");
    assert.deepEqual(faults, []);
    console.log("OK responsive menus");
  } finally {
    await ctx.close();
  }
}
async function checkRole(browser, role) {
  const { ctx, page, faults } = await setup(browser, 390, "light", true, role);
  try {
    await page.goto(base + "panel/");
    await page.waitForSelector("#edit h1");
    await checkAccountButton(page, role === 1);
    await page.click("#pages-trigger");
    for (const tab of ["access", "logs"])
      assert.equal(await page.locator("[data-tab=" + tab + "]").isVisible(), role === 1);
    await page.keyboard.press("Escape");
    await page.click("[data-tab=effectif]");
    await page.waitForSelector(".ws-tabs");
    assert.equal(await page.locator(".ws-roster-form").count(), 0);
    await page.click(".ws-tab[data-ws-tab=calendar]");
    assert.equal(await page.locator("[data-ws-action=new-event]").isVisible(), role === 1);
    assert.deepEqual(faults, []);
    console.log("OK", members[role].role);
  } finally {
    await ctx.close();
  }
}
(async () => {
  const browser = await engine.launch({ executablePath: process.env.BROWSER_PATH || undefined });
  try {
    for (const [width, theme] of [
      [390, "dark"],
      [1440, "light"],
      [320, "light"],
      [820, "dark"],
    ])
      await check(browser, width, theme);
    await checkPreviewRetry(browser);
    await checkResponsiveMenus(browser);
    for (const role of [1, 2]) await checkRole(browser, role);
    console.log(scans, "accessibility and layout checks passed");
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
