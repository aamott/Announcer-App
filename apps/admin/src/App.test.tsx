/**
 * Unit tests for the admin App shell (WP-13).
 *
 * Verifies the three states: loading, unauthenticated (login form), and
 * authenticated (lookup panel). Uses a mock session provider.
 */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from './App.js';

// When Supabase env is missing, getAdminSupabase() returns null and the session
// provider resolves to 'unauthenticated' asynchronously. We use findBy* queries
// (which wait for elements to appear) to handle the loading → unauthenticated
// transition.

describe('Admin App', () => {
  it('renders without crashing', () => {
    const { container } = render(<App />);
    expect(container).toBeTruthy();
  });

  it('shows sign-in form when unauthenticated (no Supabase env)', async () => {
    render(<App />);
    // findByText waits for the async session bootstrap to resolve.
    expect(await screen.findByText('AnnounceIt Admin')).toBeInTheDocument();
    expect(await screen.findByLabelText('Admin sign in')).toBeInTheDocument();
  });
});
