import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AppRoutes } from './App';

function renderAt(initialRoute: string) {
  return render(
    <MotionConfig reducedMotion="always">
      <MemoryRouter initialEntries={[initialRoute]}>
        <AppRoutes />
      </MemoryRouter>
    </MotionConfig>,
  );
}

describe('ORDER UP Phase 1 Foundation', () => {
  it('renders the landing page with hero headline, CTA, and interactive preview', () => {
    renderAt('/');

    expect(screen.getByText('Your club.')).toBeInTheDocument();
    expect(screen.getByText('Zero missed orders.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Enter the Kitchen/i })).toBeInTheDocument();
    expect(screen.getByText('Bring every order into one kitchen.')).toBeInTheDocument();
  });

  it('advances an order ticket in the interactive landing preview', () => {
    renderAt('/');

    const startButtons = screen.getAllByRole('button', { name: /Start cooking/i });
    const initialCount = startButtons.length;
    expect(initialCount).toBeGreaterThan(0);

    fireEvent.click(startButtons[0]);

    const updatedButtons = screen.getAllByRole('button', { name: /Start cooking/i });
    expect(updatedButtons.length).toBe(initialCount - 1);
  });

  it('renders the /app shell with VIT Tech Collective workspace and all 6 navigation routes', () => {
    renderAt('/app');

    expect(screen.getAllByText('VIT Tech Collective').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kitchen' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Crew' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kitchen Intelligence' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Message Decoder' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument();
  });

  it('renders Phase 2 and Phase 3 placeholder routes cleanly', () => {
    renderAt('/app/kitchen');
    expect(screen.getByText('Interactive Kitchen Board & Order Management')).toBeInTheDocument();

    renderAt('/app/intelligence');
    expect(screen.getByText('Kitchen Rush & Event Readiness Intelligence')).toBeInTheDocument();
  });
});
