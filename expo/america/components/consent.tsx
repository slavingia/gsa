import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { feel, timeline } from '../../src/feel';
import { useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { PRINT } from '../../src/look';
import { usePersona, useSender } from '../../src/store';
import { type } from '../../src/theme';
import { AmericaMark, flagRoom } from '../../src/components/america/mark';
import { Connection } from '../../src/components/connect';
import { FaceCheck } from '../../src/components/face-check';
import { useFaceGate } from '../../src/components/face-gate';
import { useWalletId } from './wallet-id';
import { Tap } from '../../src/components/motion';
import { Icon, Txt } from '../../src/components/ui';
import { linkTarget, Page } from '../../src/components/portal/page';
import { useSenderWords } from '../../src/components/portal/sender';

const night = '#101319';
const navy = '#181B3F';

/**
 * The phone’s own wallet, asked for an ID. Utah put one in Jordan’s and the California DMV put a license in Maya’s. Rosa made hers from a passport: the wallet read
 * the chip and matched her face then, which is why nothing is photographed now. The sheet is acted, and it names no
 * wallet and draws no wallet’s mark. A phone’s wallet hands nothing over until the phone has checked who is holding
 * it, so the share waits for the phone’s own face check, which is acted here too.
 *
 * At its top are the two that are connecting, with dots between them: America, which is asking, and the ID.
 */
/** A way out of the sheet. It is a button, so it is found, and quiet beside the white one, so it is not chosen by accident. */
function Quiet({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scale={0.985} highlight="#FFFFFF22"
      style={{ flex: 1, height: 48, borderRadius: 24, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.26)' }}>
      <Txt numberOfLines={1} style={type(15.5, 21, 600, '#FFFFFF')}>{label}</Txt>
    </Tap>
  );
}

export function Consent({ onApproved }: { onApproved: () => void }) {
  const { name, born, license, passport } = usePersona();
  const id = useWalletId();
  const state = id.kind !== 'passport';
  const short = useShort();
  const checking = useFaceGate();
  const [shared, setShared] = useState(false);
  useEffect(() => {
    if (shared) return timeline([[300, () => feel('tick', 'light')], [800, onApproved]]);
  }, [shared, onApproved]);
  const { purpose } = useSenderWords();
  // Here the state is the one asking, so it does learn that the ID was used, for this claim.
  const claim = useSender() === 'utah';
  return (
    <>
      <Page title="Your phone’s wallet" background={night}>
        <View style={{ flex: 1, paddingHorizontal: 18, paddingTop: short ? 10 : 18, paddingBottom: 12, gap: short ? 9 : 16 }}>
          <Txt style={[type(13, 18, 600, '#9BA6B8'), { textAlign: 'center', letterSpacing: 0.4 }]}>Your phone’s wallet</Txt>
          {/* Who is asking, and what for: America, then the ID. The ID is drawn as a plain tile, never as a wallet’s mark. */}
          <View style={{ marginTop: short ? 2 : 8 }}>
            <Connection from="america" to={id.end} size={short ? 56 : 72} dark label={`America is asking your phone’s wallet for ${state ? id.yours : 'the ID made from your passport'}`} />
          </View>
          <View style={{ alignItems: 'center', gap: 4 }}>
            <Txt accessibilityRole="header" aria-level={1} accessibilityLiveRegion="polite" style={[type(short ? 21 : 23, short ? 27 : 29, 700, '#FFFFFF'), { textAlign: 'center' }]}>{shared ? 'Shared with America' : `Share your ${id.name} with America?`}</Txt>
            <Txt style={[type(14, 19, 500, '#B9C4D6'), { textAlign: 'center' }]}>{`${id.about}\n${purpose}`}</Txt>
          </View>
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 15, paddingHorizontal: 16, paddingTop: 3, paddingBottom: 3 }}>
            {[
              ['Name', name],
              ['Birth date', born],
              state ? [id.kind === 'license' ? 'License number and expiration' : 'ID number and expiration', `${license.number} · ${license.expires}`] : ['Passport number and expiration', `${passport.number} · ${passport.expires}`],
            ].map(([label, value], i) => (
              <View key={label} style={{ flexDirection: 'row', gap: 11, alignItems: 'center', borderTopColor: '#DDE4EA', borderTopWidth: i ? 1 : 0, minHeight: short ? 48 : 58, paddingVertical: 5 }}>
                <View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#117347' }}>
                  <Icon name="check" size={14} sw={3} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt style={type(15, 19, 600, navy)}>{label}</Txt>
                  <Txt style={type(14, 19, 400, '#415165')}>{value}</Txt>
                </View>
              </View>
            ))}
            {state ? (
              <Tap accessibilityRole="button" accessibilityLabel="See the data fields" disabled={shared} onPress={() => router.push('/fields')}
                style={{ ...linkTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, borderTopWidth: 1, borderColor: '#DDE4EA' }}>
                <Txt style={type(14, 20, 600, '#00589C')}>See the data fields</Txt>
                <Icon name="next" color="#00589C" size={16} />
              </Tap>
            ) : null}
          </View>
          <View style={{ gap: 4 }}>
            <Txt style={[type(14, 20, 400, '#FFFFFF'), { textAlign: 'center' }]}>{state ? 'Your photo, address and driving privileges stay here.' : 'Your photo stays here. No selfie is taken.'}</Txt>
            <Txt style={[type(14, 20, 400, '#B9C4D6'), { textAlign: 'center' }]}>{id.kind === 'license' ? `${license.state} isn’t told where or when you use this.` : state ? claim ? 'Your claim learns it’s you and nothing else here.' : 'Utah isn’t told where or when you use this.' : 'Your wallet matched your face to your passport when you made this ID.'}</Txt>
          </View>
          <View style={{ flex: 1, justifyContent: 'flex-end' }}>
            <Tap accessibilityRole="button" accessibilityLabel={shared ? 'Shared' : 'Share with America'} onPress={checking.ask} sound="send" disabled={shared || checking.asking}
              style={{ borderRadius: 27, paddingVertical: 13, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: shared ? 10 : flagRoom(19), backgroundColor: '#FFFFFF' }}>
              {shared ? <Icon name="check" size={20} color="#176A38" sw={3} /> : null}
              <Txt style={type(17, 22, 700, '#002664')}>{shared ? 'Shared' : 'Share with'}</Txt>
              {shared ? null : <AmericaMark size={19} ink={PRINT.ink} after />}
            </Tap>
            {checking.note && !shared ? <Txt accessibilityLiveRegion="polite" style={[type(14, 20, 500, '#FFFFFF'), { textAlign: 'center', marginTop: 10 }]}>{checking.note}</Txt> : null}
            {shared ? <View style={{ height: 58 }} /> : (
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                <Quiet label="Don’t share" onPress={closeFlow} />
                <Quiet label="Verify another way" onPress={() => router.replace('/ways')} />
              </View>
            )}
          </View>
        </View>
      </Page>
      {checking.asking ? (
        <FaceCheck
          caption="Share with America"
          reason={`Share your ${id.name} with America`}
          onPassed={() => {
            checking.passed();
            setShared(true);
          }}
          onCancel={checking.cancel}
        />
      ) : null}
    </>
  );
}
