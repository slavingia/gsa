import type { Transport } from '../wire';
import { chosen, type Choice } from './contract';

export type Permission = 'unasked' | 'granted' | 'denied';

export type Device = { platform: 'ios' | 'android'; token: string; environment: 'development' | 'production' };

export type Held = { token: string | null; kinds: string[]; previews: boolean };

export type Deps = {
  origin: string;
  transport: Transport;
  held: { get(): Held | null; set(next: Held | null): void };
  permission(): Promise<Permission>;
  device(): Promise<Device | null>;
};

export type Turned = 'on' | 'unasked' | 'denied' | 'failed';

const PATH = '/api/internal/app/push_device';

export function registry(deps: Deps) {
  const headers = (csrf: string | null) => ({ 'X-Login-App': '1', Accept: 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) });

  async function put(device: Device, choice: Choice, csrf: string | null, previous: string | null) {
    try {
      const answer = await deps.transport({ url: `${deps.origin}${PATH}`, method: 'PUT', headers: headers(csrf), json: { ...device, ...(previous && previous !== device.token ? { previous } : {}), kinds: choice.kinds, previews: choice.previews }, redirect: 'refuse' });
      return answer.status === 200;
    } catch {
      return false;
    }
  }

  async function drop(token: string, csrf: string | null) {
    try {
      const answer = await deps.transport({ url: `${deps.origin}${PATH}`, method: 'DELETE', headers: headers(csrf), json: { token }, redirect: 'refuse' });
      return answer.status === 200;
    } catch {
      return false;
    }
  }

  async function register(token: Device | null, choice: Choice, csrf: string | null) {
    const device = token ?? (await deps.device());
    if (!device) return false;
    const held = deps.held.get();
    if (!(await put(device, choice, csrf, held?.token ?? null))) return false;
    deps.held.set({ token: device.token, ...choice });
    return true;
  }

  return {
    wanted: () => !!deps.held.get(),
    choice: () => chosen(deps.held.get()),

    async turnOn(csrf: string | null, choice: Choice = chosen(deps.held.get())): Promise<Turned> {
      const permission = await deps.permission();
      if (permission !== 'granted') return permission;
      return (await register(null, choice, csrf)) ? 'on' : 'failed';
    },

    async choose(choice: Choice, csrf: string | null) {
      if (!deps.held.get()) return false;
      return register(null, choice, csrf);
    },

    async sync(csrf: string | null) {
      const held = deps.held.get();
      if (!held) return;
      if ((await deps.permission()) !== 'granted') {
        if (held.token && (await drop(held.token, csrf))) deps.held.set({ ...held, token: null });
        return;
      }
      const device = await deps.device();
      if (device && device.token !== held.token) await register(device, chosen(held), csrf);
    },

    async rotate(device: Device, csrf: string | null) {
      const held = deps.held.get();
      if (!held || held.token === device.token) return;
      await register(device, chosen(held), csrf);
    },

    async turnOff(csrf: string | null) {
      const held = deps.held.get();
      if (held?.token) await drop(held.token, csrf);
      deps.held.set(null);
    },
  };
}

export type Registry = ReturnType<typeof registry>;
