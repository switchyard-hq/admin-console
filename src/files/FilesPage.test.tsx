import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError, type KnowledgeFile } from '../api/client';
import { fakeClient, renderAt } from '../test/render';

const leave: KnowledgeFile = {
  id: 'f1',
  key: 'knowledge/shared/leave.md',
  status: 'ready',
  reason: null,
  passages: 1200,
  updated_at: '2026-12-29T15:51:14Z',
};
const pay: KnowledgeFile = {
  ...leave,
  id: 'f2',
  key: 'knowledge/teams/people/pay.docx',
  status: 'refused',
  reason: 'a table with a pay column',
  passages: 0,
};

const rowOf = async (key: string) => within((await screen.findByText(key)).closest('tr') as HTMLElement);

describe('FilesPage', () => {
  it('lists files with their state and why one is refused', async () => {
    const client = fakeClient();
    client.listFiles.mockResolvedValue({ files: [leave, pay], next_after: null });
    renderAt('/files', client);

    const ready = await rowOf(leave.key);
    expect(ready.getByText('Ready')).toBeInTheDocument();
    expect(ready.getByText('1,200')).toBeInTheDocument();
    expect(ready.getByText('29 Dec 2026, 15:51')).toBeInTheDocument();
    const refused = await rowOf(pay.key);
    expect(refused.getByText('Refused')).toBeInTheDocument();
    expect(refused.getByText('a table with a pay column')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
  });

  it('has a file checked again and follows it until it is done', async () => {
    const client = fakeClient();
    client.listFiles
      .mockResolvedValueOnce({ files: [pay], next_after: null })
      .mockResolvedValueOnce({ files: [{ ...pay, status: 'processing', reason: null }], next_after: null })
      .mockResolvedValue({ files: [{ ...pay, status: 'ready', reason: null }], next_after: null });
    client.checkFileAgain.mockResolvedValue();
    renderAt('/files', client);

    await userEvent.setup().click((await rowOf(pay.key)).getByRole('button', { name: 'Check again' }));

    expect(client.checkFileAgain).toHaveBeenCalledWith('f2');
    expect(await screen.findByRole('status')).toHaveTextContent(`${pay.key} is being checked again.`);
    const row = await rowOf(pay.key);
    expect(await row.findByText('Processing')).toBeInTheDocument();
    expect(await row.findByText('Ready', {}, { timeout: 4_500 })).toBeInTheDocument();
  });

  it('shows one status only', async () => {
    const client = fakeClient();
    client.listFiles.mockImplementation((status) =>
      Promise.resolve({ files: status === 'failed' ? [] : [leave], next_after: null }),
    );
    renderAt('/files', client);
    await screen.findByText(leave.key);

    await userEvent.setup().selectOptions(screen.getByLabelText('Status'), 'Failed');

    expect(await screen.findByText('No files with this status.')).toBeInTheDocument();
    expect(client.listFiles).toHaveBeenLastCalledWith('failed', '');
  });

  it('shows more files when there are more', async () => {
    const client = fakeClient();
    client.listFiles.mockImplementation((_, after) =>
      Promise.resolve(
        after === leave.key ? { files: [pay], next_after: null } : { files: [leave], next_after: leave.key },
      ),
    );
    renderAt('/files', client);

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Show more' }));

    expect(await screen.findByText(pay.key)).toBeInTheDocument();
    expect(screen.getByText(leave.key)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
    });
  });

  it('offers no check for a deleted file', async () => {
    const client = fakeClient();
    client.listFiles.mockResolvedValue({ files: [{ ...leave, status: 'deleted' }], next_after: null });
    renderAt('/files', client);

    expect((await rowOf(leave.key)).queryByRole('button')).not.toBeInTheDocument();
  });

  it('says when the knowledge base is not running, or there are no files', async () => {
    const down = fakeClient();
    down.listFiles.mockRejectedValue(new ApiError(503, 'not_ready', 'the knowledge base is not running'));
    const page = renderAt('/files', down);
    expect(await screen.findByRole('alert')).toHaveTextContent('the knowledge base is not running');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    page.unmount();

    const empty = fakeClient();
    empty.listFiles.mockResolvedValue({ files: [], next_after: null });
    renderAt('/files', empty);
    expect(await screen.findByText('No files yet.')).toBeInTheDocument();
  });
});
