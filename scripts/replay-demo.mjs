import { build } from "esbuild";
import { readFile, mkdir, writeFile, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

export async function renderDemo() {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL("../src/demo/replay.ts", import.meta.url))],
    bundle: true,
    write: false,
    minify: true,
    platform: "browser",
    target: "chrome116",
  });
  const html = await readFile(new URL("../demo/replay.html", import.meta.url), "utf8");
  return html.replace("<!-- REPLAY_SCRIPT -->", () => `<script>${outputFiles[0].text}</script>`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = new URL("../artifacts/replay-demo/", import.meta.url);
  await mkdir(new URL("workshop/", out), { recursive: true });
  await writeFile(new URL("index.html", out), await renderDemo());
  const workshop = await readFile(new URL("../demo/index.html", import.meta.url), "utf8");
  await writeFile(
    new URL("workshop/index.html", out),
    workshop.replace('href="/replay/"', 'href="../"'),
  );
  await writeFile(new URL(".nojekyll", out), "");
  await copyFile(new URL("../LICENSE", import.meta.url), new URL("LICENSE", out));
  await copyFile(new URL("../docs/preview.png", import.meta.url), new URL("preview.png", out));
  console.log("Serve artifacts/replay-demo/ over HTTP or HTTPS.");
}
