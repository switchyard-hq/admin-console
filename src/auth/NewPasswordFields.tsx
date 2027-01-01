import { Field } from '../ui/Field';
import type { NewPassword } from './useNewPassword';

/** NewPasswordFields asks for a new password, twice. */
export function NewPasswordFields({
  newPassword,
  error,
}: {
  newPassword: NewPassword;
  error?: string | undefined;
}) {
  return (
    <>
      <Field
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        hint="At least 12 characters. A few words in a row work well."
        error={error}
        value={newPassword.password}
        onChange={(event) => {
          newPassword.setPassword(event.target.value);
        }}
      />
      <Field
        label="The same password again"
        type="password"
        autoComplete="new-password"
        required
        value={newPassword.repeated}
        onChange={(event) => {
          newPassword.setRepeated(event.target.value);
        }}
      />
    </>
  );
}
