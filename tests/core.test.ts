import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { exportOptionsAsBase64, exportOptionsAsJson, parseBackupFile } from "../src/common/backup";
import { getDefaultOptions } from "../src/common/constants";
import { prepareSyncPayload } from "../src/common/storage";
import { DataGenerator } from "../src/data/generator";
import { buildElementName, findCustomField } from "../src/data/field-matcher";
import { detectFillableElements } from "../src/content/element-detector";
import { fillElements } from "../src/content/element-filler";
import { pageAddress, pageId } from "../src/common/saved-forms";
import { reviewForm, replayForm } from "../src/content/replay";
import { FillHistory } from "../src/content/history";

function sandbox(html: string) {
  const { window } = new JSDOM(html, { url: "https://example.test/preview" });
  for (const name of [
    "window",
    "document",
    "location",
    "Element",
    "HTMLElement",
    "HTMLInputElement",
    "HTMLTextAreaElement",
    "HTMLSelectElement",
    "ShadowRoot",
    "Event",
    "Node",
    "getComputedStyle",
  ]) {
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
  }
  const opts = getDefaultOptions();
  // jsdom has no layout engine. Rendered visibility is tested in Chromium.
  opts.ignoreHiddenFields = false;
  const controls = () => detectFillableElements(document, opts);
  const fill = async () => fillElements(controls(), opts, -1);
  return { window, opts, controls, fill };
}

for (const encode of [exportOptionsAsBase64, exportOptionsAsJson]) {
  test(encode.name + " carries rules and Unicode, excluding credentials", () => {
    const initial = getDefaultOptions();
    initial.aiSettings.apiKey = "dummy-key";
    initial.passwordSettings.password = "dummy-password";
    initial.syncSettings.syncApiKey = true;
    initial.profiles.push({ id: "a", name: "Anaïs 東京", urlMatch: "example", fields: [] });
    const blob = encode(initial);
    const raw = encode === exportOptionsAsJson ? blob : Buffer.from(blob, "base64").toString();
    assert.doesNotMatch(raw, /dummy-key|dummy-password|aiSettings|syncSettings/);
    const local = getDefaultOptions();
    local.aiSettings.apiKey = "keep-local";
    const restored = parseBackupFile(blob, local);
    assert.equal(restored.aiSettings.apiKey, "keep-local");
    assert.deepEqual(restored.profiles, initial.profiles);
    assert.deepEqual(restored.fields, initial.fields);
    assert.equal(initial.aiSettings.apiKey, "dummy-key");
  });
}

test("sync excludes secrets and does not mutate the source", () => {
  const opts = getDefaultOptions();
  opts.passwordSettings.password = "device-password";
  opts.aiSettings.apiKey = "device-key";
  opts.syncSettings.syncApiKey = true;
  assert.doesNotMatch(JSON.stringify(prepareSyncPayload(opts)), /device-key|device-password/);
  assert.equal(opts.passwordSettings.password, "device-password");
});

test("legacy restore never turns on cloud or sync and refuses malformed field data", () => {
  const legacy = getDefaultOptions();
  legacy.aiSettings.enabled = legacy.syncSettings.enabled = true;
  legacy.aiSettings.apiKey = "legacy";
  const result = parseBackupFile(JSON.stringify(legacy));
  assert.equal(result.aiSettings.enabled, false);
  assert.equal(result.syncSettings.enabled, false);
  assert.equal(result.aiSettings.apiKey, "");
  assert.throws(() => parseBackupFile("not json"));
  assert.throws(() => parseBackupFile(JSON.stringify({ ...legacy, fields: [{}] })));
  assert.throws(() =>
    parseBackupFile(JSON.stringify({ ...legacy, profiles: [{ fields: "bad" }] })),
  );
});

test("standard filling requires no AI and preserves values, consent and ignored fields", async () => {
  const { opts, controls, fill } =
    sandbox(`<input disabled><input type=hidden><input readonly><input value="keep">
    <label>I agree to the terms<input type=checkbox></label><input name=captcha>
    <input type=password autocomplete="current-password"><input autocomplete="one-time-code">
    <input type=email name=email><input type=email name=confirm_email>`);
  assert.equal(opts.aiSettings.enabled, false);
  assert.equal(controls().length, 2);
  await fill();
  const mail = document.querySelectorAll("input[type=email]");
  assert.match(mail[0].value, /@example\.com$/);
  assert.equal(mail[1].value, mail[0].value);
  assert.equal(document.querySelector("input[type=checkbox]").checked, false);
});

test("wrapping labels, HTML autocomplete and shadow-root labels resolve before generic text", () => {
  const { opts, controls } = sandbox(
    '<label>First name<input></label><input autocomplete="family-name"><aside></aside>',
  );
  document.querySelector("aside").attachShadow({ mode: "open" }).innerHTML =
    '<label for="a">City</label><input id="a">';
  const types = controls().map(
    (el) => findCustomField(buildElementName(el, opts.fieldMatchSettings), opts, -1)?.type,
  );
  assert.deepEqual(types, ["first-name", "last-name", "city"]);
});

