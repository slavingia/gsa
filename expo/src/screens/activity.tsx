import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { EndShare, useEnding } from '../components/end-share';
import { Flash, Leaving, Tap } from '../components/motion';
import { Screen } from '../components/screen';
import { Heading, IconTile, Sheet, Txt } from '../components/ui';
import type { LogEntry } from '../data';
import { useWallet } from '../store';
import { look } from '../look';
import { C, onDenim, type } from '../theme';
import { sampleMark } from '../verifier/channel';
import { source } from '../verifier/questions';
import { outcome, topic } from '../verifier/receipt';

const COLOR: Record<LogEntry['status'], string> = { Active: C.green, Shared: C.ink2, Shown: C.ink2, Declined: C.red, Expired: C.ink2, Ended: C.ink2, Deposited: C.green, Confirmed: C.green, Stopped: C.red, Verified: C.green, Pulled: C.ink2, Exported: C.ink2, Refused: C.ink2, Blocked: C.ink2, 'In review': C.blue };

function Entry({ e, first, fresh, onEnd }: { e: LogEntry; first: boolean; fresh: boolean; onEnd?: () => void }) {
  const [details, setDetails] = useState(false);
  const receipt = e.receipt;
  return (
    <View>
      <Flash on={fresh} />
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingLeft: 16 }}>
        <View style={{ marginTop: 14 }}>
          <IconTile name={e.icon} />
        </View>
        <View style={{ flex: 1, paddingVertical: 12, paddingRight: 16, borderTopWidth: first ? 0 : 1, borderColor: C.hair, gap: 1 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <Txt style={[type(16, 21, 600), { flex: 1 }]}>{e.title}</Txt>
            <Txt style={type(13, 21, 600, COLOR[e.status])}>{e.status}</Txt>
          </View>
          <Txt style={type(14, 19, 400, C.body)}>{e.what}</Txt>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Txt style={[type(12.5, 17, 400, C.ink2), { flex: 1 }]}>{e.meta}</Txt>
            {onEnd ? (
              <EndShare label={receipt ? `End sharing ${e.title}` : e.delegate ? `End access for ${e.delegate.name}` : `End sharing with ${e.title}${e.copy ? ` for ${e.what}` : ''}`} onPress={onEnd} />
            ) : null}
          </View>
          {e.check ? (
            <View style={{ marginTop: 6, gap: 6 }}>
              {e.check.answers.map(({ question, result, value }) => (
                <View key={question.fact} style={{ flexDirection: 'row', gap: 8 }}>
                  <Txt style={[type(14, 18, 400), { flex: 1 }]}>{topic(question)} · {source(question)}</Txt>
                  {e.status === 'Declined' ? null : <Txt style={type(14, 18, 600, result === null ? C.ink2 : C.ink)}>{outcome(result, value)}</Txt>}
                </View>
              ))}
            </View>
          ) : null}
          {receipt ? (
            <View>
              <Tap accessibilityRole="button" accessibilityLabel={`${details ? 'Hide details' : 'See details'} · ${e.title}`}
                accessibilityState={{ expanded: details }} onPress={() => setDetails(!details)}
                style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingRight: 14 }}>
                <Txt style={type(14, 18, 600, C.blue)}>{details ? 'Hide details' : 'See details'}</Txt>
              </Tap>
              {details ? (
                <View style={{ paddingBottom: 6, gap: 5 }}>
                  <Txt style={type(14, 19, 500)}>{receipt.refusal ?? receipt.purpose}</Txt>
                  {receipt.facts.map(([label, value]) => (
                    <Txt key={label} style={type(14, 19, 400, C.ink2)}>{`${label} · ${value}`}</Txt>
                  ))}
                  {e.status === 'Active' ? <Txt style={type(14, 19, 400, C.ink2)}>Ending access stops updates. The agency keeps earlier copies.</Txt> : null}
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** Each sample person has their own log, so switching starts the list again. */
export function Activity({ top }: { top?: ReactNode }) {
  const { personaId } = useWallet();
  return <Log key={personaId} top={top} />;
}

function Log({ top }: { top?: ReactNode }) {
  const { log: whole } = useWallet();
  const { rows: log, leaving, end, all, onGone, notice } = useEnding(whole);
  // Entries added since you last looked glow briefly, so you can see what your last action logged.
  const seen = useRef(new Set(log.map((e) => `${e.id}-${e.status}`)));
  const [fresh, setFresh] = useState<string[]>([]);
  useFocusEffect(
    useCallback(() => {
      const keys = log.map((e) => `${e.id}-${e.status}`);
      setFresh(keys.filter((k) => !seen.current.has(k)));
      keys.forEach((k) => seen.current.add(k));
    }, [log]),
  );
  const active = log.filter((e) => e.status === 'Active');
  const checks = log.filter((e) => e.check);
  const past = log.filter((e) => e.status !== 'Active' && !e.check);
  const key = (e: LogEntry) => `${e.id}-${e.status}`;
  return (
    <Screen title="Activity" nav="back" notice={notice} mark={checks.length ? sampleMark : undefined}>
      {checks.length ? (
        <View>
          <Heading>Questions and answers</Heading>
          <Sheet>
            {checks.map((e, i) => (
              <Entry key={key(e)} e={e} first={i === 0} fresh={fresh.includes(key(e))} />
            ))}
          </Sheet>
        </View>
      ) : null}
      {top}
      <Heading
        mt={14}
        right={
          active.length > 1 ? (
            <Tap accessibilityRole="button" accessibilityLabel="End all sharing" sound="end" hap="warning" onPress={all}
              style={{ minHeight: 44, marginTop: -10, marginBottom: -5, marginRight: -8, paddingHorizontal: 8, justifyContent: 'center' }}>
              <Txt style={look().paper ? type(13.5, 18, 600, C.red) : [type(13.5, 18, 600, '#FFB4AB'), onDenim]}>End all</Txt>
            </Tap>
          ) : undefined
        }>
        Active
      </Heading>
      <Sheet>
        {active.length === 0 ? <Txt style={[type(15, 21, 400, C.ink2), { padding: 16 }]}>Nothing is shared right now.</Txt> : null}
        {active.map((e, i) => (
          <Leaving key={key(e)} gone={leaving === e.id} onGone={onGone}>
            <Entry e={e} first={i === 0} fresh={fresh.includes(key(e))} onEnd={() => end(e.id)} />
          </Leaving>
        ))}
      </Sheet>
      <Heading mt={20}>Past</Heading>
      <Sheet>
        {past.length === 0 ? <Txt style={[type(15, 21, 400, C.ink2), { padding: 16 }]}>Nothing yet.</Txt> : null}
        {past.map((e, i) => (
          <Entry key={key(e)} e={e} first={i === 0} fresh={fresh.includes(key(e))} />
        ))}
      </Sheet>
    </Screen>
  );
}
