export type FeelSettings = { sound: boolean; haptics: boolean };

let source: () => FeelSettings = () => ({ sound: true, haptics: true });

export const settings = () => source();

export function provideSettings(next: () => FeelSettings) {
  source = next;
}
