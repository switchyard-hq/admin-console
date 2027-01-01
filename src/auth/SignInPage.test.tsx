import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentPerson } from '../api/client';
import { tokenKey, useIsAdmin, useSession } from './session';
import { SessionProvider } from './SessionProvider';

const sara: CurrentPerson = { email: 'sara@example.com', role: 'member' };

function SignedIn() {
  const { currentPerson, signOut } = useSession();
  const isAdmin = useIsAdmin();
  return (
    <button type="button" onClick={() => void signOut()}>
      {currentPerson.email ?? 'token'} {isAdmin ? 'changes' : 'looks'}
    </button>
  );
}

const show = () =>
  render(
    <SessionProvider>
      <SignedIn />
    </SessionProvider>,
  );

const password = 'four words in a row';

/**
 * Plays the admin API: person is signed in by cookie, good-token is the
 * admin token, and answers holds what the open routes say.
 */
function adminApi({
  person,
  answers = {},
}: { person?: CurrentPerson; answers?: Record<string, [number, unknown?]> } = {}) {
  let signedIn = person;
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const path = (input as string).replace('/admin/v1', '');
    const authorization = new Headers(init?.headers).get('Authorization');
    const answer = (status: number, body?: unknown) =>
      Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status }));
    const planned = answers[path];
    if (planned) return answer(...planned);
    if (path === '/sign-in') {
      signedIn = sara;
      return answer(204);
    }
    if (path === '/sign-up') return answer(202);
    if (path === '/password') return answer(204);
    if (path === '/sign-out') {
      signedIn = undefined;
      return answer(204);
    }
    if (authorization === 'Bearer good-token') return answer(200, { role: 'admin' });
    if (authorization === null && signedIn) return answer(200, signedIn);
    return answer(401, { error: { code: 'unauthorized', message: 'sign in' } });
  });
}

const refusal = (code: string, message = code) => ({ error: { code, message } });

/** What the console sent to path. */
function sentTo(fetch: ReturnType<typeof adminApi>, path: string): unknown {
  const call = fetch.mock.calls.find(([input]) => input === `/admin/v1${path}`);
  return JSON.parse((call?.[1]?.body as string | undefined) ?? 'null') as unknown;
}

const user = userEvent.setup();

async function fillIn(fields: Record<string, string>, button: string) {
  for (const [label, value] of Object.entries(fields)) {
    await user.clear(await screen.findByLabelText(label));
    if (value) await user.type(screen.getByLabelText(label), value);
  }
  await user.click(screen.getByRole('button', { name: button }));
}

describe('signing in', () => {
  it('shows the console with the right password, until signing out', async () => {
    const fetch = adminApi();
    sessionStorage.setItem(tokenKey, 'an-old-token');
    show();
    await fillIn({ Email: 'sara@example.com', Password: password }, 'Sign in');
    await user.click(await screen.findByRole('button', { name: 'sara@example.com looks' }));
    expect(sentTo(fetch, '/sign-in')).toEqual({ email: 'sara@example.com', password });
    expect(await screen.findByLabelText('Password')).toHaveValue('');
  });

  it.each([
    ['wrong_credentials', 401, 'Wrong email or password'],
    ['waiting_for_admin', 403, 'An admin has to let you in'],
    ['internal_error', 500, 'internal_error'],
  ])('says why it did not work: %s', async (code, status, message) => {
    adminApi({ answers: { '/sign-in': [status, refusal(code)] } });
    show();
    await fillIn({ Email: 'sara@example.com', Password: password }, 'Sign in');
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });
});

describe('signing up', () => {
  it('asks for access and says an admin has to let them in', async () => {
    const fetch = adminApi();
    show();
    await user.click(await screen.findByRole('button', { name: 'Create an account' }));
    const fields = { Email: 'omar@example.com', 'New password': password };
    await fillIn({ ...fields, 'The same password again': 'something else' }, 'Create account');
    expect(await screen.findByRole('alert')).toHaveTextContent('not the same');
    await fillIn({ 'The same password again': password }, 'Create account');
    expect(await screen.findByRole('status')).toHaveTextContent('An admin has to let you in');
    expect(sentTo(fetch, '/sign-up')).toEqual({ email: 'omar@example.com', password });
    await user.click(screen.getByRole('button', { name: 'I have an account' }));
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
  });

  it('shows what is wrong next to its field', async () => {
    const message = 'sign up: email: must be an email address\npassword: must have 12 to 128 characters';
    adminApi({ answers: { '/sign-up': [400, refusal('invalid_request', message)] } });
    show();
    await user.click(await screen.findByRole('button', { name: 'Create an account' }));
    await fillIn(
      { Email: 'omar@example', 'New password': 'short', 'The same password again': 'short' },
      'Create account',
    );
    expect(await screen.findByText('must be an email address')).toBeInTheDocument();
    expect(screen.getByLabelText('New password')).toHaveAccessibleDescription(
      'must have 12 to 128 characters',
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('a password link', () => {
  afterEach(() => {
    history.replaceState(null, '', '/');
  });

  it('sets a password, once, and leaves no secret in the address bar', async () => {
    history.replaceState(null, '', '/#password-link=THESECRET');
    const fetch = adminApi({ person: sara });
    show();
    expect(await screen.findByRole('form', { name: 'Choose your password' })).toBeInTheDocument();
    expect(location.hash).toBe('');
    await fillIn({ 'New password': password, 'The same password again': password }, 'Set password');
    expect(await screen.findByRole('status')).toHaveTextContent('Your password is set');
    expect(sentTo(fetch, '/password')).toEqual({ secret: 'THESECRET', password });
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
  });

  it('says when it no longer works, and can be left', async () => {
    history.replaceState(null, '', '/#password-link=USED');
    adminApi({ answers: { '/password': [404, refusal('not_found', 'this link was used')] } });
    show();
    await fillIn({ 'New password': password, 'The same password again': password }, 'Set password');
    expect(await screen.findByRole('alert')).toHaveTextContent('this link was used');
    await user.click(screen.getByRole('button', { name: 'Not now' }));
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
  });
});

describe('the admin token', () => {
  const chooseToken = async () =>
    user.click(await screen.findByRole('button', { name: 'Use the admin token' }));

  it('is kept in this tab once accepted', async () => {
    adminApi();
    show();
    await chooseToken();
    await fillIn({ 'Admin token': 'wrong' }, 'Sign in');
    expect(await screen.findByRole('alert')).toHaveTextContent('That token was not accepted.');
    expect(sessionStorage.getItem(tokenKey)).toBeNull();

    await fillIn({ 'Admin token': ' good-token ' }, 'Sign in');
    const signedIn = await screen.findByRole('button', { name: 'token changes' });
    expect(sessionStorage.getItem(tokenKey)).toBe('good-token');
    await user.click(signedIn);
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(sessionStorage.getItem(tokenKey)).toBeNull();
  });

  it('starts signed in when the tab already holds it', async () => {
    sessionStorage.setItem(tokenKey, 'good-token');
    adminApi();
    show();
    expect(await screen.findByRole('button', { name: 'token changes' })).toBeInTheDocument();
  });

  it('is not blamed when the API cannot be reached', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
    show();
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be reached');
    await chooseToken();
    await fillIn({ 'Admin token': 'good-token' }, 'Sign in');
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be reached');
  });
});
