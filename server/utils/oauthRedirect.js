const productionClientUrl = "https://smartnshine.in";

const migrateLegacyOrigin = (url) => {
  const hostname = url.hostname.toLowerCase();
  if (["smartnshine.app", "www.smartnshine.app", "smartnshine.in", "www.smartnshine.in"].includes(hostname)) {
    return productionClientUrl;
  }
  if (hostname.endsWith(".smartnshine.app")) {
    return `https://${hostname.replace(/\.smartnshine\.app$/, ".smartnshine.in")}`;
  }
  return url.origin;
};

/** The configured website origin. Never taken from the request. */
export const getClientUrl = () => {
  try {
    const configured = new URL(process.env.CLIENT_URL || productionClientUrl);
    if (["http:", "https:"].includes(configured.protocol)) {
      return migrateLegacyOrigin(configured);
    }
  } catch {
    // A malformed setting must not break OAuth callbacks.
  }
  return productionClientUrl;
};

export const getSafeClientRedirectUrl = (req) => {
  const defaultClientUrl = getClientUrl();

  try {
    const rawOrigin = req.query.state || req.query.origin;
    if (typeof rawOrigin !== "string") return defaultClientUrl;
    const parsed = new URL(decodeURIComponent(rawOrigin));
    if (!["http:", "https:"].includes(parsed.protocol)) return defaultClientUrl;
    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "smartnshine.app" ||
      hostname.endsWith(".smartnshine.app") ||
      hostname === "smartnshine.in" ||
      hostname.endsWith(".smartnshine.in") ||
      hostname.endsWith(".vercel.app")
    ) {
      return migrateLegacyOrigin(parsed);
    }
  } catch {
    // Invalid or untrusted origins use the configured frontend.
  }
  return defaultClientUrl;
};
