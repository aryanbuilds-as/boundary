import React from 'react';
import { AlertCircle, Inbox, ShieldAlert, X } from 'lucide-react';

export function EmptyState({ icon: Icon = Inbox, title, description, action = null }) {
  return (
    <div className="rounded-xl border border-dashed border-[#E5D8C6] bg-[#FFF2E1] px-6 py-10 text-center">
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white border border-[#E5D8C6]">
        <Icon className="h-5 w-5 text-[#44474E]" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-[#211B10]">{title}</h3>
      {description && <p className="mx-auto mt-1 max-w-md text-sm text-[#44474E]">{description}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function LoadingSkeleton({ rows = 3, className = '' }) {
  return (
    <div className={`space-y-3 ${className}`} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-16 w-full animate-pulse rounded-xl bg-[#FAECDB] border border-[#EDE2D3]" />
      ))}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#F2B8B5] bg-[#FFDAD6] px-4 py-3 text-sm text-[#93000A]">
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button onClick={onRetry} className="font-semibold underline cursor-pointer">
          Retry
        </button>
      )}
    </div>
  );
}

export function PermissionDenied({ message = 'You do not have permission to view or manage this resource.', action = null }) {
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-[#F2B8B5] bg-[#FFFFFF] p-8 text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#FFDAD6]">
        <ShieldAlert className="h-6 w-6 text-[#93000A]" aria-hidden="true" />
      </div>
      <h2 className="text-xl text-[#211B10]">Permission denied</h2>
      <p className="mt-2 text-sm text-[#44474E]">{message}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, maxWidth = 'max-w-lg' }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`safe-bottom max-h-[92dvh] w-full ${maxWidth} overflow-y-auto rounded-t-2xl border border-[#E5D8C6] bg-white shadow-xl sm:rounded-xl`}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[#EDE2D3] bg-white px-4 py-3.5 sm:px-5 sm:py-4">
          <h3 className="min-w-0 truncate text-base sm:text-lg text-[#2A1742]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="shrink-0 rounded-lg p-1.5 text-[#44474E] hover:bg-[#FAECDB] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-4 sm:p-5">{children}</div>
      </div>
    </div>
  );
}
