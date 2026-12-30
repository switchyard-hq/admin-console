import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { ApiError, type Person, type Role } from '../api/client';
import { useClient, useIsAdmin, useSession } from '../auth/session';
import { formatDate } from '../format/date';
import { ConfirmButton } from '../ui/Confirm';
import { ErrorText, Field } from '../ui/Field';

const roles: Record<Role, string> = { member: 'Member', approver: 'Approver', admin: 'Admin' };

/** PeoplePage lists who may sign in, adds and removes them, and sets their roles. */
export function PeoplePage() {
  const { client, me } = useSession();
  const isAdmin = useIsAdmin();
  const queries = useQueryClient();
  const people = useQuery({ queryKey: ['people'], queryFn: () => client.listPeople() });
  const refresh = () => queries.invalidateQueries({ queryKey: ['people'] });
  const change = useMutation({
    mutationFn: ({ person, role }: { person: Person; role: Role }) =>
      client.changeRole(person.id ?? '', role),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (person: Person) => client.removePerson(person.id ?? ''),
    onSettled: refresh,
  });

  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">People</h1>
      <p className="text-sm text-slate-600">
        Who may sign in with their company account. Members and approvers can look at everything here; only
        admins can change anything.
      </p>
      {isAdmin && <AddPersonForm />}
      <ErrorText error={people.error ?? change.error ?? remove.error} />
      {people.isPending && <p className="text-slate-500">Loading people…</p>}
      {people.data && (
        <table className="w-full rounded-lg bg-white text-left text-sm shadow-sm">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">Email</th>
              <th className="px-3 py-2 font-medium">Role</th>
              <th className="px-3 py-2 font-medium">Added</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {people.data.map((person) => {
              // Nobody locks themselves out by mistake: another admin does it.
              const editable = isAdmin && person.email !== me.email;
              const role = person.role ?? 'member';
              return (
                <tr key={person.id} className="border-b border-slate-100 last:border-0">
                  <td className="px-3 py-2 break-all">
                    {person.email}
                    {person.email === me.email && <span className="text-slate-500"> (you)</span>}
                  </td>
                  <td className="px-3 py-2">
                    {editable ? (
                      <RoleSelect
                        label={`Role of ${person.email ?? ''}`}
                        value={role}
                        disabled={change.isPending}
                        onChange={(next) => {
                          change.mutate({ person, role: next });
                        }}
                      />
                    ) : (
                      roles[role]
                    )}
                  </td>
                  <td className="px-3 py-2">{formatDate(person.added_at)}</td>
                  <td className="px-3 py-2">
                    {person.has_signed_in ? 'Has signed in' : 'Not signed in yet'}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {editable && (
                      <ConfirmButton
                        label="Remove"
                        question={`Remove ${person.email ?? ''}? They are signed out at once.`}
                        disabled={remove.isPending}
                        onConfirm={() => {
                          remove.mutate(person);
                        }}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
            {people.data.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-slate-500">
                  Nobody yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </section>
  );
}

function AddPersonForm() {
  const client = useClient();
  const queries = useQueryClient();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('member');
  const add = useMutation({
    mutationFn: () => client.addPerson({ email, role }),
    onSuccess: async () => {
      setEmail('');
      setRole('member');
      await queries.invalidateQueries({ queryKey: ['people'] });
    },
  });
  const fieldError = add.error instanceof ApiError ? add.error.fieldErrors().email : undefined;

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    add.mutate();
  }

  return (
    <form
      onSubmit={submit}
      aria-label="Add person"
      className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4"
    >
      <Field
        label="Email"
        type="email"
        value={email}
        required
        error={fieldError}
        onChange={(e) => {
          setEmail(e.target.value);
        }}
      />
      <div>
        <span aria-hidden="true" className="mb-1 block text-sm font-medium">
          Role
        </span>
        <RoleSelect label="Role" value={role} onChange={setRole} />
      </div>
      <button
        type="submit"
        disabled={add.isPending}
        className="rounded bg-slate-900 px-3 py-1.5 text-white disabled:opacity-50"
      >
        Add person
      </button>
      {!fieldError && <ErrorText error={add.error} />}
    </form>
  );
}

interface RoleSelectProps {
  label: string;
  value: Role;
  disabled?: boolean;
  onChange: (role: Role) => void;
}

function RoleSelect({ label, value, disabled, onChange }: RoleSelectProps) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(e) => {
        onChange(e.target.value as Role);
      }}
      className="rounded border border-slate-300 bg-white px-3 py-1.5"
    >
      {Object.entries(roles).map(([role, name]) => (
        <option key={role} value={role}>
          {name}
        </option>
      ))}
    </select>
  );
}
