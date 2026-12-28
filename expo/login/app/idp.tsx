import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Linking, Platform, View } from 'react-native';

import { readSample } from '../../src/chip';
import { Toggle } from '../../src/components/controls';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, IconTile, Intro, Note, Row, Sheet, Status, Txt } from '../../src/components/ui';
import { API, idp, IdpError, keep, reachable, takeArrival, type Authenticator, type Flow, type FlowKind } from '../../src/idp/client';
import { MockInbox } from '../../src/idp/mock-inbox';
import { Fact, Field, LinkRow, Problem } from '../../src/idp/parts';
import { begin as beginPhone, canHoldKey, finish as finishPhone } from '../../src/idp/phone';
import { SAMPLE_ACCOUNTS, TYPED } from '../../src/idp/samples';
import { createPasskey, passkeysAvailable, answerWithPasskey } from '../../src/idp/webauthn';
import { askOnline } from '../../src/online';
import { useFeature } from '../../src/store';
import { C, type } from '../../src/theme';

type View_ = { title: string; lead: string; body: ReactNode; actions?: ReactNode };

const METHOD_LINK: Record<Authenticator['method'], string> = {
  app: 'Use the Login app instead',
  totp: 'Use your authentication app instead',
  sms: 'Get a text message instead',
  backup_code: 'Use a backup code instead',
  webauthn: 'Use your passkey instead',
};

const EVIDENCE: Record<string, { title: string; sub: string; action: string }> = {
  passport_chip: { title: 'Read your passport’s chip', sub: 'Hold the passport to the phone', action: 'Read the sample chip' },
  mobile_id: { title: 'Share your mobile ID', sub: 'A license in your phone’s wallet', action: 'Share the sample mobile ID' },
};

const iso = (yymmdd: string) => `${Number(yymmdd.slice(0, 2)) > 30 ? '19' : '20'}${yymmdd.slice(0, 2)}-${yymmdd.slice(2, 4)}-${yymmdd.slice(4, 6)}`;
const title = (name: string) => name.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase());

function leave(url: string) {
  // In the prototype this app runs inside the phone page, and it is the whole page that goes back to the agency.
  if (Platform.OS === 'web') (window.top ?? window).location.assign(url);
  else Linking.openURL(url);
}

