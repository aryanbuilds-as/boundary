import React from 'react';
import {
  Radio,
  Clock,
  CheckCircle2,
  Calendar,
  PauseCircle,
  XCircle,
  AlertTriangle,
  Wifi,
  WifiOff,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';

const CONFIG = {
  LIVE: { label: 'Live', icon: Radio, cls: 'bg-[#FFE4E6] text-[#881337] border-[#FECDD3]' },
  UPCOMING: { label: 'Upcoming', icon: Clock, cls: 'bg-[#DBEAFE] text-[#1E3A8A] border-[#BFDBFE]' },
  SCHEDULED: { label: 'Scheduled', icon: Calendar, cls: 'bg-[#DBEAFE] text-[#1E3A8A] border-[#BFDBFE]' },
  COMPLETED: { label: 'Completed', icon: CheckCircle2, cls: 'bg-[#D1FAE5] text-[#064E3B] border-[#A7F3D0]' },
  INNINGS_BREAK: { label: 'Innings break', icon: PauseCircle, cls: 'bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]' },
  ABANDONED: { label: 'Abandoned', icon: XCircle, cls: 'bg-[#EFEDF0] text-[#44474E] border-[#C4C6CF]' },
  POSTPONED: { label: 'Postponed', icon: AlertTriangle, cls: 'bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]' },
  ONLINE: { label: 'Online', icon: Wifi, cls: 'bg-[#D1FAE5] text-[#064E3B] border-[#A7F3D0]' },
  OFFLINE: { label: 'Offline', icon: WifiOff, cls: 'bg-[#FFE4E6] text-[#881337] border-[#FECDD3]' },
  PENDING: { label: 'Sync pending', icon: Clock, cls: 'bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]' },
  SYNCING: { label: 'Syncing', icon: RefreshCw, cls: 'bg-[#DBEAFE] text-[#1E3A8A] border-[#BFDBFE]' },
  SYNCED: { label: 'Synced', icon: CheckCircle2, cls: 'bg-[#D1FAE5] text-[#064E3B] border-[#A7F3D0]' },
  CONFLICT: { label: 'Conflict detected', icon: AlertTriangle, cls: 'bg-[#FFDAD6] text-[#93000A] border-[#F2B8B5]' },
  ACTIVE: { label: 'Assignment active', icon: ShieldCheck, cls: 'bg-[#D1FAE5] text-[#064E3B] border-[#A7F3D0]' },
  REVOKED: { label: 'Assignment revoked', icon: ShieldOff, cls: 'bg-[#EFEDF0] text-[#44474E] border-[#C4C6CF]' },
  DRAFT: { label: 'Draft', icon: Clock, cls: 'bg-[#EFEDF0] text-[#44474E] border-[#C4C6CF]' },
  PROVISIONAL: { label: 'Provisional', icon: Clock, cls: 'bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]' },
};

export function StatusBadge({ status, label: customLabel, className = '' }) {
  const key = String(status || 'SCHEDULED').toUpperCase();
  const cfg = CONFIG[key] || { label: key.replace(/_/g, ' '), icon: Clock, cls: 'bg-[#EFEDF0] text-[#44474E] border-[#C4C6CF]' };
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${cfg.cls} ${className}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{customLabel || cfg.label}</span>
    </span>
  );
}
