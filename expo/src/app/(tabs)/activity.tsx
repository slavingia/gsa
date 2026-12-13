import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';

import { Flash, Leaving, Tap } from '../../components/motion';
import { Screen } from '../../components/screen';
import { Heading, IconTile, Sheet, Txt } from '../../components/ui';
import type { LogEntry } from '../../data';
import { feel } from '../../feel';
import { endAll, endShare, useWallet } from '../../store';
import { C, onDenim, type } from '../../theme';

const COLOR: Record<LogEntry['status'], string> = { Active: C.green, Shared: C.ink2, Declined: C.red, Expired: C.ink2, Ended: C.ink2, Deposited: C.green };

function Entry({ e, first, fresh, onEnd }: { e: LogEntry; first: boolean; fresh: boolean; onEnd?: () => void }) {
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
          <Txt style={type(14, 19, 400, '#3A4354')}>{e.what}</Txt>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Txt style={[type(12.5, 17, 400, C.ink2), { flex: 1 }]}>{e.meta}</Txt>
            {onEnd ? (
              <Tap accessibilityRole="button" accessibilityLabel={`End sharing with ${e.title}`} hitSlop={14} sound={null} hap={null} onPress={onEnd}>
                <Txt style={type(13.5, 18, 600, C.red)}>End</Txt>
              </Tap>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
}

/** Each sample person has their own log, so switching person starts the list again. */
export default function Activity() {
  const { personaId } = useWallet();
  return <Log key={personaId} />;
}

function Log() {
  const { log } = useWallet();
  const [leaving, setLeaving] = useState<string | null>(null);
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
  const active = log.filter((e) => e.active);
  const past = log.filter((e) => !e.active);
  const key = (e: LogEntry) => `${e.id}-${e.status}`;
  return (
    <Screen title="Activity" tabs>
      <Heading
        mt={14}
        right={
          active.length > 1 ? (
            <Tap accessibilityRole="button" accessibilityLabel="End all sharing" hitSlop={12} sound="end" hap="warning" onPress={endAll}>
              <Txt style={[type(13.5, 18, 600, '#FFB4AB'), onDenim]}>End all</Txt>
            </Tap>
          ) : undefined
        }>
        Active
      </Heading>
      <Sheet>
        {active.length === 0 ? <Txt style={[type(15, 21, 400, C.ink2), { padding: 16 }]}>Nothing is shared right now.</Txt> : null}
        {active.map((e, i) => (
          <Leaving
            key={key(e)}
            gone={leaving === e.id}
            onGone={() => {
              // Clear the mark first: if this is undone, the entry must come back at rest, not folding again.
              setLeaving(null);
              endShare(e.id);
            }}>
            <Entry
              e={e}
              first={i === 0}
              fresh={fresh.includes(key(e))}
              onEnd={() => {
                feel('end', 'warning');
                setLeaving(e.id);
              }}
            />
          </Leaving>
        ))}
      </Sheet>
      <Heading mt={20}>Past</Heading>
      <Sheet>
        {past.map((e, i) => (
          <Entry key={key(e)} e={e} first={i === 0} fresh={fresh.includes(key(e))} />
        ))}
      </Sheet>
    </Screen>
  );
}
