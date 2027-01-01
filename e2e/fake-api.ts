import type { Page, Route } from '@playwright/test';

// An in-memory admin API with the service's paths and answer shapes, for
// runs without a stack.
interface Team {
  id: string;
  slug: string;
  name: string;
  rps: number;
  burst: number;
  budget_micros: number;
  created_at: string;
  archived_at?: string;
}

interface Key {
  id: string;
  team_id: string;
  name: string;
  prefix: string;
  active: boolean;
  created_at: string;
  revoked_at?: string;
}

interface Person {
  id: string;
  email: string;
  role?: string;
  status: string;
  added_at: string;
}

export const fakeToken = 'e2e-admin-token';

export async function fakeAdminApi(page: Page): Promise<void> {
  const teams: Team[] = [];
  const keys: Key[] = [];
  const people: Person[] = [];
  const newPassword = new Map<string, string>();
  const links = new Map<string, Person>();
  let signedIn: Person | undefined;
  const files = [
    { key: 'knowledge/shared/leave.md', status: 'ready', reason: null as string | null, passages: 4 },
    { key: 'knowledge/teams/people/pay.docx', status: 'refused', reason: 'a pay column', passages: 0 },
  ].map((file, i) => ({ ...file, id: `file-${i + 1}`, updated_at: new Date().toISOString() }));
  let tickets = [
    {
      run_id: 'run-1',
      team_id: 'support',
      goal: 'Find out why refunds are slow',
      ticket: {
        title: 'Speed up refunds',
        body: 'Refunds take ten days [1].',
        sources: [{ id: 1, document: 'refunds.md', section: 'Refunds', quote: 'ten days' }],
      },
      created_at: new Date().toISOString(),
      decide_by: new Date().toISOString(),
    },
  ];
  const runs: Record<string, unknown>[] = [];
  let next = 1;
  const now = () => new Date().toISOString();
  const json = (route: Route, status: number, body: unknown) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

  await page.route('**/admin/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^.*\/admin\/v1/, '');
    const method = request.method();
    const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
    let match: RegExpExecArray | null;

    if (path === '/sign-up') {
      const email = String(body.email);
      people.push({ id: `person-${next++}`, email, status: 'waiting', added_at: now() });
      newPassword.set(email, String(body.password));
      return route.fulfill({ status: 202 });
    }
    if (path === '/sign-in') {
      const person = people.find((candidate) => candidate.email === body.email);
      if (!person || newPassword.get(person.email) !== body.password) {
        return json(route, 401, { error: { code: 'wrong_credentials', message: 'wrong password' } });
      }
      if (!person.role) return json(route, 403, { error: { code: 'waiting_for_admin', message: 'wait' } });
      signedIn = person;
      return route.fulfill({ status: 204 });
    }
    if (path === '/password') {
      const person = links.get(String(body.secret));
      if (!person) return json(route, 404, { error: { code: 'not_found', message: 'no such link' } });
      links.delete(String(body.secret));
      newPassword.set(person.email, String(body.password));
      return route.fulfill({ status: 204 });
    }
    const { authorization } = request.headers();
    const byToken = authorization === `Bearer ${fakeToken}`;
    if (!byToken && (authorization || !signedIn)) {
      return json(route, 401, { error: { code: 'unauthorized', message: 'sign in' } });
    }
    const role = byToken ? 'admin' : signedIn?.role;
    if (path === '/me') return json(route, 200, byToken ? { role } : { email: signedIn?.email, role });
    if (path === '/sign-out') {
      signedIn = undefined;
      return route.fulfill({ status: 204 });
    }
    // Tickets are for approvers too, but take a person: the token names nobody.
    const mayAct = path.startsWith('/agents/')
      ? !byToken && ['approver', 'admin'].includes(role ?? '')
      : method === 'GET' || role === 'admin';
    if (!mayAct) {
      return json(route, 403, { error: { code: 'forbidden', message: 'only an admin may do this' } });
    }
    if (path === '/people' && method === 'GET') return json(route, 200, { data: people });
    if (path === '/people') {
      const person: Person = {
        id: `person-${next++}`,
        email: String(body.email),
        role: String(body.role),
        status: 'invited',
        added_at: now(),
      };
      people.push(person);
      return json(route, 201, person);
    }
    if ((match = /^\/people\/([^/]+)$/.exec(path)) && method === 'PATCH') {
      const person = people.find((candidate) => candidate.id === match?.[1]);
      if (!person) return json(route, 404, { error: { code: 'not_found', message: 'person not found' } });
      Object.assign(person, { role: String(body.role), status: 'active' });
      return json(route, 200, person);
    }
    if ((match = /^\/people\/([^/]+)\/password-link$/.exec(path))) {
      const person = people.find((candidate) => candidate.id === match?.[1]);
      if (!person) return json(route, 404, { error: { code: 'not_found', message: 'person not found' } });
      const secret = `link-${next++}`;
      links.set(secret, person);
      return json(route, 201, { secret, expires_at: now() });
    }

    if (path === '/teams' && method === 'GET') return json(route, 200, { data: teams });
    if (path === '/teams' && method === 'POST') {
      const team: Team = {
        id: `team-${next++}`,
        slug: String(body.slug),
        name: String(body.name),
        rps: Number(body.rps ?? 10),
        burst: Number(body.burst ?? 20),
        budget_micros: Number(body.budget_micros ?? 0),
        created_at: now(),
      };
      teams.push(team);
      return json(route, 201, team);
    }
    if ((match = /^\/teams\/([^/]+)$/.exec(path)) && method === 'GET') {
      const team = teams.find((candidate) => candidate.id === match?.[1]);
      return team
        ? json(route, 200, team)
        : json(route, 404, { error: { code: 'not_found', message: 'team not found' } });
    }
    if ((match = /^\/teams\/([^/]+)\/keys$/.exec(path))) {
      const teamId = match[1] ?? '';
      if (method === 'GET')
        return json(route, 200, { data: keys.filter((candidate) => candidate.team_id === teamId) });
      const id = `key-${next++}`;
      const key: Key = {
        id,
        team_id: teamId,
        name: String(body.name),
        prefix: `sk-sy-${id}`,
        active: true,
        created_at: now(),
      };
      keys.push(key);
      return json(route, 201, { ...key, key: `sk-sy-${id}-secret-shown-once` });
    }
    if ((match = /^\/keys\/([^/]+)\/revoke$/.exec(path))) {
      const key = keys.find((candidate) => candidate.id === match?.[1]);
      if (!key) return json(route, 404, { error: { code: 'not_found', message: 'key not found' } });
      Object.assign(key, { active: false, revoked_at: now() });
      return json(route, 200, key);
    }
    if (path === '/keys/last-used') return json(route, 200, { data: [] });
    if (path === '/spend/month-to-date') {
      return json(route, 200, {
        team_id: url.searchParams.get('team'),
        month: now().slice(0, 7),
        cost_micros: 0,
      });
    }
    if (path === '/reports/spend')
      return json(route, 200, { group_by: url.searchParams.get('group_by'), data: [] });
    if (path === '/agents/runs') return json(route, 200, { runs, next_before: null });
    if (path === '/agents/approvals') return json(route, 200, { approvals: tickets });
    if ((match = /^\/agents\/approvals\/([^/]+)$/.exec(path)) && method === 'POST') {
      const decided = tickets.find((ticket) => ticket.run_id === match?.[1]);
      tickets = tickets.filter((ticket) => ticket !== decided);
      runs.push({
        id: decided?.run_id,
        team_id: decided?.team_id,
        status: 'succeeded',
        reason: null,
        goal: decided?.goal,
        model: 'smart',
        created_at: now(),
        started_at: now(),
        ended_at: now(),
        steps_taken: 9,
        tokens_used: 700,
        create_ticket: true,
        decision: 'approved',
        decided_by: signedIn?.email,
        ticket_url: 'https://tickets.example/7',
      });
      return route.fulfill({ status: 204 });
    }
    if (path === '/knowledge/files') {
      const status = url.searchParams.get('status');
      const found = files.filter((candidate) => !status || candidate.status === status);
      return json(route, 200, { files: found, next_after: null });
    }
    if ((match = /^\/knowledge\/files\/([^/]+)\/check-again$/.exec(path)) && method === 'POST') {
      const file = files.find((candidate) => candidate.id === match?.[1]);
      if (!file) return json(route, 404, { error: { code: 'not_found', message: 'no such file' } });
      Object.assign(file, { status: 'ready', reason: null, passages: 2 });
      return json(route, 202, null);
    }
    return json(route, 404, { error: { code: 'not_found', message: `no fake for ${method} ${path}` } });
  });
}
