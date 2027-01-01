import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { feel } from '../../feel';
import { on } from '../../flags';
import { account, fail, forget, leaveFor, open, park, send, useAccount } from '../account';
import { enter as startFinder } from '../benefits/answers';
import { webauthn } from '../device';
import { asksPassword, closed, closedScreen } from '../doors';
import { PARAM } from '../handoff';
import { push, settled } from '../push/index';
import { browse, comeBack, inbox } from '../push/inbox';
import { initial, shown, SIGN_OUT, type Form, type Submit, type Typed } from '../pages';
import { Rendered } from '../render';
import { pages } from '../session';
import { Button, Screen } from '../ui';
import { A, B, P, W } from '../words';
import { agents, useAgent } from '../verifier/here';

/** Agencies' forms are off in the store build, and then nothing of them is in it. */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const hosted = process.env.EXPO_PUBLIC_LOGIN_HOSTED_FORMS === '1' ? (require('../forms/entry') as typeof import('../forms/entry')) : null;

export default function Flow() {
  const { page, turn, busy, error } = useAccount();
  const { agent, lapse } = useAgent(page?.screen === 'account' && !!page?.signedIn, turn);
  const [, look] = useState(0);
  useFocusEffect(useCallback(() => look((count) => count + 1), []));

  useEffect(() => {
    const target = account().resume;
    if (target && closed(target)) {
      leaveFor(null);
      router.replace('/');
    } else if (target && pages?.inside(target)) {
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

  const home = page?.screen === 'account' && on('accountAlerts');
  const csrf = page?.csrf ?? null;
  useEffect(() => {
    if (!home) return;
    if (inbox().returning) {
      comeBack(false);
      browse();
      router.push('/notices');
    }
    settled.then(() => push?.sync(csrf));
  }, [home, csrf]);

  // Someone a form sent here to sign in, or to finish a step, goes back to it once they are in their account.
  const landed = page?.screen === 'account' && !!page.signedIn;
  useEffect(() => {
    const way = landed ? hosted?.wayBack() : null;
    if (way) router.push(way);
  }, [landed, turn]);

  const close = () => {
    forget();
    router.replace('/');
  };
  const shut = !!page && (closedScreen(page.screen) || asksPassword(page));
  useEffect(() => {
    if (!shut) return;
    forget();
    router.replace('/');
  }, [shut]);

  const to = pages;
  // The store build has no email and password forms: a page that is one (a signed-out redirect, say) goes back to the welcome.
  if (shut) return <Screen title={W.welcome.closed} action={<Button label={W.done.continue} onPress={close} />} />;
  if (!to) return <Screen title="Not set up" line="This build has no server set." />;
  if (!page || capture) return <Screen title="One moment" alert={error} action={error ? <Button label="Go back" onPress={close} /> : undefined} />;

  if (!page.drawable) {
    return <Screen title="Not in this version" line="Update the app to do this step here." alert={error} action={<Button label="Go back" disabled={busy} onPress={() => open('/account')} />} />;
  }

  const submit = async (form: Form, typed: Typed, pressed: Submit) => {
    const asked = page.webauthn;
    if (form.id === SIGN_OUT && on('accountAlerts')) await Promise.race([push?.turnOff(page.csrf), new Promise((done) => setTimeout(done, 4000))]);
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

  const follow = (href: string) => (closed(href) ? close() : to.inside(href) ? open(href) : /^https?:/i.test(href) ? null : Linking.openURL(href));

  const benefits = () => {
    startFinder('/page');
    router.push('/benefits');
  };
  const activity = () => {
    browse();
    router.push('/notices');
  };
  const alerts = on('accountAlerts') && push ? [{ label: P.entry, sub: push.wanted() ? P.entryOn : P.entryOff, onPress: () => router.push('/alerts') }, { label: P.list.title, sub: P.list.sub, onPress: activity }] : [];
  // In person: an agent on an agency's roster starts a check; anyone not yet verified can be checked by one.
  const inPerson = agents && page.screen === 'account' ? [...(agent ? [{ label: A.entry.agent, sub: `${agent.agency} · ${agent.location_id}`, onPress: () => router.push('/agent') }] : lapse ? [{ label: A.entry.agent, sub: A.lapse[lapse].sub, onPress: () => router.push('/agent') }] : []), ...(!page.verified ? [{ label: A.entry.subject, sub: A.entry.subjectSub, onPress: () => router.push('/in-person') }] : [])] : [];
  const sentForms = hosted ? [{ ...hosted.ENTRY, onPress: () => router.push('/forms') }] : [];
  const more = page.screen === 'account' ? [...sentForms, ...inPerson, ...(on('benefitFinder') ? [{ label: B.entry, sub: B.entrySub, onPress: benefits }] : []), ...alerts] : undefined;

  // The confirmation link may have opened in a browser. Asked for again, this page goes on to wherever the person was headed.
  const confirmed = page.path.startsWith('/add/email/verify_email') ? [{ label: W.email.confirmed, onPress: () => open('/add/email/verify_email') }] : undefined;

  const drawn = { ...page, links: page.links.filter((link) => !closed(link.href)) };
  return <Rendered more={more ?? confirmed} key={turn} page={drawn} busy={busy} error={error} onSend={submit} onOpen={(link) => follow(link.href)} onLookup={(field, query) => to.lookup(field, query, page.csrf)} onClose={close} />;
}
