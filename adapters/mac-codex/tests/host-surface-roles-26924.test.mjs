import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [renderer, css, catalog] = await Promise.all([
  fs.readFile(path.join(root, "assets/renderer-inject.js"), "utf8"),
  fs.readFile(path.join(root, "assets/skin.css"), "utf8"),
  fs.readFile(path.join(root, "compatibility/chatgpt-macos/26.924.22138/ui-surface-catalog.json"), "utf8").then(JSON.parse),
]);

const exactRoles = new Map([
  ["workspace", "[data-app-shell-workspace-layout]"],
  ["page", "[data-app-shell-main-content-layout]"],
  ["header", "[data-app-shell-page-header]"],
  ["pane", "[data-app-shell-pane-frame]"],
  ["sidebar", "[data-app-shell-responsive-sidebar]"],
  ["unified-tab-strip", "[data-app-shell-unified-tab-strip]"],
  ["unified-tab", "[data-app-shell-tab-controller]"],
  ["composer", "[data-codex-composer-root]"],
  ["toast-region", "[data-sonner-toaster]"],
  ["toast", "[data-sonner-toast]"],
  ["xterm", "[data-codex-terminal][data-codex-xterm]"],
  ["editor", "[data-pierre-editor-surface]"],
  ["review", "[data-inline-file-diff-review-viewport]"],
  ["browser-chrome", "[data-browser-sidebar-toolbar]"],
]);

for (const [role, selector] of exactRoles) {
  assert(renderer.includes(JSON.stringify(selector)), `renderer missing exact ${role} selector`);
  assert(renderer.includes(`hostMark(node, "${role}")`) || renderer.includes(`hostMark(${role.replaceAll("-", "")}, "${role}")`),
    `renderer missing bounded ${role} role consumer`);
  assert(css.includes(`[data-skin-host-role="${role}"]`), `CSS missing ${role} paint consumer`);
}

for (const role of exactRoles.keys()) {
  const block = css.match(new RegExp(`\\[data-skin-host-role="${role}"\\][^\\{]*\\{([^}]*)\\}`))?.[1] ?? "";
  assert(block, `CSS missing standalone ${role} paint block`);
  assert.doesNotMatch(block, /(?:^|;)\s*(?:position|inset|top|right|bottom|left|width|height|min-width|max-width|min-height|max-height|margin|padding|transform|overflow|display|grid|flex|border-radius)\s*:/,
    `${role} may change paint only`);
}

assert.equal(catalog.admission.requiredBundleMarkers["data-browser-sidebar-webview-host-root"], undefined);
assert.equal(catalog.admission.requiredBundleMarkers["data-app-shell-aura-tab-strip"], undefined);
assert.equal(catalog.bundleEvidence.removedSelectorCounts["data-browser-sidebar-webview-host-root"], 0);
assert.equal(catalog.surfaceTargets.find((target) => target.targetId === "target.browser-chrome")?.status,
  "unsupported-pending-live-vm");
assert.doesNotMatch(css, /body\s*>\s*\[data-browser-sidebar-webview-host-root\]/,
  "removed Browser WebView host evidence must not survive as a current consumer");
const currentRoleCss = css.slice(
  css.indexOf("/* Codex 26.924 bounded host roles."),
  css.indexOf("/* Native app-mount wrappers", css.indexOf("/* Codex 26.924 bounded host roles.")),
);
assert.doesNotMatch(currentRoleCss, /\[role=(?:"|')?(?:dialog|menu|listbox|alert|status)/,
  "26.924 role consumers must not add global ARIA-role paint selectors");

for (const role of [
  "menu", "listbox", "dialog", "tooltip", "status", "alert", "slider",
  "menuitem", "menuitemcheckbox", "menuitemradio", "option", "radio", "checkbox",
]) {
  assert.doesNotMatch(renderer, new RegExp(`document\\.querySelectorAll\\([^\\n]*\\[role=["']${role}`),
    `renderer must not scan the document globally for role=${role}`);
  assert.doesNotMatch(css, new RegExp(`html\\.cc-theme\\[data-skin-theme-bridge\\]\\s+\\[role=["']${role}`),
    `CSS must not paint role=${role} globally`);
}
assert(renderer.includes('document.querySelectorAll("[data-composer-overlay-floating-ui], [data-browser-comment-editor-surface], [data-sonner-toast]")'));
assert(renderer.includes("composerScope?.querySelectorAll('[role=\"slider\"]')"));
assert(renderer.includes("document.querySelectorAll('[data-thread-user-message-navigation-tooltip-preview]')"));
assert.match(css, /:where\(\s*\[data-skin-role="overlay-surface"\],[\s\S]*?\) :where\(/);

console.log("host-surface-roles-26924.test.mjs: ok");
