import type { TokenRule } from "./types";

export interface TokenStyle {
  foreground?: string;
  fontStyle?: string;
}

/**
 * Finds the style a theme gives to the first of the scopes it has a rule for. As in VS Code, the
 * most specific rule wins, later rules win ties, and color and font style are looked up separately.
 * Without a color for any of them, it is the first font style.
 */
export function findTokenStyle(rules: TokenRule[], scopes: string[]): TokenStyle {
  let fontStyle: string | undefined;
  for (const scope of scopes) {
    const style: TokenStyle = {};
    let foregroundDepth = 0;
    let fontStyleDepth = 0;
    for (const rule of rules) {
      const depth = Math.max(0, ...rule.scopes.map((selector) => matchDepth(selector, scope)));
      if (depth === 0) continue;
      if (rule.foreground !== undefined && depth >= foregroundDepth) {
        style.foreground = rule.foreground;
        foregroundDepth = depth;
      }
      if (rule.fontStyle !== undefined && depth >= fontStyleDepth) {
        style.fontStyle = rule.fontStyle;
        fontStyleDepth = depth;
      }
    }
    if (style.foreground !== undefined) return style;
    fontStyle ??= style.fontStyle;
  }
  return fontStyle === undefined ? {} : { fontStyle };
}

/**
 * How many parts of the scope the selector names, or 0 if it does not match. Selectors that need a
 * parent scope, such as "source.css entity.name", never match, because GitHub gives no parents.
 */
function matchDepth(selector: string, scope: string): number {
  const name = selector.split(/\s+-/)[0]!.trim();
  return scope === name || scope.startsWith(`${name}.`) ? name.split(".").length : 0;
}
