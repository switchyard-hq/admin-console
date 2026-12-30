import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Me } from '../api/client';
import { tokenKey, useIsAdmin, useSession } from './session';
import { SessionProvider } from './SessionProvider';

const sara: Me = { email: 'sara@example.com', role: 'member' };

function SignedIn() {
  const { me, signOut } = useSession();
  const isAdmin = useIsAdmin();
  return (
    <button type="button" onClick={() => void signOut()}>
      {me.email ?? 'token'} {isAdmin ? 'changes' : 'looks'}
    </button>
  );
}

const show = () =>
  render(
    <SessionProvider>
      <SignedIn />
    </SessionProvider>,
  );

/** Plays the admin API: person is signed in by cookie, good-token is the admin token. */
function adminApi({ person, companyLogin = true }: { person?: Me; companyLogin?: boolean } = {}) {
  let signedIn = person;
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const path = (input as string).replace('/admin/v1', '');
    const authorization = new Headers(init?.headers).get('Authorization');
    const answer = (status: number, body?: unknown) =>
      Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status }));
    if (path === '/sign-in/options') return answer(200, { company_login: companyLogin });
    if (path === '/sign-out') {
      signedIn = undefined;
      return answer(204);
    }
    if (authorization === 'Bearer good-token') return answer(200, { role: 'admin' });
    if (authorization === null && signedIn) return answer(200, signedIn);
    return answer(401, { error: { code: 'unauthorized', message: 'sign in' } });
  });
}

describe('signing in', () => {
  afterEach(() => {
    history.replaceState(null, '', '/');
  });

  it('offers the company login, and shows the console to who came back from it', async () => {
    const fetch = adminApi();
    const { unmount } = show();
    const link = await screen.findByRole('link', { name: 'Sign in with your company account' });
    expect(link).toHaveAttribute('href', '/admin/v1/sign-in');
    unmount();
    fetch.mockRestore();

    adminApi({ person: sara });
    show();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'sara@example.com looks' }));
    expect(await screen.findByLabelText('Admin token')).toBeInTheDocument();
  });

  it.each([
    ['refused', 'Ask an admin to add you'],
    ['failed', 'Try again'],
  ])('says once why someone came back without a session: %s', async (outcome, message) => {
    history.replaceState(null, '', `/?sign_in=${outcome}`);
    adminApi();
    show();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(location.search).toBe('');
  });

  it('keeps an accepted admin token in this tab, with no company login set up', async () => {
    adminApi({ companyLogin: false });
    show();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Admin token'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That token was not accepted.');
    expect(sessionStorage.getItem(tokenKey)).toBeNull();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText('Admin token'));
    await user.type(screen.getByLabelText('Admin token'), ' good-token ');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    const signedIn = await screen.findByRole('button', { name: 'token changes' });
    expect(sessionStorage.getItem(tokenKey)).toBe('good-token');

    await user.click(signedIn);
    expect(await screen.findByLabelText('Admin token')).toBeInTheDocument();
    expect(sessionStorage.getItem(tokenKey)).toBeNull();
  });

  it('starts signed in when the tab already holds the token', async () => {
    sessionStorage.setItem(tokenKey, 'good-token');
    adminApi();
    show();
    expect(await screen.findByRole('button', { name: 'token changes' })).toBeInTheDocument();
  });

  it('says when the API cannot be reached', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
    show();
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be reached');
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Admin token'), 'good-token');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be reached');
  });
});