test("configured profiles take precedence over matching global rules", () => {
  const opts = getDefaultOptions();
  opts.profiles.push({
    id: "qa",
    name: "QA",
    urlMatch: "example",
    fields: [{ type: "text", match: ["firstname"], name: "Sample" }],
  });
  assert.equal(findCustomField("firstname", opts, 0)?.type, "text");
  assert.equal(findCustomField("firstname", opts, -1)?.type, "first-name");
});

test("select skips disabled options, empty placeholders and disabled groups", async () => {
  const { fill } = sandbox(`<select><option value="">Choose</option><option disabled>a</option>
    <optgroup disabled><option>b</option></optgroup><option>c</option></select>
    <select><option value="">Only placeholder</option></select><select></select>`);
  await fill();
  assert.deepEqual(
    Array.from(document.querySelectorAll("select"), (el) => el.value),
    ["c", "", ""],
  );
});

test("radio groups with the same name stay separate and preserve a checked option", async () => {
  const { fill } = sandbox(`<form><input name=g type=radio checked><input name=g type=radio></form>
    <form><input name=g type=radio disabled><input name=g type=radio></form>`);
  await fill();
  assert.deepEqual(
    Array.from(document.querySelectorAll("input"), (el) => el.checked),
    [true, false, false, true],
  );
});

test("decimal steps and a constrained date respect the DOM", async () => {
  const { fill, opts } = sandbox(
    '<input type=number min="1.35" max="2.05" step="0.1"><input type=date min=2028-02-29 max=2028-02-29>',
  );
  opts.ignoreFieldsWithContent = false;
  for (let i = 0; i < 18; i++) {
    await fill();
    const [n, d] = document.querySelectorAll("input");
    assert.ok(n.value && n.checkValidity());
    assert.equal(d.value, "2028-02-29");
  }
});

test("native date bounds take priority over the default date rule", async () => {
  const { fill } = sandbox(
    "<input type=date name=date min=2100-02-01><input type=date name=date max=1920-03-01>",
  );
  await fill();
  for (const el of document.querySelectorAll("input")) assert.ok(el.value && el.checkValidity());
});

test("the native setter updates controlled input listeners without simulating clicks", async () => {
  const { fill } = sandbox('<input name="firstName" maxlength="3">');
  const el = document.querySelector("input");
  const events: string[] = [];
  for (const type of ["input", "change", "click"])
    el.addEventListener(type, () => events.push(type));
  Object.defineProperty(el, "value", {
    get: () => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").get.call(el),
    set: () => {
      throw Error("overrode a framework value tracker");
    },
  });
  await fill();
  assert.deepEqual(events, ["input", "change"]);
  assert.ok(el.value.length > 0 && el.value.length <= 3);
});

test("locale changes generated data and unknown locales have an English fallback", () => {
  assert.match(new DataGenerator("ja").lastName(), /[^\x00-\x7F]/);
  assert.ok(new DataGenerator("unknown").lastName());
});

test("undo restores only fields that still contain generated data and cleans up history", async () => {
  const { fill, controls } = sandbox(
    '<input name="firstName"><input name="lastName"><input type="password" id="pwd">',
  );
  const history = new FillHistory();
  const [a, b] = controls();
  assert.equal(await history.record(controls(), true, fill), 3);
  assert.equal(history.preview().count, 2);
  a.value = "Edited";
  assert.doesNotMatch(history.preview().steps, /Edited|firstName|pwd/);
  assert.equal(history.undo(), 2);
  assert.equal(a.value, "Edited");
  assert.equal(b.value, "");
  assert.equal(history.undo(), 0);
});

test("preview quotes generated strings and skips ambiguous or sensitive fields", async () => {
  const { controls } = sandbox(
    '<input name="other"><input name="other"><input id="apiKey"><textarea data-testid="notes"></textarea>',
  );
  const h = new FillHistory();
  const nodes = controls();
  await h.record(nodes, true, async () => {
    for (const el of nodes) el.value = 'Text "with"\nline break';
    return 0;
  });
  const result = h.preview();
  assert.equal(result.count, 1);
  assert.ok(result.steps.includes(JSON.stringify(nodes[3].value)));
  assert.ok(result.steps.includes("notes"));
});

function filledForm(html: string) {
  const { opts, window } = sandbox(html);
  Object.defineProperty(window.HTMLElement.prototype, "offsetWidth", { get: () => 100 });
  opts.ignoreFieldsWithContent = false;
  const history = new FillHistory();
  const save = () => reviewForm(opts);
  const replay = (record: ReturnType<typeof save>) => replayForm(record, opts, history);
  return { save, replay, history, opts, window };
}

