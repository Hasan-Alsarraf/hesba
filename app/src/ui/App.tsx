import { MotionConfig } from 'motion/react';
import { createHashRouter, Navigate, RouterProvider } from 'react-router';
import { LockGate } from './lock/LockGate';
import { ToastProvider } from './components/Toast';
import { GroupsPage } from './groups/GroupsPage';
import { MembersPage } from './members/MembersPage';
import { GroupPage } from './pages/GroupPage';
import { GuidePage } from '../guide/GuidePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RouteErrorPage } from './pages/RouteErrorPage';
import { ReportPage } from './report/ReportPage';
import { SettingsPage } from './settings/SettingsPage';
import { Shell } from './Shell';
import { UpdateBanner } from './update/UpdateBanner';

const router = createHashRouter([
  {
    path: '/',
    element: <Shell />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <GroupsPage /> },
      { path: 'g/:id', element: <Navigate to="expenses" replace /> },
      { path: 'g/:id/expenses', element: <GroupPage tab="expenses" /> },
      { path: 'g/:id/balances', element: <GroupPage tab="balances" /> },
      { path: 'g/:id/settle', element: <GroupPage tab="settle" /> },
      { path: 'g/:id/members', element: <MembersPage /> },
      { path: 'g/:id/report', element: <ReportPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: 'guide', element: <GuidePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export default function App() {
  return (
    // reducedMotion="user": transforms are skipped when the device asks for reduced motion.
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <LockGate>
          <RouterProvider router={router} />
        </LockGate>
        <UpdateBanner />
      </ToastProvider>
    </MotionConfig>
  );
}
