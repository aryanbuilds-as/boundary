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
    <div className="flex min-h-[100dvh] flex-col bg-[#FFF8F3]">
      <header className="safe-top sticky top-0 z-40 border-b border-[#E5D8C6] bg-white/95 text-[#211B10] backdrop-blur-md">
        <div className="mx-auto flex h-14 sm:h-16 max-w-[1440px] items-center justify-between gap-3 px-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6 min-w-0">
            <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight shrink-0">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#230E36] to-[#6B1253] text-sm font-bold text-white shadow-sm">
                B
              </span>
              <span className="font-[Fredoka] text-xl font-semibold text-[#2A1742]">Boundary</span>
            </Link>
            <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
              {navLinks.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.to === '/'}
                  className={({ isActive }) =>
                    `rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${isActive ? 'bg-gradient-to-r from-[#230E36] to-[#6B1253] text-white shadow-sm' : 'text-[#44474E] hover:bg-[#FFF2E1] hover:text-[#211B10]'}`
                  }
                >
                  {n.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <form onSubmit={onSearch} className="hidden flex-1 max-w-xs lg:flex items-center relative">
            <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#44474E]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tournaments, teams..."
              className="w-full rounded-full border border-[#E5D8C6] bg-[#FFF2E1]/70 py-1.5 pl-9 pr-4 text-sm text-[#211B10] placeholder-[#74777F] focus:bg-white"
            />
          </form>

          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <>
                <Link to="/admin" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[#2A1742] hover:bg-[#FFF2E1]">
                  <Shield className="h-4 w-4" />
                  <span>Admin</span>
                </Link>
                {permissions?.assignedScorerMatchIds?.length > 0 && (
                  <Link to="/scorer" className="inline-flex items-center gap-1.5 rounded-full bg-[#006C4A] px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-[#05523D]">
                    <ClipboardList className="h-4 w-4" />
                    <span>Scorer</span>
                  </Link>
                )}
                {permissions?.linkedPlayerProfile && (
                  <Link to="/player/dashboard" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[#2A1742] hover:bg-[#FFF2E1]">
                    <User className="h-4 w-4" />
                    <span>Player</span>
                  </Link>
                )}
                <Link to="/notifications" aria-label="Notifications" className="rounded-full p-2 text-[#44474E] hover:bg-[#FFF2E1]">
                  <Bell className="h-4 w-4" />
                </Link>
                <button
                  onClick={async () => {
                    await logout();
                    navigate('/');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D8C6] px-3.5 py-1.5 text-sm font-semibold text-[#2A1742] hover:bg-[#FFF2E1] cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign out</span>
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="rounded-full px-3.5 py-1.5 text-sm font-semibold text-[#2A1742] hover:bg-[#FFF2E1]">
                  Log in
                </Link>
                <Link to="/register" className="rounded-full bg-gradient-to-r from-[#230E36] via-[#6B1253] to-[#C92347] px-4 py-1.5 text-sm font-semibold text-white shadow-sm hover:opacity-95">
                  Register
                </Link>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 md:hidden">
            {user && (
              <Link to="/notifications" aria-label="Notifications" className="rounded-full p-2 text-[#2A1742] hover:bg-[#FFF2E1]">
                <Bell className="h-5 w-5" />
              </Link>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
              className="rounded-full p-2 text-[#2A1742] hover:bg-[#FFF2E1] cursor-pointer"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-[#E5D8C6] bg-[#FFF8F3] px-4 py-3 md:hidden space-y-2 shadow-lg">
            <form onSubmit={onSearch} className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#44474E]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tournaments, teams..."
                className="w-full rounded-full border border-[#E5D8C6] bg-white py-2 pl-9 pr-4 text-[#211B10] placeholder-[#74777F]"
              />
            </form>
            <div className="space-y-0.5">
              {navLinks.map((n) => (
                <Link key={n.to} to={n.to} onClick={() => setMenuOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-[#2A1742] hover:bg-[#FFF2E1]">
                  {n.label}
                </Link>
              ))}
            </div>
            <div className="border-t border-[#E5D8C6] pt-2 space-y-0.5">
              {user ? (
                <>
                  <Link to="/admin" onClick={() => setMenuOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-[#2A1742] hover:bg-[#FFF2E1]">Admin Workspace</Link>
                  <Link to="/scorer" onClick={() => setMenuOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-[#2A1742] hover:bg-[#FFF2E1]">Scorer Dashboard</Link>
                  <Link to="/player/dashboard" onClick={() => setMenuOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-[#2A1742] hover:bg-[#FFF2E1]">Player Dashboard</Link>
                  <Link to="/notifications" onClick={() => setMenuOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-[#2A1742] hover:bg-[#FFF2E1]">Notifications</Link>
                  <Link to="/settings" onClick={() => setMenuOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-[#2A1742] hover:bg-[#FFF2E1]">Account Settings</Link>
                  <button
                    onClick={async () => {
                      await logout();
                      setMenuOpen(false);
                      navigate('/');
                    }}
                    className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-[#B02D21] hover:bg-[#FFDAD5]/60 cursor-pointer"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <div className="flex gap-2 pt-1">
                  <Link to="/login" onClick={() => setMenuOpen(false)} className="flex-1 rounded-full border border-[#E5D8C6] bg-white px-3 py-2.5 text-center text-sm font-semibold text-[#2A1742]">Log in</Link>
                  <Link to="/register" onClick={() => setMenuOpen(false)} className="flex-1 rounded-full bg-gradient-to-r from-[#230E36] via-[#6B1253] to-[#C92347] px-3 py-2.5 text-center text-sm font-semibold text-white">Register</Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-3.5 py-4 sm:px-6 sm:py-6 lg:px-8">{children}</main>

      <footer className="border-t border-[#E5D8C6] bg-white pb-20 md:pb-0">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-5 text-sm text-[#44474E] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 font-semibold text-[#2A1742]">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#230E36] to-[#6B1253] text-xs font-bold text-white">B</span>
            <span className="font-[Fredoka]">Boundary Cricket Platform</span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs sm:text-sm">
            <Link to="/live" className="hover:text-[#2A1742]">Live Matches</Link>
            <Link to="/tournaments" className="hover:text-[#2A1742]">Tournaments</Link>
            <Link to="/rankings" className="hover:text-[#2A1742]">Rankings</Link>
            <Link to="/nrr-calculator" className="hover:text-[#2A1742]">NRR Calculator</Link>
            <Link to="/login" className="hover:text-[#2A1742]">Log in</Link>
          </div>
        </div>
      </footer>

      {/* Mobile bottom tab bar (Android & iPhone thumb navigation) */}
      <nav
        aria-label="Mobile quick navigation"
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-[#E5D8C6] bg-white/95 backdrop-blur-md md:hidden"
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
                  `flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold transition-colors ${isActive ? 'text-[#6B1253]' : 'text-[#74777F]'}`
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
            className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold cursor-pointer ${menuOpen ? 'text-[#C92347]' : 'text-[#74777F]'}`}
          >
            {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
