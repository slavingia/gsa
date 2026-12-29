import { router } from 'expo-router';
import { View } from 'react-native';

import { Screen } from '../components/screen';
import { chevron, Heading, Row, Sheet, Status } from '../components/ui';
import { PERSONAS, type PersonaId } from '../data';
import { SCENARIOS, type ScenarioId } from '../scenarios';
import { chooseScenario, useWallet } from '../store';
import { verificationStart, sampleMark } from '../verifier/channel';

const NAMES = { irs: 'IRS', va: 'VA', utah: 'Utah Workforce Services', america: 'America' };
const PEOPLE = [...new Set(SCENARIOS.map((s) => s.person))] as PersonaId[];
const GROUPS = (['utah', 'va', 'irs', 'america'] as const).flatMap((app) => PEOPLE.map((person) => ({ app, person, starts: SCENARIOS.filter((s) => s.app === app && s.person === person) }))).filter((g) => g.starts.length);

export default function Personas() {
  const current = useWallet().scenario;
  const choose = (id: ScenarioId) => {
    chooseScenario(id);
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/');
  };
  return (
    <Screen title="Choose a person" nav="close" mark={verificationStart(current) ? sampleMark : undefined} lead="Each one starts fresh at the beginning." scrollLabel="People">
      {GROUPS.map(({ app, person, starts }) => (
        <View key={`${app}-${person}`}>
          <Heading>{`${NAMES[app]} · ${PERSONAS[person].name}`}</Heading>
          <Sheet>
            {starts.map((s, i) => (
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
