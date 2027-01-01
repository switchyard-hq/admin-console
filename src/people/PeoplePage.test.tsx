import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError, type Person } from '../api/client';
import { fakeClient, renderAt } from '../test/render';

const sara: Person = {
  id: 'p1',
  email: 'sara@example.com',
  role: 'admin',
  status: 'active',
  added_at: '2026-12-29T15:51:14Z',
};
const omar: Person = { ...sara, id: 'p2', email: 'omar@example.com', role: 'member', status: 'invited' };

const rowOf = async (email: string) => within(await screen.findByRole('row', { name: new RegExp(email) }));

describe('PeoplePage', () => {
  it('adds a person, changes their role and removes them', async () => {
    const client = fakeClient();
    client.listPeople
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([omar])
      .mockResolvedValueOnce([{ ...omar, role: 'approver' }])
      .mockResolvedValue([]);
    client.addPerson.mockResolvedValue(omar);
    client.createPasswordLink.mockResolvedValue({ secret: 'THESECRET' });
    client.changeRole.mockResolvedValue(omar);
    client.removePerson.mockResolvedValue();
    renderAt('/people', client);
    const user = userEvent.setup();

    expect(await screen.findByText('Nobody yet.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Email'), 'omar@example.com');
    await user.click(screen.getByRole('button', { name: 'Add person' }));
    expect(client.addPerson).toHaveBeenCalledWith({ email: 'omar@example.com', role: 'member' });
    const row = await rowOf('omar@example.com');
    expect(row.getByText('Has no password yet')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveValue('');
    expect(client.createPasswordLink).toHaveBeenCalledWith('p2');
    const link = within(await screen.findByRole('status'));
    expect(
      link.getByText(`${location.origin}${import.meta.env.BASE_URL}#password-link=THESECRET`),
    ).toBeInTheDocument();
    await user.click(link.getByRole('button', { name: 'I have saved it' }));
    expect(screen.queryByText(/THESECRET/)).not.toBeInTheDocument();
    await user.click(row.getByRole('button', { name: 'Password link' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Send this link to omar@example.com');

    await user.selectOptions(row.getByLabelText('Role of omar@example.com'), 'Approver');
    expect(client.changeRole).toHaveBeenCalledWith('p2', 'approver');
    await waitFor(() => {
      expect(row.getByLabelText('Role of omar@example.com')).toHaveValue('approver');
    });

    await user.click(row.getByRole('button', { name: 'Remove' }));
    expect(client.removePerson).not.toHaveBeenCalled();
    await user.click(row.getByRole('button', { name: 'Confirm' }));
    expect(client.removePerson).toHaveBeenCalledWith('p2');
    expect(await screen.findByText('Nobody yet.')).toBeInTheDocument();
  });

  it('lets in who signed up, with a role, or turns them down', async () => {
    const client = fakeClient();
    const waiting = (id: string, email: string): Person => ({ id, email, status: 'waiting' });
    client.listPeople.mockResolvedValue([
      waiting('p3', 'lena@example.com'),
      waiting('p4', 'spam@example.com'),
    ]);
    client.changeRole.mockResolvedValue(omar);
    client.removePerson.mockResolvedValue();
    renderAt('/people', client);
    const user = userEvent.setup();

    const list = within(await screen.findByRole('region', { name: 'Waiting to be let in' }));
    const rowIn = (email: string) =>
      within(
        list.getAllByRole('listitem').filter((item) => item.textContent.includes(email))[0] ?? document.body,
      );
    const lena = rowIn('lena@example.com');
    const spam = rowIn('spam@example.com');
    await user.selectOptions(list.getByLabelText('Role for lena@example.com'), 'Approver');
    await user.click(lena.getByRole('button', { name: 'Let in' }));
    expect(client.changeRole).toHaveBeenCalledWith('p3', 'approver');
    await user.click(spam.getByRole('button', { name: 'Turn down' }));
    await user.click(spam.getByRole('button', { name: 'Confirm' }));
    expect(client.removePerson).toHaveBeenCalledWith('p4');
    expect(screen.getByText('Nobody yet.')).toBeInTheDocument();
  });

  it('does not let admins change or remove themselves', async () => {
    const client = fakeClient();
    client.listPeople.mockResolvedValue([sara, omar]);
    renderAt('/people', client, { currentPerson: { email: 'sara@example.com', role: 'admin' } });

    const own = await rowOf('sara@example.com');
    expect(own.getByText('(you)')).toBeInTheDocument();
    expect(own.getByText('Admin')).toBeInTheDocument();
    expect(own.getByText('Can sign in')).toBeInTheDocument();
    expect(own.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
    expect((await rowOf('omar@example.com')).getByRole('button', { name: 'Remove' })).toBeInTheDocument();
  });

  it('shows why a person was not added', async () => {
    const client = fakeClient();
    client.listPeople.mockResolvedValue([]);
    client.addPerson
      .mockRejectedValueOnce(new ApiError(400, 'invalid_request', 'add person: email: must be an address'))
      .mockRejectedValue(new ApiError(409, 'conflict', 'already added'));
    renderAt('/people', client);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Email'), 'omar@example');
    await user.click(screen.getByRole('button', { name: 'Add person' }));
    expect(await screen.findByText('must be an address')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add person' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already added');
  });
});

describe('members and approvers', () => {
  it.each(['member', 'approver'] as const)(
    'see every page but no way to change anything: %s',
    async (role) => {
      const client = fakeClient();
      const currentPerson = { email: 'omar@example.com', role };
      const team = { id: 't1', slug: 'support', name: 'Support', rps: 1, burst: 1, budget_micros: 0 };
      client.listTeams.mockResolvedValue([team]);
      client.getTeam.mockResolvedValue(team);
      client.monthToDate.mockResolvedValue({ cost_micros: 0 });
      client.keysLastUsed.mockResolvedValue([]);
      client.listKeys.mockResolvedValue([{ id: 'k1', name: 'laptop', prefix: 'sk-sy-1', active: true }]);
      client.listPeople.mockResolvedValue([sara, { id: 'p3', email: 'lena@example.com', status: 'waiting' }]);
      client.listFiles.mockResolvedValue({
        files: [
          {
            id: 'f1',
            key: 'leave.md',
            status: 'ready',
            reason: null,
            passages: 1,
            updated_at: '2026-12-29T15:51:14Z',
          },
        ],
        next_after: null,
      });
      for (const [path, shown] of [
        ['/teams', 'Support'],
        ['/teams/t1', 'laptop'],
        ['/people', 'sara@example.com'],
        ['/files', 'leave.md'],
      ] as const) {
        const { unmount } = renderAt(path, client, { currentPerson });
        expect(await screen.findByText(shown)).toBeInTheDocument();
        const page = within(screen.getByRole('main'));
        expect(page.queryByRole('button')).not.toBeInTheDocument();
        expect(page.queryByRole('form')).not.toBeInTheDocument();
        unmount();
      }
    },
  );
});
