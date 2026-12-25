import React from 'react';

export function DeliveryStrip({ deliveries = [] }) {
  if (!deliveries.length) {
    return <p className="text-xs text-[#44474E]">No deliveries recorded yet.</p>;
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Recent deliveries">
      {deliveries.slice(-12).map((d, idx) => {
        let cls = 'bg-[#EFEDF0] text-[#1B1B1E] border-[#C4C6CF]';
        if (d.isWicket) cls = 'bg-[#BE123C] text-white border-[#BE123C]';
        else if (d.isSix) cls = 'bg-[#0F2544] text-white border-[#0F2544]';
        else if (d.isFour) cls = 'bg-[#076C50] text-white border-[#076C50]';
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
