import { test, expect, chromium, type TestInfo } from "@playwright/test";
import { readFile, mkdir, cp, writeFile } from "node:fs/promises";
import path from "node:path";

const dist = path.resolve("dist");
const url = "http://127.0.0.1:4178/";
const popupPath = "/src/popup/index.html";

async function launch(info: TestInfo) {
  // Headless Chromium cannot click a toolbar action to grant activeTab.
  // Use a private copy with permission for just the synthetic fixture host.
  const build = info.outputPath("test-extension");
  await cp(dist, build, { recursive: true });
  const manifest = JSON.parse(await readFile(path.join(build, "manifest.json"), "utf8"));
  expect(manifest.content_scripts).toBeUndefined();
  expect(manifest.host_permissions).toBeUndefined();
  expect(manifest.permissions).toContain("activeTab");
  manifest.host_permissions = ["http://127.0.0.1/*"];
  await writeFile(path.join(build, "manifest.json"), JSON.stringify(manifest));

  return chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: ["--disable-extensions-except=" + build, "--load-extension=" + build],
  });
}

test("packaged extension fills, previews, undoes and handles a targeted field", async ({}, info) => {
  const context = await launch(info);
  try {
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker", { timeout: 8000 }));
    const origin = "chrome-extension://" + new URL(worker.url()).host;
    const tab = context.pages()[0];
    const popup = await context.newPage();
    const errors: string[] = [];
    popup.on("pageerror", (err) => errors.push(err.message));
    await context.route("http://127.0.0.1:4178/**", (route) =>
      route.fulfill({
        path: path.resolve("demo/index.html"),
        contentType: "text/html",
      }),
    );
    await tab.goto(url);
    await popup.goto(origin + popupPath);
    await tab.bringToFront();
    const run = async (label: string) => {
      await popup.getByRole("button", { name: label, exact: true }).click({ timeout: 4500 });
    };
    const status = popup.getByRole("status");
    if (process.env.FORM_FILL_SCREENSHOTS) {
      await mkdir("artifacts", { recursive: true });
      await popup.locator("main").screenshot({ path: "artifacts/popup.png" });
    }
    await run("Fill page");
    await expect(status).toHaveText("Filled 6 fields");
    await expect(tab.locator("output")).toHaveText("6 of 6 required fields filled");
    await expect(tab.locator("[name=email]")).toHaveValue(/@example\.com$/);
    await expect(tab.locator("[name=notes]")).toHaveValue("Keep my window seat");
    await expect(tab.locator("[name=subscribe]")).not.toBeChecked();
    await tab.getByRole("button", { name: "Check form" }).click();
    await expect(tab.locator("output")).toContainText("All checks passed");
    if (process.env.FORM_FILL_SCREENSHOTS) {
      await tab.screenshot({ path: "artifacts/filled.png", fullPage: true });
    }
    await run("Playwright steps");
    const code = await popup.getByLabel("Playwright code").inputValue({ timeout: 4000 });
    expect(code.split(/\n(?=await )/)).toHaveLength(6);
    expect(code).toContain("@example.com");
    expect(code).not.toContain("Keep my window seat");
    expect(code).toContain(".selectOption(");
    if (process.env.FORM_FILL_SCREENSHOTS) {
      await popup.locator("main").screenshot({ path: "artifacts/steps.png" });
    }
    // Exercise the generated selectors, verbs and arguments on a fresh copy.
    // Parse only literals from this fixture instead of evaluating page-provided code.
    const repeat = await context.newPage();
    await repeat.goto(url);
    for (const line of code.split(/\n(?=await )/)) {
      const parts = /^await page\.locator\((.+)\)\s*\.(fill|selectOption)\((.+)\);$/.exec(line);
      if (!parts) throw new Error("Unexpected generated step");
      const target = repeat.locator(JSON.parse(parts[1]));
      const value = JSON.parse(parts[3]);
      if (parts[2] === "fill") await target.fill(value);
      else await target.selectOption(value);
      await expect(target).toHaveValue(Array.isArray(value) ? value[0] : value);
    }
    await expect(repeat.locator("output")).toHaveText("6 of 6 required fields filled");
    await repeat.close();
    await tab.bringToFront();
    await run("Back to fill");
    await tab.locator("[name=firstName]").fill("Manual");
    await run("Undo last fill");
    await expect(status).toHaveText("Restored 5 fields");
    await expect(tab.locator("[name=firstName]")).toHaveValue("Manual");
    await expect(tab.locator("[name=email]")).toHaveValue("");
    await tab.locator("[name=email]").focus();
    await run("Fill field");
    await expect(status).toHaveText("Filled 1 field");
    await expect(tab.locator("[name=email]")).toHaveValue(/@example\.com$/);
    await expect(tab.locator("[name=lastName]")).toHaveValue("");
    await run("Fill form");
    await expect(status).toHaveText("Filled 4 fields");
    await tab.reload();
    await run("Undo last fill");
    await expect(status).toContainText("No unchanged fields");
    await tab.setContent(`<form><input hidden name="hidden"><input type="hidden" name="track">
      <input name="disabled" disabled><div style="display:none"><input name="gone"></div>
      <input name="key" autocomplete="one-time-code">
      <label>Terms and conditions<input type="checkbox" name="consent"></label>
      <input name="email" type="email"><aside></aside></form>
      <script>document.querySelector("aside").attachShadow({mode:"open"}).innerHTML =
        '<label>First name<input name="firstName"></label>';</script>`);
    await run("Fill page");
    await expect(status).toHaveText("Filled 2 fields");
    await expect(tab.locator("[name=firstName]")).not.toHaveValue("");
    await expect(tab.locator("[name=consent]")).not.toBeChecked();
    await expect(tab.locator("[name=key]")).toHaveValue("");
    await popup.goto(origin + "/src/options/index.html");
    await expect(popup.getByRole("heading", { name: "General Settings" }).first()).toBeVisible();
    await popup.getByRole("button", { name: "Profiles", exact: true }).first().click();
    await expect(popup.getByRole("heading", { name: "Profiles", exact: true })).toBeVisible();
    await popup.getByRole("button", { name: "AI Settings" }).first().click();
    await expect(popup.getByRole("heading", { name: "AI Settings", exact: true })).toBeVisible();
    await popup.getByRole("button", { name: "Backup & Restore" }).first().click();
    const downloading = popup.waitForEvent("download", { timeout: 4000 });
    await popup.getByRole("button", { name: "Export as JSON" }).click();
    const file = await downloading;
    const backup = JSON.parse(await readFile(await file.path(), "utf8"));
    expect(backup).not.toHaveProperty("aiSettings");
    expect(backup).not.toHaveProperty("passwordSettings");
    expect(backup.fields.length).toBeGreaterThan(5);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

test("save selected answers, reopen, replay without overwriting, undo and delete", async ({}, info) => {
  const context = await launch(info);
  try {
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker", { timeout: 8000 }));
    const popupUrl = "chrome-extension://" + new URL(worker.url()).host + popupPath;
    const tab = context.pages()[0];
    const popup = await context.newPage();
    const errors: string[] = [];
    popup.on("pageerror", (err) => errors.push(err.message));
    await context.route("http://127.0.0.1:4178/**", (route) =>
      route.fulfill({ path: path.resolve("demo/index.html"), contentType: "text/html" }),
    );
    await tab.bringToFront();
    await tab.goto(url + "?campaign=private-marker");
    await popup.goto(popupUrl);
    const button = (name: string) => popup.getByRole("button", { name, exact: true });
    const run = async (name: string) => button(name).click({ timeout: 5000 });
    const status = popup.getByRole("status");
    const first = tab.locator("[name=firstName]"),
      email = tab.locator("[name=email]"),
      track = tab.locator("[name=track]");
    const photo = async (name: string) => {
      if (process.env.FORM_FILL_SCREENSHOTS) {
        await mkdir("artifacts", { recursive: true });
        await popup.locator("main").screenshot({ path: "artifacts/" + name + ".png" });
      }
    };
    await first.fill("Alex");
    await email.fill("alex@example.com");
    await track.selectOption("Design");
    await tab.locator("[name=quantity]").fill("2");
    await tab.locator("[name=subscribe]").check();
    await tab
      .locator("form")
      .evaluate((form) =>
        form.insertAdjacentHTML(
          "beforeend",
          '<input type="password" name="password" value="test-secret"><input name="manager" hidden value="hidden-value">' +
            '<input name="cc" autocomplete="cc-number" value="test-card"><input name="token" value="test-token">',
        ),
      );
    await run("Save form");
    const name = popup.getByRole("textbox", { name: "Form name" });
    await name.fill("Design workshop");
    await expect(popup.getByRole("checkbox")).toHaveCount(5);
    await run("Clear selection");
    await expect(button("Save 0 answers")).toBeDisabled();
    await run("Select all");
    await popup.getByRole("checkbox", { name: "Notes" }).uncheck();
    await popup.mouse.move(1, 1);
    await photo("save-form");
    await run("Save 4 answers");
    await expect(status).toContainText("Saved");
    const record = await worker.evaluate(
      async () => (await chrome.storage.local.get("savedFormsV1")).savedFormsV1,
    );
    expect(record).toHaveLength(1);
    expect(record[0].fields).toHaveLength(4);
    expect(JSON.stringify(record)).not.toMatch(
      /private-marker|test-secret|hidden-value|test-card|test-token|window seat|subscribe/i,
    );
    expect(await worker.evaluate(async () => chrome.storage.sync.get("savedFormsV1"))).toEqual({});
    await tab.goto(url + "other-path");
    await run("Replay Design workshop");
    await expect(status).toContainText("original page");
    await expect(first).toHaveValue("");
    await popup.reload();
    await expect(button("Manage saved forms")).toBeVisible();
    await expect(button("Replay Design workshop")).toHaveCount(0);
    await tab.goto(url);
    await popup.reload();
    await expect(button("Replay Design workshop")).toBeVisible();
    await popup.mouse.move(1, 1);
    await photo("replay");
    await run("Replay Design workshop");
    await expect(status).toHaveText("Replayed 4 fields");
    await expect(first).toHaveValue("Alex");
    await expect(email).toHaveValue("alex@example.com");
    await expect(track).toHaveValue("Design");
    await expect(tab.locator("[name=quantity]")).toHaveValue("2");
    await expect(tab.locator("[name=subscribe]")).not.toBeChecked();
    await run("Playwright steps");
    await expect(status).toContainText("No repeatable fields");
    await first.fill("My edit");
    await run("Undo last fill");
    await expect(status).toHaveText("Restored 3 fields");
    await expect(first).toHaveValue("My edit");
    await expect(email).toHaveValue("");
    await expect(track).toHaveValue("");
    await run("Replay Design workshop");
    await expect(status).toHaveText("Replayed 3 fields · 1 skipped");
    await expect(first).toHaveValue("My edit");
    await tab.reload();
    await tab.locator("[name=quantity]").evaluate((el) => el.setAttribute("readonly", ""));
    await run("Replay Design workshop");
    await expect(status).toContainText("Replayed 3 fields");
    await expect(tab.locator("[name=quantity]")).toHaveValue("");
    await run("Manage saved forms");
    await run("Delete Design workshop");
    await run("Delete");
    await expect(status).toHaveText("Saved form deleted.");
    await popup.reload();
    await expect(button("Save form")).toBeVisible();
    await expect(button("Replay Design workshop")).toHaveCount(0);
    expect(await worker.evaluate(async () => chrome.storage.local.get("savedFormsV1"))).toEqual({});
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});
