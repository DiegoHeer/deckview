// BASE_URL is "/deckview" here, without the trailing slash, so add it before joining.
const base = import.meta.env.BASE_URL.replace(/\/?$/, "/");

export const sitePath = (path = "") => `${base}${path}`;
