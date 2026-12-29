import { router } from 'expo-router';

import { Screen } from '../../src/components/screen';
import { chevron, IconTile, Intro, Row, Sheet } from '../../src/components/ui';
import { useDelegates, useFamily, useFeature } from '../../src/store';

/**
 * Where "Add a credential or relationship" leads. Nothing here asks for a document to be uploaded: a card
 * comes from the agency that holds the record, and a relationship is checked against records too.
 */
export default function Add() {
  const { person, childAdded } = useFamily();
  const allDelegated = useDelegates().length === person.delegation.people.length;
  const federal = useFeature('federalCards');
  // Each choice takes this screen's place, so finishing or closing a flow lands back on the wallet.
  return (
    <Screen title="Add to your wallet" nav="close" lead="Agencies supply the cards. Nothing to upload.">
      <Intro>A card an agency holds for you, or a person you are tied to.</Intro>
      <Sheet mt={16}>
        <Row first minHeight={72} left={<IconTile name="building" />} title="A card from an agency" sub="Ask agencies what they hold." right={chevron} onPress={() => router.replace('/sweep')} />
        {federal ? <Row minHeight={72} left={<IconTile name="id" />} title="A federal ID card" sub="A PIV card or a CAC, read by this phone." right={chevron} onPress={() => router.replace('/federal-read')} /> : null}
        <Row minHeight={72} left={<IconTile name="doc" />} title="Proof of income" sub="Ask for a scholarship without pay stubs." right={chevron} onPress={() => router.replace('/income-request')} />
        {childAdded ? (
          <Row minHeight={72} left={<IconTile name="heart" />} title="A child" sub={`${person.nextChild.first} is on your Family card.`} right={chevron} onPress={() => router.replace('/family')} />
        ) : (
          <Row minHeight={72} left={<IconTile name="heart" />} title="A child" sub="Records confirm you are the parent." right={chevron} onPress={() => router.replace('/child')} />
        )}
        <Row minHeight={72} left={<IconTile name="person" />} title="Someone to act for you" sub={allDelegated ? 'Manage who can act for you.' : 'A spouse, a child or a caregiver.'} right={chevron} onPress={() => router.replace(allDelegated ? '/delegates' : '/delegate-new')} />
        <Row minHeight={72} left={<IconTile name="spouse" />} title="Someone you act for" sub="They name you. It shows up here." right={chevron} onPress={() => router.replace('/delegates')} />
      </Sheet>
    </Screen>
  );
}
