import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { zipSync, unzipSync } from "fflate";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const files = Object.create(null);
async function collect(prefix = "") {
  for (const entry of await readdir(join("dist", prefix), { withFileTypes: true })) {
    const key = prefix + entry.name;
    if (entry.isDirectory()) await collect(key + "/");
    else {
      assert(
        entry.isFile() &&
          !key.startsWith(".") &&
          !key.includes("..") &&
          (/\.(html|js|css|json|png|txt)$/.test(key) || key === "LICENSE"),
        "Unexpected file " + key,
      );
      files[key] = await readFile(join("dist", key));
    }
  }
}
await collect();
const manifest = JSON.parse(files["manifest.json"]);
assert.equal(manifest.version, JSON.parse(await readFile("package.json", "utf8")).version);
for (const file of [
  manifest.background.service_worker,
  manifest.action.default_popup,
  manifest.options_page,
  ...Object.values(manifest.icons),
  "src/content/index.js",
  "offscreen.html",
  "src/ai/tf-engine.js",
  "LICENSE",
  "THIRD_PARTY_NOTICES.txt",
]) {
  assert(files[file]?.length, "Missing file " + file);
}
assert(!manifest.content_scripts && !manifest.host_permissions, "Unexpected automatic site access");
const archive = zipSync(files, { level: 8, mtime: new Date(2026, 0, 1) });
const extracted = unzipSync(archive);
for (const [file, bytes] of Object.entries(files)) assert(bytes.equals(extracted[file]));
const file = "form-fill-pro-" + manifest.version + ".zip";
await mkdir("artifacts", { recursive: true });
await writeFile(join("artifacts", file), archive);
const checksum = createHash("sha256").update(archive).digest("hex");
await writeFile(join("artifacts", file + ".sha256"), checksum + "  " + file + "\n");
console.log(file, Object.keys(files).length, "files,", archive.length, "bytes");
