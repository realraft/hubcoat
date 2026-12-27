import type { Page } from "@playwright/test";
import { iconFile, svg } from "../unit/helpers";
import { expect, test } from "./extension";
import { appliedTheme, bundle, fakeGitHub, fixtureFile, setApplied } from "./github";

const REPOSITORY = "https://github.com/owner/repo";

const icon = (name: string) => `<svg class="octicon octicon-${name}" viewBox="0 0 16 16" width="16" height="16"><path d="M0 0h16v16H0z"></path></svg>`;
const FOLDER = "file-directory-fill";
const OPEN = "file-directory-open-fill";

/** Rows as on GitHub's pages. */
const listRow = (path: string, name = "file", label = path) => {
  const link = `<div class="react-directory-filename-column">${icon(name)}<div><a title="${label}" href="/owner/repo/${name === FOLDER ? "tree" : "blob"}/main/${path}">${label}</a></div></div>`;
  return `<tr id="folder-row-0" data-name="${path}"><td class="small" hidden>${link}</td><td class="large">${link}</td><td>Last commit message</td></tr>`;
};
const treeRow = (path: string, name = "file", { inside = "", suffix = "-item", label = path.split("/").at(-1) } = {}) =>
  `<li id="${path}${suffix}" role="treeitem" data-name="${path}"><div><div><svg class="octicon octicon-chevron-right" width="12" height="12"></svg></div><div style="display: flex; gap: 8px"><div></div><div style="display: flex">${icon(name)}</div><span style="flex: 1 1 auto"><span>${label}</span></span></div></div>${inside && `<ul role="group">${inside}</ul>`}</li>`;
const resultRow = (path: string) =>
  `<a role="option" href="/owner/repo/blob/main/${path}" data-name="result ${path}"><div><div>${icon("file")}${path.replace("/", "/\u200b")}</div></div><div class="sr-only">Go to file</div></a>`;

const PARENT = `<tr id="folder-row-0" data-name=".."><td colspan="3"><h3>parent directory</h3><a aria-label="Parent directory" href="/owner/repo/tree/main/a"><div>${icon(FOLDER)}..</div></a></td></tr>`;

const PICTURES = ["file", "folder", "open", "js", "dts", "package", "src", "src-open", "workflow", "light"];
const iconDefinitions = Object.fromEntries(PICTURES.map((name) => [name, { iconPath: `./${name}.svg` }]));
const files = Object.fromEntries(PICTURES.map((name, index) => [`icons/${name}.svg`, svg(`<rect id="${name}" width="16" height="16" fill="rgb(255,0,${index})"/>`)]));
const PACK = {
  iconDefinitions, file: "file", folder: "folder", folderExpanded: "open",
  fileNames: { "package.json": "package" }, fileExtensions: { js: "js", "d.ts": "dts", "workflows/yml": "workflow" },
  folderNames: { src: "src" }, folderNamesExpanded: { src: "src-open" },
  light: { fileExtensions: { js: "light" } },
};

const upload = async (file: File) => ({ name: file.name, mimeType: "application/octet-stream", buffer: Buffer.from(await file.arrayBuffer()) });

/** Imports a pack and uses it. */
async function importIcons(popup: Page, pack: Record<string, unknown> = PACK, more: Record<string, unknown> = {}): Promise<void> {
  await popup.locator("#file").setInputFiles(await upload(iconFile(pack, { ...files, ...more })));
  const imported = popup.locator("#icon-packs .use:not(#github-icons)");
  await imported.click();
  await expect(imported).toHaveAttribute("aria-current", "true");
  // The click shows right away, but new pages only have the icons once it is saved.
  await expect.poll(() => popup.evaluate(async () => (await chrome.storage.local.get("iconPackId")).iconPackId)).toBeTruthy();
}

