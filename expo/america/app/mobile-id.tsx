import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Radio } from '../../src/components/controls';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Heading, Intro, Note, Row, Sheet, Status } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { DOC_TYPE_NAME } from '../../src/mdoc/types';
import { askOnline, LABELS, PROTOCOL_NAME, protocolsHere, shown, USES, type Online, type Protocol, type Use } from '../../src/online';
import { useWallet } from '../../src/store';
import { C } from '../../src/theme';

/** Says plainly why no ID came back. The browser does not tell a page whether a wallet exists, only that none answered. */
function whyNot(e: unknown): string {
  const name = e instanceof Error ? e.name : '';
  if (name === 'NotAllowedError' || name === 'AbortError') return 'No wallet answered, or the request was turned down. Apple Wallet and Google Wallet answer only websites they have registered, and this one is not.';
  if (name === 'NotSupportedError' || name === 'TypeError') return 'This browser offered no wallet that could answer.';
  return `No ID came back${e instanceof Error && e.message ? `: ${e.message}` : ''}.`;
}

const label = (element: string) => LABELS[element] ?? element.replace(/_/g, ' ');

/**
 * A website asking for a mobile driver's license, outside the story. In a browser with the Digital Credentials API it
 * asks the wallet on this phone; the answer is opened and checked in the page, and stays in this screen's state: it is
 * not stored, logged or sent, and the mark says the ID is real. Anywhere else, or when no wallet answers, the sample
 * wallet answers the same request the same way.
 */
export default function MobileId() {
  const { personaId } = useWallet();
  const [protocols, setProtocols] = useState<Protocol[]>([]);
  const [use, setUse] = useState<Use>('age');
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);
  const [result, setResult] = useState<Online | null>(null);
  useEffect(() => {
    protocolsHere().then(setProtocols);
  }, []);
  const canAsk = protocols.length > 0 && !declined;

  const ask = async (real: boolean) => {
    setFailed(null);
    setResult(null);
    setBusy(real ? 'Waiting for the wallet' : 'Asking the sample wallet');
    try {
      const online = await askOnline({ use, real, person: personaId });
      setResult(online);
      feel(online.verified.ok ? 'success' : 'end', online.verified.ok ? 'success' : 'warning');
    } catch (e) {
      if (real) setDeclined(true);
      setFailed(real ? `${whyNot(e)} The sample wallet can answer instead.` : 'The sample wallet could not answer.');
      feel('end', 'warning');
    }
    setBusy(null);
  };

  // Opened with ?ask=sample, the sample wallet answers straight away.
  const { ask: auto } = useLocalSearchParams<{ ask?: string }>();
  useEffect(() => {
    if (auto !== 'sample') return;
    const timer = setTimeout(() => ask(false), 0);
    return () => clearTimeout(timer);
    // Runs once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const v = result?.verified;
  const elements = v ? Object.values(v.elements).flatMap((ns) => Object.entries(ns)) : [];
  const vouched = v?.issuer.trusted && v.issuer.trustSource === 'vical';
  const lead = failed ? 'That did not work. Nothing came back.' : result ? (result.real ? 'A real ID, kept on this screen. Close to forget it.' : 'The sample ID, checked by the real verifier.') : canAsk ? 'Your wallet asks before it shares anything.' : 'No wallet here, so the sample wallet answers.';
  return (
    <Screen
      title="Ask for a mobile ID"
      nav="close"
      mark={result?.real ? 'Real ID, kept on this phone' : undefined}
      lead={lead}
      actions={busy ? <Button primary label={busy} busy /> : <Button primary label={canAsk ? 'Ask your wallet' : 'Ask the sample wallet'} onPress={() => ask(canAsk)} sound="send" />}>
      <Intro>{canAsk ? 'How a website asks for a driver’s license in your phone’s wallet. The answer is opened and checked on this page. Nothing is saved or sent anywhere.' : 'How a website asks a phone’s wallet for a driver’s license, with a sample wallet answering. The answer is opened and checked on this page.'}</Intro>
      <Heading>Ask for</Heading>
      <Sheet>
        {USES.map((u, i) => (
          <Row
            key={u.id}
            first={i === 0}
            minHeight={58}
            title={u.title}
            sub={u.sub}
            right={<Radio on={use === u.id} />}
            onPress={() => {
              setUse(u.id);
              setResult(null);
              setFailed(null);
            }}
            sound="select"
            hap="select"
          />
        ))}
      </Sheet>
      {failed ? <Note>{failed}</Note> : null}
      {result && v ? (
        <>
          <Heading>Asked</Heading>
          <Sheet>
            <Row first minHeight={56} title={Object.values(result.asked.nameSpaces).flatMap(Object.keys).map(label).join(', ')} sub="Asked for, to keep none of it" />
            <Row minHeight={56} title={PROTOCOL_NAME[result.protocol]} sub={`Encrypted to a key made on this page · ${(result.sizes.sealed / 1024).toFixed(1)} KB`} />
            <Row minHeight={56} title="Request signed" sub={result.signed ? 'By this site’s reader certificate, for this page and this request only' : 'No signing service is set up, so the request went out unsigned'} right={result.signed ? <Status>Yes</Status> : <Status color={C.ink2}>No</Status>} />
          </Sheet>
          <Heading>Came back</Heading>
          <Sheet>
            {elements.length ? elements.map(([k, value], i) => <Row key={k} first={i === 0} minHeight={56} title={shown(value)} sub={label(k)} />) : <Row first minHeight={56} title="Nothing" sub="The answer held no details" />}
          </Sheet>
          <Heading>Checks</Heading>
          <Sheet>
            <Row first minHeight={58} title="Opened on this page" sub={`${result.sizes.response} bytes, with a key no one else holds`} right={<Status>Yes</Status>} />
            {v.checks.map((c) => (
              <Row key={c.name} minHeight={58} title={c.name} sub={c.detail} right={c.ok ? <Status>Yes</Status> : <Status color={C.red}>No</Status>} />
            ))}
          </Sheet>
          <Heading>Signed by</Heading>
          <Sheet>
            <Row first minHeight={58} title={v.issuer.name} sub={[DOC_TYPE_NAME[v.docType], v.issuer.state, v.issuer.country].filter(Boolean).join(' · ') || 'Issuing authority'} />
            <Row
              minHeight={58}
              title="Vouched for by AAMVA"
              sub={vouched ? 'On AAMVA’s list of state issuers' : v.issuer.trustSource === 'state' ? 'Not on AAMVA’s list. The root came from the issuer’s own site' : v.issuer.trustSource === 'sample' ? 'A sample issuer, made up for this concept' : 'Not on a trust list loaded here'}
              right={vouched ? <Status>Yes</Status> : <Status color={C.ink2}>{v.issuer.trustSource === 'sample' ? 'No' : 'Not checked'}</Status>}
            />
          </Sheet>
          <Note>{v.ok ? 'Every check passed.' : v.checks.every((c) => c.ok) ? 'The signatures check out, but the issuer is not on a trust list loaded here, so a website would look it up before accepting it.' : 'Not every check passed, so a website would not accept this ID.'} {result.real ? 'What came back stays on this screen and is gone when you close it.' : 'The sample wallet answers the way a real one would, encrypted to this page.'}</Note>
        </>
      ) : null}
      <View style={{ height: 4 }} />
    </Screen>
  );
}
