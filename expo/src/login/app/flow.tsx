import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Linking } from 'react-native';

import { Radio } from '../../components/controls';
import { Heading, Intro, Note, Row, Sheet } from '../../components/ui';
import { on } from '../../flags';
import { Field, Problem } from '../../idp/parts';
import { signer } from '../device';
import { backupCodes, choices, formWith, problem, ServerError, totpSecret, type Page as ServerPage } from '../server';
import { keep, newKeyId, open, rememberKey, run, useSession } from '../session';
import * as steps from '../steps';
import { Button, Page, Words } from '../ui';

const SIGN_IN_METHODS: Record<string, [string, string]> = {
  webauthn_platform: ['This phone', 'The key kept on this phone, with your face or fingerprint'],
  auth_app: ['Authentication app', 'A six-digit code from an app'],
  sms: ['Text message', 'A code sent to your phone number'],
  backup_code: ['Backup code', 'One of the codes you saved'],
};

const SETUP_METHODS: Record<string, [string, string]> = {
  webauthn_platform: ['This phone', 'A key that cannot leave this phone, used with your face or fingerprint'],
  auth_app: ['Authentication app', 'A six-digit code from an app'],
  backup_code: ['Backup codes', 'Ten codes to save somewhere safe'],
};

const leave = () => {
  open('/');
  router.replace('/');
};

function Elsewhere({ page, title, children }: { page: ServerPage; title: string; children: ReactNode }) {
  return (
    <Page title={title} back={leave} actions={<Button primary label="Continue in a browser" onPress={() => Linking.openURL(page.url)} />}>
      <Intro>{children}</Intro>
    </Page>
  );
}

function Choices({ page, name, labels, title, lead, choose }: { page: ServerPage; name: string; labels: Record<string, [string, string]>; title: string; lead: string; choose: (value: string) => void }) {
  const { busy, error, kept } = useSession();
  const offered = choices(formWith(page, name), name);
  const usable = offered.filter((value) => labels[value] && (value !== 'webauthn_platform' || (on('deviceKey') && !!signer && (name.endsWith('[]') || kept.keys.length > 0))));
  const [picked, setPicked] = useState(usable[0] ?? '');
  const others = offered.length - usable.length;
  return (
    <Page title={title} back={leave} actions={<Button primary label="Continue" busy={busy} disabled={!picked} onPress={() => choose(picked)} />}>
      <Intro>{lead}</Intro>
      <Problem error={error} />
      <Sheet mt={16}>
        {usable.map((value, index) => (
          <Row key={value} first={index === 0} title={labels[value][0]} sub={labels[value][1]} checked={picked === value} onPress={() => setPicked(value)} right={<Radio on={picked === value} />} />
        ))}
      </Sheet>
      {others > 0 ? <Note>{`${others === 1 ? 'One other method is' : `${others} other methods are`} offered in a browser and not in this app.`}</Note> : null}
    </Page>
  );
}

export default function Flow() {
  const { page } = useSession();
  const done = page?.kind === 'account' || page?.kind === 'methods';
  useEffect(() => {
    if (done) router.replace('/account');
  }, [done]);
  return <Step key={`${page?.kind}:${page?.path}`} />;
}

