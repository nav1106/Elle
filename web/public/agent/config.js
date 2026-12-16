// Where Elle's comparison API lives, for code that runs outside the Next.js page, such as the
// action bridge other agent sites load. Locally the Next dev server proxies /api.
const HOSTED_API = "https://elle-api-upwj.onrender.com";

export const API_BASE = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) ? "" : HOSTED_API;
