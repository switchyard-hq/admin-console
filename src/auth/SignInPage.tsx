import { useState } from 'react';
import { ApiError, type Client } from '../api/client';
import { Field } from '../ui/Field';
import { EntryCard, SubmitButton } from './EntryCard';
import { PasswordFields } from './PasswordFields';
import { usePasswords } from './usePasswords';
import { useSubmit } from './useSubmit';

type Way = 'sign in' | 'sign up' | 'admin token';

interface SignInPageProps {
  client: Client;
  /** Why it is not known who is signed in. */
  problem?: string | undefined;
  notice?: string | undefined;
  /** Shows the console to who has just signed in. */
  onSignedIn: () => Promise<void>;
  /** Signs in with an admin token; rejects if the API does not accept it. */
  onToken: (token: string) => Promise<void>;
}

/** SignInPage signs people in and up, and lets the admin token in. */
export function SignInPage({ client, problem, notice, onSignedIn, onToken }: SignInPageProps) {
  const [way, setWay] = useState<Way>('sign in');
  const other = (to: Way, label: string) => (
    <button
      type="button"
      onClick={() => {
        setWay(to);
      }}
      className="block text-sm text-slate-600 underline hover:text-slate-900"
    >
      {label}
    </button>
  );

  if (way === 'sign up') {
    return <SignUp client={client}>{other('sign in', 'I have an account')}</SignUp>;
  }
  if (way === 'admin token') {
    return <AdminToken onToken={onToken}>{other('sign in', 'Use an email and password')}</AdminToken>;
  }
  return (
    <SignIn client={client} problem={problem} notice={notice} onSignedIn={onSignedIn}>
      {other('sign up', 'Create an account')}
      {other('admin token', 'Use the admin token')}
      <p className="text-xs text-slate-500">Forgot your password? Ask an admin for a password link.</p>
    </SignIn>
  );
}

function SignIn({
  client,
  problem,
  notice,
  onSignedIn,
  children,
}: Omit<SignInPageProps, 'onToken'> & { children: React.ReactNode }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const form = useSubmit(async () => {
    await client.signIn({ email, password });
    await onSignedIn();
  });
  return (
    <EntryCard title="Sign in to Switchyard" notice={notice} problem={form.problem ?? problem}>
      <form aria-label="Sign in" className="space-y-3" onSubmit={form.onSubmit}>
        <EmailField value={email} onChange={setEmail} />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
          }}
        />
        <SubmitButton busy={form.busy}>Sign in</SubmitButton>
      </form>
      {children}
    </EntryCard>
  );
}

function SignUp({ client, children }: { client: Client; children: React.ReactNode }) {
  const [email, setEmail] = useState('');
  const passwords = usePasswords();
  const [asked, setAsked] = useState(false);
  const form = useSubmit(async () => {
    await client.signUp({ email, password: passwords.checked() });
    setAsked(true);
  });
  if (asked) {
    return (
      <EntryCard
        title="Almost there"
        notice="An admin has to let you in. Tell them you signed up; then sign in with your email and password."
      >
        {children}
      </EntryCard>
    );
  }
  return (
    <EntryCard title="Create an account" problem={form.problem}>
      <form aria-label="Create an account" className="space-y-3" onSubmit={form.onSubmit}>
        <EmailField value={email} error={form.fields.email} onChange={setEmail} />
        <PasswordFields passwords={passwords} error={form.fields.password} />
        <SubmitButton busy={form.busy}>Create account</SubmitButton>
      </form>
      {children}
    </EntryCard>
  );
}

function AdminToken({ onToken, children }: Pick<SignInPageProps, 'onToken'> & { children: React.ReactNode }) {
  const [token, setToken] = useState('');
  const form = useSubmit(async () => {
    try {
      await onToken(token.trim());
    } catch (e) {
      throw e instanceof ApiError && e.status === 401 ? new Error('That token was not accepted.') : e;
    }
  });
  return (
    <EntryCard title="Use the admin token" problem={form.problem}>
      <form aria-label="Admin sign-in" className="space-y-3" onSubmit={form.onSubmit}>
        <Field
          label="Admin token"
          type="password"
          autoComplete="off"
          required
          hint="Kept in this tab only, until you sign out or close it."
          value={token}
          onChange={(e) => {
            setToken(e.target.value);
          }}
        />
        <SubmitButton busy={form.busy}>Sign in</SubmitButton>
      </form>
      {children}
    </EntryCard>
  );
}

function EmailField(props: { value: string; error?: string | undefined; onChange: (email: string) => void }) {
  return (
    <Field
      label="Email"
      type="email"
      autoComplete="username"
      required
      value={props.value}
      error={props.error}
      onChange={(e) => {
        props.onChange(e.target.value);
      }}
    />
  );
}
