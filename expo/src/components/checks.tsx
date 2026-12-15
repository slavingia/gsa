// A list of sources that answer one after another: a spinner while one is asked, then what it said.
import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { feel, timeline } from '../feel';
import { C } from '../theme';
import { StepMark } from './controls';
import { PopIn } from './motion';
import { IconTile, Row, Sheet, Status, type IconName } from './ui';

export type Source = {
  title: string;
  sub: string;
  icon?: IconName;
  left?: ReactNode;
  /** What it answered. Green for a match, blue for something new, grey for anything else. */
  result: string;
  tone?: 'good' | 'new' | 'plain';
};

const STEP = 440;
const TONE = { good: C.green, new: C.blue, plain: C.ink2 };

type AnswerEvents = {
  onLast?: () => void;
  onDone?: () => void;
};

export function useAnswers(count: number, { onLast, onDone }: AnswerEvents) {
  const [step, setStep] = useState(0);
  const finish = useEffectEvent(() => onDone?.());
  const last = useEffectEvent(() => onLast?.());
  useEffect(() => {
    if (!count) return;
    return timeline([
      ...Array.from({ length: count }, (_, i): [number, () => void] => [
        560 + i * STEP,
        () => {
          setStep(i + 1);
          if (i + 1 === count) last();
          else feel('tick', 'light');
        },
      ]),
      [560 + (count - 1) * STEP + 280, () => finish()],
    ]);
  }, [count]);
  return step;
}

export function Answers({ sources, step }: { sources: Source[]; step: number }) {
  return (
    <View accessibilityLiveRegion="polite">
      <Sheet>
        {sources.map((s, i) => (
          <Row
            key={s.title}
            first={i === 0}
            minHeight={60}
            left={s.left ?? <IconTile name={s.icon ?? 'building'} />}
            title={s.title}
            sub={s.sub}
            right={
              step > i ? (
                <PopIn>
                  <Status color={TONE[s.tone ?? 'good']}>{s.result}</Status>
                </PopIn>
              ) : (
                <StepMark state={step === i ? 'busy' : 'idle'} />
              )
            }
          />
        ))}
      </Sheet>
    </View>
  );
}
