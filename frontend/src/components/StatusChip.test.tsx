import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusChip } from './StatusChip';

describe('StatusChip', () => {
  it('renders known charger and booking states in readable form', () => {
    const { rerender } = render(<StatusChip status="UNDER_MAINTENANCE" />);
    expect(screen.getByText('UNDER MAINTENANCE')).toBeInTheDocument();
    rerender(<StatusChip status="NO_SHOW" />);
    expect(screen.getByText('NO SHOW')).toBeInTheDocument();
  });

  it('renders an unknown state safely without crashing', () => {
    render(<StatusChip status="CUSTOM_STATE" />);
    expect(screen.getByText('CUSTOM STATE')).toBeInTheDocument();
  });
});
