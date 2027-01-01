import { createContext, useContext } from 'react';
import type { Client, CurrentPerson } from '../api/client';

// The admin token lives in sessionStorage: it survives a reload but not
// closing the tab, and is never written anywhere else. A person's session is
// in a cookie that no script can read.
export const tokenKey = 'switchyard.admin-token';

export interface Session {
  /** Who is signed in: a person, or whoever holds the admin token (no email). */
  currentPerson: CurrentPerson;
  client: Client;
  signOut: () => Promise<void>;
  /** Back to the sign-in page, once the API stops accepting the session. */
  expire: () => void;
}

export const SessionContext = createContext<Session | null>(null);

/** useSession gives the current session; it must be under a SessionProvider. */
export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession needs a SessionProvider');
  return session;
}

/** useClient gives the admin API client. */
export function useClient(): Client {
  return useSession().client;
}

/**
 * useIsAdmin says whether to offer changes; members and approvers may only
 * look, except that approvers decide on tickets (useMayApprove). The services check it too: this only hides what they would refuse.
 */
export function useIsAdmin(): boolean {
  return useSession().currentPerson.role === 'admin';
}

/**
 * useMayApprove says whether to offer the agents' tickets for a decision. It
 * takes a person: the admin token names nobody, so agent-runner refuses it.
 */
export function useMayApprove(): boolean {
  const { currentPerson } = useSession();
  return (
    Boolean(currentPerson.email) && (currentPerson.role === 'approver' || currentPerson.role === 'admin')
  );
}
