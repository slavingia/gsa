# An agency's own pages around Login with America

A second client of the mock API in `idp-mock/`, for an invented agency (the "Office of Trail Permits"). It is here to show where the line sits when an agency builds its own interface. It is a concept with sample data. Login with America is the concept's name for the sign-in service, and no agency, GSA or Login.gov has decided any of this.

What the agency owns here:

- The entry page, in its own design, saying what it asks for and why.
- The page a person returns to, which trades the single-use code (authorization code with PKCE), checks the ID token's signature, audience and nonce, and shows the result.

What it hands to Login with America: the password, the second step, identity verification and the consent decision. The button "Try to start a sign-in from this page" shows why that is not just a convention. The flow API refuses any request whose `Origin` is not the service's own front end, and sends no CORS headers for it.

Run it from the repo's root:

```
node idp-mock/server.mjs
```

The agency page is then on http://127.0.0.1:4190. The service's front end is the America app on http://localhost:8081 (`npm run start:america` in `expo/`). Sign in as `jordan.rivera@example.com`; the app shows the invented password and codes.
