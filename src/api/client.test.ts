import { describe, expect, it, vi } from 'vitest';
import { ApiError, createClient } from './client';

function answer(status: number, body: unknown) {
  return vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
    );
}

describe('createClient', () => {
  it('sends bearer token', async () => {
    const fetch = answer(200, { data: [{ id: 't1', slug: 'support' }] });
    const teams = await createClient('', () => 'admin-token').listTeams();

    expect(teams).toEqual([{ id: 't1', slug: 'support' }]);
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe('/admin/v1/teams');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer admin-token');
  });

  it('throws ApiError with server code', async () => {
    answer(409, { error: { code: 'conflict', message: 'slug is taken', type: 'invalid_request_error' } });
    const error = await createClient('', () => 't')
      .createTeam({ slug: 'support', name: 'Support' })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'conflict', message: 'slug is taken' });
  });

  it('createKey returns plaintext', async () => {
    const fetch = answer(201, { id: 'k1', name: 'laptop', prefix: 'sk-sy-ab', key: 'sk-sy-secret' });
    const issued = await createClient('', () => 't').createKey('t 1', { name: 'laptop' });

    expect(issued).toEqual({
      key: { id: 'k1', name: 'laptop', prefix: 'sk-sy-ab' },
      plaintext: 'sk-sy-secret',
    });
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe('/admin/v1/teams/t%201/keys');
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe('{"name":"laptop"}');
  });

  it('builds report and spend queries', async () => {
    const fetch = answer(200, { data: [] });
    const client = createClient('http://edge', () => null);
    await client.spendReport('2026-12-01', '2026-12-31', 'model');
    await client.monthToDate('t1', '2026-11');
    await client.monthToDate('t1');
    await client.getTeam('t1');
    await client.revokeKey('k1');

    const urls = fetch.mock.calls.map(([url]) => url);
    expect(urls).toEqual([
      'http://edge/admin/v1/reports/spend?from=2026-12-01&to=2026-12-31&group_by=model',
      'http://edge/admin/v1/spend/month-to-date?team=t1&month=2026-11',
      'http://edge/admin/v1/spend/month-to-date?team=t1',
      'http://edge/admin/v1/teams/t1',
      'http://edge/admin/v1/keys/k1/revoke',
    ]);
    expect(new Headers(fetch.mock.calls[0]?.[1]?.headers).has('Authorization')).toBe(false);
  });

  it('manages people and teams', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.resolve(new Response('{}')));
    const client = createClient('', () => null);
    await client.addPerson({ email: 'omar@example.com', role: 'member' });
    await client.changeRole('p/2', 'approver');
    await client.createPasswordLink('p2');
    await client.removePerson('p2');
    await client.updateTeam('t1', { rps: 5 });
    await client.archiveTeam('t1');

    expect(fetch.mock.calls.map(([url, init]) => [init?.method, url, init?.body])).toEqual([
      ['POST', '/admin/v1/people', '{"email":"omar@example.com","role":"member"}'],
      ['PATCH', '/admin/v1/people/p%2F2', '{"role":"approver"}'],
      ['POST', '/admin/v1/people/p2/password-link', undefined],
      ['POST', '/admin/v1/people/p2/remove', undefined],
      ['PATCH', '/admin/v1/teams/t1', '{"rps":5}'],
      ['POST', '/admin/v1/teams/t1/archive', undefined],
    ]);
  });

  it('lists files and has one checked again', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(new Response('null', { status: 202 })));
    const client = createClient('', () => 't');
    await client.listFiles(undefined, '');
    await client.listFiles('refused', 'knowledge/shared/a b.md');
    await client.checkFileAgain('f1');

    expect(fetch.mock.calls.map(([url, init]) => [init?.method, url])).toEqual([
      ['GET', '/admin/v1/knowledge/files?'],
      ['GET', '/admin/v1/knowledge/files?status=refused&after=knowledge%2Fshared%2Fa+b.md'],
      ['POST', '/admin/v1/knowledge/files/f1/check-again'],
    ]);
  });

  it('lists tickets that wait and sends a decision', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('{"approvals":[]}'))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const client = createClient('', () => null);
    expect(await client.listApprovals()).toEqual([]);
    await client.decide('r1', 'approve');

    expect(fetch.mock.calls.map(([url, init]) => [init?.method, url, init?.body])).toEqual([
      ['GET', '/admin/v1/agents/approvals', undefined],
      ['POST', '/admin/v1/agents/approvals/r1', '{"decision":"approve"}'],
    ]);
  });

  it('lists agent runs, sending only the filters that are set', async () => {
    const page = { runs: [], next_before: null };
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(new Response(JSON.stringify(page))));

    const client = createClient('', () => null);
    expect(await client.listRuns({ status: '', teamId: '', before: '' })).toEqual(page);
    await client.listRuns({ status: 'failed', teamId: 't1', before: 'r1' });

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/admin/v1/agents/runs?',
      '/admin/v1/agents/runs?status=failed&team_id=t1&before=r1',
    ]);
  });

  it('reports an unreachable API and a body that is not JSON', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('offline'));
    await expect(createClient('', () => 't').keysLastUsed()).rejects.toMatchObject({
      status: 0,
      code: 'network_error',
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('bad gateway', { status: 502 }));
    await expect(createClient('', () => 't').listKeys('t1')).rejects.toMatchObject({
      status: 502,
      code: 'unknown_error',
    });
  });
});
