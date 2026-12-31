import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, View } from 'react-native';

import { Txt } from '../../components/ui';
import { feel } from '../../feel';
import { look as ink, type } from '../../theme';
import { leaveFor } from '../account';
import { Booklet } from '../book';
import { Button, Screen } from '../ui';
import { ServerError } from '../wire';
import { A, fills, W } from '../words';
import { codeIn, heldCode, holdCode, over, type Address, type Invitation, type Status } from '../verifier/client';
import { agents } from '../verifier/here';
import { Field, Long, Quiet, usePoll } from '../verifier/parts';

type Step = 'code' | 'ask' | 'hand' | 'details' | 'checking' | 'done';

const EMPTY: Address = { address1: '', address2: '', city: '', state: '', zip_code: '' };

const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

const ssnMask = (text: string) => {
  const digits = text.replace(/\D/g, '').slice(0, 9);
  return [digits.slice(0, 3), digits.slice(3, 5), digits.slice(5)].filter(Boolean).join('-');
};

/**
 * The person being verified, on their own phone and signed in to their own account. They agree to the agency's check,
 * hand over their passport, and then type their Social Security number, phone and home address here, so the agency's
 * employee never sees them. These live only in this screen's state and are cleared on send, on failure and on leaving.
 */
export default function InPerson() {
  const [step, setStep] = useState<Step>('code');
  const [code, setCode] = useState(() => heldCode() ?? '');
  const [invite, setInvite] = useState<Invitation | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ssn, setSsn] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState<Address>(EMPTY);
  const [wrong, setWrong] = useState<string[]>([]);
  const [ended, setEnded] = useState<Status | null>(null);

  const clear = useCallback(() => {
    setSsn('');
    setPhone('');
    setAddress(EMPTY);
  }, []);
  useEffect(() => {
    if (!agents) router.replace('/');
    holdCode(null);
    return () => clear();
  }, [clear]);

  const look = useCallback(async (typed: string) => {
    if (!agents) return;
    const found = codeIn(typed);
    if (!found) {
      setError(A.subject.codeShort);
      feel('nope');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setInvite(await agents.invitation(found));
      setCode(found);
      setStep('ask');
    } catch (problem) {
      setError(problem instanceof ServerError ? (problem.code === 'unauthorized' ? A.subject.signInLine : problem.message) : W.welcome.tryAgain);
    }
    setBusy(false);
  }, []);
  useEffect(() => {
    // A code that arrived by link is looked up once, as if typed.
    const held = codeIn(code);
    if (held) setTimeout(() => look(held), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const watching = step === 'hand' || step === 'checking';
  const poll = useCallback(async () => {
    if (!agents || !id) return true;
    const seen = await agents.seen(id);
    if (seen.status === 'awaiting_subject' && step === 'hand') {
      feel('tick', 'soft');
      setStep('details');
      return true;
    }
    if (seen.status === 'proofing') return false;
    if (over(seen.status)) {
      clear();
      setEnded(seen.status);
      setStep('done');
      feel(seen.status === 'verified' ? 'success' : 'end', seen.status === 'verified' ? 'success' : 'warning');
      return true;
    }
    return false;
  }, [id, step, clear]);
  usePoll(watching && id ? poll : null);

  if (!agents) return null;
  const to = agents;

  if (step === 'code') {
    return (
      <Long title={A.subject.codeTitle} line={A.subject.codeLine} alert={error} action={<View style={{ gap: 10 }}><Button label={busy ? W.ssn.sending : A.subject.codeGo} onPress={() => look(code)} /><Quiet label={A.subject.back} onPress={leave} /></View>}>
        <Field first id="agent-code" label={A.subject.codeLabel} value={code} caps max={9} onChange={(text) => (setCode(text.toUpperCase().replace(/[^A-Z0-9 ]/g, '')), setError(null))} wrong={!!error} />
      </Long>
    );
  }

  if (step === 'ask' && invite) {
    const agree = async () => {
      setBusy(true);
      setError(null);
      try {
        setId(await to.consent(code));
        setCode('');
        setStep('hand');
      } catch (problem) {
        const said = problem instanceof ServerError ? ((A.refused as Record<string, string>)[problem.code] ?? problem.message) : W.welcome.tryAgain;
        setError(said);
      }
      setBusy(false);
    };
    return (
      <Screen title={fills(A.subject.askTitle, invite.agency)} line={fills(A.subject.askLine, invite.agent || invite.agency, invite.location)} alert={error} action={<View style={{ gap: 10 }}><Button label={busy ? W.ssn.sending : A.subject.agree} onPress={agree} /><Quiet label={A.subject.decline} onPress={leave} /></View>}>
        <Booklet compact />
      </Screen>
    );
  }

  if (step === 'hand') {
    return (
      <Screen title={A.subject.handTitle} line={A.subject.handLine}>
        <Booklet />
      </Screen>
    );
  }

  if (step === 'details' && id) {
    const put = (key: keyof Address) => (text: string) => {
      setAddress((was) => ({ ...was, [key]: key === 'state' ? text.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2) : key === 'zip_code' ? text.replace(/[^\d-]/g, '').slice(0, 10) : text }));
      setWrong((was) => was.filter((name) => name !== key));
    };
    const send = async () => {
      if (busy) return;
      setBusy(true);
      setError(null);
      try {
        const done = await to.finish(id, ssn.replace(/\D/g, ''), phone, address);
        if (done.ok) {
          clear();
          setStep('checking');
        } else {
          setSsn('');
          setWrong(done.fields);
          setError(done.error);
          feel('nope');
        }
      } catch (problem) {
        clear();
        setError(problem instanceof ServerError ? problem.message : W.welcome.tryAgain);
      }
      setBusy(false);
    };
    return (
      <Long title={A.subject.detailsTitle} line={A.subject.detailsLine} alert={error} action={<Button label={busy ? A.subject.sending : A.subject.send} onPress={send} />}>
        <Field first id="ssn" label={A.subject.ssn} hint={A.subject.ssnHint} value={ssn} secret numeric max={11} wrong={wrong.includes('ssn')} onChange={(text) => (setSsn(ssnMask(text)), setWrong((was) => was.filter((n) => n !== 'ssn')))} />
        <Field id="phone" label={A.subject.phone} hint={A.subject.phoneHint} value={phone} phone max={20} wrong={wrong.includes('phone')} onChange={(text) => (setPhone(text.replace(/[^\d+()\-\s]/g, '')), setWrong((was) => was.filter((n) => n !== 'phone')))} />
        <Field id="address1" label={A.subject.address1} value={address.address1} max={80} wrong={wrong.includes('address1')} onChange={put('address1')} />
        <Field id="address2" label={A.subject.address2} value={address.address2} max={80} onChange={put('address2')} />
        <Field id="city" label={A.subject.city} value={address.city} max={60} wrong={wrong.includes('city')} onChange={put('city')} />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Field id="state" label={A.subject.state} hint={A.subject.stateHint} value={address.state} caps max={2} wrong={wrong.includes('state')} onChange={put('state')} />
          </View>
          <View style={{ flex: 1.4 }}>
            <Field id="zip" label={A.subject.zip} value={address.zip_code} numeric max={10} wrong={wrong.includes('zip_code')} onChange={put('zip_code')} />
          </View>
        </View>
        <Txt style={type(14, 19, 500, ink().text)}>{A.subject.why}</Txt>
      </Long>
    );
  }

  if (step === 'checking') {
    return (
      <Screen title={A.subject.checkingTitle} line={A.subject.checkingLine} action={<Quiet label={A.result.done} onPress={leave} />}>
        <Booklet compact />
      </Screen>
    );
  }

  const verified = ended === 'verified';
  const failed = ended === 'failed';
  const account = () => {
    leaveFor('/account');
    router.replace('/page');
  };
  return (
    <Screen
      title={verified ? A.subject.verified : failed ? A.subject.failed : A.subject.stopped}
      line={verified ? A.subject.verifiedLine : failed ? A.subject.failedLine : A.subject.stoppedLine}
      action={verified ? <Button label={A.subject.finish} onPress={account} /> : <View style={{ gap: 10 }}><Button label={W.next.website} onPress={() => Linking.openURL(to.origin)} /><Quiet label={A.subject.back} onPress={() => router.replace('/')} /></View>}>
      <Booklet compact stamped={verified} />
    </Screen>
  );
}
