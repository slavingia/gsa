import { useState } from 'react';
import { View } from 'react-native';

import { Segmented } from '../../components/controls';
import { Screen } from '../../components/screen';
import { chevron, Heading, IconTile, Note, Row, Sheet } from '../../components/ui';
import { useShort } from '../../frame';
import { DocumentGroup, GroupRow, openRecord } from '../../records/directory';
import { GROUPS } from '../../records/files';
import { useWallet } from '../../store';

export default function Records() {
  const { personaId, opening } = useWallet();
  return <Directory key={`${personaId}-${opening}`} />;
}

function Directory() {
  const { copies, files } = useWallet();
  const [tab, setTab] = useState(0);
  const count = Object.keys(copies).length;
  const preview = !copies.ssa ? `Pull a copy · ${files.ssa?.title}` : copies.ssa === files.ssa ? 'Open your copy' : 'New version available';
  const short = useShort();
  return (
    <Screen title="Your records" tabs="Records">
      <View style={{ marginTop: short ? 4 : 8 }}>
        <Segmented label="Browse your records" options={[`Agencies · ${Object.keys(files).length}`, `Documents · ${count}`]} index={tab} onChange={setTab} />
      </View>
      {tab === 0 ? (
        <View>
          <Sheet mt={short ? 8 : 12}>
            <Row first minHeight={62} left={<IconTile name="doc" />} title="Social Security" sub={preview}
              right={chevron} onPress={() => openRecord('ssa')} />
          </Sheet>
          {short ? null : <Heading mt={12}>Browse by topic</Heading>}
          <Sheet mt={short ? 8 : 0}>
            {GROUPS.map((group, i) => <GroupRow key={group.title} group={group} index={i} />)}
          </Sheet>
          <Note>Most agencies can’t do this yet.</Note>
        </View>
      ) : count ? (
        <View>
          {GROUPS.map((group) => <DocumentGroup key={group.title} group={group} />)}
        </View>
      ) : (
        <View>
          <Sheet mt={16}>
            <Row first left={<IconTile name="folder" />} title="No copies yet" sub="Choose an agency to pull your first record." right={chevron} onPress={() => setTab(0)} />
          </Sheet>
          <Note>Pulling a record keeps a copy in this wallet. Nobody else gets it.</Note>
        </View>
      )}
    </Screen>
  );
}
