import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, test, expect } from 'vitest';
import { AuthProvider } from '../store/AuthContext.jsx';
import { LoginPage } from '../pages/public/LoginPage.jsx';
import { RegisterPage } from '../pages/public/RegisterPage.jsx';
import { LiveMvpLeaderboard } from '../components/match/LiveMvpLeaderboard.jsx';
import { ManOfTheMatchPanel } from '../components/match/ManOfTheMatchPanel.jsx';

describe('Boundary UI rules & components', () => {
  test('Login page has NO forgot-password or reset-password links', () => {
    render(
      <MemoryRouter>
        <AuthProvider><LoginPage /></AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: /log in to boundary/i })).toBeInTheDocument();
    expect(screen.queryByText(/forgot password/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/reset password/i)).not.toBeInTheDocument();
  });

  test('Register page has NO role selector and states account vs player profile separation', () => {
    render(
      <MemoryRouter>
        <AuthProvider><RegisterPage /></AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByText(/standard user account, not a cricket player profile/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/role/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/platform admin/i)).not.toBeInTheDocument();
  });

  test('LiveMvpLeaderboard displays Provisional top-3 and NO Accept Prediction button', () => {
    const sample = {
      formulaVersion: '1.0',
      topThree: [
        { playerId: '1', rank: 1, fullName: 'Arjun Sharma', teamName: 'Royal Strikers', finalScore: 14.5, components: { battingAdjusted: 10.5, bowlingAdjusted: 2, fieldingAdjusted: 2 }, batting: { runs: 52, balls: 30 }, bowling: { wickets: 0, legalBalls: 0, runsConceded: 0 }, fielding: { catches: 1 } },
      ],
    };
    render(<LiveMvpLeaderboard mvpLeaderboard={sample} />);
    expect(screen.getByText(/Live MVP Leaderboard/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Provisional/i).length).toBeGreaterThan(0);
    expect(screen.getByText('Arjun Sharma')).toBeInTheDocument();
    expect(screen.queryByText(/accept prediction/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/awaiting admin confirmation/i)).not.toBeInTheDocument();
  });

  test('ManOfTheMatchPanel shows System-Generated Award without admin approval language', () => {
    const award = {
      awardStatus: 'DECLARED',
      descriptor: 'System-Generated Award',
      source: 'SYSTEM',
      formulaVersion: '1.0',
      finalScore: 18.2,
      winner: {
        fullName: 'Arjun Sharma',
        teamName: 'Royal Strikers',
        finalScore: 18.2,
        batting: { runs: 64, balls: 38 },
        bowling: { wickets: 1, runsConceded: 18 },
        fielding: { catches: 1, stumpings: 0, runOutsDirect: 0, runOutsAssisted: 0 },
        components: { battingAdjusted: 10.2, bowlingAdjusted: 4.5, fieldingAdjusted: 2.0, pressureBonus: 1.5 },
      },
    };
    render(<ManOfTheMatchPanel award={award} />);
    expect(screen.getByText('Man of the Match')).toBeInTheDocument();
    expect(screen.getByText('System-Generated Award')).toBeInTheDocument();
    expect(screen.getByText('Why this player?')).toBeInTheDocument();
    expect(screen.queryByText(/awaiting admin confirmation/i)).not.toBeInTheDocument();
  });
});
