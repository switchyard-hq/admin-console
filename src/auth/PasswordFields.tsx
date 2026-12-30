import { Field } from '../ui/Field';
import type { Passwords } from './usePasswords';

/** PasswordFields asks for a new password, twice. */
export function PasswordFields({ passwords, error }: { passwords: Passwords; error?: string | undefined }) {
  return (
    <>
      <Field
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        hint="At least 12 characters. A few words in a row work well."
        error={error}
        value={passwords.password}
        onChange={(e) => {
          passwords.setPassword(e.target.value);
        }}
      />
      <Field
        label="The same password again"
        type="password"
        autoComplete="new-password"
        required
        value={passwords.again}
        onChange={(e) => {
          passwords.setAgain(e.target.value);
        }}
      />
    </>
  );
}
