# Ask and USAi

Sahil, 2026-12-30: “ensure we're using usai.gov all this”. [USAi](https://www.usai.gov) is GSA’s shared AI service for federal agencies. This page says what America’s Ask line does with it, what is documented about USAi, and what is still needed from GSA. It is a design concept: nobody at USAi or GSA has seen it, agreed to it, or issued a key, and it has never been run against USAi.

## What Ask did before, and does now

Before: Ask called no model. `answer()` in `expo/src/ask/answers.ts` matches the typed words against a short list on the phone, and every answer opens a screen the app already has. Nothing typed was sent. A search of the repository found no other call to any model, in the app, its scripts or the mocks.

Now, only with `askUsai` on and `EXPO_PUBLIC_USAI_PROXY_URL` set (both off by default; the flag is off in the concept and the production profiles, and `?flags=all` leaves it out):

1. The list answers first. A question that matches a topic never leaves the phone.
2. A question that matches nothing is sent, alone, to the proxy in [`usai-proxy/`](../../usai-proxy/proxy.mjs). Nothing else goes with it: no wallet fact, name, identifier or key. It is cut to the 200 characters Ask already allows.
3. The proxy holds the USAi key and asks USAi with a fixed system prompt (short, plain, general guidance, no personal details, check with the agency), a model from its own settings, a cap on the length of the answer and a short timeout. It passes on only the words of the first reply.
4. Ask shows those words with the line “Answered with USAi, GSA’s AI platform. It can be wrong. Check with the agency.”, and the usual screens (Benefits, Forms, Your records) under them. The line under the box says where a question goes, before anyone types one.
5. Any failure (no proxy, a limit, USAi’s content filter, a timeout, an empty or odd reply) leaves today’s line, “I can’t answer that yet”. A chat opened again later is answered from the list alone and sends nothing.

The production app has no Ask, and the client is not in its bundle (`src/flags.test.ts` walks the imports, and `npm run export:login` passes).

## What USAi documents

From [usai.gov/api-documentation](https://www.usai.gov/api-documentation), read on 2026-12-30:

- A REST API shaped like OpenAI’s Chat Completions: `POST <base url>/api/v1/chat/completions` with `model`, `messages`, `max_tokens`, `temperature` (0 to 1), `top_p` and `stream`, answered with a `chat.completion` object. `GET /api/v1/models` lists the model ids a tenant may use, and the page says that list, not the page, is the authority. Embeddings too, which Ask does not use.
- `Authorization: Bearer <key>`. “All API requests require an API key.” The base URL and the agency’s instructions for requesting a key are shown after sign-in, so neither is public.
- Limits: 3 calls a second a key for models and chat completions; a 429 for a rate limit or for a weekly budget. No structured output or audio. For OpenAI and xAI models an Azure content filter answers 400; for the others there is no guardrail but the provider’s.
- Best practices: keep keys in a secure backend service, never in a distributed application or a repository; authenticate callers; send only the data needed and no unneeded personal data; keep prompts out of debug logs; have a way to switch the feature off at once; have a human review consequential outputs; and “obtaining an API key does not constitute formal deployment authorization”.
- Who may use it ([partnerships](https://www.usai.gov/partnerships)): agencies or major bureaus under an Interagency Agreement with GSA, for their federal employees and contractors with .gov or .mil addresses. USAi is a cost-recoverable service with a platform fee and token costs. Individuals and teams cannot join on their own.

That last point matters: the page describes access for an agency’s staff, not for the public. An app anyone can download, asking on behalf of the public, is a different thing from anything documented. Whether USAi may serve it is a question for GSA, not something this repository can settle.

## What is needed from GSA and the USAi team

1. An agreement or answer on whether USAi may be used by a public-facing app for the general public, or only by an agency’s own staff. If only staff, Ask with USAi may be limited to a build for federal users.
2. A base URL and an API key for the project, issued to the owner who will run the proxy, and the tenant’s `GET /api/v1/models` list so `USAI_MODEL` is a real id, not a guess.
3. Whether a mobile or browser app may call USAi directly, or a proxy like this one is required. The proxy exists because the key cannot be shipped in an app.
4. The authorization status for such a use: the Authority to Use and ATO position, privacy impact assessment and any approval the agency needs before real people ask real questions.
5. The rate and budget limits for the key, and who pays the token costs. The proxy keeps under 3 calls a second in all, shared by everyone using it.
6. What USAi keeps of a prompt and a reply, for how long, who can read it, and whether it trains or is reviewed by anyone. The app tells people their question is sent; the answer to this decides what else it must say.
7. The content-filter and system-prompt expectations for an application built on the API, since only USAi Chat has built-in guardrails.
8. The contract or partnership path (partnerships@usai.gov; support@usai.gov for questions).

## Running the proxy

`usai-proxy/` is plain Node with no dependencies, like `notify/` and `gateway/`. It reads its settings from its environment only and refuses every question, with a 503, while any is missing.

```
USAI_BASE_URL=https://<the tenant's base url>   # https only
USAI_API_KEY=<the key>                          # from the host's secret store, never a file in this repository
USAI_MODEL=<an id from the tenant's /api/v1/models>
USAI_ORIGINS=https://<a browser origin allowed to ask>,…   # optional; a phone sends no origin
USAI_TRUST_PROXY=1                              # only behind a proxy that sets X-Forwarded-For
USAI_DISABLED=1                                 # the quick switch: every question is refused
node usai-proxy/server.mjs                      # listens on 127.0.0.1:8787 (USAI_PORT, USAI_HOST)
```

Put it behind TLS and publish its https address. The app reads it from `EXPO_PUBLIC_USAI_PROXY_URL` (a public build-time value, not a secret, set in the environment of whoever builds the app) and also needs `EXPO_PUBLIC_FLAGS=askUsai`. `USAI_API_KEY` lives only in the proxy host’s secret store. Tests: `node --test` in `usai-proxy/`, also run by `npm test` in `expo/`; they use a stand-in for USAi, and prove that the key goes upstream only and that no question or answer is logged.

The proxy logs a method, a path, a status and a time, nothing else. It does not authenticate callers: anyone who can reach it can ask, within its rate limit. Before the public can reach it, GSA has to decide who may (item 1 above) and the proxy needs the caller check that decision calls for.

## What has not been checked

- No call has been made to USAi, with any key. The request and reply shapes follow its documentation only.
- The model id, the system prompt’s effect on a real model, and the answers a real model gives are untried.
- It has not run on a phone. The web harness and unit tests are all there is.
- A real model can be wrong. The screen says so, and the list’s own answers, which open real screens, stay first.
