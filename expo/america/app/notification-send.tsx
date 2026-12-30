import * as DocumentPicker from 'expo-document-picker';
import * as LocalAuthentication from 'expo-local-authentication';
import { File } from 'expo-file-system';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { FaceCheck } from '../../src/components/face-check';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Heading, Icon, IconTile, Note, Row, Sheet, Status, Txt } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { submit } from '../../src/notify/device';
import { agency } from '../../src/notify/directory';
import { useNotices } from '../../src/notify/inbox';
import { fromRecord, MAX_BYTES, offered, type Doc } from '../../src/notify/submit';
import { useWallet } from '../../src/store';
import { C, type } from '../../src/theme';
import { UNLOCK } from '../../src/unlock';

const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/**
 * What an agency asked for in a notice: each document, from a record the wallet holds or a file the person picks, and
 * one signature over a statement and every document. It all goes back sealed to the agency in one answer.
 */
export default function NotificationSend() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const notice = useNotices().find((n) => n.id === id);
  const { files } = useWallet();
  const [docs, setDocs] = useState<Record<string, Doc>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [signing, setSigning] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [nudge, setNudge] = useState(0);
  const ask = notice?.body?.ask;
  if (!notice || !ask) return <Redirect href="/inbox" />;
  const name = agency(notice.agency)?.name ?? 'The agency';
  const chosen = ask.documents.map((d) => docs[d.id]).filter((d): d is Doc => !!d);
  const total = chosen.reduce((n, d) => n + d.bytes.length, 0);
  const missing = ask.documents.length - chosen.length;

  const takeRecord = async (wantId: string, recordId: Parameters<typeof fromRecord>[1]) => {
    const want = ask.documents.find((d) => d.id === wantId)!;
    setBusy(wantId);
    const doc = await fromRecord(want, recordId, files[recordId]!);
    setDocs((all) => ({ ...all, [wantId]: doc }));
    setBusy(null);
    feel('tap', 'light');
  };
  const pick = async (wantId: string) => {
    const picked = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true, base64: Platform.OS === 'web' });
    const asset = picked.canceled ? null : picked.assets[0];
    if (!asset) return;
    setBusy(wantId);
    const bytes = Platform.OS === 'web' ? new Uint8Array(await (await fetch(asset.uri)).arrayBuffer()) : new Uint8Array(await new File(asset.uri).arrayBuffer());
    setDocs((all) => ({ ...all, [wantId]: { want: wantId, name: asset.name, type: asset.mimeType ?? 'application/octet-stream', bytes, from: 'A file you chose' } }));
    setBusy(null);
  };
  // On a phone the phone itself checks Face ID before its key signs. In a browser the check is acted.
  const start = async () => {
    if (Platform.OS === 'web') return setSigning(true);
    const face = await LocalAuthentication.authenticateAsync({ promptMessage: `Sign and send to ${name}`, disableDeviceFallback: true, fallbackLabel: '', cancelLabel: 'Cancel', biometricsSecurityLevel: 'strong' });
    if (face.success) await sign();
  };
  const sign = async () => {
    setSigning(false);
    setBusy('send');
    setFailed(false);
    try {
      const { signedAt } = await submit(notice, chosen);
      feel('success', 'success');
      setSent(signedAt);
    } catch {
      setFailed(true);
    }
    setBusy(null);
  };

  if (sent) {
    return (
      <Screen title="Sent" nav="close" lead={`Only ${name} can open what you sent.`} actions={<Button primary label="Done" onPress={() => router.back()} sound="back" />}>
        <Sheet mt={12} style={{ padding: 18, gap: 12 }}>
          <Txt accessibilityRole="header" aria-level={2} style={type(20, 25, 700)}>{`${name} has your documents`}</Txt>
          {chosen.map((d) => (
            <View key={d.want} style={{ flexDirection: 'row', gap: 9 }}>
              <Icon name="check" size={16} sw={2.4} color={C.green} />
              <Txt style={[type(14.5, 20, 400, C.body), { flex: 1 }]}>{`${ask.documents.find((w) => w.id === d.want)?.label}: ${d.from}`}</Txt>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 9 }}>
            <Icon name="check" size={16} sw={2.4} color={C.green} />
            <Txt style={[type(14.5, 20, 400, C.body), { flex: 1 }]}>{`Signed with ${UNLOCK} at ${new Date(sent).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}</Txt>
          </View>
        </Sheet>
        <Heading>What happens next</Heading>
        <Sheet>
          <Row first minHeight={62} left={<IconTile name="inbox" />} title={`${name} answers in your Inbox`} sub="A letter comes too if you don’t open it." />
        </Sheet>
        <Note>{`Sealed to ${name}’s key and signed by this phone. America carried it and could not read it.`}</Note>
      </Screen>
    );
  }

  return (
    <Screen
      title={`Send to ${name}`}
      nav="close"
      nudge={nudge}
      lead={missing ? `${missing === 1 ? 'One document is' : `${missing} documents are`} left.` : 'Nothing is sent until you sign.'}
      overlay={signing ? <FaceCheck caption={`Sign with ${UNLOCK}`} onPassed={sign} /> : null}
      actions={
        <Button
          primary
          label={`Sign and send with ${UNLOCK}`}
          busy={busy === 'send'}
          disabled={missing > 0 || total > MAX_BYTES}
          onDisabledPress={() => setNudge((n) => n + 1)}
          onPress={start}
          sound="send"
        />
      }>
      {ask.documents.map((want) => {
        const doc = docs[want.id];
        const records = offered(want, files);
        return (
          <View key={want.id}>
            <Heading>{want.label}</Heading>
            <Sheet>
              {records.map(({ id: rid, file }, i) => {
                const on = doc?.from === `${file.agency}, ${file.title}`;
                return (
                  <Row
                    key={rid}
                    first={i === 0}
                    minHeight={58}
                    left={<IconTile name="doc" size={36} />}
                    title={file.title}
                    sub={`From ${file.agency} · in your wallet`}
                    checked={on}
                    right={busy === want.id && !doc ? <Status color={C.ink2}>Preparing</Status> : on ? <Icon name="check" size={20} sw={2.6} color={C.green} /> : undefined}
                    onPress={() => takeRecord(want.id, rid)}
                  />
                );
              })}
              <Row
                first={!records.length}
                minHeight={58}
                left={<IconTile name="plus" size={36} />}
                title={doc?.from === 'A file you chose' ? doc.name : 'Choose a file'}
                sub={doc?.from === 'A file you chose' ? size(doc.bytes.length) : 'A PDF or a photo from Files'}
                right={doc?.from === 'A file you chose' ? <Icon name="check" size={20} sw={2.6} color={C.green} /> : undefined}
                onPress={() => pick(want.id)}
              />
            </Sheet>
            {want.hint ? <Note>{want.hint}</Note> : null}
          </View>
        );
      })}
      <Heading>What you sign</Heading>
      <Sheet style={{ padding: 16, gap: 10 }}>
        <Txt style={type(15.5, 22, 400, C.body)}>{ask.statement}</Txt>
        <View style={{ flexDirection: 'row', gap: 9, paddingTop: 10, borderTopWidth: 1, borderColor: C.hair }}>
          <Icon name="lock" size={16} sw={2.2} color={C.ink2} />
          <Txt style={[type(13.5, 19, 400, C.ink2), { flex: 1 }]}>{`${UNLOCK} unlocks this phone’s key, which signs these words and each document together. Change a document and the signature no longer matches.`}</Txt>
        </View>
      </Sheet>
      {failed ? <Note>{`It didn’t send. You can still mail them with ${name}’s letter.`}</Note> : <Note>{`You can also mail them with ${name}’s letter.`}</Note>}
    </Screen>
  );
}
