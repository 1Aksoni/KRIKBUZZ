// Never accept a path, credentials, wildcard or query string as an origin.
export function parseOrigin(
  name: string,
  value: string | undefined,
  requireHttps: boolean,
) {
  const text = value?.trim().replace(/\/$/, "");
  if (!text && !requireHttps) return "";
  const url = text && URL.canParse(text) ? new URL(text) : null;
  if (
    !url ||
    url.origin !== text ||
    url.hostname.includes("*") ||
    (url.protocol !== "https:" && (requireHttps || url.protocol !== "http:"))
  ) {
    throw Error(
      name +
        " must be an exact " +
        (requireHttps ? "HTTPS" : "HTTP(S)") +
        " origin without a path",
    );
  }
  return url.origin;
}
