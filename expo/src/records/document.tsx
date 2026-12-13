import { View } from 'react-native';

import { FullCard, Stamp } from '../components/cards';
import { Heading, Icon, Note, Row, Seal, Sheet, Txt } from '../components/ui';
import { useShort } from '../frame';
import { C, type } from '../theme';
import { isEarnings, TODAY, type AgencyFile, type RecordId } from './files';

export function Facts({ fields, omit = [] }: { fields: AgencyFile['fields']; omit?: string[] }) {
  const short = useShort();
  return (
    <View style={{ paddingHorizontal: 16 }}>
      {Object.entries(fields).filter(([key]) => !omit.includes(key)).map(([key, value], i) => (
        <View key={key} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: i ? 1 : 0, borderColor: C.hair, paddingVertical: 8, minHeight: short ? 36 : 46 }}>
          <Txt style={[type(14, 19, 400, C.ink2), { maxWidth: '46%' }]}>{key} </Txt>
          <Txt style={[type(15, 20, 600), { textAlign: 'right', flexShrink: 1, fontVariant: ['tabular-nums'] }]}>{value}</Txt>
        </View>
      ))}
    </View>
  );
}

function Earnings({ fields }: { fields: AgencyFile['fields'] }) {
  const short = useShort();
  const years = Object.entries(fields).filter(([key]) => isEarnings(key));
  const amounts = years.map(([, amount]) => Number(amount.replace(/[$,]/g, '')));
  const maximum = Math.max(1, ...amounts);
  return (
    <View>
      <Heading>Social Security earnings</Heading>
      <Sheet style={{ padding: short ? 10 : 16, gap: short ? 8 : 14 }}>
        {years.map(([key, amount], i) => (
          <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Txt style={type(15, 21, 500, C.ink2)}>{key.slice(0, 4)} </Txt>
            <View aria-hidden style={{ flex: 1, height: 8, backgroundColor: '#E4ECF6', borderRadius: 4 }}>
              <View style={{ width: `${(amounts[i] / maximum) * 100}%`, height: 8, backgroundColor: C.blue, borderRadius: 4 }} />
            </View>
            <Txt style={[type(16, 21, 700), { fontVariant: ['tabular-nums'] }]}>{amount}</Txt>
          </View>
        ))}
      </Sheet>
      {fields['Parent of'] ? (
        <View>
          <Heading>Family</Heading>
          <Sheet>
            <Row first title={fields['Parent of']} sub={`${fields.Name} is listed as a parent`} />
          </Sheet>
        </View>
      ) : null}
      <Note>{fields['Parent of'] ? 'No Social Security numbers or proof of custody.' : 'Only your name and these years are on this copy. Your Social Security number stays out.'}</Note>
    </View>
  );
}

function Address({ fields }: { fields: AgencyFile['fields'] }) {
  return (
    <View>
      <Heading>Where your mail goes</Heading>
      <Sheet>
        <Row first title={fields.From} sub="Former mailing address" left={<Icon name="down" color={C.ink2} />} />
        <Row title={fields['Mailing address']} sub={`Forwarding from ${fields['Start date']}`} left={<Icon name="building" color={C.blue} />} />
      </Sheet>
      <Note>Mail forwarding alone can’t prove where you live. Your license keeps its printed address.</Note>
    </View>
  );
}

function DocumentHead({ file, fresh }: { file: AgencyFile; fresh: boolean }) {
  const short = useShort();
  const [label, holder] = Object.entries(file.fields)[0];
  return (
    <Sheet mt={short ? 6 : 14} style={{ paddingVertical: short ? 10 : 16, paddingHorizontal: 16, borderTopWidth: 5, borderColor: C.blue }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt style={type(13.5, 18, 600, C.blue)}>{file.agency}</Txt>
          <Txt style={[type(22, 27, 700), { letterSpacing: -0.4 }]}>{file.title}</Txt>
          <Txt style={type(15, 20, 500)}>{label === 'Name' ? holder : `${label} · ${holder}`}</Txt>
        </View>
        {fresh ? <Stamp size={42} fill={C.blue} check="#FFFFFF" delay={160} quiet /> : <Seal size={42} />}
      </View>
      <Dates file={file} />
    </Sheet>
  );
}

function Dates({ file }: { file: AgencyFile }) {
  const short = useShort();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#BCC7D5', marginTop: short ? 8 : 12, paddingTop: short ? 7 : 10 }}>
      {[['Updated at source', file.updated], ['Pulled into wallet', TODAY]].map(([key, date]) => (
        <View key={key} style={{ gap: 1 }}>
          <Txt style={type(12.5, 17, 500, C.ink2)}>{key} </Txt>
          <Txt style={type(14, 19, 600)}>{date}</Txt>
        </View>
      ))}
    </View>
  );
}

export function Document({ id, file, fresh }: { id: RecordId; file: AgencyFile; fresh: boolean }) {
  const { fields } = file;
  const color = id === 'medicare' ? C.cardTeal : id === 'va' ? C.cardGreen : id === 'state' ? C.navy : id === 'defense' ? C.cardKhaki : null;
  if (color) {
    const rating = id === 'va';
    return (
      <View>
        <FullCard compact stamp={fresh} quietStamp bg={color} title={file.agency} label={rating ? fields.Name : file.title}
          value={rating ? `${fields['Combined rating']} combined` : fields.Name} labelColor="#F1F4FA" fields={[]} />
        <Heading>{id === 'medicare' ? 'Coverage starts' : file.title}</Heading>
        <Sheet>
          <Facts fields={fields} omit={['Name', 'Combined rating']} />
          <View style={{ paddingHorizontal: 16, paddingBottom: 12, marginTop: -10 }}>
            <Dates file={file} />
          </View>
        </Sheet>
        {id === 'medicare' ? <Note>Only enrollment is here. Claims and your Medicare number stay with Medicare.</Note> : null}
        {id === 'va' ? <Note>No diagnoses or medical notes are on this copy.</Note> : null}
        {id === 'state' ? <Note>This extract leaves out the number and can’t be used as a travel document.</Note> : null}
      </View>
    );
  }
  return (
    <View>
      <DocumentHead file={file} fresh={fresh} />
      {id === 'ssa' ? <Earnings fields={fields} /> : id === 'usps' ? <Address fields={fields} /> : (
        <View>
          <Heading>{id === 'education' ? 'Federal loan' : id === 'irs' ? 'Profile and transcript' : 'On this copy'}</Heading>
          <Sheet>
            {id === 'education' ? (
              <View style={{ paddingHorizontal: 16, paddingTop: 14 }}>
                <Txt style={type(13.5, 18, 600, C.ink2)}>Total balance</Txt>
                <Txt style={[type(30, 36, 700), { letterSpacing: -0.6 }]}>{fields.Balance}</Txt>
              </View>
            ) : null}
            <Facts fields={fields} omit={id === 'education' ? ['Name', 'Balance'] : [Object.keys(fields)[0]]} />
          </Sheet>
        </View>
      )}
    </View>
  );
}
