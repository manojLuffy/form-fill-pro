import { getDefaultOptions } from "@/common/constants";
import { reviewForm, replayForm } from "@/content/replay";
import { FillHistory } from "@/content/history";

const form = document.querySelector<HTMLFormElement>("#weekly")!;
const inputs = Array.from(form.querySelectorAll("input"));
const replay = document.querySelector<HTMLButtonElement>("#replay")!;
const undo = document.querySelector<HTMLButtonElement>("#undo")!;
const status = form.querySelector("output")!;
const options = getDefaultOptions();
const history = new FillHistory();

function mark(input: HTMLInputElement, text: string) {
  const row = input.parentElement!;
  row.toggleAttribute("data-filled", text === "Filled");
  row.querySelector(".flag")!.textContent = text;
}

function reset() {
  history.clear();
  undo.disabled = true;
  inputs.forEach((input) => mark(input, ""));
  status.textContent = "Edit any field before or after you replay.";
}

function start() {
  // Capture the fictional answers using the same identifiers as the extension.
  const examples = document.querySelectorAll("dd");
  inputs.forEach((input, i) => (input.value = examples[i].textContent || ""));
  const sample = reviewForm(options);
  form.reset();
  if (!sample.address || sample.error || sample.fields.length !== inputs.length) {
    status.textContent = sample.error || "Open this demo over HTTP or HTTPS to try Replay.";
    return;
  }
  reset();
  replay.disabled = false;
  form.addEventListener("reset", reset);
  form.addEventListener("submit", (event) => event.preventDefault());
  for (const input of inputs) {
    input.addEventListener("input", () => mark(input, input.value ? "Your edit" : ""));
  }
  replay.addEventListener("click", () => {
    const before = inputs.map((input) => input.value);
    const result = replayForm(sample, options, history);
    if (result.error) {
      status.textContent = result.error;
      return;
    }
    inputs.forEach((input, i) => mark(input, input.value !== before[i] ? "Filled" : "Kept"));
    if (result.count) undo.disabled = false;
    status.textContent = result.count
      ? `${result.count} filled · ${inputs.length - result.count} kept. Try editing a field, then undo.`
      : "All fields have answers. Clear one to fill it again.";
  });
  undo.addEventListener("click", () => {
    const count = history.undo();
    undo.disabled = true;
    inputs.forEach((input) => mark(input, input.value ? "Kept" : ""));
    status.textContent = `${count} restored. Your edits stayed in place.`;
  });
}

start();
