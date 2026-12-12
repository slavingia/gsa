import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';

import { Button } from '../components/glass';
import { Flash, Leaving, Rise, Tap } from '../components/motion';
import { Screen } from '../components/screen';
import { chevron, Heading, IconTile, Intro, Row, Sheet, Status } from '../components/ui';
import { listNames } from '../data';
import { feel } from '../feel';
import { endAccess, usePersona, useWallet } from '../store';
import { C } from '../theme';

export default function Delegates() {
  const person = usePersona();
  const { delegates, children } = useWallet();
  const [leaving, setLeaving] = useState<string | null>(null);
  // A delegate added since you last saw this list glows briefly when you come back to it.
  const seen = useRef(new Set(delegates.map((d) => d.id)));
  const [fresh, setFresh] = useState<string[]>([]);
  useFocusEffect(
    useCallback(() => {
      const added = delegates.filter((d) => !seen.current.has(d.id)).map((d) => d.id);
      if (added.length) setFresh(added);
      added.forEach((id) => seen.current.add(id));
    }, [delegates]),
  );
  return (
    <Screen title="Delegates" nav="back" lead="Nobody shares a password. Each person signs in as themselves." actions={<Button primary label="Let someone act for you" onPress={() => router.push('/delegate-new')} />}>
      <Intro>Who acts for you, and who you act for.</Intro>
      <Heading>Acting for you</Heading>
      <Sheet>
        {delegates.length === 0 ? (
          <Rise from={6}>
            <Row first left={<IconTile name="person" />} title="No one yet" sub="Add a spouse, a child or a caregiver." />
          </Rise>
        ) : null}
        {delegates.map((d, i) => (
          <Leaving
            key={d.id}
            gone={leaving === d.id}
            onGone={() => {
              // Clear the mark first: if this is undone, the row must come back at rest, not folding again.
              setLeaving(null);
              endAccess(d.id);
            }}>
            <View>
              <Flash on={fresh.includes(d.id)} />
              <Row
                first={i === 0}
                left={<IconTile name="person" />}
                title={d.name}
                sub={`${d.agency} · ${d.until}`}
                right={
                  <Tap
                    accessibilityRole="button"
                    accessibilityLabel={`End access for ${d.name}`}
                    hitSlop={14}
                    sound={null}
                    hap={null}
                    onPress={() => {
                      feel('end', 'warning');
                      setLeaving(d.id);
                    }}>
                    <Status color={C.red}>End</Status>
                  </Tap>
                }
              />
            </View>
          </Leaving>
        ))}
      </Sheet>
      <Heading>You act for</Heading>
      <Sheet>
        {children.length ? <Row first left={<IconTile name="person" />} title={listNames(children.map((c) => c.first))} sub={`Your ${children.length === 1 ? 'child' : 'children'} · Family card`} right={chevron} onPress={() => router.push('/family')} /> : null}
        {person.delegation.actFor.map((a, i) => (
          <Row key={a.title} first={i === 0 && !children.length} left={<IconTile name="person" />} title={a.title} sub={a.sub} right={<Status>Active</Status>} />
        ))}
        {children.length + person.delegation.actFor.length === 0 ? <Row first left={<IconTile name="person" />} title="No one yet" sub="People who name you will appear here." /> : null}
      </Sheet>
    </Screen>
  );
}
