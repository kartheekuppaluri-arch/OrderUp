import { useEffect, useState } from 'react';
import { watchAccount, type Account } from '@/data-layer/account';

/** undefined while it is being looked up, null when nobody is signed in. */
export function useAccount(): Account | null | undefined {
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  useEffect(
    () =>
      // The login is renewed every hour. Keeping the same object avoids starting everything over
      watchAccount((next) =>
        setAccount((now) => (now && next && now.id === next.id && now.email === next.email ? now : next)),
      ),
    [],
  );
  return account;
}
