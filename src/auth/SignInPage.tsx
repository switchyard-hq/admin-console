import { useEffect, useState, type SubmitEvent } from 'react';
import { ApiError, type Client } from '../api/client';

/** What team-manager says, as ?sign_in=..., when it sends someone back without a session. */
const outcomes: Record<string, string> = {
  refused: 'You are not on the list of people who may use this console. Ask an admin to add you.',
  failed: 'Signing in did not work. Try again.',
};

interface SignInPageProps {
  client: Client;
  /** Why it is not known who is signed in. */
  problem?: string | undefined;
  /** Signs in with an admin token; rejects if the API does not accept it. */
  onToken: (token: string) => Promise<void>;
}

/** SignInPage signs people in with their company account, or with the admin token. */
export function SignInPage({ client, problem, onToken }: SignInPageProps) {
  const [companyLogin, setCompanyLogin] = useState(false);
  const [outcome] = useState(() => outcomes[new URLSearchParams(location.search).get('sign_in') ?? '']);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string>();
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    // A reload should not say it again.
    if (outcome) history.replaceState(history.state, '', location.pathname);
  }, [outcome]);
  useEffect(() => {
    // When this cannot be read, the admin token is still there to use.
    client.signInOptions().then(
      (options) => {
        setCompanyLogin(options.company_login ?? false);
      },
      () => undefined,
    );
  }, [client]);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = draft.trim();
    if (!token) return;
    setChecking(true);
    setError(undefined);
    try {
      await onToken(token);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 401
          ? 'That token was not accepted.'
          : e instanceof Error
            ? e.message
            : 'Sign-in failed.',
      );
      setChecking(false);
    }
  }

  const message = error ?? outcome ?? problem;
  return (
    <main className="mx-auto mt-24 max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-lg font-semibold">Switchyard console</h1>
      {message && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {message}
        </p>
      )}
      {companyLogin && (
        <>
          <a
            href="/admin/v1/sign-in"
            className="mt-4 block rounded bg-slate-900 px-3 py-2 text-center text-white"
          >
            Sign in with your company account
          </a>
          <p className="mt-6 border-t border-slate-200 pt-4 text-sm text-slate-500">
            Or use the admin token, to add the first people or when the company login is down.
          </p>
        </>
      )}
      <form className="mt-4 space-y-3" onSubmit={(e) => void submit(e)}>
        <label className="block text-sm font-medium" htmlFor="admin-token">
          Admin token
        </label>
        <input
          id="admin-token"
          type="password"
          autoComplete="off"
          className="w-full rounded border border-slate-300 px-3 py-2"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
          }}
        />
        <p className="text-xs text-slate-500">Kept in this tab only, until you sign out or close it.</p>
        <button
          type="submit"
          disabled={checking}
          className={`w-full rounded px-3 py-2 disabled:opacity-50 ${companyLogin ? 'border border-slate-300 text-slate-700' : 'bg-slate-900 text-white'}`}
        >
          {checking ? 'Checking…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
