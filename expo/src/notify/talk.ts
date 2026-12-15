import { addReply, addTurn, alertsNow, changeReply, receiveNotice, walletNow } from '../store';
import { answerTo } from './assistant';
import { connected, sendReply } from './device';
import type { AgencyId } from './directory';
import { ANSWERED } from './model';

let made = 0;

export function ask(question: string) {
  const text = question.trim().slice(0, 300);
  if (!text) return;
  addTurn({ id: `turn-${++made}`, at: Date.now(), from: 'person', text });
  setTimeout(() => addTurn({ id: `turn-${++made}`, at: Date.now(), from: 'assistant', answer: answerTo(text) }), 700);
}

export async function say(agency: AgencyId, thread: string, words: string) {
  const text = words.trim().slice(0, 1000);
  if (!text) return;
  const id = `reply-${++made}`;
  const live = connected();
  addReply({ id, thread, agency, text, at: Date.now(), state: 'sending' });
  try {
    const remote = await sendReply({ agency, thread, text, n: walletNow().replies.filter((r) => r.thread === thread).length });
    changeReply(id, { state: 'sent', remote: remote ?? undefined });
  } catch {
    changeReply(id, { state: 'failed' });
    return;
  }
  if (live || thread !== ANSWERED.thread) return;
  setTimeout(() => changeReply(id, { state: 'received' }), 1200);
  setTimeout(() => {
    if (alertsNow().agencies[agency] !== false) receiveNotice({ ...ANSWERED, at: Date.now() });
  }, 2600);
}