function Step() {
  const { page, busy, error, kept } = useSession();
  const [email, setEmail] = useState(kept.email ?? '');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('Authentication app');
  const [agreed, setAgreed] = useState(false);

  if (!page) {
    return (
      <Page title="Login" back={leave}>
        <Problem error={error} />
      </Page>
    );
  }
  const said = problem(page);
  const shown = error ?? (said ? new ServerError('server', said) : null);
  const another = (
    <Button
      label="Use another method"
      disabled={busy}
      onPress={() => open('/login/two_factor/options')}
    />
  );

  switch (page.kind) {
    case 'sign_in': {
      const send = () => {
        keep({ email: email.trim() });
        run((server, at) => steps.signIn(server, at!, email, password));
      };
      return (
        <Page title="Sign in" back={leave} actions={<Button primary label="Sign in" busy={busy} disabled={!email || !password} onPress={send} />}>
          <Problem error={shown} />
          <Sheet mt={16}>
            <Field first label="Email address" value={email} onChange={setEmail} kind="email" complete="email" />
            <Field label="Password" value={password} onChange={setPassword} secret complete="current-password" onSubmit={send} />
          </Sheet>
        </Page>
      );
    }
    case 'totp':
    case 'sms': {
      const send = () => run((server, at) => steps.enterCode(server, at!, code));
      return (
        <Page
          title="Enter your code"
          back={leave}
          actions={
            <>
              <Button primary label="Continue" busy={busy} disabled={code.length < 6} onPress={send} />
              {another}
            </>
          }>
          <Intro>{page.kind === 'totp' ? 'Open your authentication app and enter the six-digit code it shows.' : 'Enter the code sent to your phone number.'}</Intro>
          <Problem error={shown} />
          <Sheet mt={16}>
            <Field first label="One-time code" value={code} onChange={setCode} kind="code" complete="one-time-code" onSubmit={send} />
          </Sheet>
        </Page>
      );
    }
    case 'backup_code': {
      const send = () => run((server, at) => steps.enterBackupCode(server, at!, code));
      return (
        <Page
          title="Enter a backup code"
          back={leave}
          actions={
            <>
              <Button primary label="Continue" busy={busy} disabled={code.length < 8} onPress={send} />
              {another}
            </>
          }>
          <Intro>Each backup code works once.</Intro>
          <Problem error={shown} />
          <Sheet mt={16}>
            <Field first label="Backup code" value={code} onChange={setCode} onSubmit={send} />
          </Sheet>
        </Page>
      );
    }
    case 'webauthn': {
      const mine = on('deviceKey') && signer ? steps.deviceKeyAsked(page, kept.keys) : null;
      return (
        <Page
          title={mine ? 'Use this phone' : 'Use another method'}
          back={leave}
          actions={
            <>
              {mine ? <Button primary label="Continue with this phone" busy={busy} onPress={() => run((server, at) => steps.useDeviceKey(server, at!, signer!, kept.keys))} /> : null}
              {another}
            </>
          }>
          <Intro>{mine ? 'Your account has a sign-in key kept on this phone. You confirm with your face or fingerprint, and the key signs you in.' : 'Your account uses face or touch unlock that was set up on another device or in a browser. This phone does not hold that key.'}</Intro>
          <Problem error={shown} />
        </Page>
      );
    }
    case 'options':
      return (
        <Choices
          page={page}
          name="two_factor_options_form[selection]"
          labels={SIGN_IN_METHODS}
          title="Choose a method"
          lead="How do you want to finish signing in?"
          choose={(value) => run((server, at) => steps.chooseMethod(server, at!, value))}
        />
      );
    case 'enter_email': {
      const send = () => {
        keep({ email: email.trim() });
        run((server, at) => steps.startAccount(server, at!, email));
      };
      return (
        <Page title="Create an account" back={leave} actions={<Button primary label="Continue" busy={busy} disabled={!email || !agreed} onPress={send} />}>
          <Intro>Enter your email address. The server sends it a link to confirm it is yours.</Intro>
          <Problem error={shown} />
          <Sheet mt={16}>
            <Field first label="Email address" value={email} onChange={setEmail} kind="email" complete="email" onSubmit={send} />
            <Row title="I accept the rules of use" sub="They are on the sign-in server’s website" checked={agreed} onPress={() => setAgreed(!agreed)} right={<Radio on={agreed} />} />
          </Sheet>
        </Page>
      );
    }
    case 'verify_email': {
      const send = () => run((server) => steps.confirmEmail(server, code));
      return (
        <Page title="Check your email" back={leave} actions={<Button primary label="Continue" busy={busy} disabled={code.trim().length < 6} onPress={send} />}>
          <Intro>{`We asked the server to email ${kept.email ?? 'you'}. Copy the link in that email and paste it here.`}</Intro>
          <Problem error={shown} />
          <Sheet mt={16}>
            <Field first label="Link from the email" value={code} onChange={setCode} onSubmit={send} />
          </Sheet>
          <Note>Opening the link in a browser instead confirms your email there, and you would finish in the browser.</Note>
        </Page>
      );
    }
    case 'enter_password': {
      const send = () => run((server, at) => steps.createPassword(server, at!, password));
      return (
        <Page title="Create a password" back={leave} actions={<Button primary label="Continue" busy={busy} disabled={password.length < 12} onPress={send} />}>
          <Intro>Use at least 12 characters.</Intro>
          <Problem error={shown} />
          <Sheet mt={16}>
            <Field first label="Password" value={password} onChange={setPassword} secret complete="new-password" onSubmit={send} />
          </Sheet>
        </Page>
      );
    }
    case 'methods_setup':
    case 'second_method':
      if (!formWith(page, 'two_factor_options_form[selection][]')) break;
      return (
        <Choices
          page={page}
          name="two_factor_options_form[selection][]"
          labels={SETUP_METHODS}
          title="Add a second step"
          lead="Signing in takes your password and one more thing. Choose what that is."
          choose={(value) => run((server, at) => steps.chooseSetup(server, at!, value))}
        />
      );
    case 'totp_setup': {
      const secret = totpSecret(page);
      const send = () => run((server, at) => steps.confirmApp(server, at!, code, name));
      return (
        <Page title="Add an authentication app" back={leave} actions={<Button primary label="Continue" busy={busy} disabled={code.length < 6 || !name} onPress={send} />}>
          <Intro>Enter this key in your authentication app, then enter the code the app shows.</Intro>
          <Problem error={shown} />
          <Sheet mt={16}>
            <Words>{secret ?? 'The server did not send a key.'}</Words>
          </Sheet>
          <Sheet mt={12}>
            <Field first label="Name for this app" value={name} onChange={setName} />
            <Field label="One-time code" value={code} onChange={setCode} kind="code" onSubmit={send} />
          </Sheet>
        </Page>
      );
    }
    case 'backup_codes': {
      const codes = backupCodes(page);
      return (
        <Page title="Save your backup codes" back={leave} actions={<Button primary label="I saved them" busy={busy} onPress={() => run((server, at) => steps.keepBackupCodes(server, at!))} />}>
          <Intro>Each code works once. The app does not keep them.</Intro>
          <Problem error={shown} />
          <Heading>Codes</Heading>
          <Sheet>
            <Words>{codes.join('\n')}</Words>
          </Sheet>
        </Page>
      );
    }
    case 'webauthn_setup': {
      if (!on('deviceKey') || !signer) break;
      const add = async () => {
        const id = newKeyId();
        const next = await run((server, at) => steps.addDeviceKey(server, at!, signer!, id));
        if (next && next.kind !== 'webauthn_setup') rememberKey(id);
      };
      return (
        <Page title="Add this phone" back={leave} actions={<Button primary label="Add this phone" busy={busy} onPress={add} />}>
          <Intro>The app makes a key that cannot be copied off this phone, and the server keeps the public half. To sign in you confirm with your face or fingerprint.</Intro>
          <Problem error={shown} />
          <Note>The key is not saved to iCloud or a Google account. If you lose this phone, you sign in with another method, so add one.</Note>
        </Page>
      );
    }
    case 'blocked':
      return (
        <Elsewhere page={page} title="The server turned this down">
          {said ?? page.heading ?? 'The sign-in server did not accept this request from the app.'}
        </Elsewhere>
      );
    default:
      break;
  }
  return (
    <Elsewhere page={page} title={page.heading ?? 'One more step'}>
      This step is not in the app yet. You can finish it in a browser.
    </Elsewhere>
  );
}
