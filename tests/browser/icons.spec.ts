import type { Page } from "@playwright/test";
import { iconFile, svg } from "../unit/helpers";
import { expect, test } from "./extension";
import { appliedTheme, fakeGitHub, fixtureFile, setApplied } from "./github";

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
  `<li id="${path}${suffix}" role="treeitem" data-name="${path}"><div><div><svg class="octicon octicon-chevron-right" width="12" height="12"></svg></div><div><div></div><div>${icon(name)}</div><span><span>${label}</span></span></div></div>${inside && `<ul role="group">${inside}</ul>`}</li>`;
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

async function importIcons(popup: Page, pack: Record<string, unknown> = PACK, more: Record<string, unknown> = {}): Promise<void> {
  await popup.locator("#file").setInputFiles(await upload(iconFile(pack, { ...files, ...more })));
  await expect(popup.locator("#icon-packs .use:not(#github-icons)")).toHaveCount(1);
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
  "changes/src": "src-open", "changes/src/a.js": "GitHub", "b.js": "GitHub",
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
  await expect.poll(async () => (await pictures())[0]).toContain("svg");
  const mocha = await pictures();
  await popup.getByRole("button", { name: "Catppuccin Latte", exact: true }).click();
  await expect.poll(pictures).not.toEqual(mocha);
  await popup.getByRole("button", { name: "Catppuccin Mocha", exact: true }).click();
  await expect.poll(pictures).toEqual(mocha);

  await popup.getByRole("button", { name: "Remove Catppuccin Mocha" }).click();
  await expect.poll(pictures).toEqual(["none", "none"]);
  for (const name of ["Frappé", "Latte", "Macchiato"]) await popup.getByRole("button", { name: `Remove Catppuccin ${name}` }).click();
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
  await popup.locator("#file").setInputFiles(fixtureFile("material-icons"));
  await expect(popup.locator("#icon-pack-0")).toBeVisible();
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
  const withPack = await time();
  expect(await page.locator("svg[data-hubcoat-icon]").count()).toBe(1000);
  await popup.locator("#github-icons").evaluate((button: HTMLButtonElement) => button.click());
  await expect(page.locator("svg[data-hubcoat-icon]")).toHaveCount(0);
  const without = await time();
  test.info().annotations.push({ type: "milliseconds", description: `${withPack.toFixed(1)} with a pack, ${without.toFixed(1)} without` });
  // Compared with the time that the browser needs for the rows, which also depends on the computer.
  expect(withPack / without).toBeLessThan(2);
});
