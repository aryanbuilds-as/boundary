import React from 'react';

export function DeliveryStrip({ deliveries = [] }) {
  if (!deliveries.length) {
    return <p className="text-xs text-[#44474E]">No deliveries recorded yet.</p>;
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Recent deliveries">
      {deliveries.slice(-12).map((d, idx) => {
        let cls = 'bg-[#FAECDB] text-[#211B10] border-[#E5D8C6]';
        if (d.isWicket) cls = 'bg-[#B02D21] text-white border-[#B02D21]';
        else if (d.isSix) cls = 'bg-[#2A1742] text-white border-[#2A1742]';
        else if (d.isFour) cls = 'bg-[#006C4A] text-white border-[#006C4A]';
        else if (d.isExtra) cls = 'bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]';

        return (
          <span
            key={d.deliveryId || `${d.sequenceNumber}-${idx}`}
            title={`Over ${d.overLabel}`}
            className={`inline-flex h-8 min-w-[32px] items-center justify-center rounded-md border px-2 font-[Red_Hat_Mono] text-xs font-semibold tnum ${cls}`}
          >
            {d.badgeLabel}
          </span>
        );
      })}
    </div>
  );
}
