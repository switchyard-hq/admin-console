import { useState } from 'react';
import { ApiError, type Client } from '../api/client';
import { Field } from '../ui/Field';
import { SignedOutCard, SubmitButton } from './SignedOutCard';
import { NewPasswordFields } from './NewPasswordFields';
import { useNewPassword } from './useNewPassword';
import { useFormSubmit } from './useFormSubmit';

type SignInMethod = 'sign in' | 'sign up' | 'admin token';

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
  const [method, setMethod] = useState<SignInMethod>('sign in');
  const switchTo = (to: SignInMethod, label: string) => (
    <button
      type="button"
      onClick={() => {
        setMethod(to);
      }}
      className="block text-sm text-slate-600 underline hover:text-slate-900"
    >
      {label}
    </button>
  );

  if (method === 'sign up') {
    return <SignUp client={client}>{switchTo('sign in', 'I have an account')}</SignUp>;
  }
  if (method === 'admin token') {
    return <AdminToken onToken={onToken}>{switchTo('sign in', 'Use an email and password')}</AdminToken>;
  }
  return (
    <SignIn client={client} problem={problem} notice={notice} onSignedIn={onSignedIn}>
      {switchTo('sign up', 'Create an account')}
      {switchTo('admin token', 'Use the admin token')}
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
  const form = useFormSubmit(async () => {
    await client.signIn({ email, password });
    await onSignedIn();
  });
  return (
    <SignedOutCard title="Sign in to Switchyard" notice={notice} problem={form.problem ?? problem}>
      <form aria-label="Sign in" className="space-y-3" onSubmit={form.onSubmit}>
        <EmailField value={email} onChange={setEmail} />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
          }}
        />
        <SubmitButton busy={form.busy}>Sign in</SubmitButton>
      </form>
      {children}
    </SignedOutCard>
  );
}

function SignUp({ client, children }: { client: Client; children: React.ReactNode }) {
  const [email, setEmail] = useState('');
  const newPassword = useNewPassword();
  const [requested, setRequested] = useState(false);
  const form = useFormSubmit(async () => {
    await client.signUp({ email, password: newPassword.confirmed() });
    setRequested(true);
  });
  if (requested) {
    return (
      <SignedOutCard
        title="Almost there"
        notice="An admin has to let you in. Tell them you signed up; then sign in with your email and password."
      >
        {children}
      </SignedOutCard>
    );
  }
  return (
    <SignedOutCard title="Create an account" problem={form.problem}>
      <form aria-label="Create an account" className="space-y-3" onSubmit={form.onSubmit}>
        <EmailField value={email} error={form.fields.email} onChange={setEmail} />
        <NewPasswordFields newPassword={newPassword} error={form.fields.password} />
        <SubmitButton busy={form.busy}>Create account</SubmitButton>
      </form>
      {children}
    </SignedOutCard>
  );
}

function AdminToken({ onToken, children }: Pick<SignInPageProps, 'onToken'> & { children: React.ReactNode }) {
  const [token, setToken] = useState('');
  const form = useFormSubmit(async () => {
    try {
      await onToken(token.trim());
    } catch (e) {
      throw e instanceof ApiError && e.status === 401 ? new Error('That token was not accepted.') : e;
    }
  });
  return (
    <SignedOutCard title="Use the admin token" problem={form.problem}>
      <form aria-label="Admin sign-in" className="space-y-3" onSubmit={form.onSubmit}>
        <Field
          label="Admin token"
          type="password"
          autoComplete="off"
          required
          hint="Kept in this tab only, until you sign out or close it."
          value={token}
          onChange={(event) => {
            setToken(event.target.value);
          }}
        />
        <SubmitButton busy={form.busy}>Sign in</SubmitButton>
      </form>
      {children}
    </SignedOutCard>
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
      onChange={(event) => {
        props.onChange(event.target.value);
      }}
    />
  );
}
