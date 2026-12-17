// Run from the adapter root. Open the resulting local HTML in a browser.
import { readFile, writeFile } from "node:fs/promises";
import { buildSurfaceEvidenceExpression } from "../scripts/live-surface-evidence.mjs";

const css = await readFile(new URL("../assets/skin.css", import.meta.url), "utf8");
const catalog = JSON.parse(await readFile(new URL("../compatibility/chatgpt-macos/26.1212.32238/ui-surface-catalog.json", import.meta.url)));
const html = `<!doctype html>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>CC Theme local split renderer test</title>
<style>${css}</style>
<div data-app-shell-frame>
  <div data-app-shell-workspace-layout>
    <aside data-app-shell-responsive-sidebar></aside>
    <div data-app-shell-tab-row></div>
    <div data-app-shell-main-pane>
      <header data-app-shell-page-header></header>
      <div data-app-shell-main-surface="default">
        <div data-app-shell-surface-backing></div>
        <div data-app-shell-pane-content-viewport style="background-color:rgb(24, 25, 26)">
          <div data-codex-composer-root></div>
        </div>
      </div>
    </div>
  </div>
</div>
<pre id="result">Running fixture</pre>
<script>
const root = document.documentElement;
const viewport = document.querySelector("[data-app-shell-pane-content-viewport]");
const color = () => getComputedStyle(viewport).backgroundColor;
const before = color();
root.setAttribute("data-skin-theme-bridge", "");
root.classList.add("cc-theme");
const applied = color();
const { landmarks } = ${buildSurfaceEvidenceExpression()};
root.classList.remove("cc-theme");
root.removeAttribute("data-skin-theme-bridge");
const restored = color();
const required = ${JSON.stringify(catalog.admission.requiredLiveLandmarks)};
const missing = required.filter(key => !landmarks[key]);
const pass = before === "rgb(24, 25, 26)" && restored === before &&
  applied === "rgba(0, 0, 0, 0)" && !missing.length;
document.title = pass ? "PASS - CC Theme fixture" : "FAIL - CC Theme fixture";
document.getElementById("result").textContent = document.title + "\\n" +
  JSON.stringify({ before, applied, restored, missing, landmarks }, null, 2);
</script>`;
await writeFile("split-renderer.html", html, { flag: "wx" });
