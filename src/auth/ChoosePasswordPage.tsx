import type { Client } from '../api/client';
import { EntryCard, SubmitButton } from './EntryCard';
import { PasswordFields } from './PasswordFields';
import { usePasswords } from './usePasswords';
import { useSubmit } from './useSubmit';

interface ChoosePasswordPageProps {
  client: Client;
  /** The secret of the password link that was opened. */
  secret: string;
  onChosen: () => void;
  onLeave: () => void;
}

/** ChoosePasswordPage sets the password of whoever an admin gave a password link. */
export function ChoosePasswordPage({ client, secret, onChosen, onLeave }: ChoosePasswordPageProps) {
  const passwords = usePasswords();
  const form = useSubmit(async () => {
    await client.choosePassword({ secret, password: passwords.checked() });
    onChosen();
  });
  return (
    <EntryCard title="Choose your password" problem={form.problem}>
      <form aria-label="Choose your password" className="space-y-3" onSubmit={form.onSubmit}>
        <PasswordFields passwords={passwords} error={form.fields.password} />
        <SubmitButton busy={form.busy}>Set password</SubmitButton>
      </form>
      <button type="button" onClick={onLeave} className="text-sm text-slate-600 underline">
        Not now
      </button>
    </EntryCard>
  );
}
