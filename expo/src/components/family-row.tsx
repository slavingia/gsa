import { router } from 'expo-router';
import { View } from 'react-native';

import type { Child } from '../data';
import { useAnswer } from '../store';
import { C } from '../theme';
import { CardTile } from './cards';
import { Flash, PopIn } from './motion';
import { chevron, Row, Status } from './ui';

type Props = { child: Child; index: number; account?: boolean; fresh?: boolean; listed?: 'first' | 'next' };

/**
 * One of a child's cards, as a row. On the Family card it sits under the child's name and is titled with the kind of
 * card. `listed` is for a list that holds only accounts, where each row is titled with the child instead.
 */
export function FamilyRow({ child, index, account, fresh, listed }: Props) {
  const answer = useAnswer('claim');
  const claim = account && child.trump === 'claim' && answer !== 'Shared';
  const kind = account ? 'Trump Account' : 'Social Security card';
  const title = listed ? child.name : kind;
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
        first={listed ? listed === 'first' : !account}
        left={<CardTile id={account ? 'account' : 'ssn'} />}
        title={title}
        label={`${child.name}, ${kind}. ${sub}. ${status}`}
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
