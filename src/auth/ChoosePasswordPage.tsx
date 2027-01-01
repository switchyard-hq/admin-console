import type { Client } from '../api/client';
import { SignedOutCard, SubmitButton } from './SignedOutCard';
import { NewPasswordFields } from './NewPasswordFields';
import { useNewPassword } from './useNewPassword';
import { useFormSubmit } from './useFormSubmit';

interface ChoosePasswordPageProps {
  client: Client;
  /** The secret of the password link that was opened. */
  secret: string;
  onChosen: () => void;
  onLeave: () => void;
}

/** ChoosePasswordPage sets the password of whoever an admin gave a password link. */
export function ChoosePasswordPage({ client, secret, onChosen, onLeave }: ChoosePasswordPageProps) {
  const newPassword = useNewPassword();
  const form = useFormSubmit(async () => {
    await client.choosePassword({ secret, password: newPassword.confirmed() });
    onChosen();
  });
  return (
    <SignedOutCard title="Choose your password" problem={form.problem}>
      <form aria-label="Choose your password" className="space-y-3" onSubmit={form.onSubmit}>
        <NewPasswordFields newPassword={newPassword} error={form.fields.password} />
        <SubmitButton busy={form.busy}>Set password</SubmitButton>
      </form>
      <button type="button" onClick={onLeave} className="text-sm text-slate-600 underline">
        Not now
      </button>
    </SignedOutCard>
  );
}
