/** The apps in this prototype. Each is its own Expo project, and each says which one it is before anything else loads. */
export type App = 'login' | 'america' | 'irs';

let name: App = 'login';

export function nameApp(app: App) {
  name = app;
}

export const thisApp = () => name;
