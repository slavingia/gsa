import type { Engagement } from './engagement';

export async function tapAvailable(): Promise<boolean> {
  return false;
}

export async function tapForEngagement(): Promise<Engagement> {
  throw new Error('A browser cannot read a tap.');
}
