import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import { SessionProvider } from './auth/SessionContext.js';
import { routes } from './routing/routes.js';

const router = createBrowserRouter(routes);

export function App() {
  return (
    <SessionProvider>
      <RouterProvider router={router} />
    </SessionProvider>
  );
}
