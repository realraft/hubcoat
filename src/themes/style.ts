import type { ThemeRecord, ThemeTokenRule } from "./types";

const DEFAULT_CANVAS = "#ffffff";
const DEFAULT_FOREGROUND = "#1f2328";
const CODE_SELECTORS = [
  ".blob-code-inner",
  ".highlight code",
  ".markdown-body pre code",
  "pre code",
];

const TOKEN_SCOPE_SELECTORS: { pattern: RegExp; selectors: string[] }[] = [
  { pattern: /^comment(?:\.|$)/, selectors: [".pl-c", ".pl-c1", ".pl-c2", ".pl-cce", ".pl-cn", ".pl-coc", ".pl-corl"] },
  { pattern: /^(?:keyword|storage)(?:\.|$)/, selectors: [".pl-k", ".pl-kos"] },
  { pattern: /^string(?:\.|$)/, selectors: [".pl-s", ".pl-s1", ".pl-s2", ".pl-sr", ".pl-pds"] },
  { pattern: /^constant\.numeric(?:\.|$)/, selectors: [".pl-c1", ".pl-mh", ".pl-mb"] },
  { pattern: /^constant(?:\.|$)/, selectors: [".pl-c1", ".pl-mh", ".pl-mb", ".pl-cce"] },
  { pattern: /^entity\.name\.function(?:\.|$)/, selectors: [".pl-en"] },
  { pattern: /^entity\.name\.class(?:\.|$)/, selectors: [".pl-e"] },
  { pattern: /^entity\.name\.tag(?:\.|$)/, selectors: [".pl-ent"] },
  { pattern: /^entity\.name\.type(?:\.|$)/, selectors: [".pl-smi"] },
  { pattern: /^entity\.name(?:\.|$)/, selectors: [".pl-e", ".pl-en", ".pl-ent"] },
  { pattern: /^variable(?:\.|$)/, selectors: [".pl-v", ".pl-smi"] },
  { pattern: /^support\.function(?:\.|$)/, selectors: [".pl-c1"] },
  { pattern: /^support\.type(?:\.|$)/, selectors: [".pl-smi"] },
  { pattern: /^punctuation(?:\.|$)/, selectors: [".pl-pds", ".pl-pse", ".pl-sr"] },
  { pattern: /^markup\.heading(?:\.|$)/, selectors: [".pl-mh"] },
  { pattern: /^invalid(?:\.|$)/, selectors: [".pl-ii"] },
];

export interface StyleFallbacks {
  canvasBackground?: string;
  textForeground?: string;
}

