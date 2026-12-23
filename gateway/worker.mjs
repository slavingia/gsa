// The gateway as a Worker: the same decision as server.mjs, at an edge the site already sits behind. Routed on the
// site's own hostname, fetch() reaches the site's server. Set GATEWAY_ORIGIN to send requests somewhere else.
import { configFrom, createGateway, finish } from './core.mjs';

let ready;

export default {
  async fetch(request, env) {
    let gateway;
    try {
      ready ??= createGateway(configFrom(env));
      gateway = await ready;
    } catch (e) {
      ready = undefined;
      // The reason goes to the operator's log, not to a visitor.
      console.error(`Login.gov gateway: ${e.message}`);
      return new Response('This site is not available right now.', { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
    }

    const decision = await gateway.decide(request);
    if (decision.response) return decision.response;

    const { headers, after } = decision.forward;
    const url = new URL(request.url);
    const target = gateway.config.origin ? `${gateway.config.origin}${url.pathname}${url.search}` : request.url;
    const answer = await fetch(new Request(new Request(target, request), { headers, redirect: 'manual' }));
    // A switch of protocols, such as a WebSocket, cannot be rewrapped and carries no page to protect from a cache.
    if (answer.status === 101) return answer;
    const out = new Response(answer.body, answer);
    finish(out.headers, after);
    return out;
  },
};
