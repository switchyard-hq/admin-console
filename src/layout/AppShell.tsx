import { useMutation } from '@tanstack/react-query';
import { NavLink, Outlet } from 'react-router';
import { useMayApprove, useSession } from '../auth/session';
import { ErrorText } from '../ui/ErrorText';

const links = [
  { to: '/', label: 'Overview', end: true },
  { to: '/teams', label: 'Teams', end: false },
  { to: '/reports', label: 'Reports', end: false },
  { to: '/files', label: 'Files', end: false },
  { to: '/people', label: 'People', end: false },
];
const forApprovers = [
  { to: '/approvals', label: 'Approvals', end: false },
  { to: '/runs', label: 'Agent runs', end: false },
];

/** AppShell is the navigation around every page. */
export function AppShell() {
  const { currentPerson, signOut } = useSession();
  const mayApprove = useMayApprove();
  const leave = useMutation({ mutationFn: signOut });
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <nav className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3" aria-label="Main">
          <span className="font-semibold">Switchyard</span>
          {(mayApprove ? [...links, ...forApprovers] : links).map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                isActive ? 'font-medium text-slate-900' : 'text-slate-500 hover:text-slate-900'
              }
            >
              {link.label}
            </NavLink>
          ))}
          <span className="ml-auto text-sm text-slate-600">{currentPerson.email ?? 'Admin token'}</span>
          <button
            type="button"
            disabled={leave.isPending}
            onClick={() => {
              leave.mutate();
            }}
            className="text-sm text-slate-500 hover:text-slate-900 disabled:opacity-50"
          >
            Sign out
          </button>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-6">
        <ErrorText error={leave.error} />
        <Outlet />
      </main>
    </div>
  );
}
