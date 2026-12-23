import { router } from 'expo-router';
import { useEffect } from 'react';
import { Linking } from 'react-native';

import { feel } from '../../feel';
import { on } from '../../flags';
import { account, fail, forget, leaveFor, open, park, send, useAccount } from '../account';
import { enter as startFinder } from '../benefits/answers';
import { webauthn } from '../device';
import { PARAM } from '../handoff';
import { initial, shown, SIGN_OUT, type Form, type Submit, type Typed } from '../pages';
import { Rendered } from '../render';
import { pages } from '../session';
import { Button, Screen } from '../ui';
import { B } from '../words';

export default function Flow() {
  const { page, turn, busy, error } = useAccount();

  useEffect(() => {
    const target = account().resume;
    if (target && pages?.inside(target)) {
      const advance = account().advance;
      leaveFor(null);
      open(target).then((waiting) => {
        const form = advance ? waiting?.forms.find((candidate) => candidate.id !== SIGN_OUT && !candidate.fields.some(shown)) : null;
        if (waiting && form && !waiting.capture) send(form, initial(waiting), form.submits.find((submit) => submit.primary) ?? form.submits[0]);
      });
    } else if (!account().page) router.replace('/');
  }, []);

  const capture = page?.capture ?? null;
  useEffect(() => {
    if (!capture) return;
    park(capture.next, page?.inPerson ?? null);
    router.replace(`/?${PARAM}=${capture.session}`);
  }, [capture, page?.inPerson]);

  const verified = page?.screen === 'account' && page.verified;
  const refused = !!page?.alert || !!page?.errors.length;
  useEffect(() => {
    if (verified) feel('success', 'success');
    else if (refused) feel('nope');
  }, [verified, refused, turn]);

  const close = () => {
    forget();
    router.replace('/');
  };

  const to = pages;
  if (!to) return <Screen title="Not set up" line="This build has no server set." />;
  if (!page || capture) return <Screen title="One moment" alert={error} action={error ? <Button label="Go back" onPress={close} /> : undefined} />;

  if (!page.drawable) {
    return <Screen title="Not in this version" line="Update the app to do this step here." alert={error} action={<Button label="Go back" disabled={busy} onPress={() => open('/account')} />} />;
  }

  const submit = async (form: Form, typed: Typed, pressed: Submit) => {
    const asked = page.webauthn;
    if (!asked || page.forms[asked.form ?? 0] !== form || pressed.name) return send(form, typed, pressed);
    try {
      const made = await webauthn(asked, to.origin);
      if (!made) return null;
      const over: Record<string, string> = {};
      for (const [key, name] of Object.entries(asked.fields)) if (key in made) over[name] = made[key];
      return send(form, typed, pressed, over);
    } catch (problem) {
      fail(problem instanceof Error ? problem.message : 'The passkey could not be used.');
      return null;
    }
  };

  const follow = (href: string) => (to.inside(href) ? open(href) : /^https?:/i.test(href) ? null : Linking.openURL(href));

  const benefits = () => {
    startFinder('/page');
    router.push('/benefits');
  };
  const more = page.screen === 'account' && on('benefitFinder') ? [{ label: B.entry, sub: B.entrySub, onPress: benefits }] : undefined;

  return <Rendered more={more} key={turn} page={page} busy={busy} error={error} onSend={submit} onOpen={(link) => follow(link.href)} onLookup={(field, query) => to.lookup(field, query, page.csrf)} onClose={close} />;
}
