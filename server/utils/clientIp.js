import {isIP} from "node:net";

/**
 * Azure App Service adds the caller to X-Forwarded-For as "address:port". The port
 * changes with every connection, so using it as-is makes one visitor look like many.
 * Returns the bare address, or the input unchanged if it isn't a recognisable address.
 */
export function normalizeIp(value) {
  if (typeof value !== "string") return value;
  const raw = value.trim();
  const address =
    raw.match(/^\[([^\]]+)\](?::\d+)?$/)?.[1] || // [2001:db8::1]:443
    raw.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/)?.[1] || // 203.0.113.9:62730
    raw;
  // IPv4 written as IPv6 (::ffff:203.0.113.9). Left alone, the limiter's IPv6 grouping
  // would put every such visitor in one bucket.
  const mapped = address.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i)?.[1];
  const ip = mapped || address;
  return isIP(ip) ? ip : raw;
}

/** Must run before anything that reads req.ip: rate limits, logs and audit records. */
export function normalizeClientIp(req, _res, next) {
  Object.defineProperty(req, "ip", {
    value: normalizeIp(req.ip),
    configurable: true,
    enumerable: true,
    writable: true,
  });
  next();
}