/** The id inside the picture that each named row shows, or "GitHub" for GitHub's own icon. */
const shown = (page: Page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll<HTMLElement>("[data-name]")].map((row) => {
  const icons = [...row.querySelectorAll("svg:not(.octicon-chevron-right)")].filter((icon) => icon.closest("[data-name]") === row);
  const pictures = icons.map((icon) => {
    const picture = /id="([\w-]+)"/.exec(decodeURIComponent(getComputedStyle(icon).backgroundImage))?.[1];
    const original = getComputedStyle(icon.firstElementChild!).display !== "none";
    return picture ? (original ? `both ${picture}` : picture) : original ? "GitHub" : "nothing";
  });
  return [row.dataset.name, [...new Set(pictures)].join(" and ")];
})));

const PAGE = `
  <table><tbody>
    ${PARENT}${listRow(".agents/src", FOLDER)}${listRow("docs", FOLDER)}
    ${listRow("package.json")}${listRow("a%20b.JS", "file", "a b.JS")}${listRow("index.d.ts")}${listRow("LICENSE")}
    ${listRow("link.js", "file-symlink-file")}${listRow("module", "file-submodule")}
  </tbody></table>
  <ul role="tree">
    ${treeRow("lib", OPEN, { inside: treeRow("lib/src", OPEN, { inside: treeRow("lib/src/main.js") + treeRow("lib/src/ci.yml") }) })}
    ${treeRow("workflows", FOLDER)}${treeRow("workflows/ci.yml")}
  </ul>
  <ul role="tree">${treeRow("changes/src", OPEN, { suffix: "", label: "changes/src", inside: treeRow("changes/src/a.js", "file-diff", { suffix: "" }) + treeRow("b.js", "file-added", { suffix: "" }) })}</ul>
  <div role="listbox">${resultRow("package.json")}${resultRow("test/a.js")}</div>
  <button data-name="button">${icon("file")}Rich diff</button><a data-name="browse" href="/owner/repo/tree/main">${icon("file-code")}Browse files</a>`;

const SHOWN = {
  "..": "folder", ".agents/src": "src", docs: "folder", "package.json": "package", "a%20b.JS": "js", "index.d.ts": "dts", LICENSE: "file",
  "link.js": "GitHub", module: "GitHub",
  lib: "open", "lib/src": "src-open", "lib/src/main.js": "js", "lib/src/ci.yml": "file", workflows: "folder", "workflows/ci.yml": "workflow",
  "changes/src": "src-open", "changes/src/a.js": "js", "b.js": "js",
  "result package.json": "package", "result test/a.js": "js",
  button: "GitHub", browse: "GitHub",
};

async function openPage(popup: Page, body = PAGE, mode = "dark"): Promise<Page> {
  await fakeGitHub(popup.context(), mode, { body });
  const page = await popup.context().newPage();
  await page.goto(REPOSITORY);
  await popup.bringToFront();
  return page;
}

test("shows the pack's icons for files and folders wherever they are listed, and leaves other icons alone", async ({ popup }) => {
  const page = await openPage(popup);
  const boxes = () => page.locator("svg").evaluateAll((icons) => icons.map((icon) => JSON.stringify(icon.getBoundingClientRect())));
  const html = () => page.evaluate(() => document.documentElement.outerHTML);
  const [boxesBefore, htmlBefore] = [await boxes(), await html()];
  expect(new Set(Object.values(await shown(page)))).toEqual(new Set(["GitHub"]));

  await importIcons(popup);
  await expect.poll(() => shown(page)).toEqual(SHOWN);
  expect(await boxes()).toEqual(boxesBefore);

  // Afterwards the page is exactly as it was.
  await popup.locator("#github-icons").click();
  await expect.poll(async () => new Set(Object.values(await shown(page)))).toEqual(new Set(["GitHub"]));
  expect(await html()).toBe(htmlBefore);
  await popup.locator("#icon-pack-0").click();
  await expect.poll(() => shown(page)).toEqual(SHOWN);
  await popup.getByRole("button", { name: "Remove Mine" }).click();
  await expect.poll(html).toBe(htmlBefore);
});

