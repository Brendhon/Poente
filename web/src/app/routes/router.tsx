import { createBrowserRouter } from 'react-router-dom';
import { SignInPage } from '@/features/auth';
import { TripsDashboardPage } from '@/features/trips';
import { AppLayout } from '@/layouts/AppLayout';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { ROUTES } from '@/shared/routes/routes';
import { RequireAuth } from '@/shared/session';
import { lazyWithRetry } from './lazy-with-retry';

const CreateTripPage = lazyWithRetry(() =>
  import('@/features/trips/pages/CreateTripPage').then((mod) => ({
    default: mod.CreateTripPage,
  })),
);

const TripWorkspacePage = lazyWithRetry(() =>
  import('@/features/trips/pages/TripWorkspacePage').then((mod) => ({
    default: mod.TripWorkspacePage,
  })),
);

const TripSettingsPage = lazyWithRetry(() =>
  import('@/features/trips/pages/TripSettingsPage').then((mod) => ({
    default: mod.TripSettingsPage,
  })),
);

const CreateActivityPage = lazyWithRetry(() =>
  import('@/features/trips/pages/CreateActivityPage').then((mod) => ({
    default: mod.CreateActivityPage,
  })),
);

const EditActivityPage = lazyWithRetry(() =>
  import('@/features/trips/pages/EditActivityPage').then((mod) => ({
    default: mod.EditActivityPage,
  })),
);

export const router = createBrowserRouter([
  {
    path: ROUTES.login,
    element: <SignInPage />,
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: ROUTES.home, element: <TripsDashboardPage /> },
          { path: ROUTES.tripNew, element: <CreateTripPage /> },
          { path: ROUTES.tripDetailsPattern, element: <TripWorkspacePage /> },
          { path: ROUTES.tripEditPattern, element: <TripSettingsPage /> },
          { path: ROUTES.activityNewPattern, element: <CreateActivityPage /> },
          { path: ROUTES.activityEditPattern, element: <EditActivityPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
