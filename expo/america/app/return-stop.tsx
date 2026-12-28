import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Heading, IconTile, Intro, Row, Sheet } from '../../src/components/ui';
import { stopReturn, useReturn } from '../../src/store';

/** The one step between “No, this wasn’t me” and a stopped return, because a no can’t be taken back. */
export default function ReturnStop() {
  const found = useReturn();
  const [settled] = useState(!found || found.answer === 'no');
  if (!found || settled) return <Redirect href="/benefits" />;
  // Reached by its address, this screen would name the return before the face check.
  if (!found.unlocked && found.answer === null) return <Redirect href="/return-filed" />;
  const { filed, differs, ended } = found;
  const had = ended || !differs.through;
  const doubts = !!filed.jointly || had;
  const stop = () => {
    stopReturn();
    if (router.canGoBack()) router.back();
    else router.replace('/return-filed');
  };
  return (
    <Screen title="Stop this return?" nav="back" lead="Nothing is stopped until you tap below." actions={<Button primary label="Stop this return" onPress={stop} sound="send" />}>
      <Intro>Stop it if nobody you know sent this. A stopped return stays stopped.</Intro>
      {doubts ? (
        <>
          <Heading>Before you stop it</Heading>
          <Sheet>
            {filed.jointly ? <Row first left={<IconTile name="spouse" />} title={`${filed.jointly} said yes to this return`} sub="A joint return needs both of you. One no stops it." /> : null}
            {had ? <Row first={!filed.jointly} left={<IconTile name="calc" />} title={`${filed.through} ${ended ? 'had' : 'has'} your records`} sub="You approved that. It may have filed for you." /> : null}
          </Sheet>
        </>
      ) : null}
      <Heading>What stopping does</Heading>
      <Sheet>
        <Row first left={<IconTile name="lock" />} title="The IRS won’t process this return" sub="No refund goes out from it." />
        <Row left={<IconTile name="doc" />} title="An identity theft case opens" sub="Your answer starts it. There’s no form to fill in." />
        <Row left={<IconTile name="calc" />} title="Your own return is still welcome" sub="File when you’re ready. You’ll be asked again." />
      </Sheet>
    </Screen>
  );
}
