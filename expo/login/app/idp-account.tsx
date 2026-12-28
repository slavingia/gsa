import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, IconTile, Intro, Note, Row, Sheet, Status, Txt } from '../../src/components/ui';
import { idp, IdpError, keep, type Account } from '../../src/idp/client';
import { MockInbox } from '../../src/idp/mock-inbox';
import { Fact, Field, LinkRow, Problem, TextTap } from '../../src/idp/parts';
import { forget as forgetPhone } from '../../src/idp/phone';
import { useFeature } from '../../src/store';
import { C, type } from '../../src/theme';

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function IdpAccount() {
  const approving = useFeature('appApproval');
  const router = useRouter();
  const [account, setAccount] = useState<Account | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'signed-out' | 'down'>(idp.signedIn() ? 'loading' : 'signed-out');
  const [error, setError] = useState<IdpError | null>(null);
  const [open, setOpen] = useState<'email' | 'password' | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [codes, setCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: string) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const run = useCallback(async (work: () => Promise<Account | void>, then?: () => void) => {
    setBusy(true);
    setError(null);
    try {
      const next = await work();
      if (next) setAccount(next);
      setState('ready');
      then?.();
    } catch (caught) {
      const problem = caught instanceof IdpError ? caught : new IdpError('client_error', 'Something went wrong.');
      if (problem.code === 'api_unreachable') setState('down');
      else if (problem.code === 'session_invalid') {
        keep.set('session', null);
        setState('signed-out');
      } else setError(problem);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!idp.signedIn()) return;
    const timer = setTimeout(() => run(() => idp.account()), 0);
    return () => clearTimeout(timer);
  }, [run]);

  const close = () => {
    setOpen(null);
    setForm({});
  };
  const signInAgain = async () => {
    await idp.signOut();
    router.replace('/idp');
  };

  if (state !== 'ready' || !account) {
    const down = state === 'down';
    return (
      <Screen
        title={down ? 'API not running' : 'Your account'}
        nav="close"
        lead={down ? 'These screens need the mock API on this computer.' : state === 'loading' ? 'Asking the API for your account.' : 'Sign in to see your account.'}
        actions={state === 'loading' ? undefined : <Button primary label={down ? 'Try again' : 'Sign in'} onPress={() => (down ? run(() => idp.account()) : router.replace('/idp'))} />}>
        <Intro>{down ? 'Nothing answered. Start it with node idp-mock/server.mjs from the repo’s root.' : state === 'loading' ? 'One moment.' : 'Account screens read and change the account through the API, with the session that signing in gives this app.'}</Intro>
      </Screen>
    );
  }

  const pending = account.pending_email;
  return (
    <Screen title="Your account" nav="close" lead="Changes here go through the API, not a web form." actions={<Button primary label="Sign out" busy={busy} onPress={() => run(() => idp.signOut(), () => router.replace('/idp'))} />}>
      <Problem error={error} />
      {error?.code === 'reauthentication_required' ? (
        <Sheet mt={12}>
          <LinkRow first label="Sign in again" onPress={signInAgain} />
        </Sheet>
      ) : null}

      <Heading>Email and password</Heading>
      <Sheet>
        <Fact first label={pending ? `Changing to ${pending}` : 'Email address'} value={account.email} right={open === 'email' || pending ? undefined : <TextTap label="Change" says="Change email address" onPress={() => setOpen('email')} />} />
        {open === 'email' && !pending ? (
          <>
            <Field label="New email address" kind="email" complete="email" hint="name@example.com" value={form.email ?? ''} onChange={set('email')} onSubmit={() => run(() => idp.changeEmail(form.email ?? ''), close)} />
            <LinkRow label="Send a code to the new address" onPress={() => run(() => idp.changeEmail(form.email ?? ''), close)} />
            <LinkRow label="Cancel" onPress={close} />
          </>
        ) : null}
        {pending ? (
          <>
            <Field label="Code from the email" kind="code" complete="one-time-code" value={form.code ?? ''} onChange={set('code')} onSubmit={() => run(() => idp.confirmEmail(form.code ?? ''), close)} />
            <LinkRow label="Confirm the new address" onPress={() => run(() => idp.confirmEmail(form.code ?? ''), close)} />
          </>
        ) : null}
        <Fact label="Password" value="••••••••••••" right={open === 'password' ? undefined : <TextTap label="Change" says="Change password" onPress={() => setOpen('password')} />} />
        {open === 'password' ? (
          <>
            <Field label="Current password" secret complete="current-password" value={form.current ?? ''} onChange={set('current')} />
            <Field label="New password" secret complete="new-password" value={form.next ?? ''} onChange={set('next')} onSubmit={() => run(() => idp.changePassword(form.current ?? '', form.next ?? ''), close)} />
            <LinkRow label="Save the new password" onPress={() => run(() => idp.changePassword(form.current ?? '', form.next ?? ''), close)} />
            <LinkRow label="Cancel" onPress={close} />
          </>
        ) : null}
      </Sheet>
      {pending ? <MockInbox want="message" to={pending} watch={pending} onUse={set('code')} /> : null}

      <Heading>Sign-in methods</Heading>
      {approving && account.move_off_text_messages ? (
        <Sheet style={{ marginBottom: 8 }}>
          <Row first minHeight={66} left={<IconTile name="phone" />} title="Stop relying on text messages" sub="Add the Login app. It asks you instead of texting a code." right={chevron} onPress={() => run(async () => void (await idp.addAuthenticator()), () => router.replace('/idp'))} />
        </Sheet>
      ) : null}
      {approving && account.authenticators.some((a) => a.method === 'app') ? (
        <Sheet style={{ marginBottom: 8 }}>
          <Row first minHeight={66} left={<IconTile name="phone" />} title="Sign-in requests" sub="Answer a request, or get a code with no signal" right={chevron} onPress={() => router.push('/idp-approve')} />
        </Sheet>
      ) : null}
      <Sheet>
        {account.authenticators.map((a, i) => (
          <Fact
            key={a.id}
            first={i === 0}
            label={a.phishing_resistant ? 'Can’t be phished' : a.method === 'sms' ? 'Easiest to intercept' : a.method === 'app' ? 'You tap a number. Nothing is texted' : a.method === 'backup_code' ? 'Each works once' : 'A code you type'}
            value={a.label}
            right={<TextTap label="Remove" says={`Remove ${a.label}`} color={C.red} onPress={() => run(async () => {
              const next = await idp.removeAuthenticator(a.id);
              if (a.method === 'app') await forgetPhone();
              return next;
            })} />}
          />
        ))}
        <LinkRow label="Add a sign-in method" onPress={() => run(async () => void (await idp.addAuthenticator()), () => router.replace('/idp'))} />
        <LinkRow
          label="Get new backup codes"
          onPress={() =>
            run(async () => {
              const fresh = await idp.newBackupCodes();
              setCodes(fresh.codes);
              return fresh.account;
            })
          }
        />
      </Sheet>
      {codes ? (
        <>
          <Heading right={<TextTap label="Hide" says="Hide the backup codes" color="#FFFFFF" onPress={() => setCodes(null)} />}>New backup codes</Heading>
          <Sheet style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, paddingVertical: 12 }}>
            {codes.map((code) => (
              <Txt key={code} selectable style={[type(15, 28, 600), { width: '50%' }]}>
                {code}
              </Txt>
            ))}
          </Sheet>
          <Note>The old codes stopped working. These are not shown again.</Note>
        </>
      ) : null}

      <Heading>Identity</Heading>
      <Sheet>
        {account.identity_verified && account.profile ? (
          <>
            <Fact first label="Name" value={`${account.profile.given_name} ${account.profile.family_name}`} right={<Status>Verified</Status>} />
            <Fact label="Date of birth" value={account.profile.birthdate} />
            {account.profile.address ? <Fact label="Address" value={account.profile.address} /> : null}
          </>
        ) : (
          <Fact first label="An agency that needs it asks when you sign in" value="Not verified yet" />
        )}
      </Sheet>

      <Heading>Connected services</Heading>
      <Sheet>
        {account.connected_services.length ? (
          account.connected_services.map((s, i) => (
            <Fact key={s.client_id} first={i === 0} label={`Gets: ${s.attributes.join(', ').toLowerCase() || 'that you signed in'}`} value={s.name} right={<TextTap label="Disconnect" says={`Disconnect ${s.name}`} color={C.red} onPress={() => run(() => idp.revokeService(s.client_id))} />} />
          ))
        ) : (
          <Fact first label="Agencies you sign in to appear here" value="None yet" />
        )}
      </Sheet>

      <Heading>Remembered browsers</Heading>
      <Sheet>
        <Fact
          first
          label="Skip the second step for 30 days"
          value={account.remembered_devices === 0 ? 'None' : `${account.remembered_devices} remembered`}
          right={account.remembered_devices ? <TextTap label="Forget all" says="Forget all remembered browsers" color={C.red} onPress={() => run(() => idp.forgetDevices())} /> : undefined}
        />
      </Sheet>

      <Heading>History</Heading>
      <Sheet>
        {account.history.slice(0, 8).map((h, i) => (
          <Fact key={`${h.at}-${i}`} first={i === 0} label={when(h.at)} value={h.event} />
        ))}
      </Sheet>
      <View style={{ height: 4 }} />
    </Screen>
  );
}
