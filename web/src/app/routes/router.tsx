import { createBrowserRouter } from 'react-router-dom';
import { SignInPage } from '@/features/auth';
import { AppLayout } from '@/layouts/AppLayout';
import { HomePage } from '@/pages/HomePage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { ROUTES } from '@/shared/routes/routes';
import { RequireAuth } from '@/shared/session';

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
          { path: ROUTES.home, element: <HomePage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
