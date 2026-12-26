import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, X, Search, Bell, LogOut, Shield, ClipboardList, User, Home, Radio, Trophy, BarChart3 } from 'lucide-react';
import { useAuth } from '../../store/AuthContext.jsx';

export function PublicLayout({ children }) {
  const { user, permissions, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const onSearch = (e) => {
    e.preventDefault();
    if (query.trim()) {
      navigate(`/tournaments?q=${encodeURIComponent(query.trim())}`);
      setMenuOpen(false);
    }
  };

  const navLinks = [
    { to: '/', label: 'Home' },
    { to: '/live', label: 'Live Matches' },
    { to: '/tournaments', label: 'Tournaments' },
    { to: '/rankings', label: 'Rankings' },
    { to: '/nrr-calculator', label: 'NRR Calculator' },
  ];

  const bottomLinks = [
    { to: '/', label: 'Home', icon: Home, end: true },
    { to: '/live', label: 'Live', icon: Radio },
    { to: '/tournaments', label: 'Events', icon: Trophy },
    { to: '/rankings', label: 'Stats', icon: BarChart3 },
  ];

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#FBF9FC]">
      <header className="safe-top sticky top-0 z-40 border-b border-[#C4C6CF] bg-[#0F2544] text-white">
        <div className="mx-auto flex h-14 sm:h-16 max-w-[1440px] items-center justify-between gap-3 px-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6 min-w-0">
            <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight shrink-0">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#BE123C] text-sm font-bold">
                B
              </span>
              <span className="font-[Alata] text-xl">Boundary</span>
            </Link>
            <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
              {navLinks.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.to === '/'}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-white/15 text-white' : 'text-[#D6E3FF] hover:bg-white/10 hover:text-white'}`
                  }
                >
                  {n.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <form onSubmit={onSearch} className="hidden flex-1 max-w-xs lg:flex items-center relative">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#D6E3FF]/70" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tournaments, teams..."
              className="w-full rounded-lg border border-white/20 bg-white/10 py-1.5 pl-9 pr-3 text-sm text-white placeholder-[#D6E3FF]/70 focus:bg-white/15"
            />
          </form>

          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <>
                <Link to="/admin" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-[#D6E3FF] hover:bg-white/10 hover:text-white">
                  <Shield className="h-4 w-4" />
                  <span>Admin</span>
                </Link>
                {permissions?.assignedScorerMatchIds?.length > 0 && (
                  <Link to="/scorer" className="inline-flex items-center gap-1.5 rounded-lg bg-[#076C50] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#05523D]">
                    <ClipboardList className="h-4 w-4" />
                    <span>Scorer</span>
                  </Link>
                )}
                {permissions?.linkedPlayerProfile && (
                  <Link to="/player/dashboard" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-[#D6E3FF] hover:bg-white/10">
                    <User className="h-4 w-4" />
                    <span>Player</span>
                  </Link>
                )}
                <Link to="/notifications" aria-label="Notifications" className="rounded-lg p-2 text-[#D6E3FF] hover:bg-white/10">
                  <Bell className="h-4 w-4" />
                </Link>
                <button
                  onClick={async () => {
                    await logout();
                    navigate('/');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/10 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign out</span>
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="rounded-lg px-3 py-1.5 text-sm font-semibold text-white hover:bg-white/10">
                  Log in
                </Link>
                <Link to="/register" className="rounded-lg bg-[#BE123C] px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-[#9F1239]">
                  Register
                </Link>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 md:hidden">
            {user && (
              <Link to="/notifications" aria-label="Notifications" className="rounded-lg p-2 text-[#D6E3FF] hover:bg-white/10">
                <Bell className="h-5 w-5" />
              </Link>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
              className="rounded-lg p-2 text-white hover:bg-white/10 cursor-pointer"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-white/15 bg-[#001028] px-4 py-3 md:hidden space-y-2">
            <form onSubmit={onSearch} className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#D6E3FF]/70" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tournaments, teams..."
                className="w-full rounded-lg border border-white/20 bg-white/10 py-2 pl-9 pr-3 text-white placeholder-[#D6E3FF]/70 focus:bg-white/15"
              />
            </form>
            <div className="space-y-0.5">
              {navLinks.map((n) => (
                <Link key={n.to} to={n.to} onClick={() => setMenuOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-[#D6E3FF] hover:bg-white/10">
                  {n.label}
                </Link>
              ))}
            </div>
            <div className="border-t border-white/15 pt-2 space-y-0.5">
              {user ? (
                <>
                  <Link to="/admin" onClick={() => setMenuOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-white hover:bg-white/10">Admin Workspace</Link>
                  <Link to="/scorer" onClick={() => setMenuOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-white hover:bg-white/10">Scorer Dashboard</Link>
                  <Link to="/player/dashboard" onClick={() => setMenuOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-white hover:bg-white/10">Player Dashboard</Link>
                  <Link to="/notifications" onClick={() => setMenuOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-white hover:bg-white/10">Notifications</Link>
                  <Link to="/settings" onClick={() => setMenuOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-white hover:bg-white/10">Account Settings</Link>
                  <button
                    onClick={async () => {
                      await logout();
                      setMenuOpen(false);
                      navigate('/');
                    }}
                    className="w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-[#FFE4E6] hover:bg-white/10 cursor-pointer"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <div className="flex gap-2 pt-1">
                  <Link to="/login" onClick={() => setMenuOpen(false)} className="flex-1 rounded-lg border border-white/25 px-3 py-2.5 text-center text-sm font-semibold text-white">Log in</Link>
                  <Link to="/register" onClick={() => setMenuOpen(false)} className="flex-1 rounded-lg bg-[#BE123C] px-3 py-2.5 text-center text-sm font-semibold text-white">Register</Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-3.5 py-4 sm:px-6 sm:py-6 lg:px-8">{children}</main>

      <footer className="border-t border-[#C4C6CF] bg-white pb-20 md:pb-0">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-5 text-sm text-[#44474E] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 font-semibold text-[#0F2544]">
            <span className="flex h-6 w-6 items-center justify-center rounded bg-[#BE123C] text-xs font-bold text-white">B</span>
            <span>Boundary Cricket Platform</span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs sm:text-sm">
            <Link to="/live" className="hover:text-[#0F2544]">Live Matches</Link>
            <Link to="/tournaments" className="hover:text-[#0F2544]">Tournaments</Link>
            <Link to="/rankings" className="hover:text-[#0F2544]">Rankings</Link>
            <Link to="/nrr-calculator" className="hover:text-[#0F2544]">NRR Calculator</Link>
            <Link to="/login" className="hover:text-[#0F2544]">Log in</Link>
          </div>
        </div>
      </footer>

      {/* Mobile bottom tab bar (Android & iPhone thumb navigation) */}
      <nav
        aria-label="Mobile quick navigation"
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-[#C4C6CF] bg-white/95 backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-5">
          {bottomLinks.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold transition-colors ${isActive ? 'text-[#0F2544]' : 'text-[#74777E]'}`
                }
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold cursor-pointer ${menuOpen ? 'text-[#BE123C]' : 'text-[#74777E]'}`}
          >
            {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
