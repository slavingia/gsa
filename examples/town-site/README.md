# A city's site behind the gateway

The website of the City of Anytown, which is invented: a home page, a parking permit form and a records request. It
has no accounts and no sign-in code. It is here to show how little a site has to do once
[the gateway](../../gateway/) is in front of it. It is a concept with sample data. No city has asked for it.

What the site does:

- Reads one header, `Login-Gateway-Assertion`, and checks its signature with the gateway's public key
  (`verifyAssertion`, about twenty lines in `gateway/core.mjs`).
- Fills in the email on the permit form from that header, so the person does not type it.
- Refuses a protected page when the header is missing or does not verify. That is what a person sees if they find
  the site's own address and skip the gateway.
- Checks `verified` again on the records page. The gateway's rule already asked Login.gov for it.

What it leaves to the gateway and Login.gov: the password, the second step, identity verification, the session, and
signing out.

Run it with the gateway and a mock of Login.gov, from the repo's root:

```
node gateway/demo.mjs
```

Then open http://127.0.0.1:8800/. The city's site itself is on http://127.0.0.1:8802/, where the permit form
answers "This page is not available here".

A site that cannot check a signature at all, such as static files in a bucket, can still be gated: the gateway
decides before the request reaches it, and a script on the page can ask `/_login/session` who is signed in.
