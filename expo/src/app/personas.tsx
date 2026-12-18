import { router } from 'expo-router';
import { View } from 'react-native';

import { Screen } from '../components/screen';
import { chevron, Heading, Row, Sheet, Status } from '../components/ui';
import { PERSONAS, type PersonaId } from '../data';
import { SCENARIOS, type ScenarioId } from '../scenarios';
import { chooseScenario, useWallet } from '../store';
import { verificationStart, sampleMark } from '../verifier/channel';

const PEOPLE = [...new Set(SCENARIOS.map((s) => s.person))] as PersonaId[];

export default function Personas() {
  const current = useWallet().scenario;
  const choose = (id: ScenarioId) => {
    chooseScenario(id);
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/');
  };
  return (
    <Screen title="Choose a person" nav="close" mark={verificationStart(current) ? sampleMark : undefined} lead="Each one starts fresh at the beginning." scrollLabel="People">
      {PEOPLE.map((person) => (
        <View key={person}>
          <Heading>{PERSONAS[person].name}</Heading>
          <Sheet>
            {SCENARIOS.filter((s) => s.person === person).map((s, i) => (
              <Row
                key={s.id}
                first={i === 0}
                minHeight={54}
                label={`${s.title}. ${s.about}${current === s.id ? ' Showing now.' : ''}`}
                title={s.title}
                sub={s.about}
                right={current === s.id ? <Status>Now</Status> : chevron}
                onPress={() => choose(s.id)}
                sound="select"
                hap="select"
              />
            ))}
          </Sheet>
        </View>
      ))}
    </Screen>
  );
}
