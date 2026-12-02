/**
 * Required secrets. There are deliberately NO hard-coded fallbacks: a fallback
 * string lives in the public repo, so anyone could use it to forge tokens or
 * decrypt sessions. If a secret is missing the server refuses to start.
 */
const MIN_LENGTH = 32;
// Values copied from .env.example are public, so they are rejected too.
const PLACEHOLDER_RE = /your[_-]|change[_-]this|change[_-]in[_-]production|example/i;

const read = (name) => {
  const value = process.env[name]?.trim();
  if (!value || value.length < MIN_LENGTH) {
    throw new Error(
      `${name} is missing or shorter than ${MIN_LENGTH} characters. ` +
        `Generate one with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
    );
  }
  if (PLACEHOLDER_RE.test(value)) {
    throw new Error(`${name} is still the placeholder from .env.example. Set a real random secret.`);
  }
  return value;
};

export const getJwtSecret = () => read("JWT_SECRET");

/** Super-admin tokens use a separate derived secret, so a normal user/TPO token can never pass as one. */
export const getSuperAdminJwtSecret = () => `${getJwtSecret()}:super-admin`;

export const getSessionSecret = () => read("SESSION_SECRET");

/** Call once at startup: fail fast instead of running with guessable secrets. */
export const assertRequiredSecrets = () => {
  getJwtSecret();
  getSessionSecret();
};
