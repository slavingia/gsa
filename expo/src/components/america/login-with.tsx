import { NAVY, system } from '../../look';
import { Waiting } from '../controls';
import { Tap } from '../motion';
import { Txt } from '../ui';
import { AmericaMark, flagRoom } from './mark';

/**
 * The button another government app shows to send a person to America. It is America's own and looks the same on
 * every agency's page, the way a phone maker's sign-in button does: the words, then America's mark, the flag before
 * the name. The words are in the phone's font and the name is in the serif, whatever typeface the page around it uses.
 *
 * It takes other words before the mark for the other things an app sends a person to America to do: Add to, Claim
 * with, Verify with, Pay with (Sahil, 2026-12-29: it “should always use 🇺🇸 and serif America and just “Add to
 * America””). While `busy` it keeps its words and its place, shows that work is under way, and is not pressed again.
 */
export function LoginWithAmerica({ onPress, verb = 'Login with', busy }: { onPress: () => void; verb?: string; busy?: boolean }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={`${verb} America`} accessibilityState={busy ? { busy: true } : undefined} onPress={onPress} scale={busy ? 1 : 0.985} highlight="#FFFFFF22"
      style={{ minHeight: 56, borderRadius: 28, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: flagRoom(20), overflow: 'hidden', backgroundColor: NAVY, boxShadow: '0px 1px 2px rgba(0,38,100,0.20), 0px 8px 20px rgba(0,38,100,0.18)' }}>
      {busy ? <Waiting color="#FFFFFF" /> : null}
      <Txt aria-hidden style={system(18, 24, 500, '#FFFFFF')}>{verb}</Txt>
      <AmericaMark size={20} light after />
    </Tap>
  );
}
