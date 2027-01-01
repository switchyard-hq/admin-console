import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { AgentRun, RunStatus } from '../api/client';
import { useClient, useMayApprove } from '../auth/session';
import { formatDateTime, formatDuration } from '../format/date';
import { ErrorText } from '../ui/ErrorText';

const statuses: Record<RunStatus, { label: string; className: string }> = {
  queued: { label: 'Queued', className: 'bg-slate-100 text-slate-700' },
  running: { label: 'Running', className: 'bg-blue-100 text-blue-800' },
  waiting_approval: { label: 'Waits for approval', className: 'bg-amber-100 text-amber-900' },
  succeeded: { label: 'Succeeded', className: 'bg-emerald-100 text-emerald-800' },
  failed: { label: 'Failed', className: 'bg-red-100 text-red-800' },
  cancelled: { label: 'Cancelled', className: 'bg-slate-100 text-slate-500' },
};

/** How often the list is read again while a run is under way. */
const refreshMs = 5_000;

/** RunsPage lists what teams had AI agents do, how it ended and who decided about the tickets. */
export function RunsPage() {
  if (!useMayApprove())
    return (
      <p className="text-slate-600">
        Only an approver or an admin who signed in with their own account can see the agents&apos; runs.
      </p>
    );
  return <Runs />;
}

function Runs() {
  const client = useClient();
  const [status, setStatus] = useState<RunStatus | ''>('');
  const [teamId, setTeamId] = useState('');
  const teams = useQuery({ queryKey: ['teams'], queryFn: () => client.listTeams() });
  const runs = useInfiniteQuery({
    queryKey: ['agent-runs', status, teamId],
    queryFn: ({ pageParam }) => client.listRuns({ status, teamId, before: pageParam }),
    initialPageParam: '',
    getNextPageParam: (page) => page.next_before,
    refetchInterval: ({ state }) =>
      state.data?.pages.some((page) => page.runs.some((run) => !run.ended_at)) ? refreshMs : false,
  });

  const rows = runs.data?.pages.flatMap((page) => page.runs) ?? [];
  return (
    <section className="space-y-4">
      <div className="flex items-end gap-4">
        <div className="mr-auto">
          <h1 className="text-xl font-semibold">Agent runs</h1>
          <p className="text-sm text-slate-600">What teams had AI agents research, the newest first.</p>
        </div>
        <Filter id="run-team" label="Team" value={teamId} onChange={setTeamId}>
          {teams.data?.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </Filter>
        <Filter
          id="run-status"
          label="Status"
          value={status}
          onChange={(value) => {
            setStatus(value as RunStatus | '');
          }}
        >
          {Object.entries(statuses).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Filter>
      </div>
      <ErrorText error={runs.error} />
      {runs.isPending && <p className="text-slate-500">Loading runs…</p>}
      {runs.data && (
        <table className="w-full rounded-lg bg-white text-left text-sm shadow-sm">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">Goal</th>
              <th className="px-3 py-2 font-medium">Team</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 text-right font-medium">Steps</th>
              <th className="px-3 py-2 text-right font-medium">Tokens</th>
              <th className="px-3 py-2 font-medium">Asked for (UTC)</th>
              <th className="px-3 py-2 text-right font-medium">Took</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((run) => (
              <RunRow
                key={run.id}
                run={run}
                teamName={teams.data?.find((team) => team.id === run.team_id)?.name ?? run.team_id}
              />
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                  {status || teamId ? 'No such runs.' : 'No runs yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
      {runs.hasNextPage && (
        <button
          type="button"
          disabled={runs.isFetchingNextPage}
          onClick={() => {
            void runs.fetchNextPage();
          }}
          className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm disabled:opacity-50"
        >
          Show more
        </button>
      )}
    </section>
  );
}

interface FilterProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}

function Filter({ id, label, value, onChange, children }: FilterProps) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="mt-1 rounded border border-slate-300 bg-white px-3 py-1.5"
      >
        <option value="">All</option>
        {children}
      </select>
    </div>
  );
}

function RunRow({ run, teamName }: { run: AgentRun; teamName: string }) {
  const { label, className } = statuses[run.status];
  return (
    <tr className="border-b border-slate-100 align-top last:border-0">
      <td className="max-w-md px-3 py-2 break-words whitespace-pre-wrap">
        {run.goal ?? <em className="text-slate-500">deleted by the team</em>}
      </td>
      <td className="px-3 py-2">{teamName}</td>
      <td className="px-3 py-2">
        <span className={`rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ${className}`}>
          {label}
        </span>
        {run.reason && <p className="mt-1 text-xs text-slate-600">{run.reason.replaceAll('_', ' ')}</p>}
        {run.decision && (
          <p className="mt-1 text-xs text-slate-600">
            {run.decision} by {run.decided_by}
          </p>
        )}
        {run.ticket_url && (
          <a
            href={run.ticket_url}
            target="_blank"
            rel="noreferrer"
            className="mt-1 block text-xs text-blue-700 hover:underline"
          >
            Open the ticket
          </a>
        )}
      </td>
      <td className="px-3 py-2 text-right">{run.steps_taken.toLocaleString('en-US')}</td>
      <td className="px-3 py-2 text-right">{run.tokens_used.toLocaleString('en-US')}</td>
      <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(run.created_at)}</td>
      <td className="px-3 py-2 text-right whitespace-nowrap">
        {formatDuration(run.started_at, run.ended_at)}
      </td>
    </tr>
  );
}
