import Constants from 'expo-constants';

import { masterListAnchors } from '../chip/trust';
import { attested } from './attested';
import { attestor } from './device';
import { handoff, type Asked, type Handoff, type Outcome } from './handoff';
import { fetchTransport } from './http';
import { EMPTY, load, save, type Alerts, type Kept } from './kept';
import { connect, type Pages } from './pages';
import { TRIAL, TRIAL_ORIGIN, trialTransport } from './trial';
import type { Transport } from './wire';
import { asked } from './words';

const SERVER = TRIAL ? TRIAL_ORIGIN : (process.env.EXPO_PUBLIC_LOGIN_SERVER ?? '');

export const APP_VERSION = Constants.expoConfig?.version ?? '0';

let kept: Kept = EMPTY;
const loaded = load().then((found) => {
  kept = found;
});

const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;

let reach: Pages | null = null;
let carry: Transport | null = null;

function build(): Handoff | null {
  if (!SERVER) return null;
  try {
    const options = { version: APP_VERSION, language: asked(), used: new Set<string>() };
    if (TRIAL) return handoff(SERVER, trialTransport(masterListAnchors), options);
    const { origin, protocol } = new URL(SERVER);
    if (protocol !== 'https:' && !(process.env.EXPO_PUBLIC_LOGIN_ALLOW_LOCAL === '1' && LOCAL.test(origin))) return null;
    const held = {
      get: () => kept.attestation,
      set: (attestation: string | null) => {
        kept = { ...kept, attestation };
        save(kept);
      },
    };
    const plain = handoff(SERVER, fetchTransport, options);
    reach = connect(SERVER, fetchTransport);
    carry = fetchTransport;
    if (!attestor) return plain;
    const signed = attested(fetchTransport, attestor, SERVER, held);
    const patient: Transport = async (request) => (await loaded, signed(request));
    reach = connect(SERVER, patient);
    carry = patient;
    const signing = handoff(SERVER, signed, options);
    const wait = <A extends unknown[], R>(call: (...args: A) => Promise<R>) => async (...args: A) => (await loaded, call(...args));
    return { ...plain, submit: wait(signing.submit), present: wait(signing.present), selfie: wait(signing.selfie), evidenceSelfie: wait(signing.evidenceSelfie), passkey: wait(signing.passkey), start: wait(signing.start), passkeySignIn: wait(signing.passkeySignIn), ssn: wait(signing.ssn) };
  } catch {
    return null;
  }
}

export const server = build();

export const pages = reach as Pages | null;

export const wire = carry as Transport | null;

export const alerts = {
  ready: loaded,
  get: () => kept.alerts,
  set: (next: Alerts | null) => {
    kept = { ...kept, alerts: next };
    save(kept);
  },
};

/** `cold` is a session the app opened itself, from the welcome, with no website behind it. */
export type Arrival = Asked & { uuid: string; cold?: boolean };

let current: Arrival | null = null;

export const arrival = () => current;

export const arrive = (next: Arrival | null) => {
  current = next;
};

type Finished = { from?: 'passport'; outcome: Outcome; acted: boolean; uuid: string; partial?: boolean; cold?: boolean };

let finished: Finished | null = null;

export const finishing = () => finished;

export const finish = (next: Finished | null) => {
  finished = next;
};