const CHANGES = `<style>:root { --fgColor-success: rgb(0, 128, 0); --fgColor-attention: rgb(200, 150, 0); --fgColor-danger: rgb(200, 0, 0); --fgColor-muted: rgb(90, 90, 90); }</style>
  <ul role="tree">${treeRow("src", OPEN, { suffix: "", inside: ["added", "diff", "removed", "moved"].map((change) => treeRow(`src/${change}.js`, `file-${change}`, { suffix: "" })).join("") })}</ul>
  <table>${listRow("a.js")}</table><button data-name="button">${icon("file-diff")}Files changed</button>`;
const ICONS = { src: "src-open", "src/added.js": "js", "src/diff.js": "js", "src/removed.js": "js", "src/moved.js": "js", "a.js": "js", button: "GitHub" };
const SIGNS = {
  "src/added.js": { color: "rgb(0, 128, 0)", shape: "M5 1v8M1 5h8" },
  "src/diff.js": { color: "rgb(200, 150, 0)", shape: "M5 .8v5.6M2.2 3.6h5.6M2.2 9h5.6" },
  "src/removed.js": { color: "rgb(200, 0, 0)", shape: "M1 5h8" },
  "src/moved.js": { color: "rgb(90, 90, 90)", shape: "M1 5h8M5.8 1.8 9 5 5.8 8.2" },
};
const signsAt = (place: "icon" | "end") => Object.fromEntries(Object.entries(SIGNS).map(([name, sign]) => [name, { ...sign, place, size: "10px 10px" }]));

/** The sign that each row has, and whether it belongs to the icon or to the end of the row. */
const signs = (page: Page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll<HTMLElement>("*")].flatMap((element) => {
  const style = getComputedStyle(element, "::after");
  if (style.content === "none") return [];
  const shape = / d="([^"]*)"/.exec(decodeURIComponent(style.maskImage))?.[1];
  const place = element.querySelector(":scope > svg") ? "icon" : "end";
  return [[element.closest<HTMLElement>("[data-name]")!.dataset.name, { color: style.backgroundColor, shape, place, size: `${style.width} ${style.height}` }]];
})));
const setting = (popup: Page, name: string) => popup.getByRole("checkbox", { name });
const IN_CHANGES = "Use in pull requests and commits";
const AT_END = "Show + and − at the end of the row";

test("changed files have the pack's icon with a sign, as the settings say", async ({ popup }) => {
  await importIcons(popup);
  const page = await openPage(popup, CHANGES);
  const names = () => page.locator("li li span > span").evaluateAll((all) => all.map((name) => name.getBoundingClientRect().x));
  await expect.poll(() => shown(page)).toEqual(ICONS);
  expect(await signs(page)).toEqual(signsAt("icon"));
  const beside = await names();
  await page.emulateMedia({ forcedColors: "active" });
  const systemText = await page.evaluate(() => {
    document.body.style.color = "CanvasText";
    return getComputedStyle(document.body).color;
  });
  expect(await signs(page)).toEqual(Object.fromEntries(Object.entries(signsAt("icon")).map(([name, sign]) => [name, { ...sign, color: systemText }])));
  await page.emulateMedia({ forcedColors: "none" });

  await setting(popup, AT_END).check();
  await expect.poll(() => signs(page)).toEqual(signsAt("end"));
  expect(await shown(page)).toEqual(ICONS);
  const atEnd = await names();
  expect(beside).toEqual(atEnd.map((x) => x + 14));

  await setting(popup, IN_CHANGES).uncheck();
  await expect.poll(() => signs(page)).toEqual({});
  expect(await shown(page)).toEqual({ ...ICONS, ...Object.fromEntries(Object.keys(SIGNS).map((name) => [name, "GitHub"])) });
  // The names are where GitHub has them.
  expect(await names()).toEqual(atEnd);
  await page.reload();
  await expect.poll(() => shown(page)).toMatchObject({ "a.js": "js", "src/diff.js": "GitHub" });

  await setting(popup, IN_CHANGES).check();
  await expect.poll(() => signs(page)).toEqual(signsAt("end"));
});

