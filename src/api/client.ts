// A typed client for the admin API (/admin/v1), which the edge splits
// between the services: teams, keys and people go to team-manager, spend and
// reports to usage-ledger, files to knowledge-base, approvals and
// agent runs to agent-runner. Types come from each service's OpenAPI document (npm run
// gen:api).
import type { components as agentRunner } from './agent-runner-schema';
import type { components as knowledgeBase } from './knowledge-base-schema';
import type { components as teamManager } from './team-manager-schema';
import type { components as usageLedger } from './usage-ledger-schema';

type TeamManagerSchemas = teamManager['schemas'];
type UsageLedgerSchemas = usageLedger['schemas'];
type KnowledgeBaseSchemas = knowledgeBase['schemas'];
type AgentRunnerSchemas = agentRunner['schemas'];
export type Team = TeamManagerSchemas['Team'];
export type APIKey = TeamManagerSchemas['APIKey'];
export type CreateTeamRequest = TeamManagerSchemas['CreateTeamRequest'];
export type UpdateTeamRequest = TeamManagerSchemas['UpdateTeamRequest'];
export type IssueKeyRequest = TeamManagerSchemas['IssueKeyRequest'];
export type Me = TeamManagerSchemas['Me'];
export type Person = TeamManagerSchemas['Person'];
export type Role = NonNullable<Person['role']>;
export type Credentials = TeamManagerSchemas['Credentials'];
export type PasswordLink = TeamManagerSchemas['PasswordLink'];
export type MonthSpend = UsageLedgerSchemas['MonthSpend'];
export type SpendReport = UsageLedgerSchemas['SpendReport'];
export type SpendTotal = UsageLedgerSchemas['SpendTotal'];
export type KeyActivity = UsageLedgerSchemas['KeyActivity'];
export type KnowledgeFile = KnowledgeBaseSchemas['FileBody'];
export type KnowledgeFiles = KnowledgeBaseSchemas['FilesBody'];
export type FileStatus = KnowledgeBaseSchemas['Status'];
export type WaitingTicket = AgentRunnerSchemas['WaitingTicketBody'];
export type Choice = AgentRunnerSchemas['Choice'];
export type AgentRun = AgentRunnerSchemas['RecordedRunBody'];
export type AgentRuns = AgentRunnerSchemas['HistoryBody'];
export type RunStatus = AgentRunnerSchemas['Status'];
export type GroupBy = 'team' | 'model' | 'day';

/** An error the admin API answered with, or a failure to reach it. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }

  /**
   * Per-field messages from a 400. The service lists one problem per line
   * as `field: message`, the first line prefixed by the operation
   * (`create team: slug: ...`).
   */
  fieldErrors(): Record<string, string> {
    const fields: Record<string, string> = {};
    if (this.status !== 400) return fields;
    for (const line of this.message.split('\n')) {
      const match = /(?:^|: )([a-z_]+): (.+)$/.exec(line);
      if (match?.[1] && match[2]) fields[match[1]] = match[2];
    }
    return fields;
  }
}

/** A newly issued key: its record and the secret, shown only once. */
export interface IssuedKey {
  key: APIKey;
  plaintext: string;
}

export interface Client {
  /** Who is signed in. */
  me: () => Promise<Me>;
  /** Asks for access; an admin has to let the person in. */
  signUp: (credentials: Credentials) => Promise<void>;
  signIn: (credentials: Credentials) => Promise<void>;
  choosePassword: (choice: { secret: string; password: string }) => Promise<void>;
  signOut: () => Promise<void>;
  listPeople: () => Promise<Person[]>;
  addPerson: (person: { email: string; role: Role }) => Promise<Person>;
  changeRole: (id: string, role: Role) => Promise<Person>;
  createPasswordLink: (id: string) => Promise<PasswordLink>;
  removePerson: (id: string) => Promise<void>;
  listTeams: () => Promise<Team[]>;
  getTeam: (id: string) => Promise<Team>;
  createTeam: (team: CreateTeamRequest) => Promise<Team>;
  updateTeam: (id: string, changes: UpdateTeamRequest) => Promise<Team>;
  archiveTeam: (id: string) => Promise<Team>;
  listKeys: (teamId: string) => Promise<APIKey[]>;
  createKey: (teamId: string, key: IssueKeyRequest) => Promise<IssuedKey>;
  revokeKey: (id: string) => Promise<APIKey>;
  monthToDate: (teamId: string, month?: string) => Promise<MonthSpend>;
  spendReport: (from: string, to: string, groupBy: GroupBy) => Promise<SpendReport>;
  keysLastUsed: () => Promise<KeyActivity[]>;
  /** The files whose key follows after, some at a time. */
  listFiles: (status: FileStatus | undefined, after: string) => Promise<KnowledgeFiles>;
  checkFileAgain: (id: string) => Promise<void>;
  /** The agents' tickets that wait for a decision, the oldest first. */
  listApprovals: () => Promise<WaitingTicket[]>;
  decide: (runId: string, decision: Choice) => Promise<void>;
  /** The agents' runs that follow before, the newest first; an empty filter leaves nothing out. */
  listRuns: (wanted: { status: RunStatus | ''; teamId: string; before: string }) => Promise<AgentRuns>;
}

