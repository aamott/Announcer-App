import { Link } from 'react-router-dom';
import { EmptyState, Button } from '@announceit/ui';
import { Page } from '../components/Page.js';

export function NotFoundPage() {
  return (
    <Page title="Not found">
      <EmptyState
        title="Page not found"
        description="The page you are looking for does not exist."
        action={
          <Link to="/overview">
            <Button variant="secondary">Back to Overview</Button>
          </Link>
        }
      />
    </Page>
  );
}
