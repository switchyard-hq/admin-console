import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, createClient, type Client, type Me } from '../api/client';
import { ChoosePasswordPage } from './ChoosePasswordPage';
import { linkSecretIn } from './passwordLink';
import { SessionContext, tokenKey } from './session';
import { SignInPage } from './SignInPage';

const client = createClient('', () => sessionStorage.getItem(tokenKey));

/** SessionProvider shows its children to whoever is signed in, and the sign-in page to anyone else. */
export function SessionProvider({ children }: { children: ReactNode }) {
  // undefined until the admin API has said who is signed in; null when nobody is.
  const [me, setMe] = useState<Me | null>();
  const [problem, setProblem] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [linkSecret, setLinkSecret] = useState(() => linkSecretIn(location.hash));

  useEffect(() => {
    // The secret must not stay in the address bar or the history.
    if (linkSecret) history.replaceState(history.state, '', location.pathname);
  }, [linkSecret]);

  useEffect(() => {
    client.me().then(setMe, (error: unknown) => {
      if (!(error instanceof ApiError && error.status === 401)) {
        setProblem(error instanceof Error ? error.message : 'Something went wrong.');
      }
      setMe(null);
    });
  }, []);

  const showSignedIn = useCallback(async () => {
    // A token the API stopped accepting would be sent instead of the session.
    sessionStorage.removeItem(tokenKey);
    setMe(await client.me());
  }, []);
  const signInWithToken = useCallback(async (token: string) => {
    const holder = await createClient('', () => token).me();
    sessionStorage.setItem(tokenKey, token);
    setMe(holder);
  }, []);
  const expire = useCallback(() => {
    sessionStorage.removeItem(tokenKey);
    setProblem(undefined);
    setNotice(undefined);
    setMe(null);
  }, []);
  const signOut = useCallback(async () => {
    if (sessionStorage.getItem(tokenKey) === null) await client.signOut();
    expire();
  }, [expire]);

  const session = useMemo(() => (me ? { me, client, signOut, expire } : null), [me, signOut, expire]);
  if (linkSecret) {
    return (
      <ChoosePasswordPage
        client={client}
        secret={linkSecret}
        onChosen={() => {
          setLinkSecret(undefined);
          expire();
          setNotice('Your password is set. Sign in with it.');
        }}
        onLeave={() => {
          setLinkSecret(undefined);
        }}
      />
    );
  }
  if (me === undefined) return <p className="mt-24 text-center text-slate-500">Loading…</p>;
  if (!session) {
    return (
      <SignInPage
        client={client}
        problem={problem}
        notice={notice}
        onSignedIn={showSignedIn}
        onToken={signInWithToken}
      />
    );
  }
  return <SessionContext value={session}>{children}</SessionContext>;
}

/** TestSession provides a fixed client, for tests. */
export function TestSession({
  client: testClient,
  me = { role: 'admin' },
  onSignOut = () => undefined,
  children,
}: {
  client: Client;
  me?: Me | undefined;
  onSignOut?: (() => void) | undefined;
  children: ReactNode;
}) {
  const session = useMemo(
    () => ({ me, client: testClient, signOut: () => Promise.resolve().then(onSignOut), expire: onSignOut }),
    [me, testClient, onSignOut],
  );
  return <SessionContext value={session}>{children}</SessionContext>;
}
