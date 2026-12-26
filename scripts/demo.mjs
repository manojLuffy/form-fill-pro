import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { renderDemo } from "./replay-demo.mjs";

const html = await readFile(new URL("../demo/index.html", import.meta.url));
const replay = await renderDemo();
const server = createServer((request, response) => {
  const preview = request.url === "/replay/" || request.url === "/replay";
  if (!preview && request.url !== "/") return response.writeHead(404).end();
  response.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(preview ? replay : html);
});
server.listen(Number(process.env.PORT || 4178), "127.0.0.1", () => {
  console.log("Try the sample form at http://127.0.0.1:" + server.address().port + "/");
  console.log(
    "Try Replay without the extension at http://127.0.0.1:" + server.address().port + "/replay/",
  );
});
