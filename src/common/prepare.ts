// Only inject on the first explicit action after navigation.
export async function prepare(tabId: number) {
  const ready = await chrome.tabs
    .sendMessage(tabId, { type: "isReady" }, { frameId: 0 })
    .catch(() => false);
  if (ready === true) return;
  await chrome.scripting.executeScript({ target: { tabId }, files: ["src/content/index.js"] });
}
