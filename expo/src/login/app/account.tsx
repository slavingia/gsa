import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { Heading, Intro, Note, Row, Sheet, Status, chevron } from '../../components/ui';
import { on } from '../../flags';
import { nfcAvailable } from '../../chip/nfc';
import { Fact, Problem } from '../../idp/parts';
import { hardware, signer } from '../device';
import { platformAuthenticators, type Authenticator } from '../server';
import { open, run, server, useSession } from '../session';
import * as steps from '../steps';
import { Button, Page } from '../ui';

export default function Account() {
  const { page, busy, error, kept } = useSession();
  const [keys, setKeys] = useState<Authenticator[] | null>(null);
  const [chip, setChip] = useState<boolean | null>(null);
  const [nfc, setNfc] = useState<boolean | null>(null);

  useEffect(() => {
    let live = true;
    nfcAvailable().then((can) => live && setNfc(can));
    (async () => {
      const methods = await open('/account/two_factor_authentication');
      if (!live) return;
      if (!methods || methods.kind !== 'methods') return router.replace(methods ? '/flow' : '/');
      setKeys(platformAuthenticators(methods));
      if (on('passportChip') && server) setChip((await steps.chipNonce(server, methods)) !== null);
    })();
    return () => {
      live = false;
    };
  }, []);

  const signOut = async () => {
    await run((to, at) => steps.signOut(to, at!));
    router.replace('/');
  };
  const add = async () => {
    const next = await open('/webauthn_setup?platform=true');
    if (next) router.push('/flow');
  };
  const verified = page?.data?.identity_verified;

  return (
    <Page title="Your account" actions={<Button label="Sign out" disabled={busy || !page} onPress={signOut} />}>
      <Intro>You are signed in.</Intro>
      <Problem error={error} />
      <Sheet mt={16}>
        <Fact first label="Email address" value={kept.email ?? 'The one you signed in with'} />
        {verified === undefined ? null : <Fact label="Identity" value={verified ? 'Proved' : 'Not proved yet'} />}
      </Sheet>
      {on('deviceKey') ? (
        <>
          <Heading>This phone</Heading>
          <Sheet>
            <Row
              first
              title={kept.keys.length ? 'Sign-in key on this phone' : 'No sign-in key on this phone'}
              sub={kept.keys.length ? `Kept in ${hardware.kind.replace(/^This/, 'this')}` : signer ? 'Add one to sign in with your face or fingerprint' : 'This device cannot keep one'}
              right={chevron}
              onPress={() => router.push('/device')}
            />
            {!kept.keys.length && signer ? <Row title="Add this phone" right={chevron} onPress={add} /> : null}
          </Sheet>
        </>
      ) : null}
      {keys && keys.length ? (
        <>
          <Heading>Face or touch unlock on your account</Heading>
          <Sheet>
            {keys.map((key, index) => (
              <Row key={key.id} first={index === 0} title={key.name} right={<Status>On</Status>} />
            ))}
          </Sheet>
        </>
      ) : null}
      {on('passportChip') ? (
        <>
          <Heading>Prove who you are</Heading>
          <Sheet>
            {chip ? (
              <Row first title="Read your passport’s chip" sub={nfc === false ? 'This device has no chip reader' : 'Hold your passport to this phone'} right={chevron} onPress={() => router.push('/passport')} />
            ) : (
              <Row first title="Read your passport’s chip" sub={chip === null ? 'Asking the server' : 'This server does not take a passport read yet'} />
            )}
          </Sheet>
          {chip === false ? <Note>The app can read the chip, but the server has nowhere to send the result, so the step is left out.</Note> : null}
        </>
      ) : null}
    </Page>
  );
}
