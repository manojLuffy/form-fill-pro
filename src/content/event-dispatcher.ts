// A native setter bypasses the per-element value tracker installed by React.
// Assign first through this helper, then dispatch exactly one input/change pair.
export function setValue(el: HTMLInputElement | HTMLTextAreaElement, text: string): void {
  const proto =
    el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  const value = el.maxLength >= 0 ? text.slice(0, el.maxLength) : text;
  if (setter) setter.call(el, value);
  else el.value = value;
}

export function fireEvents(element: Element): void {
  for (const type of ["input", "change"]) {
    element.dispatchEvent(new Event(type, { bubbles: true, composed: true }));
  }
}
