import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { FileStatus, KnowledgeFile } from '../api/client';
import { useClient, useIsAdmin } from '../auth/session';
import { formatDateTime } from '../format/date';
import { ErrorText } from '../ui/ErrorText';

const statuses: Record<FileStatus, { label: string; className: string }> = {
  processing: { label: 'Processing', className: 'bg-slate-100 text-slate-700' },
  ready: { label: 'Ready', className: 'bg-emerald-100 text-emerald-800' },
  refused: { label: 'Refused', className: 'bg-amber-100 text-amber-900' },
  failed: { label: 'Failed', className: 'bg-red-100 text-red-800' },
  deleted: { label: 'Deleted', className: 'bg-slate-100 text-slate-500' },
};

/** How often the list is read again while a file is being processed. */
const refreshMs = 3_000;

/** FilesPage lists the knowledge base's files with their states, and has one checked again. */
export function FilesPage() {
  const client = useClient();
  const isAdmin = useIsAdmin();
  const queries = useQueryClient();
  const [status, setStatus] = useState<FileStatus | ''>('');
  const files = useInfiniteQuery({
    queryKey: ['knowledge-files', status],
    queryFn: ({ pageParam }) => client.listFiles(status || undefined, pageParam),
    initialPageParam: '',
    getNextPageParam: (page) => page.next_after,
    refetchInterval: ({ state }) =>
      state.data?.pages.some((page) => page.files.some((file) => file.status === 'processing'))
        ? refreshMs
        : false,
  });
  const recheck = useMutation({
    mutationFn: (file: KnowledgeFile) => client.checkFileAgain(file.id),
    onSuccess: () => queries.invalidateQueries({ queryKey: ['knowledge-files'] }),
  });

  const rows = files.data?.pages.flatMap((page) => page.files) ?? [];
  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between">
        <h1 className="text-xl font-semibold">Knowledge files</h1>
        <div>
          <label htmlFor="file-status" className="block text-sm font-medium">
            Status
          </label>
          <select
            id="file-status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as FileStatus | '');
            }}
            className="mt-1 rounded border border-slate-300 bg-white px-3 py-1.5"
          >
            <option value="">All</option>
            {Object.entries(statuses).map(([value, { label }]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <ErrorText error={files.error ?? recheck.error} />
      {recheck.isSuccess && (
        <p role="status" className="text-sm break-all text-slate-600">
          {recheck.variables.key} is being checked again.
        </p>
      )}
      {files.isPending && <p className="text-slate-500">Loading files…</p>}
      {files.data && (
        <table className="w-full rounded-lg bg-white text-left text-sm shadow-sm">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">File</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 text-right font-medium">Passages</th>
              <th className="px-3 py-2 font-medium">Updated (UTC)</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((file) => (
              <tr key={file.id} className="border-b border-slate-100 last:border-0">
                <td className="px-3 py-2 font-mono text-xs break-all">{file.key}</td>
                <td className="px-3 py-2">
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-medium ${statuses[file.status].className}`}
                  >
                    {statuses[file.status].label}
                  </span>
                  {file.reason && <p className="mt-1 text-xs text-slate-600">{file.reason}</p>}
                </td>
                <td className="px-3 py-2 text-right">{file.passages.toLocaleString('en-US')}</td>
                <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(file.updated_at)}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  {isAdmin && file.status !== 'deleted' && (
                    <button
                      type="button"
                      disabled={recheck.isPending}
                      onClick={() => {
                        recheck.mutate(file);
                      }}
                      className="text-sm text-blue-700 hover:underline disabled:opacity-50"
                    >
                      Check again
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-slate-500">
                  {status ? 'No files with this status.' : 'No files yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
      {files.hasNextPage && (
        <button
          type="button"
          disabled={files.isFetchingNextPage}
          onClick={() => {
            void files.fetchNextPage();
          }}
          className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm disabled:opacity-50"
        >
          Show more
        </button>
      )}
    </section>
  );
}