/**
 * createClient talks to the admin API at baseUrl with the admin token
 * getToken returns; without one, the browser sends the session cookie.
 */
export function createClient(baseUrl: string, getToken: () => string | null): Client {
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    let response: Response;
    try {
      response = await fetch(`${baseUrl}/admin/v1${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, 'network_error', 'The admin API could not be reached.');
    }
    const payload: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const error = (payload as TeamManagerSchemas['ErrorResponse'] | undefined)?.error;
      throw new ApiError(
        response.status,
        error?.code ?? 'unknown_error',
        error?.message ?? `The admin API answered ${response.status}.`,
      );
    }
    return payload as T;
  }

  const id = encodeURIComponent;
  return {
    me: () => call('GET', '/me'),
    signUp: (credentials) => call('POST', '/sign-up', credentials),
    signIn: (credentials) => call('POST', '/sign-in', credentials),
    choosePassword: (choice) => call('POST', '/password', choice),
    signOut: () => call('POST', '/sign-out'),
    listPeople: async () => (await call<TeamManagerSchemas['PersonList']>('GET', '/people')).data ?? [],
    addPerson: (person) => call('POST', '/people', person),
    changeRole: (personId, role) => call('PATCH', `/people/${id(personId)}`, { role }),
    createPasswordLink: (personId) => call('POST', `/people/${id(personId)}/password-link`),
    removePerson: (personId) => call('POST', `/people/${id(personId)}/remove`),
    listTeams: async () => (await call<TeamManagerSchemas['TeamList']>('GET', '/teams')).data ?? [],
    getTeam: (teamId) => call('GET', `/teams/${id(teamId)}`),
    createTeam: (team) => call('POST', '/teams', team),
    updateTeam: (teamId, changes) => call('PATCH', `/teams/${id(teamId)}`, changes),
    archiveTeam: (teamId) => call('POST', `/teams/${id(teamId)}/archive`),
    listKeys: async (teamId) =>
      (await call<TeamManagerSchemas['APIKeyList']>('GET', `/teams/${id(teamId)}/keys`)).data ?? [],
    createKey: async (teamId, key) => {
      const { key: plaintext = '', ...record } = await call<TeamManagerSchemas['IssuedAPIKey']>(
        'POST',
        `/teams/${id(teamId)}/keys`,
        key,
      );
      return { key: record, plaintext };
    },
    revokeKey: (keyId) => call('POST', `/keys/${id(keyId)}/revoke`),
    monthToDate: (teamId, month) => {
      const query = new URLSearchParams({ team: teamId });
      if (month) query.set('month', month);
      return call('GET', `/spend/month-to-date?${query.toString()}`);
    },
    spendReport: (from, to, groupBy) =>
      call('GET', `/reports/spend?${new URLSearchParams({ from, to, group_by: groupBy }).toString()}`),
    keysLastUsed: async () =>
      (await call<UsageLedgerSchemas['KeyActivityList']>('GET', '/keys/last-used')).data ?? [],
    listFiles: (status, after) => {
      const query = new URLSearchParams();
      if (status) query.set('status', status);
      if (after) query.set('after', after);
      return call('GET', `/knowledge/files?${query.toString()}`);
    },
    checkFileAgain: (fileId) => call('POST', `/knowledge/files/${id(fileId)}/check-again`),
    listApprovals: async () =>
      (await call<AgentRunnerSchemas['ApprovalsBody']>('GET', '/agents/approvals')).approvals,
    decide: (runId, decision) => call('POST', `/agents/approvals/${id(runId)}`, { decision }),
    listRuns: ({ status, teamId, before }) => {
      const query = new URLSearchParams();
      if (status) query.set('status', status);
      if (teamId) query.set('team_id', teamId);
      if (before) query.set('before', before);
      return call('GET', `/agents/runs?${query.toString()}`);
    },
  };
}