test("save and replay scope is origin, path and hash route, ignoring tracking parameters", async () => {
  const page = pageAddress("https://example.test/a?campaign=skip#contact");
  assert.equal(page, "https://example.test/a");
  assert.equal(pageAddress("chrome://settings/"), "");
  assert.equal(
    pageAddress("https://example.test/#/route?query=skip"),
    "https://example.test/#/route",
  );
  assert.notEqual(await pageId(page), await pageId("https://other.test/a"));
  const { save, replay } = filledForm('<input name="city" value="Chennai">');
  const record = save();
  document.querySelector("input").value = "";
  for (const address of ["https://other.test/preview", "https://example.test/other"]) {
    assert.equal(replay({ ...record, address }).count, 0);
  }
  assert.equal(document.querySelector("input").value, "");
});

test("review excludes sensitive, disabled, hidden, consent and ambiguous fields", () => {
  const { save } = filledForm(
    '<form><input type=password value="x"><input name="city" value="Oslo"><input name="one" readonly value="x">' +
      '<label>Credit card<input value="x"></label><input name="otp" value="543"><input autocomplete="cc-csc" value="x">' +
      '<input name="v" disabled value="x"><textarea hidden name="note">x</textarea><input type="checkbox" name="newsletter" checked>' +
      '<input name="twins" value="x"><input name="twins" value="y"><input type="hidden" name="hidden" value="abc">' +
      '<label>API key<input value="x"></label><input name="a" aria-labelledby="b" value="x"><span id="b">Verification code</span></form>',
  );
  assert.deepEqual(
    save().fields.map((f) => f.value),
    ["Oslo"],
  );
});

test("focus isolates the intended form and replay skips a different form", () => {
  const { save, replay } = filledForm(
    '<form id="billing"><input name="city" value="Kochi"></form><form id="shipping"><input name="city" value="Pune"></form>',
  );
  assert.match(save().error!, /Click inside/);
  const [a, b] = document.querySelectorAll("input");
  b.focus();
  const record = save();
  assert.deepEqual(
    record.fields.map((f) => f.value),
    ["Pune"],
  );
  a.value = b.value = "";
  assert.equal(replay(record).count, 1);
  assert.equal(b.value, "Pune");
  assert.equal(a.value, "");
});

test("replay preserves edits made by the form and skips changed controls", () => {
  const { save, replay, history } = filledForm(
    '<input name="city" value="Paris"><input name="country" value="France"><input type="number" name="seats" value="3">' +
      '<select name="team"><option value="">Choose</option><option selected>IT</option></select><textarea name="notes">Text</textarea>',
  );
  const record = save();
  const [a, b, c] = document.querySelectorAll("input");
  const team = document.querySelector("select");
  const note = document.querySelector("textarea");
  a.value = b.value = c.value = note.value = team.value = "";
  team.options[1].disabled = true;
  c.max = "2";
  note.name = "newField";
  a.addEventListener(
    "input",
    () => {
      b.value = "Set by page";
    },
    { once: true },
  );
  assert.equal(replay(record).count, 1);
  assert.equal(a.value, "Paris");
  assert.equal(b.value, "Set by page");
  assert.equal(history.preview().count, 0);
  assert.equal(history.undo(), 1);
  assert.equal(a.value, "");
  assert.equal(b.value, "Set by page");
  assert.equal(c.value + note.value + team.value, "");
});

test("choices and multiline text replay with one undo and no synthetic clicks", () => {
  const { save, replay, history } = filledForm(
    '<form><label>Pick up<input type="radio" name="method" value="pickup" checked></label>' +
      '<input type="radio" name="method" value="mail"><label>Gift wrap<input type="checkbox" checked></label>' +
      '<textarea name="note">hello\n東京</textarea><select name="colours" multiple><option selected>A</option><option selected>B</option></select></form>',
  );
  const record = save();
  const [pickup, mail, gift] = document.querySelectorAll("input");
  const note = document.querySelector("textarea"),
    colours = document.querySelector("select");
  pickup.checked = gift.checked = false;
  // jsdom can leave selectedOptions stale when assigning selectedIndex directly.
  for (const option of colours.options) option.selected = false;
  note.value = "";
  let clicks = 0;
  document.addEventListener("click", () => clicks++);
  assert.equal(replay(record).count, 4);
  assert.equal(note.value, "hello\n東京");
  assert.ok(pickup.checked && gift.checked);
  assert.equal(colours.selectedOptions.length, 2);
  assert.equal(clicks, 0);
  assert.equal(replay(record).count, 0);
  assert.equal(history.undo(), 4);
  assert.equal(colours.selectedOptions.length, 0);
  mail.checked = true;
  assert.equal(replay(record).count, 3);
  assert.ok(mail.checked && !pickup.checked);
});

test("save skips transparent form sections and supports generated answers", async () => {
  const { opts, save, replay } = filledForm(
    '<div style="opacity:0"><input name="trap" value="skip-me"></div><input name="email" type="email">',
  );
  const input = document.querySelector<HTMLInputElement>("[name=email]")!;
  await fillElements([input], opts, -1);
  const original = input.value;
  assert.match(original, /@example\.com$/);
  const record = save();
  assert.deepEqual(
    record.fields.map((f) => f.value),
    [original],
  );
  input.value = "";
  assert.equal(replay(record).count, 1);
  assert.equal(input.value, original);
});
