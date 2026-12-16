import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { Heading, Intro, Row, Sheet, Status, chevron } from '../../components/ui';
import { on } from '../../flags';
import { Fact, Problem } from '../../idp/parts';
import { hardware, signer } from '../device';
import { platformAuthenticators, type Authenticator } from '../server';
import { open, run, useSession } from './session';
import * as steps from './steps';
import { Button, Page } from '../ui';

export default function Account() {
  const { page, busy, error, kept } = useSession();
  const [keys, setKeys] = useState<Authenticator[] | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const methods = await open('/account/two_factor_authentication');
      if (!live) return;
      if (!methods || methods.kind !== 'methods') return router.replace(methods ? '/flow' : '/');
      setKeys(platformAuthenticators(methods));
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
    </Page>
  );
}
