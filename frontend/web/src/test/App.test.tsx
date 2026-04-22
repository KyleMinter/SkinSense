import { render } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import App from '../App';

/**
 * Smoke test — verifies the app mounts without throwing.
 *
 * To add a test for a new page or component, create a sibling
 * file (e.g. DiagnosePage.test.tsx) and follow this pattern:
 *
 *   import { render, screen } from '@testing-library/react';
 *   import { it, expect } from 'vitest';
 *
 *   it('renders the heading', () => {
 *     render(<DiagnosePage />);
 *     expect(screen.getByRole('heading')).toBeInTheDocument();
 *   });
 */
describe('App', () => {
  it('renders without crashing', () => {
    render(<App />);
    expect(document.body).toBeInTheDocument();
  });
});