export default function Idp() {
  const approving = useFeature('appApproval');
  const router = useRouter();
  const [state, setState] = useState<'checking' | 'down' | 'ready'>('checking');
  const [flow, setFlow] = useState<Flow | null>(null);
  const [error, setError] = useState<IdpError | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const [email, setEmail] = useState('');
  const [remember, setRemember] = useState(false);
  const [saved, setSaved] = useState(false);
  const [signedIn, setSignedIn] = useState(idp.signedIn());
  const [nudge, setNudge] = useState(0);

  const set = (key: string) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const run = useCallback(async (work: () => Promise<Flow | null>) => {
    setBusy(true);
    setError(null);
    try {
      const next = await work();
      setFlow(next);
      setForm({});
      setSaved(false);
      setSignedIn(idp.signedIn());
      setState('ready');
    } catch (caught) {
      const problem = caught instanceof IdpError ? caught : new IdpError('client_error', caught instanceof Error ? caught.message : 'Something went wrong.');
      if (problem.code === 'api_unreachable') setState('down');
      else {
        if (['flow_expired', 'flow_not_found', 'flow_secret_invalid'].includes(problem.code)) {
          keep.set('flow', null);
          setFlow(null);
        }
        setError(problem);
      }
    } finally {
      setBusy(false);
    }
  }, []);

  const begin = useCallback(
    (kind: FlowKind) =>
      run(async () => {
        await idp.cancel();
        return idp.start(kind, keep.get('authorization'));
      }),
    [run],
  );

  const connect = useCallback(async () => {
    if (!(await reachable())) return setState('down');
    await run(async () => {
      const from = takeArrival();
      if (from) {
        keep.set('authorization', from.authorization);
        await idp.cancel();
        return idp.start(from.create ? 'create_account' : 'sign_in', from.authorization);
      }
      return idp.resume();
    });
  }, [run]);

  useEffect(() => {
    const timer = setTimeout(connect, 0);
    return () => clearTimeout(timer);
  }, [connect]);

  const submit = (step: string, input: Record<string, unknown> = {}) => run(() => idp.submit(step, input));
  const startOver = () =>
    run(async () => {
      await idp.cancel();
      keep.set('authorization', null);
      return null;
    });

  // While the phone is being asked, look every two seconds for its answer. Nothing is typed and no text is sent.
  const asking_ = flow?.step.kind === 'mfa_app' ? flow.id + flow.step.number : null;
  useEffect(() => {
    if (!asking_) return;
    let live = true;
    const timer = setInterval(async () => {
      try {
        const next = await idp.submit('mfa_app', { remember_device: remember });
        if (live && next.step.kind !== 'mfa_app') run(async () => next);
      } catch (caught) {
        if (!live || !(caught instanceof IdpError)) return;
        clearInterval(timer);
        if (caught.code === 'approval_expired') setError(caught);
        else run(async () => { throw caught; });
      }
    }, 2000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [asking_, remember, run]);

  const others = (alternatives: Authenticator[], first = true) => alternatives.map((a, i) => <LinkRow key={a.id} first={first && i === 0} label={METHOD_LINK[a.method]} onPress={() => submit('switch_mfa', { method: a.method })} />);
  const rememberRow = (
    <Row minHeight={58} title="Remember this browser" sub="Skip the second step here for 30 days" right={<Toggle label="Remember this browser" value={remember} onChange={setRemember} />} />
  );
  const sample = SAMPLE_ACCOUNTS.find((a) => a.email === email);
  const asking = flow?.service_provider ? <Intro>{`${flow.service_provider.name} is using Login.gov to sign you in.`}</Intro> : null;

  function view(): View_ {
    if (state === 'checking') return { title: 'Login.gov account', lead: 'Looking for the API.', body: <Intro>Connecting to the identity provider’s API.</Intro> };
    if (state === 'down') {
      return {
        title: 'API not running',
        lead: 'These screens need the mock API on this computer.',
        body: (
          <>
            <Intro>{`Nothing answered at ${API}. Sign-in here is driven by the identity provider’s API, and this concept ships a mock of it.`}</Intro>
            <Heading>Start it</Heading>
            <Sheet>
              <Fact first label="From the repo’s root" value="node idp-mock/server.mjs" />
              <Fact label="Then open this app at" value="http://localhost:8081" />
            </Sheet>
            <Note>The mock holds invented accounts only. The rest of the app works without it.</Note>
          </>
        ),
        actions: (
          <Button
            primary
            label="Try again"
            onPress={() => {
              setState('checking');
              connect();
            }}
          />
        ),
      };
    }
    if (!flow) {
      return {
        title: 'Login.gov account',
        lead: TYPED,
        body: (
          <>
            <Intro>The sign-in pages, as screens of this app talking to an API. A sketch of an idea, not a plan anyone has made.</Intro>
            <Sheet mt={16}>
              <Row first left={<IconTile name="lock" />} title="Sign in" sub="Email, password and a second step" right={chevron} onPress={() => begin('sign_in')} />
              <Row left={<IconTile name="plus" />} title="Create an account" sub="Confirm an email, then choose how to sign in" right={chevron} onPress={() => begin('create_account')} />
              <Row left={<IconTile name="replay" />} title="Reset a password" sub="With a code sent by email" right={chevron} onPress={() => begin('reset_password')} />
              {signedIn ? <Row left={<IconTile name="person" />} title="Manage your account" sub="Signed in on this device" right={chevron} onPress={() => router.push('/idp-account')} /> : null}
            </Sheet>
            <Heading>Invented accounts in the mock</Heading>
            <Sheet>
              {SAMPLE_ACCOUNTS.map((a, i) => (
                <Fact key={a.email} first={i === 0} label={`${a.name} · ${a.uses}`} value={a.email} />
              ))}
            </Sheet>
          </>
        ),
      };
    }
    const step = flow.step;
    switch (step.kind) {
      case 'email_password':
        return {
          title: 'Sign in',
          lead: TYPED,
          body: (
            <>
              {asking}
              <Sheet mt={16}>
                <Field first label="Email address" kind="email" complete="username" value={form.email ?? ''} onChange={set('email')} />
                <Field label="Password" secret complete="current-password" value={form.password ?? ''} onChange={set('password')} onSubmit={() => signIn()} />
              </Sheet>
              <Sheet mt={12}>
                <LinkRow first label="Forgot your password?" onPress={() => begin('reset_password')} />
                <LinkRow label="Create an account" onPress={() => begin('create_account')} />
              </Sheet>
              <Heading>Invented accounts in the mock</Heading>
              <Sheet>
                {SAMPLE_ACCOUNTS.map((a, i) => (
                  <LinkRow key={a.email} first={i === 0} label={`Fill in ${a.name} · ${a.uses.toLowerCase()}`} onPress={() => setForm({ email: a.email, password: a.password })} />
                ))}
              </Sheet>
            </>
          ),
          actions: <Button primary label="Sign in" busy={busy} disabled={!form.email || !form.password} onDisabledPress={() => setNudge((n) => n + 1)} onPress={signIn} />,
        };
      case 'mfa_totp':
        return {
          title: 'Enter your code',
          lead: 'The six digits your authentication app shows now.',
          body: (
            <>
              <Sheet mt={16}>
                <Field first label="Code from your authentication app" kind="code" complete="one-time-code" value={form.code ?? ''} onChange={set('code')} onSubmit={() => submit('mfa_totp', { code: form.code, remember_device: remember })} />
                {rememberRow}
              </Sheet>
              {step.alternatives.length ? <Sheet mt={12}>{others(step.alternatives)}</Sheet> : null}
              <MockInbox want="authenticator" to={email || undefined} watch={flow} onUse={set('code')} />
            </>
          ),
          actions: <Button primary label="Continue" busy={busy} disabled={!form.code} onDisabledPress={() => setNudge((n) => n + 1)} onPress={() => submit('mfa_totp', { code: form.code, remember_device: remember })} />,
        };
      case 'mfa_app':
        return {
          title: 'Check your phone',
          lead: `Tap ${step.number} in the Login app.`,
          body: (
            <>
              <Sheet mt={16}>
                <View accessible accessibilityLabel={`Your number is ${step.number}`} style={{ alignItems: 'center', paddingVertical: 22, gap: 4 }}>
                  <Txt style={type(15, 20, 400, C.ink2)}>Your number</Txt>
                  <Txt style={type(64, 70, 700)}>{step.number}</Txt>
                  <Txt style={[type(15, 21, 400, C.ink2), { textAlign: 'center', paddingHorizontal: 20 }]}>{`We asked the app on ${step.device}. Tap this number there. No text message is sent.`}</Txt>
                </View>
                {rememberRow}
              </Sheet>
              <Sheet mt={12}>
                <Field first label="No signal? Type the code the app shows" kind="code" complete="one-time-code" value={form.code ?? ''} onChange={set('code')} onSubmit={() => submit('mfa_app', { code: form.code, remember_device: remember })} />
                <LinkRow label="Ask the app again" onPress={() => submit('resend')} />
                {others(step.alternatives, false)}
              </Sheet>
              {canHoldKey() ? (
                <Sheet mt={12}>
                  <Row first left={<IconTile name="phone" />} title="Open the phone’s side" sub="In this demo the same browser plays the phone" right={chevron} onPress={() => router.push('/idp-approve')} />
                </Sheet>
              ) : null}
            </>
          ),
          actions: form.code ? <Button primary label="Continue" busy={busy} onPress={() => submit('mfa_app', { code: form.code, remember_device: remember })} /> : undefined,
        };
      case 'setup_app':
        return {
          title: 'Use this phone',
          lead: 'It answers instead of a text message.',
          body: (
            <>
              <Intro>When you sign in somewhere, the sign-in screen shows a number and this app asks you to tap it. There is no code to type and nothing is texted to you.</Intro>
              <Sheet mt={16}>
                <Fact first label="It never leaves it, and proves it is this phone" value="A key is made on this phone" />
                <Fact label="The app shows a code to type instead" value="Works with no signal" />
                <Fact label="Nobody gets in, and you are told to change your password" value="If it wasn’t you, tap No" />
              </Sheet>
              {canHoldKey() ? null : <Note>This build cannot hold a key, so the method cannot be added here. Use the browser build.</Note>}
              <Sheet mt={12}>
                <LinkRow first label="Choose a different method" onPress={() => submit('back')} />
              </Sheet>
            </>
          ),
          actions: canHoldKey() ? (
            <Button
              primary
              label="Use this phone"
              busy={busy}
              onPress={() =>
                run(async () => {
                  const next = await idp.submit('setup_app', await beginPhone(step.challenge, Platform.OS === 'web' ? 'this browser' : 'this phone'));
                  if (next.step.kind === 'complete' && next.step.device_id) await finishPhone(next.step.device_id, step.server_key);
                  return next;
                })
              }
            />
          ) : undefined,
        };
      case 'mfa_sms':
        return {
          title: 'Enter your code',
          lead: `We sent a code to ${step.phone}.`,
          body: (
            <>
              <Sheet mt={16}>
                <Field first label="Code from the text message" kind="code" complete="one-time-code" value={form.code ?? ''} onChange={set('code')} onSubmit={() => submit('mfa_sms', { code: form.code, remember_device: remember })} />
                {rememberRow}
              </Sheet>
              <Sheet mt={12}>
                <LinkRow first label="Send a new code" onPress={() => submit('resend')} />
                {others(step.alternatives, false)}
              </Sheet>
              <MockInbox want="message" watch={flow} onUse={set('code')} />
            </>
          ),
          actions: <Button primary label="Continue" busy={busy} disabled={!form.code} onDisabledPress={() => setNudge((n) => n + 1)} onPress={() => submit('mfa_sms', { code: form.code, remember_device: remember })} />,
        };
      case 'mfa_backup_code':
        return {
          title: 'Use a backup code',
          lead: `Each code works once. You have ${step.remaining} left.`,
          body: (
            <>
              <Sheet mt={16}>
                <Field first label="Backup code" hint="word-word-0000" value={form.code ?? ''} onChange={set('code')} onSubmit={() => submit('mfa_backup_code', { code: form.code })} />
              </Sheet>
              {step.alternatives.length ? <Sheet mt={12}>{others(step.alternatives)}</Sheet> : null}
              {sample ? (
                <>
                  <Heading>Mock API sample</Heading>
                  <Sheet>
                    <LinkRow first label={`Use code ${sample.backupCode}`} onPress={() => set('code')(sample.backupCode)} />
                  </Sheet>
                </>
              ) : null}
            </>
          ),
          actions: <Button primary label="Continue" busy={busy} disabled={!form.code} onDisabledPress={() => setNudge((n) => n + 1)} onPress={() => submit('mfa_backup_code', { code: form.code })} />,
        };
      case 'mfa_webauthn':
        return {
          title: 'Use your passkey',
          lead: 'A passkey only answers Login.gov’s own address.',
          body: (
            <>
              <Intro>Your browser or phone asks for your face, fingerprint or screen lock. Nothing is typed, so nothing can be typed into the wrong place.</Intro>
              <Sheet mt={16}>
                <Row first minHeight={58} title="Remember this browser" sub="Skip the second step here for 30 days" right={<Toggle label="Remember this browser" value={remember} onChange={setRemember} />} />
                {others(step.alternatives, false)}
              </Sheet>
              <Note>Test mode: the mock checks the challenge and the address the passkey answered, not the signature.</Note>
            </>
          ),
          actions: passkeysAvailable() ? <Button primary label="Use your passkey" busy={busy} onPress={() => run(async () => idp.submit('mfa_webauthn', { ...(await answerWithPasskey(step.public_key)), remember_device: remember }))} /> : undefined,
        };
      case 'enter_email':
        return {
          title: 'Create an account',
          lead: 'We send a code to check the address is yours.',
          body: (
            <>
              {asking}
              <Sheet mt={16}>
                <Field first label="Email address" kind="email" complete="email" hint="name@example.com" value={form.email ?? ''} onChange={set('email')} onSubmit={() => enterEmail('enter_email')} />
              </Sheet>
              <Sheet mt={12}>
                <LinkRow first label="Sign in instead" onPress={() => begin('sign_in')} />
              </Sheet>
            </>
          ),
          actions: <Button primary label="Send the code" busy={busy} disabled={!form.email} onDisabledPress={() => setNudge((n) => n + 1)} onPress={() => enterEmail('enter_email')} />,
        };
      case 'confirm_email':
      case 'reset_confirm':
        return {
          title: 'Check your email',
          lead: `We sent a code to ${step.email}.`.length > 50 ? 'We sent a code to your email address.' : `We sent a code to ${step.email}.`,
          body: (
            <>
              <Sheet mt={16}>
                <Field first label="Code from the email" kind="code" complete="one-time-code" value={form.code ?? ''} onChange={set('code')} onSubmit={() => submit(step.kind, { code: form.code })} />
              </Sheet>
              <Sheet mt={12}>
                <LinkRow first label="Use a different email address" onPress={() => begin(flow.kind === 'reset_password' ? 'reset_password' : 'create_account')} />
              </Sheet>
              <MockInbox want="message" to={step.email} watch={flow} onUse={set('code')} />
            </>
          ),
          actions: <Button primary label="Continue" busy={busy} disabled={!form.code} onDisabledPress={() => setNudge((n) => n + 1)} onPress={() => submit(step.kind, { code: form.code })} />,
        };
      case 'create_password':
      case 'new_password':
        return {
          title: step.kind === 'create_password' ? 'Create a password' : 'Choose a new password',
          lead: `At least ${step.min_length} characters. A few words work well.`,
          body: (
            <>
              <Sheet mt={16}>
                <Field first label="New password" secret complete="new-password" value={form.password ?? ''} onChange={set('password')} onSubmit={() => submit(step.kind, { password: form.password })} />
                <Fact label="Length" value={`${(form.password ?? '').length} of ${step.min_length} characters`} right={(form.password ?? '').length >= step.min_length ? <Status>Long enough</Status> : undefined} />
              </Sheet>
              <Note>Make one up for this sample. Don’t reuse a password from a real account.</Note>
            </>
          ),
          actions: <Button primary label="Continue" busy={busy} disabled={!form.password} onDisabledPress={() => setNudge((n) => n + 1)} onPress={() => submit(step.kind, { password: form.password })} />,
        };
      case 'setup_mfa':
        return {
          title: 'Add a second step',
          lead: 'A second step keeps a stolen password from working.',
          body: (
            <>
              <Sheet mt={16}>
                {step.methods
                  .filter((m) => (m.method !== 'webauthn' || passkeysAvailable()) && (m.method !== 'app' || (approving && canHoldKey())))
                  .map((m, i) => (
                    <Row
                      key={m.method}
                      first={i === 0}
                      minHeight={68}
                      title={m.label}
                      sub={m.hint}
                      right={step.configured.includes(m.method === 'backup_codes' ? 'backup_code' : m.method) ? <Status>Added</Status> : chevron}
                      onPress={() => submit('setup_mfa', { method: m.method })}
                    />
                  ))}
              </Sheet>
              {passkeysAvailable() ? null : <Note>Passkeys need a browser on localhost or HTTPS, or a native passkey module, so they are left out here.</Note>}
            </>
          ),
        };
      case 'setup_totp':
        return {
          title: 'Authentication app',
          lead: 'Add the key to your app, then enter its code.',
          body: (
            <>
              <Sheet mt={16}>
                <Fact first label="Key to add to your app" value={step.secret.replace(/(.{4})/g, '$1 ').trim()} />
                <Field label="Code from your authentication app" kind="code" complete="one-time-code" value={form.code ?? ''} onChange={set('code')} onSubmit={() => submit('setup_totp', { code: form.code })} />
              </Sheet>
              <Sheet mt={12}>
                <LinkRow first label="Choose another way" onPress={() => submit('back')} />
              </Sheet>
              <MockInbox want="authenticator" to={email || undefined} watch={flow} onUse={set('code')} />
            </>
          ),
          actions: <Button primary label="Continue" busy={busy} disabled={!form.code} onDisabledPress={() => setNudge((n) => n + 1)} onPress={() => submit('setup_totp', { code: form.code })} />,
        };
      case 'setup_backup_codes':
        return {
          title: 'Your backup codes',
          lead: 'Each works once. Keep them somewhere safe.',
          body: (
            <>
              <Sheet mt={16} style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, paddingVertical: 12 }}>
                {step.codes.map((code) => (
                  <Txt key={code} selectable style={[type(15, 28, 600), { width: '50%', fontVariant: ['tabular-nums'] }]}>
                    {code}
                  </Txt>
                ))}
              </Sheet>
              <Sheet mt={12}>
                <Row first minHeight={58} title="I saved these codes" sub="They are not shown again" right={<Toggle label="I saved these codes" value={saved} onChange={setSaved} />} />
                <LinkRow label="Choose another way" onPress={() => submit('back')} />
              </Sheet>
            </>
          ),
          actions: <Button primary label="Continue" busy={busy} disabled={!saved} onDisabledPress={() => setNudge((n) => n + 1)} onPress={() => submit('setup_backup_codes', { saved })} />,
        };
      case 'setup_phone':
        return {
          title: 'Add a phone',
          lead: 'A text message is the easiest step to intercept.',
          body: (
            <>
              <Sheet mt={16}>
                <Field first label="Phone number" kind="phone" complete="tel" hint="385-555-0199" value={form.phone ?? ''} onChange={set('phone')} onSubmit={() => submit('setup_phone', { phone: form.phone })} />
              </Sheet>
              <Sheet mt={12}>
                <LinkRow first label="Choose another way" onPress={() => submit('back')} />
              </Sheet>
              <Note>Use a made-up number: 555-01 numbers never reach a real phone. The mock sends nothing anyway.</Note>
            </>
          ),
          actions: <Button primary label="Send the code" busy={busy} disabled={!form.phone} onDisabledPress={() => setNudge((n) => n + 1)} onPress={() => submit('setup_phone', { phone: form.phone })} />,
        };
      case 'setup_phone_confirm':
        return {
          title: 'Enter your code',
          lead: `We sent a code to ${step.phone}.`,
          body: (
            <>
              <Sheet mt={16}>
                <Field first label="Code from the text message" kind="code" complete="one-time-code" value={form.code ?? ''} onChange={set('code')} onSubmit={() => submit('setup_phone_confirm', { code: form.code })} />
              </Sheet>
              <Sheet mt={12}>
                <LinkRow first label="Choose another way" onPress={() => submit('back')} />
              </Sheet>
              <MockInbox want="message" watch={flow} onUse={set('code')} />
            </>
          ),
          actions: <Button primary label="Continue" busy={busy} disabled={!form.code} onDisabledPress={() => setNudge((n) => n + 1)} onPress={() => submit('setup_phone_confirm', { code: form.code })} />,
        };
      case 'setup_webauthn':
        return {
          title: 'Create a passkey',
          lead: 'A passkey only answers Login.gov’s own address.',
          body: (
            <>
              <Intro>Your browser or phone asks for your face, fingerprint or screen lock, and keeps a key that only works at this address.</Intro>
              <Sheet mt={16}>
                <LinkRow first label="Choose another way" onPress={() => submit('back')} />
              </Sheet>
              <Note>Test mode: the mock checks the challenge and the address the passkey answered, not the signature.</Note>
            </>
          ),
          actions: <Button primary label="Create a passkey" busy={busy} onPress={() => run(async () => idp.submit('setup_webauthn', { ...(await createPasskey(step.public_key)), name: 'Passkey' }))} />,
        };
      case 'reset_request':
        return {
          title: 'Reset your password',
          lead: 'We send a code if the address has an account.',
          body: (
            <>
              <Sheet mt={16}>
                <Field first label="Email address" kind="email" complete="email" value={form.email ?? ''} onChange={set('email')} onSubmit={() => enterEmail('reset_request')} />
              </Sheet>
              <Sheet mt={12}>
                <LinkRow first label="Back to sign in" onPress={() => begin('sign_in')} />
              </Sheet>
              <Heading>Invented accounts in the mock</Heading>
              <Sheet>
                {SAMPLE_ACCOUNTS.map((a, i) => (
                  <LinkRow key={a.email} first={i === 0} label={`Fill in ${a.name}`} onPress={() => setForm({ email: a.email })} />
                ))}
              </Sheet>
            </>
          ),
          actions: <Button primary label="Send the code" busy={busy} disabled={!form.email} onDisabledPress={() => setNudge((n) => n + 1)} onPress={() => enterEmail('reset_request')} />,
        };
      case 'verify_start':
        return {
          title: 'Verify your identity',
          lead: 'A chip or mobile ID is checked, not photographed.',
          body: (
            <>
              <Intro>{step.reason}</Intro>
              <Sheet mt={16}>
                {step.evidence.map((e, i) => (
                  <Row key={e} first={i === 0} left={<IconTile name={e === 'passport_chip' ? 'doc' : 'id'} />} title={EVIDENCE[e].title} sub={EVIDENCE[e].sub} right={chevron} onPress={() => submit('verify_start', { evidence: e })} />
                ))}
              </Sheet>
              <Note>Photos of an ID, a selfie, the Post Office and a letter are in the contract, not in this mock.</Note>
            </>
          ),
        };
      case 'verify_evidence':
        return {
          title: step.evidence === 'passport_chip' ? 'Passport chip' : 'Mobile ID',
          lead: 'A sample is read here. Nothing real is asked for.',
          body: (
            <>
              <Intro>The same reader the app uses elsewhere checks the document on this phone and sends the result with this sign-in.</Intro>
              <Sheet mt={16}>
                <LinkRow first label="Choose another way" onPress={() => submit('back')} />
              </Sheet>
              <Note>Test mode: the mock trusts the app’s result. A real server needs the signed document itself, or an attested app.</Note>
            </>
          ),
          actions: <Button primary label={EVIDENCE[step.evidence].action} busy={busy} sound="send" onPress={() => run(async () => idp.submit('verify_evidence', await evidence(step.evidence)))} />,
        };
      case 'verify_review':
        return {
          title: 'Is this you?',
          lead: 'These details came from the sample document.',
          body: (
            <>
              <Sheet mt={16}>
                <Fact first label="Name" value={`${step.claims.given_name} ${step.claims.family_name}`} right={<Status>Checked</Status>} />
                <Fact label="Date of birth" value={step.claims.birthdate} />
                {step.claims.address ? <Fact label="Address" value={step.claims.address} /> : null}
              </Sheet>
              <Sheet mt={12}>
                <LinkRow first label="Use a different document" onPress={() => submit('back')} />
              </Sheet>
            </>
          ),
          actions: <Button primary label="Yes, continue" busy={busy} onPress={() => submit('verify_review', { confirmed: true })} />,
        };
      case 'consent':
        return {
          title: 'Agree to share',
          lead: 'You can end this later under Connected services.',
          body: (
            <>
              <Intro>{`${step.service_provider.name} is asking for this${step.first_time ? '' : ', which is more than last time'}. Nothing is sent until you agree.`}</Intro>
              <Sheet mt={16}>
                {step.attributes.map((a, i) => (
                  <Fact key={a.name} first={i === 0} label={a.label} value={a.value ?? 'Not on your account'} />
                ))}
              </Sheet>
            </>
          ),
          actions: (
            <>
              <Button primary label="Agree and continue" busy={busy} sound="send" onPress={() => submit('consent', { agree: true })} />
              <Button label="Don’t share" onPress={() => submit('consent', { agree: false })} />
            </>
          ),
        };
      case 'complete': {
        const to = step.redirect_to;
        const sp = step.service_provider?.name;
        if (step.next === 'sign_in') {
          return { title: 'Password changed', lead: 'Other devices were signed out.', body: <Intro>Your new password works now. Sign in with it to continue.</Intro>, actions: <Button primary label="Sign in" onPress={() => begin('sign_in')} /> };
        }
        if (step.next === 'account') {
          return { title: 'Sign-in method added', lead: 'It works the next time you sign in.', body: <Intro>Your account has a new way to do the second step.</Intro>, actions: <Button primary label="Back to your account" onPress={() => router.replace('/idp-account')} /> };
        }
        if (to && sp) {
          return {
            title: step.declined ? 'Nothing was shared' : 'You’re signed in',
            lead: `Next: back to ${sp}.`,
            body: (
              <>
                <Intro>{step.declined ? `${sp} is told you chose not to share, and nothing else.` : `${sp} gets a single-use code, which it trades with Login.gov for what you agreed to share.`}</Intro>
                <Sheet mt={16}>
                  <Fact first label="Returning to" value={new URL(to).origin} />
                </Sheet>
              </>
            ),
            actions: <Button primary label={`Continue to ${sp}`} sound="send" onPress={() => leave(to)} />,
          };
        }
        return {
          title: 'You’re signed in',
          lead: 'Signed in on this device until you sign out.',
          body: (
            <>
              <Intro>The API gave this app a session. Account screens use it from here.</Intro>
              <Sheet mt={16}>
                <Row first left={<IconTile name="person" />} title="Manage your account" sub="Email, password, sign-in methods, history" right={chevron} onPress={() => router.replace('/idp-account')} />
              </Sheet>
              {step.device_token ? <Note>This browser is remembered for 30 days, so the second step is skipped here.</Note> : null}
            </>
          ),
          actions: <Button primary label="Done" onPress={() => router.back()} />,
        };
      }
    }
  }

  function signIn() {
    setEmail(form.email ?? '');
    return submit('email_password', { email: form.email, password: form.password });
  }

  function enterEmail(step: 'enter_email' | 'reset_request') {
    setEmail((form.email ?? '').trim().toLowerCase());
    return submit(step, { email: form.email });
  }

  async function evidence(kind: string) {
    if (kind === 'passport_chip') {
      const read = await readSample();
      return { checks_passed: read.genuine && read.matchesKey, claims: { given_name: title(read.mrz.givenNames), family_name: title(read.mrz.surname), birthdate: iso(read.mrz.birthDate) } };
    }
    const answer = await askOnline({ use: 'birth', real: false, person: 'jordan' });
    const got = Object.assign({}, ...Object.values(answer.verified.elements)) as Record<string, unknown>;
    return { checks_passed: answer.verified.ok, claims: { given_name: String(got.given_name ?? ''), family_name: String(got.family_name ?? ''), birthdate: String(got.birth_date ?? '') } };
  }

  const shown = view();
  const inFlow = state === 'ready' && flow && flow.step.kind !== 'complete';
  return (
    <Screen title={shown.title} nav="close" lead={shown.lead} nudge={nudge} actions={shown.actions}>
      <Problem error={error} />
      {shown.body}
      {inFlow ? (
        <Sheet mt={12}>
          <LinkRow first label="Cancel and start over" onPress={startOver} />
        </Sheet>
      ) : null}
      <View style={{ height: 4 }} />
    </Screen>
  );
}
