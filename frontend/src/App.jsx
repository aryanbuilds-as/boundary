import React from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './store/AuthContext.jsx';
import { LoadingSkeleton } from './components/common/UIStates.jsx';

// Public
import { HomePage } from './pages/public/HomePage.jsx';
import { LiveMatchesPage } from './pages/public/LiveMatchesPage.jsx';
import { TournamentsPage } from './pages/public/TournamentsPage.jsx';
import { TournamentDetailPage } from './pages/public/TournamentDetailPage.jsx';
import { MatchCentrePage } from './pages/public/MatchCentrePage.jsx';
import { PlayerProfilePage } from './pages/public/PlayerProfilePage.jsx';
import { TeamProfilePage } from './pages/public/TeamProfilePage.jsx';
import { RankingsPage } from './pages/public/RankingsPage.jsx';
import { TeamTournamentDetailPage } from './pages/public/TeamTournamentDetailPage.jsx';
import { NrrCalculatorPage } from './pages/public/NrrCalculatorPage.jsx';
import { NrrPredictionPage } from './pages/public/NrrPredictionPage.jsx';
import { LoginPage } from './pages/public/LoginPage.jsx';
import { RegisterPage } from './pages/public/RegisterPage.jsx';

// Authenticated workspaces
import { PlayerDashboardPage } from './pages/player/PlayerDashboardPage.jsx';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage.jsx';
import { CreateTournamentPage } from './pages/admin/CreateTournamentPage.jsx';
import { QuickMatchPage } from './pages/admin/QuickMatchPage.jsx';
import { ManageTournamentPage } from './pages/admin/ManageTournamentPage.jsx';
import { MatchAdminPage } from './pages/admin/MatchAdminPage.jsx';
import { ActivityHistoryPage } from './pages/admin/ActivityHistoryPage.jsx';
import { PlatformAdminPage } from './pages/admin/PlatformAdminPage.jsx';
import { ScorerDashboardPage } from './pages/scorer/ScorerDashboardPage.jsx';
import { ScoringWorkspacePage } from './pages/scorer/ScoringWorkspacePage.jsx';
import { NotificationsPage } from './pages/shared/NotificationsPage.jsx';
import { SettingsPage } from './pages/shared/SettingsPage.jsx';

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="mx-auto max-w-2xl p-8"><LoadingSkeleton rows={4} /></div>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      {/* Public routes */}
      <Route path="/" element={<HomePage />} />
      <Route path="/live" element={<LiveMatchesPage />} />
      <Route path="/tournaments" element={<TournamentsPage />} />
      <Route path="/tournaments/:slug" element={<TournamentDetailPage />} />
      <Route path="/tournaments/:slug/teams/:teamId" element={<TeamTournamentDetailPage />} />
      <Route path="/tournaments/:slug/nrr-prediction" element={<NrrPredictionPage />} />
      <Route path="/nrr-calculator" element={<NrrCalculatorPage />} />
      <Route path="/matches/:matchId" element={<MatchCentrePage />} />
      <Route path="/players/:playerId" element={<PlayerProfilePage />} />
      <Route path="/teams/:teamId" element={<TeamProfilePage />} />
      <Route path="/rankings" element={<RankingsPage />} />

      {/* One common login & public registration (USER only; NO forgot-password or reset-password routes) */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* Player */}
      <Route path="/player/dashboard" element={<RequireAuth><PlayerDashboardPage /></RequireAuth>} />

      {/* Tournament Admin */}
      <Route path="/admin" element={<RequireAuth><AdminDashboardPage /></RequireAuth>} />
      <Route path="/admin/tournaments/new" element={<RequireAuth><CreateTournamentPage /></RequireAuth>} />
      <Route path="/admin/matches/new" element={<RequireAuth><QuickMatchPage /></RequireAuth>} />
      <Route path="/admin/tournaments/:tournamentId" element={<RequireAuth><ManageTournamentPage /></RequireAuth>} />
      <Route path="/admin/matches/:matchId" element={<RequireAuth><MatchAdminPage /></RequireAuth>} />
      <Route path="/admin/activity" element={<RequireAuth><ActivityHistoryPage /></RequireAuth>} />

      {/* Platform Admin (internal) */}
      <Route path="/platform-admin" element={<RequireAuth><PlatformAdminPage /></RequireAuth>} />

      {/* Scorer */}
      <Route path="/scorer" element={<RequireAuth><ScorerDashboardPage /></RequireAuth>} />
      <Route path="/scorer/matches/:matchId" element={<RequireAuth><ScoringWorkspacePage /></RequireAuth>} />

      {/* Shared authenticated */}
      <Route path="/notifications" element={<RequireAuth><NotificationsPage /></RequireAuth>} />
      <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
