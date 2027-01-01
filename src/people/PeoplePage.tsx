import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { ApiError, type Person, type Role } from '../api/client';
import { passwordLinkUrl } from '../auth/passwordLink';
import { useClient, useIsAdmin, useSession } from '../auth/session';
import { formatDate } from '../format/date';
import { ConfirmButton } from '../ui/ConfirmButton';
import { ErrorText } from '../ui/ErrorText';
import { Field } from '../ui/Field';
import { ShownOnce } from '../ui/ShownOnce';

const roles: Record<Role, string> = { member: 'Member', approver: 'Approver', admin: 'Admin' };

/** PeoplePage lets in who signed up, and lists, adds and removes people and sets their roles. */
export function PeoplePage() {
  const { client, currentPerson } = useSession();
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
  // The link is held in component state only: once dismissed it is gone.
  const link = useMutation({
    mutationFn: async (person: Person) => ({
      email: person.email ?? '',
      url: passwordLinkUrl((await client.createPasswordLink(person.id ?? '')).secret ?? ''),
    }),
  });
  const waiting = people.data?.filter((person) => person.status === 'waiting') ?? [];
  const letIn = people.data?.filter((person) => person.status !== 'waiting') ?? [];

  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">People</h1>
      <p className="text-sm text-slate-600">
        Who may use this console. Members and approvers can look at everything here; only admins can change
        anything.
      </p>
      <ErrorText error={people.error ?? change.error ?? remove.error ?? link.error} />
      {link.data && (
        <ShownOnce
          title={`Send this link to ${link.data.email} privately. They choose their password with it, once, within 24 hours. Whoever has it can sign in as them.`}
          secret={link.data.url}
          onDismiss={() => {
            link.reset();
          }}
        />
      )}
      {waiting.length > 0 && (
        <WaitingPeople
          people={waiting}
          disabled={change.isPending || remove.isPending}
          onLetIn={(person, role) => {
            change.mutate({ person, role });
          }}
          onTurnDown={(person) => {
            remove.mutate(person);
          }}
        />
      )}
      {isAdmin && (
        <AddPersonForm
          onAdded={(person) => {
            link.mutate(person);
          }}
        />
      )}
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
            {letIn.map((person) => {
              // Nobody locks themselves out by mistake: another admin does it.
              const editable = isAdmin && person.email !== currentPerson.email;
              const role = person.role ?? 'member';
              return (
                <tr key={person.id} className="border-b border-slate-100 last:border-0">
                  <td className="px-3 py-2 break-all">
                    {person.email}
                    {person.email === currentPerson.email && <span className="text-slate-500"> (you)</span>}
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
                    {person.status === 'invited' ? 'Has no password yet' : 'Can sign in'}
                  </td>
                  <td className="space-x-4 px-3 py-2 text-right">
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={link.isPending}
                        onClick={() => {
                          link.mutate(person);
                        }}
                        className="text-sm text-slate-700 hover:underline disabled:opacity-50"
                      >
                        Password link
                      </button>
                    )}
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
            {letIn.length === 0 && (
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

interface WaitingPeopleProps {
  people: Person[];
  disabled: boolean;
  onLetIn: (person: Person, role: Role) => void;
  onTurnDown: (person: Person) => void;
}

/** WaitingPeople lists who signed up; an admin lets each in with a role, or turns them down. */
function WaitingPeople({ people, disabled, onLetIn, onTurnDown }: WaitingPeopleProps) {
  const isAdmin = useIsAdmin();
  return (
    <section
      aria-label="Waiting to be let in"
      className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-4"
    >
      <h2 className="font-medium">Waiting to be let in</h2>
      <p className="text-sm text-slate-600">
        Anyone can sign up with any address. Ask the person if it was them before you let them in.
      </p>
      <ul className="space-y-2">
        {people.map((person) => (
          <li key={person.id} className="flex flex-wrap items-center gap-3 text-sm">
            <span className="break-all">{person.email}</span>
            <span className="text-slate-500">{formatDate(person.added_at)}</span>
            {isAdmin && (
              <LetInControls person={person} disabled={disabled} onLetIn={onLetIn} onTurnDown={onTurnDown} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function LetInControls({
  person,
  disabled,
  onLetIn,
  onTurnDown,
}: Omit<WaitingPeopleProps, 'people'> & { person: Person }) {
  const [role, setRole] = useState<Role>('member');
  return (
    <span className="ml-auto flex items-center gap-3">
      <RoleSelect label={`Role for ${person.email ?? ''}`} value={role} onChange={setRole} />
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          onLetIn(person, role);
        }}
        className="rounded bg-slate-900 px-3 py-1.5 text-white disabled:opacity-50"
      >
        Let in
      </button>
      <ConfirmButton
        label="Turn down"
        question={`Turn down ${person.email ?? ''}?`}
        disabled={disabled}
        onConfirm={() => {
          onTurnDown(person);
        }}
      />
    </span>
  );
}

/** AddPersonForm gives someone access before they sign up. */
function AddPersonForm({ onAdded }: { onAdded: (person: Person) => void }) {
  const client = useClient();
  const queries = useQueryClient();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('member');
  const add = useMutation({
    mutationFn: () => client.addPerson({ email, role }),
    onSuccess: async (person) => {
      onAdded(person);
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
        onChange={(event) => {
          setEmail(event.target.value);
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
      onChange={(event) => {
        onChange(event.target.value as Role);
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