test("the settings also count on GitHub's older page for pull requests, which has a sign of its own", async ({ popup }) => {
  await importIcons(popup);
  // Arrives in two parts, as on a slow connection, so that the sign is missing at first.
  const page = await openPage(popup, `<ul role="tree">${treeRow("src", OPEN, { inside: '<div id="older"></div>' })}</ul>
    <ul role="tree">${treeRow("a.js")}</ul>`);
  await setting(popup, IN_CHANGES).uncheck();
  await page.evaluate(async ({ file, sign }) => {
    document.querySelector("#older")!.innerHTML = `<li id="file-tree-item-diff-1" role="treeitem" data-name="older.js" data-tree-entry-type="file"><a href="#diff-1"><span>${file}</span><span>older.js</span><span class="sign"></span></a></li>`;
    await new Promise(requestAnimationFrame);
    document.querySelector(".sign")!.innerHTML = sign;
  }, { file: icon("file"), sign: '<svg class="octicon octicon-diff-modified"><path></path></svg>' });
  await expect.poll(() => shown(page)).toEqual({ src: "src-open", "older.js": "GitHub", "a.js": "js" });
  await setting(popup, IN_CHANGES).check();
  await expect.poll(() => shown(page)).toEqual({ src: "src-open", "older.js": "js and GitHub", "a.js": "js" });
  expect(await signs(page)).toEqual({});
  await setting(popup, IN_CHANGES).uncheck();
  await expect.poll(() => shown(page)).toEqual({ src: "src-open", "older.js": "GitHub", "a.js": "js" });
});

test("a changed file for which the pack has no icon keeps GitHub's, without a second sign", async ({ popup }) => {
  await importIcons(popup, { iconDefinitions, fileExtensions: { ts: "js" } });
  const page = await openPage(popup, `${CHANGES}<ul role="tree">${treeRow("b.ts", "file-added", { suffix: "" })}</ul>`);
  await expect.poll(() => shown(page)).toMatchObject({ "b.ts": "js", "src/diff.js": "GitHub" });
  expect(Object.keys(await signs(page))).toEqual(["b.ts"]);
});

test("with GitHub's own icons, the settings are grayed out, and whatever they are, the page is untouched", async ({ popup }) => {
  const page = await openPage(popup, CHANGES);
  const html = () => page.evaluate(() => document.documentElement.outerHTML);
  const before = await html();
  const settings = [setting(popup, IN_CHANGES), setting(popup, AT_END)];
  const untouched = async () => {
    for (const each of settings) await expect(each).toBeDisabled();
    // Time for a wrong change to arrive.
    await page.waitForTimeout(150);
    expect(await html()).toBe(before);
    expect(await signs(page)).toEqual({});
  };
  await popup.getByRole("tab", { name: "File icons" }).click();
  await untouched();

  await importIcons(popup);
  await expect(settings[0]!).toBeEnabled();
  await popup.locator("#github-icons").click();
  await untouched();
  // A click on a grayed out setting does nothing.
  for (const each of settings) await each.click({ force: true });
  expect(await popup.evaluate(async () => (await chrome.storage.local.get("iconSettings")).iconSettings)).toEqual({ changedFiles: true, signAtEnd: false });

  // Even if they are changed in another window at that moment.
  for (const changedFiles of [false, true]) {
    for (const signAtEnd of [true, false]) {
      await popup.evaluate((iconSettings) => chrome.storage.local.set({ iconSettings }), { changedFiles, signAtEnd });
      await untouched();
    }
  }
  await page.reload();
  await untouched();
});

