import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import type { RouteObject } from 'react-router';
import { ApiError } from './api/client';
import { ApprovalsPage } from './approvals/ApprovalsPage';
import { FilesPage } from './files/FilesPage';
import { AppShell } from './layout/AppShell';
import { OverviewPage } from './overview/OverviewPage';
import { PeoplePage } from './people/PeoplePage';
import { ReportsPage } from './reports/ReportsPage';
import { RunsPage } from './runs/RunsPage';
import { TeamPage } from './teams/TeamPage';
import { TeamsPage } from './teams/TeamsPage';

/** routes are the console's pages, under AppShell. */
export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <OverviewPage /> },
      { path: 'teams', element: <TeamsPage /> },
      { path: 'teams/:id', element: <TeamPage /> },
      { path: 'reports', element: <ReportsPage /> },
      { path: 'files', element: <FilesPage /> },
      { path: 'approvals', element: <ApprovalsPage /> },
      { path: 'runs', element: <RunsPage /> },
      { path: 'people', element: <PeoplePage /> },
    ],
  },
];

/** newQueryClient signs out when the admin API stops accepting the session. */
export function newQueryClient(onUnauthorized: () => void): QueryClient {
  const onError = (error: Error) => {
    if (error instanceof ApiError && error.status === 401) onUnauthorized();
  };
  return new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: { queries: { retry: 1, staleTime: 10_000 } },
  });
}
