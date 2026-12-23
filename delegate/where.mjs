// A page asks this file where the service is.
// On a static host this is the file it gets: there is no service, and the page runs one itself (`local.mjs`).
// `server.mjs` answers this address with its own, so a page it serves talks to it instead.
export const service = null;
