import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';

import { useShort } from '../../frame';
import { account, forget, leaveFor, open, park, send, useAccount } from '../account';
import { PARAM } from '../handoff';
import { Rendered } from '../render';
import { pages } from '../session';
import { Booklet, Button, Screen } from '../ui';

const HOME = '/account';

export default function Flow() {
  const { page, turn, busy, error } = useAccount();
  const short = useShort();

  useEffect(() => {
    const target = account().resume;
    if (target && pages?.inside(target)) {
      leaveFor(null);
      open(target);
    } else if (!account().page) router.replace('/');
  }, []);

  const capture = page?.capture ?? null;
  useEffect(() => {
    if (!capture) return;
    park(capture.next);
    router.replace(`/?${PARAM}=${capture.session}`);
  }, [capture]);

  const close = () => {
    forget();
    router.replace('/');
  };

  const to = pages;
  if (!to) return <Screen title="Not set up" line="This build has no server set." />;
  if (!page || capture) return <Screen title="One moment" alert={error} action={error ? <Button label="Go back" onPress={close} /> : undefined} />;

  if (page.screen === 'account') {
    const out = page.forms.find((form) => /\/logout$/.test(form.action));
    const leave = async () => {
      if (out) await send(out, { values: {}, checks: {} });
      close();
    };
    return (
      <Screen
        title={page.verified ? 'Identity verified' : 'You’re signed in'}
        line={page.email ?? undefined}
        alert={error}
        action={page.verified ? <Button outline label="Sign out" disabled={busy} onPress={leave} /> : <Button label="Verify your identity" disabled={busy} onPress={() => open('/verify')} />}>
        <Booklet width={short ? 170 : 220} progress={page.verified ? 1 : 0} stamped={page.verified} />
      </Screen>
    );
  }

  if (page.script || page.screen === 'outside') {
    const sheet = async () => {
      const link = await to.sheet(page.path, page.csrf);
      await WebBrowser.openBrowserAsync(link ?? to.absolute(page.path));
      open(HOME);
    };
    return <Screen title={page.heading || 'One step on the website'} line="This step opens in a browser sheet." alert={error} action={<Button label="Open" disabled={busy} onPress={sheet} />} />;
  }

  return (
    <Rendered
      key={turn}
      page={page}
      busy={busy}
      error={error}
      onSend={(form, typed, submit) => send(form, typed, submit)}
      onOpen={(link) => to.inside(link.href) && open(link.href)}
      onClose={close}
    />
  );
}