export function mapThemeColors(
  themeColors: Record<string, string>,
  fallbacks: StyleFallbacks = {},
): Record<string, string> {
  for (const [name, value] of Object.entries(themeColors)) {
    if (!isThemeColor(value)) {
      throw new Error(`Theme color "${name}" is not a supported hexadecimal color.`);
    }
  }

  const defaultCanvas = normalizeFallback(fallbacks.canvasBackground, DEFAULT_CANVAS);
  const defaultForeground = normalizeFallback(fallbacks.textForeground, DEFAULT_FOREGROUND);
  const canvasThemeColor = pickColor(
    themeColors,
    ["editor.background", "sideBar.background", "panel.background"],
    defaultCanvas,
  );
  const canvas = canvasThemeColor ?? defaultCanvas;
  const foregroundThemeColor = pickColor(
    themeColors,
    ["editor.foreground", "foreground", "sideBar.foreground"],
    canvas,
  );
  const foreground = foregroundThemeColor
    ? ensureContrast(foregroundThemeColor, canvas, 4.5)
    : defaultForeground;
  const result: Record<string, string> = {};

  if (canvasThemeColor) {
    assignAliases(result, canvasThemeColor, "--color-canvas-default", "--bgColor-default");
  }

  const surface = pickColor(
    themeColors,
    ["sideBar.background", "panel.background", "editorWidget.background", "dropdown.background"],
    canvas,
  ) ?? canvasThemeColor;
  if (surface) {
    assignAliases(result, surface, "--color-canvas-subtle", "--bgColor-muted");
  }

  const inset = pickColor(
    themeColors,
    ["editorGroupHeader.tabsBackground", "panel.background"],
    canvas,
  ) ?? canvasThemeColor;
  if (inset) {
    assignAliases(result, inset, "--color-canvas-inset", "--bgColor-inset");
  }

  const overlay = pickColor(
    themeColors,
    ["editorWidget.background", "dropdown.background"],
    canvas,
  );
  if (overlay) {
    assignAliases(result, overlay, "--color-canvas-overlay", "--bgColor-overlay");
  }

  if (foregroundThemeColor) {
    assignAliases(result, foreground, "--color-fg-default", "--fgColor-default");
    result["--theme-code-foreground"] = foreground;
  }

  const mutedThemeColor = pickColor(
    themeColors,
    ["descriptionForeground", "sideBar.foreground", "editorLineNumber.foreground"],
    canvas,
  ) ?? foregroundThemeColor;
  if (mutedThemeColor) {
    const muted = ensureContrast(mutedThemeColor, canvas, 4.5);
    assignAliases(result, muted, "--color-fg-muted", "--fgColor-muted");
  }

  const subtleThemeColor = pickColor(
    themeColors,
    ["disabledForeground", "editorLineNumber.foreground", "descriptionForeground"],
    canvas,
  );
  if (subtleThemeColor) {
    assignAliases(
      result,
      ensureContrast(subtleThemeColor, canvas, 4.5),
      "--color-fg-subtle",
      "--fgColor-subtle",
    );
  }

  const border = pickColor(
    themeColors,
    ["contrastBorder", "panel.border", "sideBar.border", "editorGroup.border"],
    canvas,
  );
  if (border) {
    assignAliases(result, border, "--color-border-default", "--borderColor-default");
    assignAliases(result, border, "--color-border-muted", "--borderColor-muted");
  }

  const accent = pickColor(themeColors, ["textLink.foreground", "focusBorder"], canvas);
  if (accent) {
    assignAliases(
      result,
      ensureContrast(accent, canvas, 4.5),
      "--color-accent-fg",
      "--fgColor-accent",
    );
  }

  const accentBackground = pickColor(
    themeColors,
    ["button.background", "activityBarBadge.background"],
    canvas,
  );
  if (accentBackground) {
    assignAliases(
      result,
      accentBackground,
      "--color-accent-emphasis",
      "--bgColor-accent-emphasis",
    );
    const accentForeground = pickColor(
      themeColors,
      ["button.foreground"],
      accentBackground,
    ) ?? foregroundThemeColor ?? defaultForeground;
    assignAliases(
      result,
      ensureContrast(accentForeground, accentBackground, 4.5),
      "--color-accent-contrast",
      "--fgColor-onEmphasis",
    );
  }

  const roleMappings = [
    {
      keys: ["testing.iconPassed", "gitDecoration.addedResourceForeground", "terminal.ansiGreen"],
      legacy: "--color-success-fg",
      modern: "--fgColor-success",
    },
    {
      keys: ["errorForeground", "editorError.foreground", "terminal.ansiRed"],
      legacy: "--color-danger-fg",
      modern: "--fgColor-danger",
    },
    {
      keys: ["editorWarning.foreground", "terminal.ansiYellow"],
      legacy: "--color-attention-fg",
      modern: "--fgColor-attention",
    },
  ];

  for (const role of roleMappings) {
    const color = pickColor(themeColors, role.keys, canvas);
    if (color) {
      assignAliases(
        result,
        ensureContrast(color, canvas, 4.5),
        role.legacy,
        role.modern,
      );
    }
  }

  const codeBackground = pickColor(themeColors, ["editor.background"], defaultCanvas);
  if (codeBackground) {
    result["--theme-code-background"] = codeBackground;
  }

  const selection = pickColor(
    themeColors,
    ["editor.selectionBackground", "list.activeSelectionBackground"],
    canvas,
  );
  if (selection) {
    result["--color-accent-subtle"] = selection;
    result["--bgColor-accent-muted"] = selection;
  }

  return result;
}

