import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Segmented } from '../components/controls';
import { Button } from '../components/glass';
import { Txt } from '../components/ui';
import { feel } from '../feel';
import { useShort } from '../frame';
import { exportRecord } from '../store';
import { C, onDenim, type } from '../theme';
import { attachment, type ExportAction, type Format } from './export';
import type { AgencyFile, RecordId } from './files';
import { prepare } from './share';

type Props = { id: RecordId; copy: AgencyFile };

export function ExportCopy({ id, copy }: Props) {
  const short = useShort();
  const [index, setIndex] = useState(0);
  const format: Format = index && copy.csv ? 'CSV' : 'PDF';
  const [action, setAction] = useState<ExportAction>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    attachment(id, copy, format).then(prepare).then((ready) => {
      if (current) setAction(ready);
    }).catch(() => {
      if (current) setMessage(`Couldn’t prepare the ${format}.`);
    });
    return () => { current = false; };
  }, [id, copy, format, attempt]);

  const run = async () => {
    setMessage('');
    if (!action) {
      setAttempt(attempt + 1);
      return;
    }
    setBusy(true);
    try {
      await action.run();
      exportRecord(id, copy, format);
      feel('success', 'success');
      setMessage(action.label === 'Download' ? `${format} download started.` : `${format} exported to the share sheet.`);
    } catch (error) {
      if (error && typeof error === 'object' && 'name' in error && error.name === 'AbortError') return;
      if (action.fallback) setAction(action.fallback);
      setMessage(action.fallback ? 'Sharing failed. You can download the file.' : 'Couldn’t export the file. Try again.');
      feel('nope', 'warning');
    } finally {
      setBusy(false);
    }
  };
  const label = action?.label ?? (message ? 'Try again' : 'Preparing file');
  const share = label === 'Share';
  const contents = format === 'PDF' ? 'Full PDF' : `${copy.csv} CSV`;
  const inline = short && !!copy.csv;
  const select = (i: number) => {
    if (busy) return;
    setMessage('');
    setAction(undefined);
    setIndex(i);
  };
  const hint = share ? 'Save the file or choose an app.' : 'Save a copy on this device.';
  return (
    <View style={{ gap: 8 }}>
      <Txt accessibilityLiveRegion="polite" style={[type(13, 18, 500, C.soft), onDenim, { textAlign: 'center' }]}>
        {message || (copy.csv && !short ? hint : `${contents} · ${hint}`)}
      </Txt>
      <View style={{ flexDirection: inline ? 'row' : 'column', gap: 10, alignItems: inline ? 'center' : 'stretch' }}>
        {copy.csv ? (
          <View style={inline ? { flex: 0.9 } : undefined}>
            <Segmented inset label="File format" options={inline ? ['PDF', 'CSV'] : ['Full PDF', `${copy.csv} CSV`]} index={index} onChange={select} />
          </View>
        ) : null}
        <View style={inline ? { flex: 1.1 } : undefined}>
          <Button primary label={label} busy={busy || (!action && !message)}
            icon={share ? 'export' : 'download'} onPress={run} />
        </View>
      </View>
    </View>
  );
}
