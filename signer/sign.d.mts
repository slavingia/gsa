export type Identity = { key: unknown; chain: Uint8Array[] };
export type Config = { origins: string[]; apple?: Identity; google?: Identity; googleMetadata?: string; policy: Record<string, Record<string, string[]>> };
export const MDL: string;
export const PHOTO_ID: string;
export const ID_PASS: string;
export const DEFAULT_POLICY: Config['policy'];
export class Refused extends Error {
  status: number;
}
export function identity(keyPem: string, chainPem: string, now?: Date): Identity;
export function configFrom(env: Record<string, string | undefined>, read?: (path: string) => string): Config;
export function checkOrigin(config: Config, origin: unknown): string;
export function signAnnexC(config: Config, origin: unknown, body: unknown): { deviceRequest: string };
export function signOpenid4vp(config: Config, origin: unknown, body: unknown): { request: string };
