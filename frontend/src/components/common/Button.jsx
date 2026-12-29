import React from 'react';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary: 'bg-gradient-to-r from-[#230E36] to-[#6B1253] text-white hover:from-[#2A1742] hover:to-[#581C4C] border border-transparent shadow-sm',
  secondary: 'bg-[#FFFFFF] text-[#2A1742] border border-[#E5D8C6] hover:bg-[#FFF2E1]',
  emerald: 'bg-[#006C4A] text-white hover:bg-[#05523D] border border-transparent shadow-sm',
  ghost: 'bg-transparent text-[#2A1742] hover:bg-[#FFF2E1] border border-transparent',
  destructive: 'bg-[#B02D21] text-white hover:bg-[#8E120D] border border-transparent shadow-sm',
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
