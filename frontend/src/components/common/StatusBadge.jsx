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
  LIVE: { label: 'Live', icon: Radio, cls: 'bg-[#FFDAD5] text-[#410000] border-[#F6B3AB]' },
  UPCOMING: { label: 'Upcoming', icon: Clock, cls: 'bg-[#E0F2FE] text-[#0C4A6E] border-[#BAE6FD]' },
  SCHEDULED: { label: 'Scheduled', icon: Calendar, cls: 'bg-[#E0F2FE] text-[#0C4A6E] border-[#BAE6FD]' },
  COMPLETED: { label: 'Completed', icon: CheckCircle2, cls: 'bg-[#D1FAE5] text-[#064E3B] border-[#A7F3D0]' },
  INNINGS_BREAK: { label: 'Innings break', icon: PauseCircle, cls: 'bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]' },
  ABANDONED: { label: 'Abandoned', icon: XCircle, cls: 'bg-[#FAECDB] text-[#44474E] border-[#E5D8C6]' },
  POSTPONED: { label: 'Postponed', icon: AlertTriangle, cls: 'bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]' },
  ONLINE: { label: 'Online', icon: Wifi, cls: 'bg-[#D1FAE5] text-[#064E3B] border-[#A7F3D0]' },
  OFFLINE: { label: 'Offline', icon: WifiOff, cls: 'bg-[#FFDAD5] text-[#410000] border-[#F6B3AB]' },
  PENDING: { label: 'Sync pending', icon: Clock, cls: 'bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]' },
  SYNCING: { label: 'Syncing', icon: RefreshCw, cls: 'bg-[#E0F2FE] text-[#0C4A6E] border-[#BAE6FD]' },
  SYNCED: { label: 'Synced', icon: CheckCircle2, cls: 'bg-[#D1FAE5] text-[#064E3B] border-[#A7F3D0]' },
  CONFLICT: { label: 'Conflict detected', icon: AlertTriangle, cls: 'bg-[#FFDAD5] text-[#8E120D] border-[#F6B3AB]' },
  ACTIVE: { label: 'Assignment active', icon: ShieldCheck, cls: 'bg-[#D1FAE5] text-[#064E3B] border-[#A7F3D0]' },
  REVOKED: { label: 'Assignment revoked', icon: ShieldOff, cls: 'bg-[#FAECDB] text-[#44474E] border-[#E5D8C6]' },
  DRAFT: { label: 'Draft', icon: Clock, cls: 'bg-[#FAECDB] text-[#44474E] border-[#E5D8C6]' },
  PROVISIONAL: { label: 'Provisional', icon: Clock, cls: 'bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]' },
};

export function StatusBadge({ status, label: customLabel, className = '' }) {
  const key = String(status || 'SCHEDULED').toUpperCase();
  const cfg = CONFIG[key] || { label: key.replace(/_/g, ' '), icon: Clock, cls: 'bg-[#FAECDB] text-[#44474E] border-[#E5D8C6]' };
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${cfg.cls} ${className}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{customLabel || cfg.label}</span>
    </span>
  );
}
