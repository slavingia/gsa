import { View } from 'react-native';

import { FullCard, Stamp } from '../components/cards';
import { Heading, Icon, Note, Row, Seal, Sheet, Txt } from '../components/ui';
import { useShort } from '../frame';
import { C, type } from '../theme';
import { TODAY, type AgencyFile, type RecordId } from './files';
import { copyNote, historyFor } from './statement';

export function Facts({ fields, omit = [] }: { fields: AgencyFile['fields']; omit?: string[] }) {
  const short = useShort();
  return (
    <View style={{ paddingHorizontal: 16 }}>
      {Object.entries(fields).filter(([key]) => !omit.includes(key)).map(([key, value], i) => (
        <View key={key} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: i ? 1 : 0, borderColor: C.hair, paddingVertical: short ? 7 : 10, minHeight: short ? 36 : 46 }}>
          <Txt style={[type(14, 19, 400, C.ink2), { maxWidth: '46%' }]}>{key} </Txt>
          <Txt selectable style={[type(15, 20, 600), { textAlign: 'right', flexShrink: 1, fontVariant: ['tabular-nums'] }]}>{value}</Txt>
        </View>
      ))}
    </View>
  );
}

function Earnings({ history, family }: { history: NonNullable<ReturnType<typeof historyFor>>; family?: string }) {
  const short = useShort();
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: short ? 10 : 16, gap: short ? 7 : 12 }}>
      <Txt accessibilityRole="header" style={type(16, 21, 700)}>{history.heading}</Txt>
      {history.rows.map(({ label, value, amount }, i) => (
        <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Txt style={[type(15, 21, 500, C.ink2), { width: history.period === 'Year' ? 42 : 120 }]}>{label} </Txt>
          <View aria-hidden style={{ flex: 1, height: 9, backgroundColor: '#E4ECF6', borderRadius: 5 }}>
            <View style={{ width: `${(amount / history.maximum) * 100}%`, height: 9, backgroundColor: i ? '#4785B7' : C.blue, borderRadius: 5 }} />
          </View>
          <Txt selectable style={[type(17, 22, 700), { minWidth: 78, textAlign: 'right', fontVariant: ['tabular-nums'] }]}>{value}</Txt>
        </View>
      ))}
      <Txt style={type(14, 19, 600, C.blue)}>{history.summary}</Txt>
      {family ? (
        <View style={{ borderTopWidth: 1, borderColor: C.hair, gap: 2, paddingTop: short ? 8 : 14 }}>
          <Txt style={type(14, 19, 500, C.ink2)}>Listed as a parent of </Txt>
          <Txt selectable style={type(16, 21, 600)}>{family}</Txt>
        </View>
      ) : null}
    </View>
  );
}

function Address({ fields }: { fields: AgencyFile['fields'] }) {
  return (
    <View>
      <Row first title={fields.From} sub="Former mailing address" left={<Icon name="down" color={C.ink2} />} />
      <Row title={fields['Mailing address']} sub={`Forwarding from ${fields['Start date']}`} left={<Icon name="building" color={C.blue} />} />
    </View>
  );
}

function DocumentHead({ file, fresh }: { file: AgencyFile; fresh: boolean }) {
  const short = useShort();
  const [label, holder] = Object.entries(file.fields)[0];
  return (
    <View style={{ paddingVertical: short ? 10 : 16, paddingHorizontal: 16, borderBottomWidth: 1, borderColor: C.hair }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt style={type(14, 18, 600, C.blue)}>{file.agency}</Txt>
          <Txt accessibilityRole="header" style={[type(23, 28, 700), { letterSpacing: -0.5 }]}>{file.title}</Txt>
          <Txt selectable style={type(15, 20, 500)}>{label === 'Name' ? holder : `${label} · ${holder}`}</Txt>
        </View>
        {fresh ? <Stamp size={42} fill={C.blue} check="#FFFFFF" delay={160} quiet /> : <Seal size={42} />}
      </View>
    </View>
  );
}

function Dates({ file }: { file: AgencyFile }) {
  const short = useShort();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#BCC7D5', marginHorizontal: 16, paddingVertical: short ? 9 : 14 }}>
      {[['Updated at source', file.updated], ['Pulled into wallet', TODAY]].map(([key, date]) => (
        <View key={key} style={{ gap: 1, flexShrink: 1 }}>
          <Txt style={type(12.5, 17, 500, C.ink2)}>{key} </Txt>
          <Txt style={type(14, 19, 600)}>{date}</Txt>
        </View>
      ))}
    </View>
  );
}

function Details({ file }: { file: AgencyFile }) {
  const { fields, highlight } = file;
  const short = useShort();
  const value = highlight && fields[highlight];
  return (
    <View>
      {highlight && value ? (
        <View style={{ backgroundColor: '#EFF5FB', paddingHorizontal: 16, paddingVertical: short ? 10 : 15, gap: 2 }}>
          <Txt style={type(13.5, 18, 600, C.ink2)}>{highlight} </Txt>
          <Txt selectable style={[value.length > 16 ? type(20, 26, 700) : type(27, 33, 700), { letterSpacing: -0.5 }]}>{value}</Txt>
        </View>
      ) : null}
      <Facts fields={fields} omit={[Object.keys(fields)[0], highlight ?? '']} />
    </View>
  );
}

export function Document({ id, file, fresh }: { id: RecordId; file: AgencyFile; fresh: boolean }) {
  const { fields } = file;
  const color = id === 'medicare' ? C.cardTeal : id === 'va' ? C.cardGreen : id === 'state' ? C.navy : id === 'defense' ? C.cardKhaki : null;
  const history = historyFor(id, file);
  const short = useShort();
  if (color) {
    const rating = id === 'va';
    return (
      <View>
        <View style={{ borderRadius: 18, backgroundColor: color, paddingHorizontal: 20, paddingVertical: short ? 14 : 20, gap: 4, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.3)' }}>
          <Txt style={type(13, 17, 700, '#F1F4FA')}>{file.agency}</Txt>
          <Txt style={type(13, 17, 500, '#F1F4FA')}>{rating ? fields.Name : file.title}</Txt>
          <Txt style={type(short ? 20 : 24, short ? 25 : 29, 700, '#FFFFFF')}>{rating ? `${fields['Combined rating']} combined` : fields.Name}</Txt>
        </View>
        <Heading>{id === 'medicare' ? 'Coverage starts' : rating ? file.title : id === 'defense' ? 'Period of service' : 'Passport details'}</Heading>
        <Sheet>
          <Facts fields={fields} omit={['Name', 'Combined rating']} />
          <Dates file={file} />
        </Sheet>
        <Note>{copyNote(file)}</Note>
      </View>
    );
  }
  return (
    <View>
      <Sheet mt={short ? 6 : 14} style={{ borderTopWidth: 5, borderColor: C.blue }}>
        <DocumentHead file={file} fresh={fresh} />
        {history ? <Earnings history={history} family={fields['Parent of']} />
          : id === 'usps' ? <Address fields={fields} /> : <Details file={file} />}
        <Dates file={file} />
      </Sheet>
      {id === 'dmv' ? null : <Note>{copyNote(file)}</Note>}
    </View>
  );
}
