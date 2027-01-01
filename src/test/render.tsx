import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { vi, type Mock } from 'vitest';
import type { Client, CurrentPerson } from '../api/client';
import { TestSession } from '../auth/SessionProvider';
import { newQueryClient, routes } from '../routes';

export type FakeClient = { [K in keyof Client]: Mock<Client[K]> };

/** fakeClient is a Client whose calls reject until a test answers them. */
export function fakeClient(): FakeClient {
  const unanswered = () => Promise.reject(new Error('not answered in this test'));
  return {
    currentPerson: vi.fn(unanswered),
    signUp: vi.fn(unanswered),
    signIn: vi.fn(unanswered),
    choosePassword: vi.fn(unanswered),
    signOut: vi.fn(unanswered),
    listPeople: vi.fn(unanswered),
    addPerson: vi.fn(unanswered),
    changeRole: vi.fn(unanswered),
    createPasswordLink: vi.fn(unanswered),
    removePerson: vi.fn(unanswered),
    listTeams: vi.fn(unanswered),
    getTeam: vi.fn(unanswered),
    createTeam: vi.fn(unanswered),
    updateTeam: vi.fn(unanswered),
    archiveTeam: vi.fn(unanswered),
    listKeys: vi.fn(unanswered),
    createKey: vi.fn(unanswered),
    revokeKey: vi.fn(unanswered),
    monthToDate: vi.fn(unanswered),
    spendReport: vi.fn(unanswered),
    keysLastUsed: vi.fn(unanswered),
    listFiles: vi.fn(unanswered),
    checkFileAgain: vi.fn(unanswered),
    listApprovals: vi.fn(unanswered),
    decide: vi.fn(unanswered),
    listRuns: vi.fn(unanswered),
  };
}

/** renderAt renders the console at path with client answering, for an admin unless currentPerson says otherwise. */
export function renderAt(
  path: string,
  client: FakeClient,
  {
    onSignOut = () => undefined,
    currentPerson,
  }: { onSignOut?: () => void; currentPerson?: CurrentPerson } = {},
) {
  const queries = newQueryClient(onSignOut);
  queries.setDefaultOptions({ queries: { retry: false } });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  return render(
    <TestSession client={client} currentPerson={currentPerson} onSignOut={onSignOut}>
      <QueryClientProvider client={queries}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </TestSession>,
  );
}
