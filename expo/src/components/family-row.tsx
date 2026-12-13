import { router } from 'expo-router';
import { View } from 'react-native';

import type { Child } from '../data';
import { useAnswer } from '../store';
import { C } from '../theme';
import { Flash, PopIn } from './motion';
import { chevron, MiniCard, Row, Status } from './ui';

type Props = { child: Child; index: number; account?: boolean; fresh?: boolean };

export function FamilyRow({ child, index, account, fresh }: Props) {
  const answer = useAnswer('claim');
  const claim = account && child.trump === 'claim' && answer !== 'Shared';
  const title = account ? 'Trump Account' : 'Social Security card';
  const status = !account ? 'Added' : claim ? 'Claim' : 'Active';
  const open = () => {
    if (claim) router.push('/claim');
    else router.push({ pathname: '/family-record', params: { child: index, record: account ? 'account' : 'card' } });
  };
  const sub = !account ? 'From SSA' : !claim ? 'Treasury · you manage it' : answer === 'Declined' ? 'You can still claim this account.' : 'Treasury · $1,000 seed';
  const badge = <Status color={claim ? C.blue : C.green}>{status}</Status>;
  return (
    <View>
      <Flash on={!!fresh} color="rgba(26,127,71,0.16)" />
      <Row
        first={!account}
        left={account ? <MiniCard icon="bank" bg={C.gold} /> : <MiniCard icon="doc" bg={C.ssa} fg="#1B3A6B" />}
        title={title}
        label={`${child.name}, ${title}. ${sub}. ${status}`}
        sub={sub}
        onPress={open}
        sound={claim ? 'tap' : 'cardOut'}
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {fresh ? <PopIn delay={380}>{badge}</PopIn> : badge}
            {chevron}
          </View>
        }
      />
    </View>
  );
}
