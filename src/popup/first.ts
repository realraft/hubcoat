/**
 * Runs before the popup is drawn for the first time, and gives it the colors it had last in this mode of the system. Reading the
 * saved theme takes a moment longer, in which a dark popup would show a white window.
 */
import { LAST_COLORS_KEYS, systemMode } from "./colors";

document.documentElement.style.cssText = localStorage.getItem(LAST_COLORS_KEYS[systemMode()]) ?? "";
