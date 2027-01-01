import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Choice, WaitingTicket } from '../api/client';
import { useClient, useMayApprove } from '../auth/session';
import { formatDateTime } from '../format/date';
import { ConfirmButton } from '../ui/ConfirmButton';
import { ErrorText } from '../ui/ErrorText';

/** How often the list is read again: agents finish tickets at any time. */
const refreshMs = 15_000;

/** ApprovalsPage shows the tickets agents drafted, and takes a person's decision on each. */
export function ApprovalsPage() {
  if (!useMayApprove())
    return (
      <p className="text-slate-600">
        Only an approver or an admin who signed in with their own account can see and decide on tickets.
      </p>
    );
  return <Approvals />;
}

function Approvals() {
  const client = useClient();
  const queries = useQueryClient();
  const teams = useQuery({ queryKey: ['teams'], queryFn: () => client.listTeams() });
  const waiting = useQuery({
    queryKey: ['approvals'],
    queryFn: () => client.listApprovals(),
    refetchInterval: refreshMs,
  });
  const decide = useMutation({
    mutationFn: ({ waiting, decision }: { waiting: WaitingTicket; decision: Choice }) =>
      client.decide(waiting.run_id, decision),
    // Also after an error: someone else may have decided first.
    onSettled: () => queries.invalidateQueries({ queryKey: ['approvals'] }),
  });

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Approvals</h1>
        <p className="text-sm text-slate-600">
          Tickets drafted by AI agents. An approved ticket is created exactly as shown here.
        </p>
      </div>
      <ErrorText error={waiting.error ?? decide.error} />
      {decide.isSuccess && (
        <p role="status" className="text-sm text-slate-600">
          The ticket &quot;{decide.variables.waiting.ticket.title}&quot;{' '}
          {decide.variables.decision === 'approve' ? 'is being created.' : 'will not be created.'}
        </p>
      )}
      {waiting.isPending && <p className="text-slate-500">Loading tickets…</p>}
      {waiting.data?.length === 0 && <p className="text-slate-500">No ticket waits for a decision.</p>}
      {waiting.data?.map((ticket) => (
        <TicketCard
          key={ticket.run_id}
          waiting={ticket}
          teamName={teams.data?.find((team) => team.id === ticket.team_id)?.name ?? ticket.team_id}
          disabled={decide.isPending}
          onDecide={(decision) => {
            decide.mutate({ waiting: ticket, decision });
          }}
        />
      ))}
    </section>
  );
}

interface TicketCardProps {
  waiting: WaitingTicket;
  teamName: string;
  disabled: boolean;
  onDecide: (decision: Choice) => void;
}

/** TicketCard shows a ticket as plain text: it comes from files, so nothing in it may act on this page. */
function TicketCard({ waiting, teamName, disabled, onDecide }: TicketCardProps) {
  const { goal, ticket } = waiting;
  const titleId = `ticket-${waiting.run_id}`;
  return (
    <article aria-labelledby={titleId} className="space-y-3 rounded-lg bg-white p-4 shadow-sm">
      <h2 id={titleId} className="font-medium break-words">
        {ticket.title}
      </h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-slate-500">Team</dt>
        <dd>{teamName}</dd>
        <dt className="text-slate-500">Goal</dt>
        <dd className="break-words whitespace-pre-wrap">{goal}</dd>
        <dt className="text-slate-500">Decide by (UTC)</dt>
        <dd>{formatDateTime(waiting.decide_by)}</dd>
      </dl>
      <p className="border-l-2 border-slate-200 pl-3 text-sm break-words whitespace-pre-wrap">
        {ticket.body}
      </p>
      <ol className="space-y-1 text-xs text-slate-600" aria-label="Sources">
        {ticket.sources.map((source) => (
          <li key={source.id}>
            [{source.id}] <span className="font-mono">{source.document}</span>
            {source.section && `, ${source.section}`}: “{source.quote}”
          </li>
        ))}
      </ol>
      <div className="flex gap-6">
        <ConfirmButton
          label="Approve"
          positive
          question="Create this ticket?"
          disabled={disabled}
          onConfirm={() => {
            onDecide('approve');
          }}
        />
        <ConfirmButton
          label="Reject"
          question="Reject this ticket for good?"
          disabled={disabled}
          onConfirm={() => {
            onDecide('reject');
          }}
        />
      </div>
    </article>
  );
}
