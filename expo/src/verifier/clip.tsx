import { View } from 'react-native';

import { AmericaTile } from '../components/america/mark';
import { ClipSheet } from '../components/clip';
import { AGENCIES, type AgencyId } from './facts';
import { AgencyMark } from './receipt';

export const clipLabel = (agency: AgencyId) => `Open ${AGENCIES[agency].name}`;

/** The wallet that collects the proofs is America. Each agency’s own app stands in for itself. */
export function ClipCard({ agency, does, open, cancel }: { agency: AgencyId | 'america'; does: string; open: () => void; cancel: () => void }) {
  const america = agency === 'america';
  const name = america ? 'America' : AGENCIES[agency].name;
  return (
    <View style={{ flex: 1, minHeight: 440, justifyContent: 'flex-end', padding: 10, backgroundColor: '#5B6472' }}>
      <ClipSheet
        mark={america ? <AmericaTile size={48} /> : <AgencyMark agency={agency} size={48} />}
        name={name}
        does={does}
        note={`App Clip · A small part of the ${name} app. Nothing to install. Stand-in, concept, sample data.`}
        open={open}
        cancel={cancel}
      />
    </View>
  );
}
