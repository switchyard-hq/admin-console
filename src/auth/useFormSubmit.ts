import { useState, type SubmitEvent } from 'react';
import { ApiError } from '../api/client';

/** What to say for an error code; anything else shows the API's own message. */
const messageByCode: Record<string, string> = {
  wrong_credentials:
    'Wrong email or password. After 10 wrong passwords, an account is locked for 15 minutes.',
  waiting_for_admin: 'An admin has to let you in before you can sign in.',
};

/** useFormSubmit runs send when a form is submitted, and keeps what went wrong. */
export function useFormSubmit(send: () => Promise<void>) {
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await send();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const fields = error instanceof ApiError ? error.fieldErrors() : {};
  let problem: string | undefined;
  if (error !== undefined && Object.keys(fields).length === 0) {
    problem =
      (error instanceof ApiError ? messageByCode[error.code] : undefined) ??
      (error instanceof Error ? error.message : 'Something went wrong.');
  }
  return {
    /** The API's message for each field it refused. */
    fields,
    /** What went wrong, if no field did. */
    problem,
    busy,
    onSubmit: (event: SubmitEvent<HTMLFormElement>) => void submit(event),
  };
}
