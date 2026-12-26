import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Include the installed, locked runtime dependencies, including transitive
// packages. Keep the upstream notices even when the bundler removes comments.
const text = (name) => readFileSync(name, "utf8").trim().replaceAll("\r\n", "\n");
const lock = JSON.parse(text("package-lock.json"));
const copyright = text("LICENSE");
const license = copyright.slice(copyright.indexOf("Permission is hereby"));
const notices = [
  "Form Fill Pro includes portions adapted from Fake Filler by Hussein Shabbir.\n" +
    "The original copyright and MIT terms are in LICENSE.\n",
  "Third-party runtime packages and notices\n",
];
const seen = new Set();
for (const [location, pkg] of Object.entries(lock.packages)) {
  if (!location || pkg.dev || pkg.optional) continue;
  const name = location.split("node_modules/").at(-1);
  const key = name + "@" + pkg.version;
  if (seen.has(key)) continue;
  seen.add(key);
  const files = readdirSync(location).filter((f) =>
    /^(licen[cs]e|notice|copyright)([-\.].+)?$/i.test(f),
  );
  const entries = files.map((f) => text(join(location, f)));
  if (name === "seedrandom")
    entries.push(text(join(location, "seedrandom.js")).split("*/")[0].slice(2));
  if (name === "tr46") entries.push("Copyright Sebastian Mayr\n\n" + license);
  if (name.startsWith("@tensorflow")) {
    entries.push("Copyright Google LLC and TensorFlow.js contributors. See Apache 2.0 below.");
  }
  if (!entries.length) throw new Error("Review missing notice for " + key);
  notices.push(key + " (" + pkg.license + ")\n" + entries.join("\n\n"));
}
notices.push(text("licenses/Apache-2.0.txt"));
export default notices.join(
  "\n\n------------------------------------------------------------\n\n",
) + "\n";
