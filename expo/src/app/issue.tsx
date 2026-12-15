import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { StepMark } from '../components/controls';
import { CardTile } from '../components/faces/tile';
import { Button } from '../components/glass';
import { Mark, StateTile } from '../components/marks';
import { Action, Body, gray, Link, Page, Title } from '../components/portal/page';
import { Screen } from '../components/screen';
import { Heading, IconTile, Intro, Note, Row, Sheet, Status, Txt } from '../components/ui';
import { feel } from '../feel';
import { finish, isSource, issuerPage, open, remote, say, showHeld, SOURCES, type IssuerPage, type Opened, type Source, type Step } from '../issuance/engine';
import { closeFlow } from '../navigation';
import { type } from '../theme';

type Stage = 'opening' | 'offer' | 'showing' | 'page' | 'issuing' | 'failed';

const WORK: { step: Step; title: string; sub: string }[] = [
  { step: 'token', title: 'Proved it is the same wallet', sub: 'Token request, bound to this wallet’s key' },
  { step: 'nonce', title: 'Got a one-time number', sub: 'The issuer’s nonce endpoint' },
  { step: 'key', title: 'Made a key for this card', sub: 'Key attestation from the wallet’s maker' },
  { step: 'credential', title: 'Asked for the card', sub: 'Credential request, signed with the new key' },
  { step: 'verify', title: 'Checked the issuer’s signature', sub: 'Against the issuer’s certificate' },
  { step: 'status', title: 'Checked it is valid', sub: 'The issuer’s signed status list' },
];

const ASKED = [
  { id: 'calid' as const, title: 'California ID card', sub: 'Name, date of birth and card number' },
  { id: 'person' as const, title: 'Verified person', sub: 'Name, date of birth and Utah address' },
];

function IssuerMark({ source, size }: { source: Source; size: number }) {
  if (source === 'login') return <Mark name="login" size={size} />;
  return <StateTile size={size} code={source === 'ca' ? 'CA' : 'UT'} color={source === 'ca' ? '#1D3F73' : '#181B3F'} />;
}

/** The issuer's own page, where the person says yes. With a running issuer this is that server's page in its own window. */
function IssuerSite({ source, page, onAnswer }: { source: Source; page: IssuerPage; onAnswer: (approve: boolean) => void }) {
  const { issuer, title } = SOURCES[source];
  return (
    <Page
      title={issuer}
      header={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderColor: '#DFE1E2' }}>
          <IssuerMark source={source} size={34} />
          <View style={{ flex: 1 }}>
            <Txt style={type(16, 20, 700, '#1B1B1B')}>{issuer}</Txt>
            <Txt style={type(12.5, 16, 400, gray)}>Stand-in page, not run by that agency</Txt>
          </View>
        </View>
      }>
      <View style={{ padding: 20, gap: 16, flex: 1 }}>
        <Title>{`Send your ${title.replace('California ', '').replace('Utah ', '')} to your wallet?`}</Title>
        <Body>{`You are signed in as ${page.resident}. ${issuer} will put a ${page.credential} in ${page.wallet}.`}</Body>
        <Body small>{source === 'ut' ? 'Utah has checked the California ID and the verified person you showed. When it issues, California is told and cancels its card.' : 'The card is tied to a key that stays on this device, so a copy of it will not work anywhere else.'}</Body>
        <View style={{ flex: 1 }} />
        <Action label="Send to my wallet" onPress={() => onAnswer(true)} />
        <Link center label="Not now" onPress={() => onAnswer(false)} />
      </View>
    </Page>
  );
}

