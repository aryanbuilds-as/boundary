import React from 'react';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary: 'bg-[#0F2544] text-white hover:bg-[#001028] border border-transparent',
  secondary: 'bg-[#FFFFFF] text-[#0F2544] border border-[#C4C6CF] hover:bg-[#F5F3F6]',
  emerald: 'bg-[#076C50] text-white hover:bg-[#05523D] border border-transparent',
  ghost: 'bg-transparent text-[#0F2544] hover:bg-[#EFEDF0] border border-transparent',
  destructive: 'bg-[#BE123C] text-white hover:bg-[#9F1239] border border-transparent',
};

const SIZES = {
  sm: 'px-3 py-1.5 text-xs min-h-[34px]',
  md: 'px-4 py-2 text-sm min-h-[40px]',
  lg: 'px-5 py-2.5 text-base min-h-[46px]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  children,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors duration-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
