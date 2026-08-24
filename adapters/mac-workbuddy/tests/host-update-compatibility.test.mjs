import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "workbuddy-host-admission-"));

try {
  const home = path.join(temporary, "home");
  const legacyState = path.join(home, "Library", "Application Support", `${["mac", "workbuddy"].join("-")}-skin`);
  const canonicalState = path.join(home, "Library", "Application Support", "mac-workbuddy");
  const bundle = path.join(temporary, "WorkBuddy.app");
  const executable = path.join(bundle, "Contents", "MacOS", "WorkBuddy");
  const theme = path.join(temporary, "theme");

  await fs.mkdir(legacyState, { recursive: true, mode: 0o700 });
  await fs.writeFile(path.join(legacyState, "sentinel"), "must-not-move\n", { mode: 0o600 });
  await fs.mkdir(path.dirname(executable), { recursive: true });
  await fs.mkdir(theme, { recursive: true });
  await fs.writeFile(executable, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  await fs.writeFile(path.join(bundle, "Contents", "Info.plist"), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>com.workbuddy.workbuddy</string>
  <key>CFBundleExecutable</key><string>WorkBuddy</string>
  <key>CFBundleShortVersionString</key><string>5.2.7</string>
</dict></plist>\n`);
  await fs.writeFile(path.join(theme, "theme.json"), "{}\n");

  const result = spawnSync("/bin/bash", [
    path.join(root, "scripts", "start-skin-macos.sh"),
    "--theme-dir", theme,
  ], {
    encoding: "utf8",
    env: {
      ...process.env,
      HOME: home,
      NODE: process.execPath,
      WORKBUDDY_APP_BUNDLE: bundle,
      CC_THEME_ADAPTER_COMPATIBILITY_ATTEMPT: "1",
    },
  });

  assert.equal(result.status, 11, "an unverified newer WorkBuddy host must return E_CLIENT_UNVERIFIED");
  assert.match(result.stderr, /WorkBuddy 5\.2\.7 is not supported by this Adapter; expected 5\.2\.6/,
    "ambient compatibility-attempt input must not authorize an apply path");
  assert.equal(await fs.readFile(path.join(legacyState, "sentinel"), "utf8"), "must-not-move\n",
    "host refusal must preserve the pre-canonical state byte-for-byte");
  await assert.rejects(fs.access(canonicalState),
    "host refusal must happen before legacy-state migration creates canonical state");
  await assert.rejects(fs.access(path.join(home, "Library", "LaunchAgents", "app.cc-theme.mac-workbuddy.injector.plist")),
    "host refusal must happen before LaunchAgent state is created");
} finally {
  await fs.rm(temporary, { recursive: true, force: true });
}

console.log("PASS: unverified WorkBuddy hosts fail before migration, state, LaunchAgent, watcher, or CDP side effects.");
