import { router } from 'expo-router';
import { useEffect } from 'react';

import { Intro, Note } from '../../components/ui';
import { Problem } from '../../idp/parts';
import { open, server, SERVER, useSession } from '../session';
import { Button, Page } from '../ui';

export default function Start() {
  const { busy, error, ready } = useSession();
  useEffect(() => {
    if (!ready || !server) return;
    open('/').then((page) => {
      if (page?.kind === 'account') router.replace('/account');
    });
  }, [ready]);

  if (!server) {
    return (
      <Page title="Login">
        <Intro>This build has no sign-in server set, so there is nothing it can do.</Intro>
        <Note>{SERVER ? `“${SERVER}” is not a web address the app can use.` : 'Whoever built it sets the server’s address when they build the app.'}</Note>
      </Page>
    );
  }
  const go = async (path: string) => {
    const page = await open(path);
    if (page) router.push(page.kind === 'account' ? '/account' : '/flow');
  };
  return (
    <Page
      title="Login"
      actions={
        <>
          <Button primary label="Sign in" busy={busy} onPress={() => go('/')} />
          <Button label="Create an account" disabled={busy} onPress={() => go('/sign_up/enter_email')} />
        </>
      }>
      <Intro>Sign in, keep a sign-in key on this phone, and prove who you are by reading the chip in your passport.</Intro>
      <Note>{`This app talks to ${server.origin}.`}</Note>
      <Problem error={error} />
    </Page>
  );
}
