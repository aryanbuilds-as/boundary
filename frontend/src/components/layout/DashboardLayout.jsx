import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Trophy,
  ClipboardList,
  User,
  Activity,
  Shield,
  Settings,
  Bell,
  LogOut,
  ArrowLeft,
  Menu,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../store/AuthContext.jsx';

export function DashboardLayout({ title, subtitle, actions = null, children }) {
  const { user, permissions, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const navigate = useNavigate();

  const items = [
    { to: '/admin', label: 'Admin Dashboard', icon: LayoutDashboard, end: true },
    { to: '/admin/matches/new', label: 'Quick Single Match', icon: Zap },
    { to: '/admin/tournaments/new', label: 'Create Tournament', icon: Trophy },
    { to: '/scorer', label: 'Scorer Matches', icon: ClipboardList },
    { to: '/player/dashboard', label: 'Player Dashboard', icon: User },
    { to: '/admin/activity', label: 'Audit History', icon: Activity },
    ...(permissions?.isPlatformAdmin ? [{ to: '/platform-admin', label: 'Platform Admin', icon: Shield }] : []),
    { to: '/notifications', label: 'Notifications', icon: Bell },
    { to: '/settings', label: 'Account Settings', icon: Settings },
  ];

  const handleLogout = async () => {
    await logout();
    setDrawerOpen(false);
    navigate('/');
  };

  return (
    <div className="flex min-h-[100dvh] bg-[#FFF8F3]">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[#E5D8C6] bg-gradient-to-b from-[#230E36] via-[#2A1742] to-[#581C4C] text-white lg:flex lg:flex-col">
        <div className="flex h-16 items-center gap-2.5 border-b border-white/15 px-5">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#FBBF24] to-[#C92347] text-sm font-bold text-white shadow-sm">B</span>
            <span className="font-[Fredoka] text-xl font-semibold">Boundary</span>
          </Link>
        </div>
        <nav className="flex-1 space-y-1 p-3" aria-label="Workspace navigation">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-full px-3.5 py-2.5 text-sm font-semibold transition-colors ${isActive ? 'bg-white/20 text-white shadow-sm' : 'text-[#FDE68A]/90 hover:bg-white/10 hover:text-white'}`
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
        <div className="border-t border-white/15 p-4 text-sm">
          <div className="truncate font-semibold text-white">{user?.name}</div>
          <div className="truncate text-xs text-[#FDE68A]">@{user?.username}</div>
          <button
            onClick={handleLogout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-white/25 px-3 py-1.5 text-xs font-semibold hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Workspace menu">
          <div className="fixed inset-0 bg-black/50" onClick={() => setDrawerOpen(false)} />
          <aside className="safe-top safe-bottom relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-gradient-to-b from-[#230E36] via-[#2A1742] to-[#581C4C] text-white shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-white/15 px-4">
              <Link to="/" onClick={() => setDrawerOpen(false)} className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#FBBF24] to-[#C92347] text-sm font-bold text-white">B</span>
                <span className="font-[Fredoka] text-xl font-semibold">Boundary</span>
              </Link>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
                className="rounded-full p-2 text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto space-y-1 p-3">
              {items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setDrawerOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-full px-3.5 py-2.5 text-sm font-semibold ${isActive ? 'bg-white/20 text-white' : 'text-[#FDE68A]/90 hover:bg-white/10 hover:text-white'}`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
              <Link
                to="/"
                onClick={() => setDrawerOpen(false)}
                className="mt-2 flex items-center gap-2.5 rounded-full border border-white/25 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                <span>Back to Public Site</span>
              </Link>
            </nav>
            <div className="border-t border-white/15 p-4 text-sm">
              <div className="truncate font-semibold text-white">{user?.name}</div>
              <div className="truncate text-xs text-[#FDE68A]">@{user?.username}</div>
              <button
                onClick={handleLogout}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-white/25 px-3 py-2 text-xs font-semibold hover:bg-white/10 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="safe-top sticky top-0 z-30 border-b border-[#E5D8C6] bg-white/95 backdrop-blur-md px-3.5 py-2.5 sm:px-6 lg:py-0">
          <div className="flex min-h-11 lg:h-16 flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open workspace menu"
                className="rounded-full border border-[#E5D8C6] p-2 text-[#2A1742] hover:bg-[#FFF2E1] lg:hidden cursor-pointer shrink-0"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-lg sm:text-xl text-[#2A1742]">{title}</h1>
                {subtitle && <p className="truncate text-xs text-[#44474E]">{subtitle}</p>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {actions}
              <Link to="/" className="hidden rounded-full border border-[#E5D8C6] px-3.5 py-1.5 text-xs font-semibold text-[#2A1742] hover:bg-[#FFF2E1] lg:inline-flex">
                Public Site
              </Link>
            </div>
          </div>
        </header>

        {/* Mobile quick nav strip (all routes scrollable) */}
        <div className="no-scrollbar scroll-x-touch flex gap-1.5 border-b border-[#E5D8C6] bg-[#FFF2E1] px-3.5 py-2 lg:hidden">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${isActive ? 'bg-gradient-to-r from-[#230E36] to-[#6B1253] text-white' : 'bg-white text-[#44474E] border border-[#E5D8C6]'}`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </div>

        <main className="safe-bottom flex-1 p-3.5 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
