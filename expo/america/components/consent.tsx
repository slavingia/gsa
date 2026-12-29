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
import { FaceCheck } from '../../src/components/face-check';
import { Portrait, StateTile } from '../../src/components/marks';
import { Tap } from '../../src/components/motion';
import { Icon, Txt } from '../../src/components/ui';
import { linkTarget, Page } from '../../src/components/portal/page';
import { useSenderWords } from '../../src/components/portal/sender';

const night = '#101319';
const navy = '#181B3F';

/**
 * The phone’s own wallet, asked for an ID. Utah put one in Jordan’s. Rosa made hers from a passport: the wallet read
 * the chip and matched her face then, which is why nothing is photographed now. The sheet is acted, and it names no
 * wallet and draws no wallet’s mark. A phone’s wallet hands nothing over until the phone has checked who is holding
 * it, so the share waits for that look: it is the “one look” the welcome promises, and it is acted here too.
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
  const { name, born, license, passport, walletId } = usePersona();
  const utah = walletId === 'state';
  const short = useShort();
  const [checking, setChecking] = useState(false);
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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13, borderRadius: 16, padding: short ? 12 : 15, backgroundColor: '#DCEAF2' }}>
            <Portrait size={short ? 50 : 62} />
            <View style={{ flex: 1, gap: 1 }}>
              <Txt style={type(13, 16, 700, navy)}>{utah ? 'Utah' : 'Digital ID'}</Txt>
              <Txt style={type(17, 22, 700, navy)}>{name}</Txt>
              <Txt style={type(13.5, 18, 500, '#34466B')}>{utah ? 'State-endorsed digital identity' : 'Made from your U.S. passport'}</Txt>
            </View>
            {utah ? <StateTile size={short ? 38 : 46} /> : (
              <View aria-hidden style={{ width: short ? 38 : 46, height: short ? 38 : 46, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: navy }}>
                <Icon name="doc" size={short ? 21 : 25} color="#FFFFFF" />
              </View>
            )}
          </View>
          <View style={{ alignItems: 'center', gap: 3 }}>
            <Txt accessibilityRole="header" aria-level={1} accessibilityLiveRegion="polite" style={type(21, 27, 700, '#FFFFFF')}>{shared ? 'Shared with America' : 'Request from America'}</Txt>
            <Txt style={type(14, 19, 500, '#B9C4D6')}>{purpose}</Txt>
          </View>
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 15, paddingHorizontal: 16, paddingTop: 3, paddingBottom: 3 }}>
            {[
              ['Name', name],
              ['Birth date', born],
              utah ? ['ID number and expiration', `${license.number} · ${license.expires}`] : ['Passport number and expiration', `${passport.number} · ${passport.expires}`],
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
            {utah ? (
              <Tap accessibilityRole="button" accessibilityLabel="See the data fields" disabled={shared} onPress={() => router.push('/fields')}
                style={{ ...linkTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, borderTopWidth: 1, borderColor: '#DDE4EA' }}>
                <Txt style={type(14, 20, 600, '#00589C')}>See the data fields</Txt>
                <Icon name="next" color="#00589C" size={16} />
              </Tap>
            ) : null}
          </View>
          <View style={{ gap: 4 }}>
            <Txt style={[type(14, 20, 400, '#FFFFFF'), { textAlign: 'center' }]}>{utah ? 'Your photo, address and driving privileges stay here.' : 'Your photo stays here. No selfie is taken.'}</Txt>
            <Txt style={[type(14, 20, 400, '#B9C4D6'), { textAlign: 'center' }]}>{utah ? claim ? 'Your claim learns it’s you and nothing else here.' : 'Utah isn’t told where or when you use this.' : 'Your wallet matched your face to your passport when you made this ID.'}</Txt>
          </View>
          <View style={{ flex: 1, justifyContent: 'flex-end' }}>
            <Tap accessibilityRole="button" accessibilityLabel={shared ? 'Shared' : 'Share with America'} onPress={() => setChecking(true)} sound="send" disabled={shared || checking}
              style={{ borderRadius: 27, paddingVertical: 13, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: shared ? 10 : flagRoom(19), backgroundColor: '#FFFFFF' }}>
              {shared ? <Icon name="check" size={20} color="#176A38" sw={3} /> : null}
              <Txt style={type(17, 22, 700, '#002664')}>{shared ? 'Shared' : 'Share with'}</Txt>
              {shared ? null : <AmericaMark size={19} ink={PRINT.ink} after />}
            </Tap>
            {shared ? <View style={{ height: 58 }} /> : (
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                <Quiet label="Don’t share" onPress={closeFlow} />
                <Quiet label="Verify another way" onPress={() => router.replace('/ways')} />
              </View>
            )}
          </View>
        </View>
      </Page>
      {checking ? (
        <FaceCheck
          caption="Share with America"
          onPassed={() => {
            setChecking(false);
            setShared(true);
          }}
        />
      ) : null}
    </>
  );
}
