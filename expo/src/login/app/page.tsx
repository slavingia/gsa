import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Linking } from 'react-native';

import { feel } from '../../feel';
import { account, arrived, fail, forget, leaveFor, open, park, send, useAccount, visit } from '../account';
import { Arrival } from '../arrival';
import { Chat } from '../chat';
import { on } from '../../flags';
import { webauthn } from '../device';
import { PARAM } from '../handoff';
import { localGroup, localMenu, localTapped, localThread } from '../local';
import { mail, useMail } from '../messages';
import { faceCheck, onPushOpened, pushOn, pushToken } from '../push';
import { initial, shown, SIGN_OUT, type Form, type Page, type Submit, type Typed } from '../pages';
import { Rendered } from '../render';
import { pages } from '../session';
import { Button, Screen } from '../ui';

const capture0 = (page: { capture: unknown }) => !!page.capture;

export default function Flow() {
  const { page, turn, busy, error, kept, arriving } = useAccount();
  const home = on('chat') && page?.screen === 'account' && !kept && !capture0(page) ? page.chat : null;
  useEffect(() => {
    if (!home) return;
    Keyboard.dismiss();
    open(home);
  }, [home, turn]);

  useEffect(() => {
    if (account().arriving) arrived();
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

  const [held, setHeld] = useState<{ page: Page; turn: number } | null>(null);
  const letters = useMail();
  const offer = page?.turns && !arriving ? page.messages : null;
  const [thread, setThread] = useState<string | null>(null);
  const [service, holder] = [offer?.service, offer?.account];
  useEffect(() => {
    if (!service || !holder) return;
    let live = true;
    const look = async () => {
      await mail.join({ service, account: holder });
      if (live) await mail.collect();
    };
    look();
    const timer = setInterval(look, 3000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [service, holder]);
  const joined = letters.status === 'on';
  const [tapped, setTapped] = useState<string | null>(null);
  useEffect(() => {
    let stop = () => {};
    onPushOpened(setTapped).then((end) => (stop = end));
    return () => stop();
  }, []);
  const driven = useRef(false);
  const rooms = letters.rooms;
  const firstRoom = rooms[0]?.id ?? null;
  const heldNote = rooms[0]?.lines.find((line) => line.kind === 'note' && line.held && !line.mine)?.seq ?? null;
  const cards = letters.cards.length;
  const written = cards > 0 || firstRoom !== null;
  useEffect(() => {
    if (pushOn && joined && written) pushToken().then((to) => to && mail.push(to));
  }, [joined, written]);
  useEffect(() => {
    const invite = localGroup();
    if (!invite || !joined) return;
    if (!firstRoom && letters.cards.some((card) => card.agency === 'irs' && card.thread)) mail.start('irs', invite);
    else if (firstRoom && heldNote !== null) mail.pass(firstRoom, heldNote);
  }, [joined, firstRoom, heldNote, cards, letters.cards]);
  useEffect(() => {
    if (driven.current || !joined) return;
    const wanted = localThread();
    const key = wanted === 'room' ? firstRoom : wanted && letters.cards.some((card) => card.agency === wanted) ? wanted : null;
    const push = localTapped();
    const pushed = push === 'room' ? (firstRoom ? `${firstRoom}.1` : null) : push ? (letters.cards.find((card) => card.agency === push)?.id ?? null) : null;
    if (!key && !pushed) return;
    driven.current = true;
    Promise.resolve().then(() => {
      if (key) setThread(key);
      if (pushed) setTapped(pushed);
    });
  }, [joined, firstRoom, cards, letters.cards]);
  const target = tapped && joined ? mail.locate(tapped) : null;
  useEffect(() => {
    if (!target) return;
    let live = true;
    faceCheck().then((passed) => {
      if (!live) return;
      setTapped(null);
      if (passed) setThread(target);
    });
    return () => {
      live = false;
    };
  }, [target, letters.cards.length, letters.rooms.length]);
  const out = !!page && !page.signedIn;
  useEffect(() => {
    if (out && mail.now().status !== 'off') mail.leave();
  }, [out]);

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
    const chat = on('chat') ? account().chat : null;
    if (chat && page?.signedIn && !page.turns) return void open(chat);
    forget();
    router.replace('/');
  };

  const to = pages;
  const talking = !!to && !!page && !capture && page.drawable && !!page.turns && on('chat');
  const passing = !!home && !error;
  const own = to && page && !capture && page.drawable && !talking && !passing ? page : null;
  if (own && held?.turn !== turn) setHeld({ page: own, turn });
  else if (!own && held && !passing && !(talking && arriving)) setHeld(null);
  const face = own ? { page: own, turn } : passing || (talking && arriving) ? held : null;
  const stale = !!face && face.page !== page;

  const submit = (seen: Page) => async (form: Form, typed: Typed, pressed: Submit) => {
    const asked = seen.webauthn;
    if (!to || !asked || seen.forms[asked.form ?? 0] !== form || pressed.name) return send(form, typed, pressed);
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

  const follow = (href: string) => (to?.inside(href) ? open(href) : /^https?:/i.test(href) ? null : Linking.openURL(href));

  const front = !to ? (
    <Screen title="Not set up" line="This build has no server set." />
  ) : face ? (
    <Rendered key={face.turn} page={face.page} busy={(busy || stale) && !(talking && arriving)} error={stale ? null : error} onSend={submit(face.page)} onOpen={(link) => follow(link.href)} onLookup={(field, query) => to.lookup(field, query, face.page.csrf)} onClose={close} />
  ) : page && !capture && !page.drawable ? (
    <Screen title="Not in this version" line="Update the app to do this step here." alert={error} action={<Button label="Go back" disabled={busy} onPress={() => open('/account')} />} />
  ) : talking && !arriving ? null : (
    <Screen title="One moment" alert={error} action={error ? <Button label="Go back" onPress={close} /> : undefined} />
  );

  return (
    <Arrival home={talking} play={arriving} onOpened={arrived} front={front}>
      {to && page?.turns && talking ? (
        <Chat key={turn} opened={localMenu()} page={page} turns={page.turns} mail={letters} act={mail} thread={thread} onThread={setThread} busy={busy} error={error} onSend={(form, typed, pressed) => (form.id === SIGN_OUT && setThread(null), send(form, typed, pressed))} onOpen={(link) => (to.inside(link.href) ? visit(link.href) : null)} />
      ) : null}
    </Arrival>
  );
}
