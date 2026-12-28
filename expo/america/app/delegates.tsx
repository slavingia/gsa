import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';

import { EndShare, useEnding } from '../../src/components/end-share';
import { Button } from '../../src/components/glass';
import { Flash, Leaving, Rise } from '../../src/components/motion';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, IconTile, Intro, Row, Sheet, Status } from '../../src/components/ui';
import { listNames } from '../../src/data';
import { useDelegates, usePersona, useWallet } from '../../src/store';

export default function Delegates() {
  const person = usePersona();
  const { rows: delegates, leaving, end, onGone, notice } = useEnding(useDelegates());
  const { children, log } = useWallet();
  const actFor = person.delegation.actFor.filter((a) => log.some((e) => e.id === a.shareId && e.status === 'Active'));
  const more = delegates.length < person.delegation.people.length;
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
    <Screen title="Delegates" nav="back" notice={notice} lead="Each person signs in with their own account." actions={more ? <Button primary label="Let someone act for you" onPress={() => router.push('/delegate-new')} /> : undefined}>
      <Intro>Who acts for you, and who you act for.</Intro>
      <Heading>Acting for you</Heading>
      <Sheet>
        {delegates.length === 0 ? (
          <Rise from={6}>
            <Row first left={<IconTile name="person" />} title="No one yet" sub="Add a spouse, a child or a caregiver." />
          </Rise>
        ) : null}
        {delegates.map((d, i) => (
          <Leaving key={d.id} gone={leaving === d.id} onGone={onGone}>
            <View>
              <Flash on={fresh.includes(d.id)} />
              <Row
                first={i === 0}
                left={<IconTile name="person" />}
                title={d.name}
                sub={`${d.agency} · ${d.until}`}
                right={<EndShare label={`End access for ${d.name}`} onPress={() => end(d.id)} />}
              />
            </View>
          </Leaving>
        ))}
      </Sheet>
      <Heading>You act for</Heading>
      <Sheet>
        {children.length ? <Row first left={<IconTile name="person" />} title={listNames(children.map((c) => c.first))} sub={`Your ${children.length === 1 ? 'child' : 'children'} · Family card`} right={chevron} onPress={() => router.push('/family')} /> : null}
        {actFor.map((a, i) => (
          <Row key={a.title} first={i === 0 && !children.length} left={<IconTile name="person" />} title={a.title} sub={a.sub} right={<Status>Active</Status>} />
        ))}
        {children.length + actFor.length === 0 ? <Row first left={<IconTile name="person" />} title="No one yet" sub="People who name you will appear here." /> : null}
      </Sheet>
    </Screen>
  );
}
