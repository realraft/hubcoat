import { rebuildCss } from "./storage";

const renew = () => void rebuildCss(chrome.storage.local);

chrome.runtime.onInstalled.addListener(renew);
// An unpacked extension can be replaced while the browser is closed, which does not count as an update.
chrome.runtime.onStartup.addListener(renew);
