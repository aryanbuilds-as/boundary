import React from 'react';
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
} from 'lucide-react';
import { useAuth } from '../../store/AuthContext.jsx';

export function DashboardLayout({ title, subtitle, actions = null, children }) {
  const { user, permissions, logout } = useAuth();
  const navigate = useNavigate();

  const items = [
    { to: '/admin', label: 'Admin Dashboard', icon: LayoutDashboard, end: true },
    { to: '/admin/tournaments/new', label: 'Create Tournament', icon: Trophy },
    { to: '/scorer', label: 'Scorer Matches', icon: ClipboardList },
    { to: '/player/dashboard', label: 'Player Dashboard', icon: User },
    { to: '/admin/activity', label: 'Audit History', icon: Activity },
    ...(permissions?.isPlatformAdmin ? [{ to: '/platform-admin', label: 'Platform Admin', icon: Shield }] : []),
    { to: '/notifications', label: 'Notifications', icon: Bell },
    { to: '/settings', label: 'Account Settings', icon: Settings },
  ];

  return (
    <div className="flex min-h-screen bg-[#FBF9FC]">
      <aside className="hidden w-64 shrink-0 border-r border-[#C4C6CF] bg-[#0F2544] text-white lg:flex lg:flex-col">
        <div className="flex h-16 items-center gap-2.5 border-b border-white/15 px-5">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#BE123C] text-sm font-bold">B</span>
            <span className="font-[Alata] text-xl">Boundary</span>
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
                  `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${isActive ? 'bg-white/15 text-white' : 'text-[#D6E3FF] hover:bg-white/10 hover:text-white'}`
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
          <div className="truncate text-xs text-[#D6E3FF]">@{user?.username}</div>
          <button
            onClick={async () => {
              await logout();
              navigate('/');
            }}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#C4C6CF] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="inline-flex items-center gap-1 rounded-lg border border-[#C4C6CF] px-2.5 py-1.5 text-xs font-semibold text-[#0F2544] hover:bg-[#F5F3F6] lg:hidden">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Site</span>
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-xl text-[#0F2544]">{title}</h1>
              {subtitle && <p className="truncate text-xs text-[#44474E]">{subtitle}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {actions}
            <Link to="/" className="hidden rounded-lg border border-[#C4C6CF] px-3 py-1.5 text-xs font-semibold text-[#0F2544] hover:bg-[#F5F3F6] lg:inline-flex">
              Public Site
            </Link>
          </div>
        </header>

        {/* Mobile quick nav */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-[#E3E2E5] bg-[#F5F3F6] px-4 py-2 lg:hidden">
          {items.slice(0, 6).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${isActive ? 'bg-[#0F2544] text-white' : 'bg-white text-[#44474E] border border-[#C4C6CF]'}`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
