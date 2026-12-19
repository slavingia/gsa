# Login.gov in front of any site, with no change to the site

A design, by Sahil Lavingia, for a gateway that puts Login.gov sign-in in front of a website whose owner has no
developer. It is a concept. It is not an official Login.gov or GSA product or plan, and no city, agency or company
named here has asked for it or agreed to it.

It is built far enough to run: [`gateway/`](../../gateway/) is the gateway, as a Node service and as a Worker, with a
mock of Login.gov to run it against, and [`examples/town-site/`](../../examples/town-site/) is an invented city's
site behind it. [What is real and what is not](#what-is-real-and-what-is-not) says exactly how far.

## The idea

Adding Login.gov to a site today is a software project. Someone writes the OpenID Connect or SAML exchange into the
application, makes a key pair with an `openssl` command, uploads the certificate, keeps a session, and handles the
return from Login.gov and every way it can fail
([the developer guide](https://developers.login.gov/oidc/getting-started/)). A federal agency has people for that.
A town with a website, a permit form and one person who looks after both does not.

Federal agencies now have to offer Login.gov on their public sites that have a sign-in
([OMB M-26-18](https://www.whitehouse.gov/wp-content/uploads/2026/08/M-26-18-Scaling-Use-of-Login.gov-to-Deliver-a-Universal-Sign-on-for-Public-Services.pdf),
August 2026), and state and local governments can use it under an agreement with GSA
([GSA, August 2024](https://www.gsa.gov/blog/2024/08/26/gsas-logingov-expands-services-into-states)). The smaller
the government, the more the integration itself is what stands in the way.

A gateway moves that work out of the site:

1. The site's address points at the gateway instead of at the site.
2. The site's owner lists which paths are open, which need a sign-in, and which need a verified identity.
3. The gateway sends anyone who is not signed in to Login.gov, checks what comes back, and keeps the session.
4. Every request that may go through reaches the site with one signed header saying who is asking.

The site does not hold a key, speak a protocol or keep a session. If it does nothing at all, its protected pages
are still closed to anyone who has not signed in. If it reads the header, it can fill in a form or look up a record.

## What exists

| | What it does | What this takes from it |
| --- | --- | --- |
| **Login.gov's own integration** | OpenID Connect with a signed client assertion (`private_key_jwt`) or PKCE, or SAML. [It does not accept a client secret](https://developers.login.gov/oidc/getting-started/#unsupported-methods), because a shared secret has to be kept in two places. | That rule is sound, and it is why most ready-made tools cannot be pointed at Login.gov. The gateway holds the key so the site never has to. |
| **oauth2-proxy** | An open-source reverse proxy that signs people in before passing requests on. [It has a Login.gov provider](https://oauth2-proxy.github.io/oauth2-proxy/configuration/providers/login_gov). | Proof the pattern works with Login.gov. It is a general tool to configure and host. This is the same idea cut down to one job: three levels, path rules, a signed header, and nothing to choose. |
| **Cloudflare Access** | An identity-aware proxy at an edge many sites already use. Its [generic OpenID Connect connector takes a client ID and a client secret](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/generic-oidc/), and it is [priced per user](https://www.cloudflare.com/plans/sase-zero-trust/). | The right place for a gateway is an edge the site is already behind. A product for a workforce does not fit a whole town, so the gateway is a Worker, which is [billed per request](https://developers.cloudflare.com/workers/platform/pricing/). |
| **AWS load balancers and Cognito** | A load balancer can sign people in with an OpenID Connect provider, but [it needs a client secret](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/listener-authenticate-users.html). AWS's [guide to using Login.gov with Cognito](https://aws.amazon.com/blogs/publicsector/using-login-gov-as-an-oidc-idp-with-amazon-cognito-user-pools) puts an API Gateway and a Lambda function in between to sign the assertion. | The same gap, bridged by writing code. |
| **Akamai Enterprise Application Access** | An access proxy that [accepts outside SAML and OpenID Connect providers](https://techdocs.akamai.com/eaagov/docs/add-new-idp), [authorized at FedRAMP Moderate](https://www.akamai.com/blog/security/enterprise-application-access-fedramp-moderate-authorization) and built for employees, contractors and partners. | Large agencies already sit behind this edge. Whether it can sign an assertion for Login.gov is a question for Akamai. |
| **The IRS's Secure Access Digital Identity** | IRS applications sit behind one platform that hands sign-in to credential providers and gives each taxpayer one identifier ([privacy assessment](https://www.irs.gov/pub/irs-pia/sadi-pia.pdf)). | The same shape inside one agency: applications that never handle a sign-in. |
| **Agencies' own sign-on proxies** | The [Login.gov module for Drupal](https://git.drupalcode.org/project/login_gov) notes that many agencies run a proxy identity provider of their own in front of their sites. | Agencies with engineers have built this for themselves, one at a time. |

## How it works

A person asks for `/permits/apply`. The rule for that path says `signed-in`, and they have no session.

1. **Out.** The gateway makes a `state` and a `nonce`, seals them with the path into a cookie that lasts ten
   minutes, and redirects to Login.gov's authorization endpoint with exactly what
   [Login.gov documents](https://developers.login.gov/oidc/authorization/): `acr_values`, `client_id`, `nonce`,
   `prompt=select_account`, `redirect_uri`, `response_type=code`, `scope` and `state`.
2. **Back.** Login.gov returns the person to `/_login/callback` with a code. The gateway opens the cookie and
   compares the `state`. A return that this browser did not start stops here.
3. **Exchange.** The gateway trades the code at the token endpoint, proving who it is with a JWT signed by its
   private key ([as documented](https://developers.login.gov/oidc/token/): RS256, `iss` and `sub` the client ID,
   `aud` the token endpoint, a `jti`, two minutes to live). No secret is sent.
4. **Check.** It verifies the ID token against [Login.gov's published keys](https://developers.login.gov/oidc/certificates/),
   found through discovery and fetched again if the key has been rotated: the signature, the issuer, the audience,
   the expiry, the `nonce`, and the hashes that tie the token to this code and this access token. Then it asks the
   user info endpoint for the email address and checks that the answer is about the same person.
5. **Session.** It seals who signed in, and at what level, into a cookie, and sends the person to the page they
   asked for.
6. **Through.** From then on each request to a protected page is passed to the site with
   `Login-Gateway-Assertion`, a JWT the gateway signs that lasts one minute.

A path whose rule says `verified` works the same way with a different `acr_values`. Login.gov walks the person
through identity verification if they have not done it, and someone who was only signed in is sent back to do so.

## What the site is told

As little as will do. By default: Login.gov's identifier for the person, their email address, whether this session
verified their identity, and when they signed in.

- **Nothing on a public page.** A public page is the same for everyone, so it is passed through with no header and
  can be cached as before.
- **More only when asked for.** A name or a date of birth can be added to the scopes for verified pages, and
  arrives under `attributes`.
- **Never a Social Security number.** The gateway refuses to start if it is configured to ask for one. A number
  that rides in a header on every request to a web server is one log line away from a breach.
- **Signed, not just set.** A header anyone could type is worth nothing, so the header is signed and anything a
  visitor sends under the same names is removed first. A site that cannot check a signature can ask for plain
  headers, and should then make sure nothing can reach it except through the gateway.

## Safe by construction

Each of these is a rule in the code with [a test](../../gateway/gateway.test.mjs) that fails if it is broken.

**Closed unless opened.** A path with no rule needs a sign-in. A page nobody thought about stays shut.

**One reading of an address.** A gateway and the server behind it can read the same address differently. One folds
case, another drops `;parameters` or a trailing dot, and each difference is a way to reach a protected page through
a rule written for a public one. The gateway matches on the reading that protects the most and refuses an address
with an encoded slash, backslash or dot.

**A sign-in belongs to the browser that began it.** The `state` lives in a sealed cookie, so a link to a finished
sign-in cannot sign someone else in as the sender.

**A token is believed only if every check passes.** Wrong key, no signature, another issuer, another site, another
sign-in, another code, expired, or user info about someone else: each ends on a page that says nobody was signed in.
A discovery document that points away from Login.gov is not followed, and neither is a redirect from the token
endpoint.

**The level asked for is the level required.** If a page needs a verified identity and the answer comes back at a
lower level, the page stays shut.

**A session is short and unreadable.** It is sealed with AES-256-GCM under a key derived from the gateway's secret,
set `HttpOnly`, `Secure`, `SameSite=Lax` and with the `__Host-` prefix, lasts twelve hours at most and thirty
minutes unused (the limits [NIST SP 800-63B](https://pages.nist.gov/800-63-3/sp800-63b.html#aal2reauth) set for a
second-factor session), and never reaches the site.

**A page drawn for one person is not cached for the next.** A response to a request that carried the header is
marked `private, no-store` unless the site already marked it private.

**Nowhere to be redirected to.** After a sign-in a person returns to a path on the same site and nowhere else.

**The log holds no one.** A method, a path and a status. Not a query, where the sign-in code travels, and not an
email address.

## Where it runs

**Next to the site.** `server.mjs` is a reverse proxy in Node. It fits a site with a server and someone who can
restart it.

**At an edge the site is already behind.** `worker.mjs` is the same code as a Worker. Nothing new is hosted, the
site's server is untouched, and the edge's own protections stay in front of it. For a government that matters in
procurement too: Cloudflare's government service holds
[FedRAMP High and GovRAMP Moderate](https://www.cloudflare.com/press/press-releases/2026/cloudflare-achieves-fedramp-high-authorization-to-secure-and-accelerate-the-u-s-governments-critical-missions/).
The code uses only `fetch` and Web Crypto, so the same file should run on another vendor's edge. Only Cloudflare's
runtime has been tried.

**Run by Login.gov itself.** A site with neither could point its address at a gateway Login.gov operates. That is
the least work for the site and the most for Login.gov. It would sit in the path of every request: the site would
be down when the gateway was, and everything people send the site, health, tax and court information included,
would pass through it. That is a far larger responsibility than answering a sign-in, and this design does not
need it. The first two keep Login.gov where it is today.

## What a gate is not

- **Not single sign-on.** A site that already has accounts still asks people to log in to those, unless it reads
  the header and matches it to an account. The gateway fits best in front of a site with no accounts: forms,
  permits, requests, records.
- **Not for a site someone else hosts.** A portal on a vendor's address cannot be wrapped by changing a DNS record.
  That needs the vendor to offer Login.gov as a setting.
- **Not a lock on the back door.** If the site's server can be reached directly, the gateway can be walked around.
  The server should accept requests only from the gateway, or check the signature, as the sample site does.
- **Not the agreement.** See below.

## What this does not solve

- **The paperwork.** A configuration reaches production only once
  [it is named in a signed agreement, and the launch itself can take two weeks](https://developers.login.gov/production/).
  A gateway that takes ten minutes to set up does not shorten that. It only means the agreement is the whole job.
- **Who is the partner.** Each site is its own configuration with its own redirect addresses. Whether a state could
  hold one agreement that its towns join is a question of policy, not code.
- **What verification costs, and who pays.** The gateway makes it one word in a rule. Login.gov still does the work.
- **Languages and assistive technology.** The gateway's own pages are few, plain HTML and in English. They have not
  been tested with a screen reader.
- **Abuse.** There is no rate limit here. At an edge, the edge has one.
- **An office with no website to wrap.** A clerk at a counter needs something else: a link to send that comes back
  with an answer. That is not built here.

## What is real and what is not

- **Real:** the sign-in exchange with a key, the token checks, the session, the header, the path rules, the reverse
  proxy and the Worker. 35 tests run them, including a whole sign-in over HTTP in front of a separate server.
- **Real:** the certificate `keys.mjs` makes is read back by Node and by `openssl`, the tools a portal would use.
- **Run, on one computer:** the demo in a browser, through the Node gateway and through the Worker in workerd under
  `wrangler dev`: sign in, post a form, step up to a verified identity, sign out.
- **A mock:** Login.gov. `mock-login.mjs` enforces the rules Login.gov publishes and refuses what Login.gov says it
  refuses, but it shares no code with Login.gov. The gateway has never signed anyone in at Login.gov or at its
  sandbox, which takes a Partner Portal team to set up.
- **Never deployed:** the Worker, to any edge.
- **Invented:** the City of Anytown, its site and the two people.
