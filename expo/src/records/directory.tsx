import { router } from 'expo-router';
import { View } from 'react-native';

import { chevron, Heading, MiniCard, Row, Sheet, Status } from '../components/ui';
import { useShort } from '../frame';
import { useWallet } from '../store';
import { C } from '../theme';
import { dateInReview, sharedWith, type RecordRequestId } from './routes';
import { type Files, type RecordGroup, type RecordId } from './files';

export const colors = [C.navy, C.cardTeal, C.cardRust, C.cardPlum, C.cardKhaki, C.cardGreen];

export function inGroup(group: RecordGroup, files: Files) {
  return group.ids.filter((key) => files[key]);
}

export function openRecord(id: RecordId) {
  router.push({ pathname: '/record', params: { id } });
}

export function openRequest(id: RecordRequestId) {
  router.push({ pathname: '/record-request', params: { id } });
}

export function AgencyRow({ id, first, saved }: { id: RecordId; first: boolean; saved?: boolean }) {
  const { files, copies, log } = useWallet();
  const file = files[id];
  const copy = copies[id];
  if (!file) return null;
  const state = !copy ? 'Not pulled' : copy !== file ? 'New version' : 'In wallet';
  const title = saved && copy ? copy.title : file.agency;
  const who = saved ? file.agency : file.title;
  const updated = saved && copy ? copy.updated : file.updated;
  const history = sharedWith(id, log, files);
  const dateCheck = dateInReview(log) ? 'Correction in review' : 'Check birth date';
  const limit = id === 'census' ? 'Household answers protected' : id === 'dmv' ? dateCheck : '';
  const sub = [`${who} · ${updated}`, history || limit].filter(Boolean).join(' · ');
  return (
    <Row first={first} title={title} sub={sub} minHeight={74}
      label={`${title}. ${sub}. ${state}`}
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
          <Status color={!copy ? C.ink2 : copy !== file ? C.blue : C.green}>{state}</Status>
          {chevron}
        </View>
      }
      onPress={() => openRecord(id)} sound={copy ? 'cardOut' : 'tap'} />
  );
}

export function DocumentGroup({ group }: { group: RecordGroup }) {
  const ids = inGroup(group, useWallet().copies);
  if (!ids.length) return null;
  return (
    <View>
      <Heading>{group.title}</Heading>
      <Sheet>
        {ids.map((id, i) => <AgencyRow key={id} id={id} first={!i} saved />)}
      </Sheet>
    </View>
  );
}

export function GroupRow({ group, index }: { group: RecordGroup; index: number }) {
  const { files, copies } = useWallet();
  const short = useShort();
  const ids = inGroup(group, files);
  if (!ids.length) return null;
  const count = inGroup(group, copies).length;
  const sub = ids.map((id) => files[id]?.short).join(', ');
  const sample = ids.slice(0, 2).map((id) => files[id]?.short).join(', ');
  const preview = ids.length > 2 ? `${sample} + ${ids.length - 2}` : sample;
  const total = `${count} of ${ids.length}`;
  const label = short ? `${group.title}. ${total} in wallet. ${sub}` : `${group.title}. ${preview}. ${total} in wallet`;
  return (
    <Row first={!index} left={<MiniCard bg={colors[index]} icon={group.icon} />} title={group.title}
      label={label} sub={short ? undefined : preview} minHeight={short ? 54 : 56}
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Status color={count ? C.green : C.ink2}>{total}</Status>{chevron}
        </View>
      }
      onPress={() => router.push({ pathname: '/record-list', params: { group: index } })} />
  );
}
