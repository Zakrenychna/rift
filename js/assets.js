// The single-file build supplies data URLs for runtime-selected images.
export function assetUrl(name) {
  if (typeof RIFT_BUNDLE !== "undefined") return RIFT_BUNDLE[name];
  return new URL("../assets/" + name, import.meta.url).href;
}
