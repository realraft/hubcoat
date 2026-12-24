import { importThemeJson, importVsix } from "./themes/import";
import { ThemeStore, type ThemeState } from "./themes/store";

const form = requireElement<HTMLFormElement>("#import-form");
const fileInput = requireElement<HTMLInputElement>("#theme-file");
const importButton = requireElement<HTMLButtonElement>("#import-button");
const activeThemeSelect = requireElement<HTMLSelectElement>("#active-theme");
const themeList = requireElement<HTMLUListElement>("#theme-list");
const status = requireElement<HTMLParagraphElement>("#status");

const store = new ThemeStore();

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void importSelectedFile().catch((error: unknown) => showError("Import failed", error));
});

activeThemeSelect.addEventListener("change", () => {
  const selectedId = activeThemeSelect.value || null;
  void store
    .select(selectedId)
    .then(() => renderThemes())
    .then(() => setStatus(selectedId ? "Theme selected." : "GitHub's native styling is selected."))
    .catch((error: unknown) => showError("Could not select the theme", error));
});

void renderThemes().catch((error: unknown) => showError("Could not load saved themes", error));

async function importSelectedFile(): Promise<void> {
  const file = fileInput.files?.[0];
  if (!file) {
    throw new Error("Choose a .json or .vsix file first.");
  }

  importButton.disabled = true;
  setStatus("Importing theme...");
  try {
    const filename = file.name.toLowerCase();
    let themes: ThemeState["themes"];
    let warnings: string[] = [];

    if (filename.endsWith(".vsix")) {
      const result = await importVsix(await file.arrayBuffer());
      themes = result.themes;
      warnings = result.errors;
    } else if (filename.endsWith(".json")) {
      themes = [importThemeJson(await file.text())];
    } else {
      throw new Error("Unsupported file type. Choose a .json or .vsix theme file.");
    }

    await store.add(themes);
    fileInput.value = "";
    await renderThemes();
    setStatus(
      warnings.length > 0
        ? `Imported ${themes.length} theme(s). Some package entries were skipped: ${warnings.join(" ")}`
        : `Imported ${themes.length} theme(s). Select one to apply it on GitHub.`,
    );
  } finally {
    importButton.disabled = false;
  }
}

async function renderThemes(): Promise<void> {
  const state = await store.getState();
  activeThemeSelect.replaceChildren();

  const noThemeOption = document.createElement("option");
  noThemeOption.value = "";
  noThemeOption.textContent = "No theme selected";
  activeThemeSelect.append(noThemeOption);

  themeList.replaceChildren();
  for (const theme of state.themes) {
    const option = document.createElement("option");
    option.value = theme.id;
    option.textContent = theme.name;
    activeThemeSelect.append(option);

    const item = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = theme.name;
    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.textContent = "Remove";
    removeButton.setAttribute("aria-label", `Remove ${theme.name}`);
    removeButton.addEventListener("click", () => {
      void store
        .remove(theme.id)
        .then(() => renderThemes())
        .then(() => setStatus(`Removed "${theme.name}".`))
        .catch((error: unknown) => showError("Could not remove the theme", error));
    });

    item.append(name, removeButton);
    themeList.append(item);
  }

  activeThemeSelect.value = state.selectedThemeId ?? "";
}

function setStatus(message: string): void {
  status.textContent = message;
}

function showError(context: string, error: unknown): void {
  const detail = error instanceof Error ? error.message : String(error);
  setStatus(`${context}: ${detail}`);
}

function requireElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`The theme options page is missing ${selector}.`);
  }
  return element;
}
