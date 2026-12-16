import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { Heading, Intro, Note, Row, Sheet } from '../../components/ui';
import { Problem } from '../../idp/parts';
import { PARAM, reference } from '../handoff';
import { arrive, server, SERVER } from '../session';
import { Button, Page } from '../ui';
import { ServerError } from '../wire';

export default function Start() {
  const params = useLocalSearchParams();
  const uuid = reference(params[PARAM] as string | string[] | undefined);
  const [failed, setFailed] = useState<ServerError | null>(null);
  const [checking, setChecking] = useState(!!uuid && !!server);

  useEffect(() => {
    if (!uuid || !server) return;
    let live = true;
    server
      .begin(uuid)
      .then((asked) => {
        if (!live) return;
        arrive({ uuid, ...asked });
        router.replace('/passport');
      })
      .catch((error) => {
        if (!live) return;
        setChecking(false);
        setFailed(error instanceof ServerError ? error : new ServerError('unreachable', 'The app could not reach the server. Check your connection, then open the link again.'));
      });
    return () => {
      live = false;
    };
  }, [uuid]);

  if (!server) {
    return (
      <Page title="Login">
        <Intro>This build has no server set, so there is nothing it can do.</Intro>
        <Note>{SERVER ? `“${SERVER}” is not a web address the app can use.` : 'Whoever built it sets the server’s address when they build the app.'}</Note>
      </Page>
    );
  }
  const { origin } = server;
  const website = <Button primary label="Go to the website" onPress={() => Linking.openURL(origin)} />;
  if (checking) {
    return (
      <Page title="Login">
        <Intro>Checking the link from the website.</Intro>
      </Page>
    );
  }
  if (failed) {
    return (
      <Page title="Start again on the website" actions={website}>
        <Problem error={failed} />
        <Note>Nothing was read and nothing was sent.</Note>
      </Page>
    );
  }
  return (
    <Page title="Login" actions={website}>
      <Intro>This app does one thing: it reads the chip in your passport to prove who you are.</Intro>
      <Heading>How it works</Heading>
      <Sheet>
        <Row first title="1. Start on the website" sub="Sign in there. When it asks you to prove who you are, choose the Login app." />
        <Row title="2. Come back here" sub="Open the link it shows you on this phone, or scan its code with your camera." />
        <Row title="3. Read your passport" sub="Hold it to this phone. Then carry on in your browser." />
      </Sheet>
      <Note>{`You sign in and manage your account on the website, ${origin.replace(/^https?:\/\//, '')}. This app has no sign-in of its own.`}</Note>
    </Page>
  );
}
