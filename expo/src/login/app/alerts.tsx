import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";

import { account, useAccount } from "../account";
import { Card, Frame, Note } from "../benefits/parts";
import { KINDS, type Choice } from "../push/contract";
import { push } from "../push/index";
import { acted, answer, ask, openSettings, permission } from "../push/native";
import { Flip, Pair, Quiet } from "../push/parts";
import { Button, Screen } from "../ui";
import { P } from "../words";

type Stage = "checking" | "unasked" | "phone" | "denied" | "on";

const back = () =>
  router.canGoBack() ? router.back() : router.replace("/page");

export default function Alerts() {
  const { page } = useAccount();
  const [stage, setStage] = useState<Stage>("checking");
  const [choice, setChoice] = useState<Choice | null>(null);
  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const signedIn = !!page?.signedIn && !!push;
  const csrf = page?.csrf ?? null;

  useEffect(() => {
    const made = push;
    if (!account().page?.signedIn || !made) {
      router.replace("/");
      return;
    }
    permission().then((allowed) => {
      if (allowed === "granted" && made.wanted()) {
        setChoice(made.choice());
        setStage("on");
      } else setStage(allowed === "denied" ? "denied" : "unasked");
    });
  }, []);

  const turnOn = useCallback(async () => {
    if (!push) return;
    setBusy(true);
    setAlert(null);
    const turned = await push.turnOn(csrf);
    setBusy(false);
    if (turned === "on") {
      setChoice(push.choice());
      setStage("on");
    } else if (turned === "failed") setAlert(P.failed);
    else setStage(turned);
  }, [csrf]);

  useEffect(() => {
    const watching = AppState.addEventListener("change", async (state) => {
      if (state !== "active" || stage !== "denied") return;
      if ((await permission()) === "granted") turnOn();
    });
    return () => watching.remove();
  }, [stage, turnOn]);

  if (!signedIn || stage === "checking") return <Screen title={P.on.title} />;

  const start = async () => {
    const allowed = await permission();
    if (allowed === "unasked" && acted) return setStage("phone");
    if (allowed === "unasked" && (await ask()) === "denied")
      return setStage("denied");
    return turnOn();
  };

  const decide = (value: "granted" | "denied") => {
    answer(value);
    if (value === "granted") turnOn();
    else setStage("denied");
  };

  const pick = async (next: Choice) => {
    if (!push || !choice || busy) return;
    const before = choice;
    setChoice(next);
    setBusy(true);
    setAlert(null);
    const saved = await push.choose(next, csrf);
    setBusy(false);
    if (!saved) {
      setChoice(before);
      setAlert(P.failed);
    }
  };

  const turnOff = async () => {
    if (!push) return;
    setBusy(true);
    await push.turnOff(csrf);
    setBusy(false);
    back();
  };

  if (stage === "phone") {
    return (
      <Screen
        harness
        title={P.phone.title}
        line={P.phone.line}
        action={
          <Pair>
            <Button label={P.phone.yes} onPress={() => decide("granted")} />
            <Quiet label={P.phone.no} onPress={() => decide("denied")} />
          </Pair>
        }
      />
    );
  }

  if (stage === "denied") {
    const open = async () => {
      await openSettings();
      if (acted) turnOn();
    };
    return (
      <Screen
        harness={acted}
        title={P.blocked.title}
        line={P.blocked.line}
        alert={alert}
        action={
          <Pair>
            <Button label={P.blocked.open} disabled={busy} onPress={open} />
            <Quiet label={P.back} onPress={back} />
          </Pair>
        }
      />
    );
  }

  if (stage === "unasked" || !choice) {
    return (
      <Screen
        title={P.ask.title}
        line={P.ask.line}
        alert={alert}
        action={
          <Pair>
            <Button label={P.ask.yes} disabled={busy} onPress={start} />
            <Quiet label={P.ask.no} onPress={back} />
          </Pair>
        }
      >
        <Note center>{P.ask.what}</Note>
      </Screen>
    );
  }

  return (
    <Frame
      title={P.on.title}
      line={alert ?? P.on.line}
      back={P.back}
      onBack={back}
      action={<Button label={P.done} onPress={back} />}
    >
      <Card label={P.on.kinds}>
        {KINDS.map((kind, index) => (
          <Flip
            key={kind}
            first={index === 0}
            title={P.kinds[kind][0]}
            sub={P.kinds[kind][1]}
            value={choice.kinds.includes(kind)}
            onChange={(value) =>
              pick({
                ...choice,
                kinds: KINDS.filter((each) =>
                  each === kind ? value : choice.kinds.includes(each),
                ),
              })
            }
          />
        ))}
      </Card>
      <Card>
        <Flip
          first
          title={P.previews[0]}
          sub={P.previews[1]}
          value={choice.previews}
          onChange={(previews) => pick({ ...choice, previews })}
        />
      </Card>
      <Quiet label={P.on.off} disabled={busy} onPress={turnOff} />
    </Frame>
  );
}
