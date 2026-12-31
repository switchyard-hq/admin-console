import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client';
import { fakeClient, renderAt, type FakeClient } from '../test/render';

const support = {
  id: 't1',
  slug: 'support',
  name: 'Support',
  rps: 20,
  burst: 40,
  budget_micros: 300_000_000,
};
const research = { id: 't2', slug: 'research', name: 'Research', rps: 5, burst: 10, budget_micros: 0 };

/** submitNewTeam opens the new-team form, fills it in and submits it. */
async function submitNewTeam(client: FakeClient, budget: string) {
  renderAt('/teams', client);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'New team' }));
  const form = within(screen.getByRole('form', { name: 'New team' }));
  await user.type(form.getByLabelText('Slug'), 'support');
  await user.type(form.getByLabelText('Name'), 'Support');
  await user.clear(form.getByLabelText('Monthly budget (USD)'));
  await user.type(form.getByLabelText('Monthly budget (USD)'), budget);
  await user.click(form.getByRole('button', { name: 'Create team' }));
  return { user, form };
}

describe('TeamsPage', () => {
  it('lists teams with budget in dollars', async () => {
    const client = fakeClient();
    client.listTeams.mockResolvedValue([support, { ...research, archived_at: '2026-12-01T00:00:00Z' }]);
    renderAt('/teams', client);

    const row = (await screen.findByRole('link', { name: 'Support' })).closest('tr');
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByText('$300.00')).toBeInTheDocument();
    expect(within(row as HTMLElement).getByText('20/s, burst 40')).toBeInTheDocument();
    const archived = screen.getByRole('link', { name: 'Research' }).closest('tr') as HTMLElement;
    expect(within(archived).getByText('No budget')).toBeInTheDocument();
    expect(within(archived).getByText('Archived')).toBeInTheDocument();
  });

  it('creates a team and refreshes', async () => {
    const client = fakeClient();
    client.listTeams.mockResolvedValueOnce([]).mockResolvedValue([support]);
    client.createTeam.mockResolvedValue(support);
    await submitNewTeam(client, '300');

    expect(await screen.findByRole('link', { name: 'Support' })).toBeInTheDocument();
    expect(client.createTeam).toHaveBeenCalledWith({
      slug: 'support',
      name: 'Support',
      rps: 10,
      burst: 20,
      budget_micros: 300_000_000,
    });
    expect(screen.queryByRole('form', { name: 'New team' })).not.toBeInTheDocument();
  });

  it('shows what is wrong next to its field', async () => {
    const client = fakeClient();
    client.listTeams.mockResolvedValue([]);
    client.createTeam.mockRejectedValue(
      new ApiError(
        400,
        'invalid_request',
        'create team: slug: must be 3-40 characters\nburst: must be at least rps',
      ),
    );
    const { form } = await submitNewTeam(client, '300');

    expect(await form.findByText('must be 3-40 characters')).toBeInTheDocument();
    expect(form.getByLabelText('Slug')).toHaveAttribute('aria-invalid', 'true');
    expect(form.getByText('must be at least rps')).toBeInTheDocument();
  });

  it('checks the budget before sending it', async () => {
    const client = fakeClient();
    client.listTeams.mockResolvedValue([]);
    const { user, form } = await submitNewTeam(client, 'lots');

    expect(form.getByText(/Enter an amount in dollars/)).toBeInTheDocument();
    expect(client.createTeam).not.toHaveBeenCalled();
    await user.click(form.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('form', { name: 'New team' })).not.toBeInTheDocument();
    expect(screen.getByText('No teams yet.')).toBeInTheDocument();
  });

  it('shows a conflict above the form, not next to a field', async () => {
    const client = fakeClient();
    client.listTeams.mockResolvedValue([]);
    client.createTeam.mockRejectedValue(new ApiError(409, 'conflict', 'slug: already taken'));
    const { form } = await submitNewTeam(client, '300');

    expect(await form.findByRole('alert')).toHaveTextContent('slug: already taken');
    expect(form.getByLabelText('Slug')).not.toHaveAttribute('aria-invalid', 'true');
  });
});