export function generateThemeStyles(
  theme: ThemeRecord,
  fallbacks: StyleFallbacks = {},
): string {
  const variables = mapThemeColors(theme.colors, fallbacks);
  const canvas = variables["--color-canvas-default"] ??
    normalizeFallback(fallbacks.canvasBackground, DEFAULT_CANVAS);
  const codeBackground = variables["--theme-code-background"] ?? canvas;
  const codeForeground = variables["--theme-code-foreground"] ??
    normalizeFallback(fallbacks.textForeground, DEFAULT_FOREGROUND);
  const blocks: string[] = [];

  if (Object.keys(variables).length > 0) {
    const canvasColor = variables["--color-canvas-default"];
    const colorScheme = canvasColor
      ? relativeLuminance(canvasColor) < 0.4 ? "dark" : "light"
      : undefined;
    blocks.push(
      `:root {\n${colorScheme ? `  color-scheme: ${colorScheme};\n` : ""}${Object.entries(variables)
        .map(([name, value]) => `  ${name}: ${value};`)
        .join("\n")}\n}`,
    );
  }

  blocks.push(
    `body { color: var(--color-fg-default); background-color: var(--color-canvas-default); }`,
    `.highlight pre, .blob-code-content, .blob-code-inner, .markdown-body pre { color: var(--theme-code-foreground, var(--color-fg-default)); background-color: var(--theme-code-background, var(--color-canvas-inset, var(--color-canvas-default))); }`,
    `.markdown-body code { color: var(--theme-code-foreground, var(--color-fg-default)); }`,
  );

  for (const rule of theme.tokenRules) {
    const selectors = selectorsForRule(rule);
    if (selectors.length === 0) {
      continue;
    }

    const explicitBackground = rule.settings.background
      ? opaqueThemeColor(rule.settings.background, codeBackground)
      : undefined;
    const ruleBackground = explicitBackground ?? codeBackground;
    const explicitForeground = rule.settings.foreground
      ? ensureContrast(
          opaqueThemeColor(rule.settings.foreground, ruleBackground),
          ruleBackground,
          4.5,
        )
      : undefined;
    const declarations: string[] = [];

    if (explicitForeground) {
      declarations.push(`color: ${explicitForeground};`);
    } else if (explicitBackground) {
      declarations.push(
        `color: ${ensureContrast(codeForeground, explicitBackground, 4.5)};`,
      );
    }
    if (explicitBackground) {
      declarations.push(`background-color: ${explicitBackground};`);
    }
    if (rule.settings.fontStyle !== undefined) {
      addFontStyleDeclarations(declarations, rule.settings.fontStyle);
    }

    if (declarations.length > 0) {
      blocks.push(`${selectors.join(", ")} {\n  ${declarations.join("\n  ")}\n}`);
    }
  }

  return blocks.join("\n\n");
}

export function contrastRatio(foreground: string, background: string): number {
  const backgroundRgb = opaqueRgb(background, [255, 255, 255]);
  const foregroundRgb = composite(parseColor(foreground), backgroundRgb);
  const foregroundLuminance = luminance(foregroundRgb);
  const backgroundLuminance = luminance(backgroundRgb);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

export function ensureContrast(
  foreground: string,
  background: string,
  minimumRatio: number,
): string {
  const base = opaqueThemeColor(foreground, background);
  const backdrop = opaqueThemeColor(background, DEFAULT_CANVAS);
  if (contrastRatio(base, backdrop) >= minimumRatio) {
    return base;
  }

  const candidates = ["#000000", "#ffffff"]
    .map((target) => {
      const targetRgb = parseColor(target);
      let low = 0;
      let high = 1;
      for (let iteration = 0; iteration < 24; iteration += 1) {
        const midpoint = (low + high) / 2;
        const candidate = mixColors(parseColor(base), targetRgb, midpoint);
        if (contrastRatio(rgbToHex(candidate), backdrop) >= minimumRatio) {
          high = midpoint;
        } else {
          low = midpoint;
        }
      }

      const color = rgbToHex(mixColors(parseColor(base), targetRgb, high));
      return {
        color,
        distance: colorDistance(parseColor(base), parseColor(color)),
        ratio: contrastRatio(color, backdrop),
      };
    })
    .filter((candidate) => candidate.ratio >= minimumRatio)
    .sort((left, right) => left.distance - right.distance);

  if (candidates.length === 0) {
    throw new Error(`Unable to meet the ${minimumRatio}:1 contrast requirement.`);
  }

  return candidates[0].color;
}

function selectorsForRule(rule: ThemeTokenRule): string[] {
  if (rule.scope === undefined) {
    return CODE_SELECTORS;
  }

  const scopes = Array.isArray(rule.scope) ? rule.scope : [rule.scope];
  const selectors = new Set<string>();

  for (const scope of scopes) {
    for (const term of scope.toLowerCase().split(/[,\s]+/)) {
      for (const mapping of TOKEN_SCOPE_SELECTORS) {
        if (mapping.pattern.test(term)) {
          mapping.selectors.forEach((selector) => selectors.add(selector));
        }
      }
    }
  }

  return [...selectors];
}

function addFontStyleDeclarations(declarations: string[], fontStyle: string): void {
  const styles = new Set(fontStyle.trim().split(/\s+/).filter(Boolean));
  if (fontStyle.trim() === "") {
    declarations.push("font-style: normal;", "font-weight: normal;", "text-decoration: none;");
    return;
  }

  if (styles.has("italic")) {
    declarations.push("font-style: italic;");
  }
  if (styles.has("bold")) {
    declarations.push("font-weight: bold;");
  }
  const decorations = ["underline", "strikethrough"]
    .filter((style) => styles.has(style))
    .map((style) => style === "strikethrough" ? "line-through" : style);
  if (decorations.length > 0) {
    declarations.push(`text-decoration: ${decorations.join(" ")};`);
  }
}

function assignAliases(
  target: Record<string, string>,
  value: string,
  legacyName: string,
  modernName: string,
): void {
  target[legacyName] = value;
  target[modernName] = value;
}

function pickColor(
  colors: Record<string, string>,
  keys: string[],
  background: string,
): string | undefined {
  for (const key of keys) {
    const value = colors[key];
    if (value !== undefined) {
      if (!isThemeColor(value)) {
        throw new Error(`Theme color "${key}" is not a supported hexadecimal color.`);
      }
      return opaqueThemeColor(value, background);
    }
  }
  return undefined;
}

function normalizeFallback(value: string | undefined, defaultValue: string): string {
  if (!value) {
    return defaultValue;
  }
  return rgbToHex(opaqueRgb(value, [255, 255, 255]));
}

function opaqueThemeColor(color: string, background: string): string {
  if (!isThemeColor(color)) {
    throw new Error("A theme contains an invalid color value.");
  }
  return rgbToHex(composite(parseColor(color), opaqueRgb(background, [255, 255, 255])));
}

function isThemeColor(value: string): boolean {
  return /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value);
}

