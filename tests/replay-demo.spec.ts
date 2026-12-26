import { test, expect } from "@playwright/test";
import { renderDemo } from "../scripts/replay-demo.mjs";

test("the standalone demo replays empty fields, keeps edits and resets without storage", async ({
  page,
}, info) => {
  const html = await renderDemo();
  const requests: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    requests.push(route.request().url());
    if (route.request().isNavigationRequest()) {
      return route.fulfill({ contentType: "text/html", body: html });
    }
    return route.abort();
  });
  const url = "https://example.test/replay/";
  await page.setViewportSize({ width: 960, height: 760 });
  await page.goto(url);
  expect(errors).toEqual([]);
  const team = page.getByLabel("Team", { exact: true });
  const project = page.getByLabel("Project", { exact: true });
  const office = page.getByLabel("Office", { exact: true });
  const replay = page.getByRole("button", { name: "Replay" });
  const undo = page.getByRole("button", { name: "Undo" });
  const status = page.getByRole("status");
  await expect(team).toHaveValue("");
  await expect(undo).toBeDisabled();
  await expect(replay).toBeEnabled();
  await replay.click();
  await expect(team).toHaveValue("Design systems");
  await expect(project).toHaveValue("Mobile app");
  await expect(office).toHaveValue("London");
  await expect(status).toContainText("2 filled · 1 kept");
  await page.mouse.move(0, 0);
  await page.locator("main").screenshot({ path: info.outputPath("replayed.png") });
  await replay.click();
  await expect(status).toContainText("All fields have answers");
  await office.fill("Bengaluru");
  await undo.click();
  await expect(office).toHaveValue("Bengaluru");
  await expect(team).toHaveValue("");
  await expect(project).toHaveValue("Mobile app");
  await expect(undo).toBeDisabled();
  await page.setViewportSize({ width: 320, height: 720 });
  await project.clear();
  await replay.click();
  await expect(project).toHaveValue("Checkout");
  await expect(office).toHaveValue("Bengaluru");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(project).toHaveValue("Mobile app");
  await expect(office).toHaveValue("");
  await expect(undo).toBeDisabled();
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  expect(requests).toEqual([url]);
  expect(errors).toEqual([]);
});
