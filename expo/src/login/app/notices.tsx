import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { open, useAccount } from "../account";
import { Card, Frame, Note } from "../benefits/parts";
import { load } from "../push/fetch";
import { browse, comeBack, over, unlocked, useInbox } from "../push/inbox";
import { clear } from "../push/native";
import { Pair, Quiet, Row } from "../push/parts";
import { unlock, unlocks } from "../push/unlock";
import { pages } from "../session";
import { Button, Screen } from "../ui";
import { P, timed } from "../words";

const leave = () => (router.canGoBack() ? router.back() : router.replace("/"));

export default function Notices() {
  const { locked, list, problem, busy } = useInbox();
  const { page } = useAccount();
  const [refused, setRefused] = useState(false);
  const csrf = page?.csrf ?? null;
  const signedIn = !!page?.signedIn;

  const tryUnlock = useCallback(
    () =>
      unlock(P.lock.reason).then((opened) =>
        opened ? unlocked() : setRefused(true),
      ),
    [],
  );

  useEffect(() => {
    if (locked && unlocks) tryUnlock();
  }, [locked, tryUnlock]);

  const fetched = list !== null;
  useEffect(() => {
    if (locked || fetched || problem) return;
    if (!signedIn) {
      open("/account").then((arrived) => {
        if (arrived && !arrived.signedIn) over();
      });
      return;
    }
    load(csrf).then(clear);
  }, [locked, fetched, problem, signedIn, csrf]);

  useEffect(() => browse, []);

  if (!pages)
    return (
      <Screen
        title={P.list.title}
        action={<Button label={P.close} onPress={leave} />}
      />
    );

  if (locked) {
    return (
      <Screen
        harness={!unlocks}
        title={P.lock.title}
        line={P.lock.line}
        alert={refused ? P.lock.failed : null}
        action={
          <Pair>
            <Button label={P.lock.open} onPress={tryUnlock} />
            <Quiet label={P.close} onPress={leave} />
          </Pair>
        }
      />
    );
  }

  if (problem === "signed_out") {
    const signIn = () => {
      comeBack(true);
      open("/");
      router.replace("/page");
    };
    return (
      <Screen
        title={P.list.over}
        line={P.list.overLine}
        action={
          <Pair>
            <Button label={P.list.signIn} onPress={signIn} />
            <Quiet label={P.close} onPress={leave} />
          </Pair>
        }
      />
    );
  }

  if (problem === "network") {
    return (
      <Screen
        title={P.list.title}
        alert={P.failed}
        action={
          <Pair>
            <Button
              label={P.list.again}
              disabled={busy}
              onPress={() => browse()}
            />
            <Quiet label={P.close} onPress={leave} />
          </Pair>
        }
      />
    );
  }

  if (!list) return <Screen title={P.list.title} />;

  const methods = () => {
    open("/account/two_factor_authentication");
    router.replace("/page");
  };

  if (!list.length)
    return (
      <Screen
        title={P.list.none}
        line={P.list.noneLine}
        action={<Button label={P.done} onPress={leave} />}
      />
    );

  return (
    <Frame
      title={P.list.title}
      line={P.list.line}
      back={P.close}
      onBack={leave}
      action={<Button label={P.done} onPress={leave} />}
    >
      <Card label={P.list.title}>
        {list.map((item, index) => (
          <Row
            key={item.id}
            first={index === 0}
            title={item.text}
            sub={timed(item.at)}
          />
        ))}
      </Card>
      <Note center>{P.list.notYou}</Note>
      <Quiet label={P.list.methods} onPress={methods} />
    </Frame>
  );
}
