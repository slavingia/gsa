import { useEffect, useState } from 'react';

import { Intro, Note, Sheet } from '../../components/ui';
import { Fact } from '../../idp/parts';
import { hardware, hasKey, removeKey } from '../device';
import { keep, useSession } from '../session';
import { Button, Page } from '../ui';

export default function Device() {
  const { kept } = useSession();
  const [held, setHeld] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all(kept.keys.map((id) => hasKey(id.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')))).then((found) => live && setHeld(found.some(Boolean)));
    return () => {
      live = false;
    };
  }, [kept.keys]);
  const forget = async () => {
    await Promise.all(kept.keys.map((id) => removeKey(id.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''))));
    keep({ keys: [] });
  };
  return (
    <Page title="This phone" back actions={kept.keys.length ? <Button label="Remove the key from this phone" onPress={forget} /> : null}>
      <Intro>What this phone holds for signing in.</Intro>
      <Sheet mt={16}>
        <Fact first label="Sign-in key" value={kept.keys.length ? (held === false ? 'Recorded, but the key is gone from this phone' : 'On this phone') : 'None'} />
        <Fact label="Where it is kept" value={hardware.available ? hardware.kind : 'This device cannot keep one'} />
        <Fact label="App attestation" value={hardware.attested ? 'Sent with each request that changes something, if the server asks' : 'Not available on this device'} />
      </Sheet>
      <Note>The key cannot be copied off this phone and is not saved to iCloud or a Google account. Removing it here does not remove it from your account; do that on the sign-in server’s website.</Note>
      {hardware.kind === 'This browser' ? <Note>In a browser the key is an ordinary browser key, not one held in secure hardware, and nothing attests the app.</Note> : null}
    </Page>
  );
}
