const productionClientUrl = "https://smartnshine.in";
const productionHosts = [
  "smartnshine.in",
  "www.smartnshine.in",
  "smartnshine.app",
  "www.smartnshine.app",
];

const parseWebUrl = (value) => {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
};

const migrateLegacyOrigin = (url) => {
  if (productionHosts.includes(url.hostname)) return productionClientUrl;
  if (url.hostname.endsWith(".smartnshine.app")) {
    return `https://${url.hostname.replace(/\.smartnshine\.app$/, ".smartnshine.in")}`;
  }
  return url.origin;
};

/** The configured website origin. Never taken from the request. */
export const getClientUrl = () => {
  // A malformed setting must not break OAuth callbacks.
  const configured = parseWebUrl(process.env.CLIENT_URL || productionClientUrl);
  return configured ? migrateLegacyOrigin(configured) : productionClientUrl;
};

/** Preview sites, listed one by one: anyone can own a *.vercel.app address, so no wildcards. */
const previewOrigins = () =>
  (process.env.OAUTH_PREVIEW_ORIGINS || "")
    .split(",")
    .map((origin) => parseWebUrl(origin.trim())?.origin)
    .filter(Boolean);

/**
 * The website a sign-in started from, if it may receive the result; otherwise null.
 * Without an origin the configured website is used.
 */
export const resolveClientOrigin = (origin) => {
  if (origin === undefined || origin === "") return getClientUrl();
  const url = typeof origin === "string" ? parseWebUrl(origin) : null;
  if (!url) return null;
  if (productionHosts.includes(url.hostname)) return productionClientUrl;

  const isLocal = ["localhost", "127.0.0.1"].includes(url.hostname);
  const allowed =
    url.origin === getClientUrl() ||
    previewOrigins().includes(url.origin) ||
    (isLocal && process.env.NODE_ENV !== "production");
  return allowed ? url.origin : null;
};
