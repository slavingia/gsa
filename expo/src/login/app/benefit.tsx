import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { C, type } from '../../theme';
import { useFinder } from '../benefits/answers';
import { benefitIn, dayOf, eventIn, heard, host, judge, meets } from '../benefits/finder';
import { back, visit } from '../benefits/go';
import { Card, Frame, Group, Mark, Note, Say } from '../benefits/parts';
import { Alert, Button } from '../ui';
import { B, fills, FOUND_IN } from '../words';

export default function Benefit() {
  const { event, benefit: chosen, answers } = useFinder();
  const [failed, setFailed] = useState(false);
  const found = event ? benefitIn(FOUND_IN, event, chosen) : null;
  useEffect(() => {
    if (!found) router.replace('/benefits');
  }, [found]);
  if (!event || !found) return null;
  const today = dayOf(new Date());
  const given = heard(eventIn(FOUND_IN, event), answers);
  const judged = judge(found, given, today);
  const where = host(found.link);
  const label = [fills(B.visit, where), found.english ? B.inEnglish : ''].filter(Boolean).join(' ');
  const open = async () => setFailed(!(await visit(found.link)));
  return (
    <Frame
      title={found.title}
      line={B[judged.standing]}
      onBack={back}
      action={
        <View style={{ gap: 8 }}>
          <Button label={label} description={{ id: 'opens-outside', text: B.browser }} onPress={open} />
          <Say cap={1.3} nativeID="opens-outside" style={[type(13, 18, 500, 'rgba(255,255,255,0.8)'), { textAlign: 'center' }]}>{B.browser}</Say>
        </View>
      }>
      <Say style={type(16, 23, 500, '#FFFFFF')}>{found.summary}</Say>
      <Note>{fills(B.by, found.agency)}</Note>
      {failed ? (
        <View style={{ gap: 6 }}>
          <Alert>{B.unopened}</Alert>
          <Say selectable style={[type(14, 20, 500, '#DCE5F6'), { textAlign: 'center' }]}>{found.link}</Say>
        </View>
      ) : null}
      <View style={{ gap: 4 }}>
        <Group title={B.criteria} />
        <Note>{fills(B.metOf, judged.met, judged.of)}</Note>
      </View>
      <Card label={B.criteria}>
        {found.rules.map((rule, index) => {
          const state = meets(rule, given, today);
          const said = state === true ? B.met : state === false ? B.unmet : B.open;
          return (
            <View key={`${rule.key}:${index}`} accessible accessibilityLabel={`${rule.label}, ${said}`} style={{ marginLeft: 16, paddingRight: 16, paddingVertical: 12, minHeight: 56, borderTopWidth: index ? 1 : 0, borderColor: C.hair, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Mark state={state} />
              <View style={{ flex: 1, gap: 2 }}>
                <Say style={type(16, 22, 600)}>{rule.label}</Say>
                <Say style={type(14, 19, 500, state === true ? C.green : state === false ? '#B3261E' : C.ink2)}>{said}</Say>
              </View>
            </View>
          );
        })}
      </Card>
    </Frame>
  );
}
