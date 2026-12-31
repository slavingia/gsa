import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { feel } from '../../feel';
import { answer, turn, useFinder } from '../benefits/answers';
import { dayOf, eventIn, shown } from '../benefits/finder';
import { back } from '../benefits/go';
import { Ask, Frame } from '../benefits/parts';
import { Button } from '../ui';
import { B, FOUND_IN, W } from '../words';

export default function Questions() {
  const { event, section, answers, passport, acted, resets } = useFinder();
  const [strict, setStrict] = useState(false);
  const [wrong, setWrong] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!event) router.replace('/benefits');
  }, [event]);
  if (!event) return null;
  const form = eventIn(FOUND_IN, event);
  const part = form.sections[Math.min(section, form.sections.length - 1)];
  const last = section >= form.sections.length - 1;
  const today = dayOf(new Date());
  const move = (to: number) => {
    setStrict(false);
    setWrong({});
    turn(to);
  };
  const next = () => {
    if (part.questions.some((question) => wrong[question.key])) {
      setStrict(true);
      feel('nope', 'warning');
      return;
    }
    if (last) router.push('/benefit-results');
    else move(section + 1);
  };
  return (
    <Frame
      title={part.heading}
      line={B.skip}
      turn={section}
      step={{ at: section + 1, of: form.sections.length }}
      onBack={() => (section > 0 ? move(section - 1) : back())}
      action={<Button label={last ? B.results : B.next} onPress={next} />}>
      {part.questions
        .filter((question) => shown(question, answers))
        .map((question) => (
          <Ask
            key={`${question.key}:${section}:${resets}`}
            question={question}
            value={answers[question.key]}
            passport={passport.includes(question.key) ? (acted ? `${B.passport} · ${W.done.harness}` : B.passport) : null}
            today={today}
            strict={strict}
            onChange={(value) => answer(question.key, value)}
            onWrong={(bad) => setWrong((held) => (!!held[question.key] === bad ? held : { ...held, [question.key]: bad }))}
          />
        ))}
    </Frame>
  );
}
