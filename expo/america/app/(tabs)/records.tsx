import { useState } from 'react';
import { View } from 'react-native';

import { Segmented } from '../../../src/components/controls';
import { Screen } from '../../../src/components/screen';
import { chevron, IconTile, Note, Row, Sheet, Txt } from '../../../src/components/ui';
import { useShort } from '../../../src/frame';
import { DocumentGroup, GroupRow, openRecord } from '../../../src/records/directory';
import { GROUPS } from '../../../src/records/files';
import { useWallet } from '../../../src/store';
import { onDenim, type } from '../../../src/theme';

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
      <Txt style={[type(14.5, 20, 500, '#E4EBF8'), onDenim, { marginHorizontal: 22, marginTop: short ? 0 : 4 }]}>See what agencies keep. Download your copy.</Txt>
      <View style={{ marginTop: short ? 6 : 12 }}>
        <Segmented label="Browse your records" options={[`Agencies · ${Object.keys(files).length}`, `Documents · ${count}`]} index={tab} onChange={setTab} />
      </View>
      {tab === 0 ? (
        <View>
          <Sheet mt={short ? 8 : 12}>
            <Row first minHeight={62} left={<IconTile name="doc" />} title="Social Security" sub={preview}
              right={chevron} onPress={() => openRecord('ssa')} />
          </Sheet>
          <Sheet mt={short ? 8 : 12}>
            {GROUPS.map((group, i) => <GroupRow key={group.title} group={group} index={i} />)}
          </Sheet>
          <Note>Requests from agencies appear in Forms.</Note>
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
          <Note>Your copies stay here until you start over. Save a file to keep it outside the wallet.</Note>
        </View>
      )}
    </Screen>
  );
}
