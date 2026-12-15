import { b64, random } from './bytes.mjs';
import { importPublic, makeKey, signJwt, thumbprint, verifyJwt } from './jose.mjs';
import { DEMO_KEY_STORAGE } from './profiles.mjs';
import { makeCertificate } from './x509.mjs';

export const CLIENT_ID = 'https://wallet.login-wallet-concept.example';

export class Unattested extends Error {}

export const CHECKS = {
  demo: async (evidence) => {
    if (evidence?.statement !== 'This is a browser. No operating system vouches for this app or its keys.') throw new Unattested('The demo evidence is missing its statement');
    return { app: 'unverified', keyStorage: [DEMO_KEY_STORAGE], userAuthentication: [DEMO_KEY_STORAGE] };
  },
};

export async function makeAuthority({ organization, root, leaf, days = 365, now = new Date(), usage, uri }) {
  const ca = await makeKey({ extractable: true });
  const signer = await makeKey({ extractable: true });
  const from = new Date(now.getTime() - 3_600_000);
  const to = new Date(now.getTime() + days * 86_400_000);
  const rootName = { o: organization, cn: root };
  const rootDer = await makeCertificate({ serial: random(8), subject: rootName, issuer: rootName, publicKey: ca.publicKey, signer: ca.privateKey, ca: true, from, to });
  const leafDer = await makeCertificate({ serial: random(8), subject: { o: organization, cn: leaf }, issuer: rootName, publicKey: signer.publicKey, signer: ca.privateKey, usage, uri, from, to });
  return { root: rootDer, chain: [leafDer], privateKey: signer.privateKey, jwk: signer.jwk };
}

export async function createProvider({ now = () => new Date(), checks = CHECKS, authority } = {}) {
  const signer = authority ?? (await makeAuthority({ organization: 'Demo wallet provider that no real issuer trusts', root: 'Demo wallet provider root', leaf: 'Demo wallet attestations', now: now() }));
  const x5c = signer.chain.map(b64);
  const seconds = () => Math.floor(now().getTime() / 1000);
  const challenges = new Map();

  async function examine(body) {
    const check = checks[body?.platform];
    if (!check) throw new Unattested('This kind of device evidence is not accepted');
    const challenge = challenges.get(body.challenge);
    challenges.delete(body.challenge);
    if (!challenge || challenge < now().getTime()) throw new Unattested('The challenge is unknown or has expired');
    return check(body.evidence, body);
  }

  return {
    root: signer.root,
    challenge() {
      const value = b64(random(18));
      challenges.set(value, now().getTime() + 120_000);
      return { challenge: value };
    },
    async attestWallet(body) {
      await importPublic(body.instance_key);
      const found = await examine(body);
      const iat = seconds();
      return {
        attestation: await signJwt(
          { typ: 'oauth-client-attestation+jwt', x5c },
          { iss: CLIENT_ID, sub: CLIENT_ID, iat, exp: iat + 3600, cnf: { jwk: body.instance_key }, wallet_name: 'Login.gov wallet (concept)', wallet_link: 'https://slavingia.github.io/gsa/', app_integrity: found.app },
          signer.privateKey,
        ),
      };
    },
    async attestKeys(body) {
      if (!Array.isArray(body.keys) || !body.keys.length || body.keys.length > 8) throw new Unattested('Send between one and eight keys');
      for (const key of body.keys) await importPublic(key);
      if (typeof body.nonce !== 'string' || !body.nonce) throw new Unattested('Send the issuer’s nonce');
      const wallet = await verifyJwt(body.wallet_attestation, signer.jwk, { typ: 'oauth-client-attestation+jwt' });
      const pop = await verifyJwt(body.proof, wallet.payload.cnf.jwk, { typ: 'key-attestation-request+jwt' });
      const listed = await Promise.all(body.keys.map(thumbprint));
      if (pop.payload.nonce !== body.nonce || JSON.stringify(pop.payload.keys) !== JSON.stringify(listed)) throw new Unattested('The request was not signed by this wallet');
      const found = await examine(body);
      const iat = seconds();
      return {
        attestation: await signJwt(
          { typ: 'key-attestation+jwt', x5c },
          { iss: CLIENT_ID, iat, exp: iat + 600, attested_keys: body.keys, key_storage: found.keyStorage, user_authentication: found.userAuthentication, nonce: body.nonce },
          signer.privateKey,
        ),
      };
    },
  };
}