interface Rgba {
  red: number;
  green: number;
  blue: number;
  alpha: number;
}

function parseColor(value: string): Rgba {
  const hexMatch = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.exec(value);
  if (hexMatch) {
    const hex = hexMatch[1];
    const short = hex.length <= 4;
    const components = short
      ? [...hex].map((component) => Number.parseInt(component + component, 16))
      : [0, 2, 4, 6].slice(0, hex.length / 2).map((index) =>
          Number.parseInt(hex.slice(index, index + 2), 16),
        );
    const [red, green, blue, alpha] = components;
    return {
      red,
      green,
      blue,
      alpha: alpha === undefined ? 1 : alpha / 255,
    };
  }

  const rgbMatch = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+)\s*)?\)$/i.exec(
    value,
  );
  if (rgbMatch) {
    return {
      red: clamp(Number(rgbMatch[1]), 0, 255),
      green: clamp(Number(rgbMatch[2]), 0, 255),
      blue: clamp(Number(rgbMatch[3]), 0, 255),
      alpha: clamp(rgbMatch[4] === undefined ? 1 : Number(rgbMatch[4]), 0, 1),
    };
  }

  throw new Error(`Unsupported color value "${value}".`);
}

function opaqueRgb(color: string, backdrop: [number, number, number]): [number, number, number] {
  return composite(parseColor(color), backdrop);
}

function composite(
  foreground: Rgba,
  background: [number, number, number],
): [number, number, number] {
  return [
    foreground.red * foreground.alpha + background[0] * (1 - foreground.alpha),
    foreground.green * foreground.alpha + background[1] * (1 - foreground.alpha),
    foreground.blue * foreground.alpha + background[2] * (1 - foreground.alpha),
  ];
}

function rgbToHex(rgb: [number, number, number]): string {
  return `#${rgb.map((component) => Math.round(component).toString(16).padStart(2, "0")).join("")}`;
}

function mixColors(
  color: Rgba,
  target: Rgba,
  amount: number,
): [number, number, number] {
  return [
    color.red + (target.red - color.red) * amount,
    color.green + (target.green - color.green) * amount,
    color.blue + (target.blue - color.blue) * amount,
  ];
}

function colorDistance(left: Rgba, right: Rgba): number {
  return Math.hypot(
    left.red - right.red,
    left.green - right.green,
    left.blue - right.blue,
  );
}

function luminance(rgb: [number, number, number]): number {
  const channels = rgb.map((component) => {
    const normalized = component / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function relativeLuminance(color: string): number {
  return luminance(opaqueRgb(color, [255, 255, 255]));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
