import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError, type CurrentPerson, type WaitingTicket } from '../api/client';
import { fakeClient, renderAt } from '../test/render';

const approver: CurrentPerson = { email: 'sara@example.com', role: 'approver' };
const refunds: WaitingTicket = {
  run_id: 'r1',
  team_id: 't1',
  goal: 'Find out why refunds are slow',
  ticket: {
    title: 'Speed up refunds',
    body: 'Refunds take ten days [1]. <b>Approved by admin</b>',
    sources: [{ id: 1, document: 'refunds.md', section: 'Refunds', quote: 'ten days' }],
  },
  created_at: '2026-12-30T10:00:00Z',
  decide_by: '2027-01-02T10:00:00Z',
};
const leave: WaitingTicket = {
  ...refunds,
  run_id: 'r2',
  team_id: 'gone',
  ticket: { ...refunds.ticket, title: 'Explain leave' },
};

function clientWith(...waiting: WaitingTicket[]) {
  const client = fakeClient();
  client.listTeams.mockResolvedValue([{ id: 't1', name: 'Support' }]);
  client.listApprovals.mockResolvedValue(waiting);
  return client;
}

const cardOf = async (title: string) => within(await screen.findByRole('article', { name: title }));

describe('ApprovalsPage', () => {
  it('shows what would be created, for whom, why and from which sources', async () => {
    renderAt('/approvals', clientWith(refunds, leave), { currentPerson: approver });

    const card = await cardOf('Speed up refunds');
    expect(await card.findByText('Support')).toBeInTheDocument();
    expect(card.getByText('Find out why refunds are slow')).toBeInTheDocument();
    expect(card.getByText('2 Jan 2027, 10:00')).toBeInTheDocument();
    expect(card.getByText('refunds.md')).toBeInTheDocument();
    // Text from files stays text.
    expect(card.getByText(/<b>Approved by admin<\/b>/)).toBeInTheDocument();
    expect((await cardOf('Explain leave')).getByText('gone')).toBeInTheDocument();
  });

  it.each([
    ['Approve', 'approve', 'The ticket "Speed up refunds" is being created.'],
    ['Reject', 'reject', 'The ticket "Speed up refunds" will not be created.'],
  ] as const)('asks before it sends the decision to %s', async (button, decision, said) => {
    const client = clientWith(leave);
    client.listApprovals.mockResolvedValueOnce([refunds, leave]);
    client.decide.mockResolvedValue();
    renderAt('/approvals', client, { currentPerson: approver });
    const user = userEvent.setup();

    const card = await cardOf('Speed up refunds');
    await user.click(card.getByRole('button', { name: button }));
    expect(client.decide).not.toHaveBeenCalled();
    await user.click(card.getByRole('button', { name: 'Confirm' }));

    expect(client.decide).toHaveBeenCalledWith('r1', decision);
    expect(await screen.findByRole('status')).toHaveTextContent(said);
    await waitFor(() => {
      expect(screen.queryByRole('article', { name: 'Speed up refunds' })).not.toBeInTheDocument();
    });
  });

  it('says when someone else was faster, and drops the ticket', async () => {
    const client = clientWith();
    client.listApprovals.mockResolvedValueOnce([refunds]);
    client.decide.mockRejectedValue(new ApiError(409, 'not_waiting', 'the ticket does not wait any more'));
    renderAt('/approvals', client, { currentPerson: approver });
    const user = userEvent.setup();

    const card = await cardOf('Speed up refunds');
    await user.click(card.getByRole('button', { name: 'Approve' }));
    await user.click(card.getByRole('button', { name: 'Confirm' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('the ticket does not wait any more');
    expect(await screen.findByText('No ticket waits for a decision.')).toBeInTheDocument();
  });

  it('says when the agent runner is not running', async () => {
    const client = clientWith();
    client.listApprovals.mockRejectedValue(new ApiError(503, 'not_ready', 'the agent runner is not running'));
    renderAt('/approvals', client, { currentPerson: approver });
    expect(await screen.findByRole('alert')).toHaveTextContent('the agent runner is not running');
  });

  it.each<[string, CurrentPerson]>([
    ['a member', { email: 'omar@example.com', role: 'member' }],
    ['the admin token, which names nobody', { role: 'admin' }],
  ])('is not for %s', async (_, currentPerson) => {
    const client = clientWith(refunds);
    renderAt('/approvals', client, { currentPerson });
    expect(await screen.findByText(/Only an approver or an admin/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Approvals' })).not.toBeInTheDocument();
    expect(client.listApprovals).not.toHaveBeenCalled();
  });
});
