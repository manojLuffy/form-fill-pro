// Store a page fingerprint, not the original URL, query parameters or fragments.
// A hash router's path matters, ordinary anchors don't.
export function pageAddress(href: string): string {
  const url = new URL(href);
  if (url.protocol !== "https:" && url.protocol !== "http:") return "";
  const route = /^#!?\//.test(url.hash) ? url.hash.split("?")[0] : "";
  return url.origin + url.pathname + route;
}

export interface SavedField {
  key: string;
  label: string;
  value: string | string[] | true;
  display: string;
}

export interface SavedForm {
  id: string;
  name: string;
  site: string;
  pageId: string;
  fields: SavedField[];
}

export interface Review {
  address: string;
  fields: SavedField[];
  error?: string;
}

export interface ReplayRequest {
  address: string;
  fields: SavedField[];
}

export async function pageId(address: string) {
  if (!address) return "";
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(address));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
