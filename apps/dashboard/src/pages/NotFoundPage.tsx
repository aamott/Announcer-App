import { Link } from 'react-router-dom';
import { EmptyState, buttonVariants } from '@announceit/ui';
import { Page } from '../components/Page.js';

export function NotFoundPage() {
  return (
    <Page title="Not found">
      <EmptyState
        title="Page not found"
        description="The page you are looking for does not exist."
        action={
          // A real link styled as the secondary button: nesting an actual
          // <button> inside <a> is invalid interactive content for AT users.
          <Link to="/overview" className={buttonVariants({ variant: 'secondary' })}>
            Back to Overview
          </Link>
        }
      />
    </Page>
  );
}