test("keeps up with GitHub: new rows, folders that open, rows used for another file, and a removed style", async ({ popup }) => {
  await importIcons(popup);
  const page = await openPage(popup, `<ul role="tree">${treeRow("src", FOLDER)}</ul><div role="listbox">${resultRow("a.js")}</div><main></main>`);
  await expect.poll(() => shown(page)).toEqual({ src: "src", "result a.js": "js" });

  await page.evaluate((row) => { document.querySelector("main")!.innerHTML = `<table>${row}</table>`; }, listRow("package.json"));
  expect(await shown(page)).toMatchObject({ "package.json": "package" });

  // GitHub replaces the icon of a folder. Changing only its class would work too.
  await page.evaluate((open) => { document.querySelector("li svg:not(.octicon-chevron-right)")!.outerHTML = open; }, icon(OPEN));
  expect(await shown(page)).toMatchObject({ src: "src-open" });
  await page.evaluate((name) => document.querySelector("li svg:not(.octicon-chevron-right)")!.setAttribute("class", `octicon octicon-${name}`), FOLDER);
  expect(await shown(page)).toMatchObject({ src: "src" });
  await page.evaluate(() => document.querySelector("li svg:not(.octicon-chevron-right)")!.setAttribute("class", "octicon octicon-file-submodule"));
  expect(await shown(page)).toMatchObject({ src: "GitHub" });

  // The search results keep their elements while the user types.
  await page.evaluate(() => {
    const row = document.querySelector<HTMLAnchorElement>("[role=option]")!;
    row.querySelector("svg")!.nextSibling!.textContent = "index.d.ts";
    row.setAttribute("href", "/owner/repo/blob/main/index.d.ts");
  });
  expect(await shown(page)).toMatchObject({ "result a.js": "dts" });

  await page.evaluate(() => document.querySelectorAll("html > style").forEach((style) => style.remove()));
  await expect.poll(() => shown(page)).toMatchObject({ "result a.js": "dts", "package.json": "package" });
});

test("another pack, and a new version of the one in use, reach open pages", async ({ popup }) => {
  const page = await openPage(popup, `<table>${listRow("README.md")}${listRow("src", FOLDER)}</table>`);
  const pictures = () => page.locator("td:visible svg").evaluateAll((icons) => icons.map((icon) => getComputedStyle(icon).backgroundImage));
  await popup.locator("#file").setInputFiles(fixtureFile("catppuccin-icons"));
  await popup.getByRole("button", { name: "Catppuccin Mocha", exact: true }).click();
  await expect.poll(async () => (await pictures())[0]).toContain("svg");
  const mocha = await pictures();
  await popup.getByRole("button", { name: "Catppuccin Latte", exact: true }).click();
  await expect.poll(pictures).not.toEqual(mocha);
  await popup.getByRole("button", { name: "Catppuccin Mocha", exact: true }).click();
  await expect.poll(pictures).toEqual(mocha);

  await popup.getByRole("button", { name: "Remove Catppuccin Mocha" }).click();
  await expect.poll(pictures).toEqual(["none", "none"]);
  for (const name of ["Frappé", "Latte", "Macchiato"]) {
    const remove = popup.getByRole("button", { name: `Remove Catppuccin ${name}` });
    await remove.press("Enter");
    await expect(remove).toHaveCount(0);
  }
  await importIcons(popup);
  await expect.poll(() => shown(page)).toEqual({ "README.md": "file", src: "src" });
  await importIcons(popup, { ...PACK, file: "dts" });
  await expect.poll(() => shown(page)).toEqual({ "README.md": "dts", src: "src" });
});