export default function Issue() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const source = isSource(from) ? from : null;
  const [stage, setStage] = useState<Stage>('opening');
  const [opened, setOpened] = useState<Opened | null>(null);
  const [page, setPage] = useState<IssuerPage | null>(null);
  const [problem, setProblem] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [shown, setShown] = useState(0);
  const reached = useRef(0);
  const landed = useRef(false);

  useEffect(() => {
    if (!source) return;
    let live = true;
    open(source, () => {})
      .then((result) => {
        if (!live) return;
        setOpened(result);
        setStage('offer');
      })
      .catch((error) => {
        if (!live) return;
        setProblem(say(error));
        setStage('failed');
      });
    return () => {
      live = false;
    };
  }, [source, attempt]);

  useEffect(() => {
    if (stage !== 'issuing' || !source) return;
    const timer = setInterval(() => {
      setShown((n) => {
        if (n >= reached.current) return n;
        if (n + 1 < WORK.length) feel('tick', 'light');
        return n + 1;
      });
    }, 360);
    return () => clearInterval(timer);
  }, [stage, source]);

  useEffect(() => {
    if (stage !== 'issuing' || shown < WORK.length || landed.current || !source) return;
    landed.current = true;
    feel('success', 'success');
    const timer = setTimeout(() => (source === 'login' ? closeFlow('/states') : router.replace(`/${SOURCES[source].card}?added=1`)), 520);
    return () => clearTimeout(timer);
  }, [stage, shown, source]);

  if (!source) return <Redirect href="/states" />;
  const { issuer, title, card } = SOURCES[source];

  const fail = (error: unknown) => {
    setProblem(say(error));
    setStage('failed');
  };
  const answer = (approve: boolean) => {
    if (!opened) return;
    reached.current = 0;
    setShown(0);
    setStage('issuing');
    finish(opened, approve, (step) => {
      reached.current = Math.max(reached.current, WORK.findIndex((w) => w.step === step));
    })
      .then(() => {
        reached.current = WORK.length;
      })
      .catch(fail);
  };
  const toIssuer = async () => {
    if (!opened) return;
    try {
      if (opened.request) {
        setStage('showing');
        await showHeld(opened);
      }
      if (remote) return answer(true);
      setPage(await issuerPage(opened));
      setStage('page');
    } catch (error) {
      fail(error);
    }
  };

  if (stage === 'page' && page) return <IssuerSite source={source} page={page} onAnswer={answer} />;

  if (stage === 'failed') {
    return (
      <Screen
        title="Not added"
        nav="close"
        lead="Nothing was added to your wallet."
        actions={
          <>
            <Button
              primary
              label="Try again"
              onPress={() => {
                setStage('opening');
                setAttempt((n) => n + 1);
              }}
            />
            <Button label="Close" sound="back" onPress={() => closeFlow('/states')} />
          </>
        }>
        <Intro>{`${issuer} did not send your ${title}.`}</Intro>
        <Sheet mt={16}>
          <Row first minHeight={62} left={<IconTile name="info" />} title={problem} sub="What the wallet or the issuer said" />
        </Sheet>
      </Screen>
    );
  }

  if (stage === 'issuing') {
    return (
      <Screen title={title} nav="close" lead="The card is tied to a key made on this device." actions={<Button primary label="Adding to your wallet" busy onPress={() => {}} />}>
        <Intro>{`${issuer} is sending your ${title}.`}</Intro>
        <View accessibilityLiveRegion="polite" style={{ marginTop: 16 }}>
          <Sheet>
            {WORK.map((w, i) => (
              <Row key={w.step} first={i === 0} minHeight={58} title={w.title} sub={w.sub} right={<StepMark state={shown > i ? 'done' : shown === i ? 'busy' : 'idle'} />} />
            ))}
          </Sheet>
        </View>
      </Screen>
    );
  }

  const busy = stage === 'opening' || stage === 'showing';
  const asks = opened?.request ? ASKED : [];
  return (
    <Screen
      title={title}
      nav="close"
      lead={asks.length ? 'Utah sees only what is listed here.' : remote ? `${issuer}’s page opens in its own window.` : `You say yes on ${issuer}’s own page.`}
      mark={remote ? 'Speaking to a running issuer' : undefined}
      actions={<Button primary label={stage === 'showing' ? 'Showing Utah' : stage === 'opening' ? 'Reading the offer' : asks.length ? 'Show Utah and continue' : `Continue to ${issuer}`} busy={busy} onPress={toIssuer} />}>
      <Intro>{`${issuer} offers to put your ${title} in this wallet.`}</Intro>
      {asks.length ? (
        <>
          <Heading mt={16}>Utah asks to see</Heading>
          <Sheet>
            {asks.map((a, i) => (
              <Row key={a.id} first={i === 0} minHeight={62} left={a.id === 'calid' ? <CardTile id="calid" /> : <Mark name="login" size={40} />} title={a.title} sub={a.sub} />
            ))}
          </Sheet>
        </>
      ) : null}
      <Heading mt={16}>What the card holds</Heading>
      <Sheet>
        <Row first minHeight={62} left={<IssuerMark source={source} size={40} />} title={opened ? opened.read.claims.slice(0, 4).join(', ') : 'Reading the offer'} sub={opened && opened.read.claims.length > 4 ? `and ${opened.read.claims.length - 4} more, signed by ${issuer}` : `Signed by ${issuer}`} />
        {card === 'calid' ? <Row minHeight={58} left={<IconTile name="id" />} title="An ID card, not a license" sub="Same kind of document, no driving privileges" /> : null}
      </Sheet>
      <Heading mt={16}>How this wallet is checked</Heading>
      <Sheet>
        <Row first minHeight={62} left={<IconTile name="phone" />} title="The app is genuine" sub="A phone proves it. A browser cannot." right={<Status color="#5C6470">Not proven</Status>} />
        <Row minHeight={62} left={<IconTile name="lock" />} title="The key stays in the phone’s chip" sub="Here it stays in this browser instead." right={<Status color="#5C6470">Not proven</Status>} />
      </Sheet>
      <Note>A strict issuer refuses a wallet that proves neither. These stand-ins accept it and say so in what they sign.</Note>
    </Screen>
  );
}
