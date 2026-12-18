import { alerts, pages, wire } from '../session';
import { acted, device, permission } from './native';
import { registry, type Registry } from './registry';

const BUILT = acted || process.env.EXPO_PUBLIC_LOGIN_PUSH === '1';

export const push: Registry | null = BUILT && wire && pages ? registry({ origin: pages.origin, transport: wire, held: alerts, permission, device }) : null;

export const settled = alerts.ready;
