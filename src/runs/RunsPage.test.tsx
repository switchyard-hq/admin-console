import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError, type AgentRun, type CurrentPerson } from '../api/client';
import { fakeClient, renderAt } from '../test/render';

const approver: CurrentPerson = { email: 'sara@example.com', role: 'approver' };
const created: AgentRun = {
  id: 'r1',
  team_id: 't1',
  status: 'succeeded',
  reason: null,
  goal: 'Find out why refunds are slow',
  model: 'smart',
  created_at: '2026-12-30T10:00:00Z',
  started_at: '2026-12-30T10:00:05Z',
  ended_at: '2026-12-30T10:02:10Z',
  steps_taken: 9,
  tokens_used: 12_700,
  create_ticket: true,
  decision: 'approved',
  decided_by: 'sara@example.com',
  ticket_url: 'https://tickets.example/7',
};
const failed: AgentRun = {
  ...created,
  id: 'r2',
  team_id: 'gone',
  status: 'failed',
  reason: 'nothing_found',
  goal: null,
  decision: null,
  decided_by: null,
  ticket_url: null,
};

function clientWith(...runs: AgentRun[]) {
  const client = fakeClient();
  client.listTeams.mockResolvedValue([{ id: 't1', name: 'Support' }]);
  client.listRuns.mockResolvedValue({ runs, next_before: null });
  return client;
}

const rowOf = async (text: string) => within(await screen.findByRole('row', { name: new RegExp(text) }));

describe('RunsPage', () => {
  it('shows what was asked, how it ended, what it used and who decided', async () => {
    renderAt('/runs', clientWith(created, failed), { currentPerson: approver });

    const row = await rowOf('refunds are slow');
    expect(await row.findByText('Support')).toBeInTheDocument();
    expect(row.getByText('Succeeded')).toBeInTheDocument();
    expect(row.getByText('approved by sara@example.com')).toBeInTheDocument();
    expect(row.getByRole('link', { name: 'Open the ticket' })).toHaveAttribute('href', created.ticket_url);
    expect(row.getByText('12,700')).toBeInTheDocument();
    expect(row.getByText('2 min 5 s')).toBeInTheDocument();
    const other = await rowOf('deleted by the team');
    expect(other.getByText('nothing found')).toBeInTheDocument();
    expect(other.queryByRole('link')).not.toBeInTheDocument();
  });

  it('picks runs by team and status, and shows more', async () => {
    const client = clientWith();
    client.listRuns.mockResolvedValueOnce({ runs: [created], next_before: 'r1' });
    client.listRuns.mockResolvedValueOnce({ runs: [failed], next_before: null });
    renderAt('/runs', client, { currentPerson: approver });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('deleted by the team')).toBeInTheDocument();
    expect(client.listRuns).toHaveBeenLastCalledWith({ status: '', teamId: '', before: 'r1' });
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Team'), 'Support');
    await user.selectOptions(screen.getByLabelText('Status'), 'Failed');
    expect(await screen.findByText('No such runs.')).toBeInTheDocument();
    expect(client.listRuns).toHaveBeenLastCalledWith({ status: 'failed', teamId: 't1', before: '' });
  });

  it('says when there are no runs yet', async () => {
    renderAt('/runs', clientWith(), { currentPerson: approver });
    expect(await screen.findByText('No runs yet.')).toBeInTheDocument();
  });

  it('says when the agent runner is not running', async () => {
    const client = clientWith();
    client.listRuns.mockRejectedValue(new ApiError(503, 'not_ready', 'the agent runner is not running'));
    renderAt('/runs', client, { currentPerson: approver });
    expect(await screen.findByRole('alert')).toHaveTextContent('the agent runner is not running');
  });

  it.each<[string, CurrentPerson]>([
    ['a member', { email: 'omar@example.com', role: 'member' }],
    ['the admin token, which names nobody', { role: 'admin' }],
  ])('is not for %s', async (_, currentPerson) => {
    const client = clientWith(created);
    renderAt('/runs', client, { currentPerson });
    expect(await screen.findByText(/Only an approver or an admin/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Agent runs' })).not.toBeInTheDocument();
    expect(client.listRuns).not.toHaveBeenCalled();
  });
});
