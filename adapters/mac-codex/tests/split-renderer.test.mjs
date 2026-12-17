import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { evaluateSurfaceAdmissionFacts, inspectRendererArchives } from "../scripts/surface-admission.mjs";
import { normalizeSurfaceEvidence } from "../scripts/live-surface-evidence.mjs";

const catalog = JSON.parse(await readFile(new URL("../compatibility/chatgpt-macos/26.1212.32238/ui-surface-catalog.json", import.meta.url)));
const keys = catalog.admission.requiredLiveLandmarks;
const landmarks = Object.fromEntries(keys.map(key => [key, true]));

test("split archives pin both hashes and only count webview markers", async t => {
  const dir = await mkdtemp(join(tmpdir(), "cc-split-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const app = join(dir, "app.asar");
  const web = join(dir, "webview.asar");
  const markers = ["data-test-marker"];
  await writeFile(app, markers[0]);
  const scan = () => inspectRendererArchives(dir, markers);
  const legacy = await scan();
  assert.equal(legacy.markerCounts[markers[0]], 1);
  assert.equal(legacy.webviewAsarSha256, undefined);
  await writeFile(web, "no markers");
  assert.equal((await scan()).markerCounts[markers[0]], 0);
  await writeFile(web, " ".repeat(1024 * 1024 - 4) + markers[0]);
  const split = await scan();
  assert.equal(split.markerCounts[markers[0]], 1);
  assert.equal(split.asarSha256, legacy.asarSha256);
  await rm(web);
  await symlink(app, web);
  await assert.rejects(scan, /regular/);
});

test("synthetic verified facts require both exact archives and live landmarks", () => {
  const fixture = structuredClone(catalog);
  const { bundleTeamId, asarSha256, webviewAsarSha256, stableSelectorCounts } = fixture.bundleEvidence;
  const facts = { ...fixture.client, teamId: bundleTeamId, asarSha256, webviewAsarSha256, markerCounts: stableSelectorCounts };
  const check = patch => evaluateSurfaceAdmissionFacts({ ...facts, ...patch }, fixture);
  assert.equal(check().allowed, false);
  fixture.admission.status = "verified";
  fixture.processEvidence.status = "verified";
  fixture.liveEvidence = { captureResult: "passed", pendingRouteCoverage: [], landmarks };
  assert.equal(check().allowed, true);
  for (const patch of [{ asarSha256: "bad" }, { webviewAsarSha256: undefined }, { webviewAsarSha256: "bad" }, { markerCounts: {} }, { build: "other" }]) {
    assert.equal(check(patch).allowed, false);
  }
  delete fixture.bundleEvidence.webviewAsarSha256;
  assert.equal(check().allowed, false);
  fixture.bundleEvidence.webviewAsarSha256 = webviewAsarSha256;
  fixture.liveEvidence.landmarks = { ...landmarks, pane: false };
  assert.equal(check().allowed, false);
});

test("privacy normalization preserves the required structural booleans", () => {
  const result = normalizeSurfaceEvidence({ landmarks: { ...landmarks, privateText: "ignored" }, nodes: [] });
  for (const key of keys) assert.equal(result.landmarks[key], true);
  assert.equal(result.landmarks.privateText, undefined);
});

test("installed client static evidence", { skip: !process.env.CC_TEST_APP }, async () => {
  const counts = catalog.bundleEvidence.stableSelectorCounts;
  const scan = await inspectRendererArchives(join(process.env.CC_TEST_APP, "Contents", "Resources"), Object.keys(counts));
  assert.deepEqual(scan.markerCounts, counts);
  assert.equal(scan.asarSha256, catalog.bundleEvidence.asarSha256);
  assert.equal(scan.webviewAsarSha256, catalog.bundleEvidence.webviewAsarSha256);
});
