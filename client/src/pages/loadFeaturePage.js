let page;

/**
 * Loads the page used by the product pages and guides. main.jsx calls it before the first draw when the
 * built page already shows one. React then finds the code ready and does not flash its loading screen.
 */
export const loadFeaturePage = () =>
  page ? {then: (done) => done(page)} : import("./FeaturePage").then((loaded) => (page = loaded));