test("follows whether the page is light or dark, with and without a theme", async ({ popup }) => {
  await importIcons(popup);
  const page = await openPage(popup, `<table>${listRow("a.js")}${listRow("a.d.ts")}</table>`, "auto");
  const [LIGHT, DARK] = [{ "a.js": "light", "a.d.ts": "dts" }, { "a.js": "js", "a.d.ts": "dts" }];
  const set = (name: string, value: string) => page.evaluate(([name, value]) => document.documentElement.setAttribute(name!, value!), [name, value]);

  for (const [colorScheme, expected] of [["dark", DARK], ["light", LIGHT], ["dark", DARK]] as const) {
    await page.emulateMedia({ colorScheme });
    await expect.poll(() => shown(page), colorScheme).toEqual(expected);
  }
  await set("data-color-mode", "light");
  await expect.poll(() => shown(page)).toEqual(LIGHT);
  // GitHub lets people choose a dark theme for its light mode.
  await set("data-light-theme", "dark_dimmed");
  await expect.poll(() => shown(page)).toEqual(DARK);
  await setApplied(popup, await appliedTheme("catppuccin", "Catppuccin Latte"));
  await expect.poll(() => shown(page)).toEqual(LIGHT);
  await setApplied(popup, await appliedTheme("dracula", "Dracula Theme"));
  await expect.poll(() => shown(page)).toEqual(DARK);
  await setApplied(popup, { light: await appliedTheme("catppuccin", "Catppuccin Latte"), dark: await appliedTheme("dracula", "Dracula Theme") });
  for (const [colorScheme, expected] of [["light", LIGHT], ["dark", DARK], ["light", LIGHT], ["dark", DARK]] as const) {
    await page.emulateMedia({ colorScheme });
    await expect.poll(() => shown(page), `theme for ${colorScheme}`).toEqual(expected);
  }
  await setApplied(popup, null);
  await set("data-light-theme", "light");
  await expect.poll(() => shown(page)).toEqual(LIGHT);
});

test("GitHub's icon is never seen first, on a new page or in rows that are added", async ({ popup }) => {
  await importIcons(popup);
  await fakeGitHub(popup.context(), "dark", {
    body: `<table>${listRow("package.json")}${listRow("src", FOLDER)}</table><main></main>`,
    head: `<script>
      window.seen = [];
      (function record() {
        if (document.body && getComputedStyle(document.documentElement).visibility === "visible")
          for (const icon of document.querySelectorAll("svg")) seen.push(getComputedStyle(icon).backgroundImage !== "none" && getComputedStyle(icon.firstElementChild).display === "none");
        requestAnimationFrame(record);
      })();
    </script>`,
  });
  const page = await popup.context().newPage();
  await page.goto(REPOSITORY);
  await page.evaluate(async (rows) => {
    for (const row of rows) {
      await new Promise(requestAnimationFrame);
      document.querySelector("main")!.insertAdjacentHTML("beforeend", `<table>${row}</table>`);
    }
    for (let frame = 0; frame < 5; frame++) await new Promise(requestAnimationFrame);
  }, [listRow("a.js"), listRow("b.d.ts"), listRow("c")]);
  const seen = await page.evaluate(() => (window as unknown as { seen: boolean[] }).seen);
  expect(seen.length).toBeGreaterThan(20);
  expect(seen).not.toContain(false);
});

