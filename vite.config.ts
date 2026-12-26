import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { build } from "esbuild";
import path from "node:path";
import notices from "./scripts/notices.mjs";
import { readFile } from "node:fs/promises";

const manifest = "src/manifest.json";
const entries = ["content/index", "background/index", "ai/tf-engine"];

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  plugins: [
    react(),
    {
      name: "extension-entries",
      async buildStart() {
        this.addWatchFile(manifest);
        this.emitFile({
          type: "asset",
          fileName: "LICENSE",
          source: await readFile("LICENSE", "utf8"),
        });
        this.emitFile({ type: "asset", fileName: "THIRD_PARTY_NOTICES.txt", source: notices });
        const config = JSON.parse(await readFile(manifest, "utf8"));
        this.emitFile({
          type: "asset",
          fileName: "manifest.json",
          source: JSON.stringify(config, null, 2),
        });
        // An injected content script is a classic script. Bundle each entry
        // completely so neither it nor the MV3 worker needs a dynamic import.
        const result = await build({
          entryPoints: entries.map((name) => `src/${name}.ts`),
          target: "chrome116",
          platform: "browser",
          tsconfig: "tsconfig.json",
          bundle: true,
          format: "iife",
          minify: true,
          outbase: ".",
          outdir: "dist",
          write: false,
          metafile: true,
          legalComments: "eof",
        });
        for (const input of Object.keys(result.metafile.inputs)) {
          if (input.startsWith("src/")) this.addWatchFile(input);
        }
        for (const file of result.outputFiles) {
          const fileName = path.relative("dist", file.path).replaceAll("\\", "/");
          this.emitFile({ type: "asset", fileName, source: file.contents });
        }
      },
    },
  ],
  build: {
    outDir: "dist",
    rollupOptions: { input: ["src/popup/index.html", "src/options/index.html"] },
  },
});