test("a new picture is drawn in the first frame that has its row", async ({ popup }) => {
  await importIcons(popup);
  await fakeGitHub(popup.context(), "light", { body: "<main></main>" });
  const page = await popup.context().newPage();
  await page.setViewportSize({ width: 200, height: 100 });
  await page.goto(REPOSITORY);
  const session = await page.context().newCDPSession(page);
  const frames: string[] = [];
  session.on("Page.screencastFrame", ({ data, sessionId }) => {
    frames.push(data);
    void session.send("Page.screencastFrameAck", { sessionId });
  });
  // Something has to move all the time, or the browser leaves out frames.
  await page.evaluate(() => {
    const mover = document.body.appendChild(document.createElement("i"));
    mover.style.cssText = "position: fixed; right: 0; width: 9px; height: 9px; background: blue";
    (function move(time: number) {
      mover.style.top = `${(time / 5) % 80}px`;
      requestAnimationFrame(move);
    })(0);
  });
  await session.send("Page.startScreencast", { format: "png", everyNthFrame: 1 });
  await expect.poll(() => frames.length).toBeGreaterThan(5);
  // A green row, so that the frames with it can be told from the ones before.
  await page.evaluate((row) => {
    document.querySelector("main")!.innerHTML = `<table style="position: fixed; inset: 0 20px 0 0; background: rgb(0, 255, 0)">${row}</table>`;
  }, listRow("package.json"));
  const before = frames.length;
  await expect.poll(() => frames.length).toBeGreaterThan(before + 20);
  await session.send("Page.stopScreencast");
  const colors = await page.evaluate((frames) => Promise.all(frames.map(async (frame) => {
    const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${frame}`)).blob());
    const context = new OffscreenCanvas(picture.width, picture.height).getContext("2d")!;
    context.drawImage(picture, 0, 0);
    const { data } = context.getImageData(0, 0, picture.width, picture.height);
    const has = (red: number, green: number) => data.some((_, at) => at % 4 === 0 && data[at] === red && data[at + 1] === green && data[at + 2]! < 20);
    return { row: has(0, 255), icon: has(255, 0) };
  })), frames);
  const withRow = colors.filter(({ row }) => row);
  expect(withRow.length).toBeGreaterThan(10);
  expect(withRow.filter(({ icon }) => !icon)).toEqual([]);
});

test("a pack that cannot be read leaves GitHub's icons, without holding up the page", async ({ popup }) => {
  await importIcons(popup);
  await popup.evaluate(async () => {
    const [key] = Object.keys(await chrome.storage.local.get()).filter((name) => name.startsWith("icons:"));
    await chrome.storage.local.set({ [key!]: "bm90IGljb25z" });
  });
  await fakeGitHub(popup.context(), "dark", { body: `<table>${listRow("package.json")}</table>` });
  const page = await popup.context().newPage();
  const reported = page.waitForEvent("console", (message) => message.text().includes("could not read the file icons"));
  await page.goto(REPOSITORY);
  await reported;
  await expect(page.locator("a:visible")).toHaveText("package.json");
  expect(await shown(page)).toEqual({ "package.json": "GitHub" });
});

test("a page that arrives in parts has the icons for the whole names", async ({ context, popup }) => {
  await importIcons(popup);
  // The page goes on once the pack is there. After that, each script lets the extension see the page as far as it has arrived.
  await fakeGitHub(context, "dark", {
    head: '<script src="/wait.js"></script>',
    body: `<ul role="tree">${treeRow("a.js").replace("<span style", "<script></script><span style")}${treeRow("b.json", "file", { label: "b.js<script></script>on" })}</ul>`,
  });
  await context.route("https://github.com/wait.js", async (route) => {
    await new Promise((done) => setTimeout(done, 500));
    await route.fulfill({ contentType: "text/javascript", body: "" });
  });
  const page = await context.newPage();
  await page.goto(REPOSITORY);
  await expect.poll(() => shown(page)).toEqual({ "a.js": "js", "b.json": "file" });
});

test("an older read that takes longer does not replace the pack chosen after it", async ({ context }) => {
  await fakeGitHub(context, "dark", { body: `<table><tbody>${listRow("LICENSE")}</tbody></table>` });
  const page = await context.newPage();
  await page.goto(REPOSITORY);
  // Runs the page script with a stand-in for extension storage, in which each read ends when the test says so.
  await page.evaluate(await bundle(`
    import { startIcons } from "./src/content/icons";
    window.reads = [];
    startIcons(document.documentElement, {
      read: () => new Promise((resolve) => window.reads.push(resolve)),
      onChange: (listener) => { window.change = listener; },
    });`));
  const finishRead = (index: number, id: string) => page.evaluate(([index, picture]) => {
    const names = { file: 0, fileNames: {}, fileExtensions: {}, folderNames: {}, openFolderNames: {}, languages: {} };
    const pack = { pictures: [picture], names };
    (window as unknown as { reads: ((shown: unknown) => void)[] }).reads[index]!({ pack, settings: { changedFiles: true, signAtEnd: false } });
  }, [index, svg(`<rect id="${id}"/>`)] as const);
  await page.evaluate(() => (window as unknown as { change(): void }).change());
  await finishRead(1, "newer");
  expect(await shown(page)).toEqual({ LICENSE: "newer" });
  await finishRead(0, "older");
  expect(await shown(page)).toEqual({ LICENSE: "newer" });
});

test("nothing in a pack runs, loads anything or reaches the rest of the page", async ({ context, popup }) => {
  const requests: string[] = [];
  context.on("request", (request) => requests.push(request.url()));
  const attack = `<script>document.title = "broken"; fetch("https://example.com/script")</script>
    <image href="https://example.com/image.png" width="16" height="16"/><style>@import "https://example.com/style.css"; * { display: none }</style>
    <foreignObject width="16" height="16"><img xmlns="http://www.w3.org/1999/xhtml" src="x" onerror="parent.document.title = 'broken'"/></foreignObject>`;
  const name = `") } body { display: none } x{y:url("https://example.com/name`;
  const page = await openPage(popup, `<table>${listRow("a.js")}${listRow("README")}</table>`);
  await importIcons(popup, {
    iconDefinitions: { [name]: { iconPath: "./attack.svg" }, js: { iconPath: "./quote.svg" } },
    file: name, fileNames: { [name]: name, "<img src=x onerror=alert(1)>": name }, fileExtensions: { js: "js" },
  }, { "icons/attack.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" onload="document.title='broken'"><rect id="attack" width="16" height="16"/>${attack}</svg>`, "icons/quote.svg": `${svg('<rect id="quote"/>')}") } body { display: none }` });
  await expect.poll(() => shown(page)).toEqual({ "a.js": "quote", README: "attack" });
  await page.bringToFront();
  await page.waitForTimeout(500);
  for (const each of [page, popup]) {
    await expect(each).not.toHaveTitle("broken");
    await expect(each.locator("body")).toBeVisible();
  }
  expect(requests.filter((url) => url.includes("example.com"))).toEqual([]);
});

test("a folder with 500 files takes hardly any longer", async ({ popup }) => {
  // Only takes this long if the first rounds are over the limit.
  test.slow();
  await popup.locator("#file").setInputFiles(fixtureFile("material-icons"));
  await popup.locator("#icon-pack-0").click();
  await expect(popup.locator("#icon-pack-0")).toHaveAttribute("aria-current", "true");
  const extensions = ["js", "ts", "md", "json", "css", "py", "go", "rs", "html", "yml"];
  const rows = Array.from({ length: 500 }, (_, index) => listRow(`file-${index}.${extensions[index % 10]}`)).join("");
  const page = await openPage(popup, "<main></main>");
  await page.bringToFront();
  const time = () => page.evaluate(async (rows) => {
    const times: number[] = [];
    for (let run = 0; run < 7; run++) {
      const main = document.querySelector("main")!;
      main.replaceChildren();
      await new Promise(requestAnimationFrame);
      const start = performance.now();
      main.innerHTML = `<table>${rows}</table>`;
      // The icons are changed before this goes on.
      await new Promise((resolve) => setTimeout(resolve));
      times.push(performance.now() - start);
    }
    // Other tests run at the same time and can only make it slower, so the fastest run says the most.
    return Math.min(...times);
  }, rows);
  await expect.poll(() => page.evaluate(() => document.querySelectorAll("html > style").length)).toBeGreaterThan(0);
  let [withPack, without] = [Infinity, Infinity];
  // Compared with the time that the browser needs for the rows, which also depends on the computer.
  const ratio = () => withPack / without;
  // In turns, so that a busy moment of the computer does not only count for one of them. If the moment lasts longer than
  // three rounds, more of them follow. Icons that are really slow are over the limit in every round.
  for (let round = 0; round < 3 || (ratio() >= 2 && round < 12); round++) {
    withPack = Math.min(withPack, await time());
    await expect(page.locator("svg[data-hubcoat-icon]")).toHaveCount(1000);
    await popup.locator("#github-icons").evaluate((button: HTMLButtonElement) => button.click());
    await expect(page.locator("svg[data-hubcoat-icon]")).toHaveCount(0);
    without = Math.min(without, await time());
    await popup.locator("#icon-pack-0").evaluate((button: HTMLButtonElement) => button.click());
    await expect(page.locator("svg[data-hubcoat-icon]")).toHaveCount(1000);
  }
  test.info().annotations.push({ type: "milliseconds", description: `${withPack.toFixed(1)} with a pack, ${without.toFixed(1)} without` });
  expect(ratio()).toBeLessThan(2);
});
