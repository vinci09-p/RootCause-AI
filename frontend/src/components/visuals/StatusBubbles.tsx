interface StatusBubblesProps {
  openCount: number;
  activeInvestigating: number;
  resolvedCount: number;
}

export function StatusBubbles({
  openCount,
  activeInvestigating,
  resolvedCount,
}: StatusBubblesProps) {
  const total = openCount + activeInvestigating + resolvedCount;

  if (total === 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-[#262A38] text-xs text-[#969BAA]">
        No incident status breakdown yet.
      </div>
    );
  }

  const pctResolved = Math.round((resolvedCount / total) * 100);
  const pctInvestigating = Math.round((activeInvestigating / total) * 100);
  const pctOpen = Math.max(0, 100 - pctResolved - pctInvestigating);

  return (
    <div className="flex flex-col items-center justify-center py-2">
      <svg viewBox="0 0 240 165" className="h-44 w-full max-w-[260px]" aria-label="Incident Status Distribution Bubbles">
        {/* Primary largest bubble: Open / Active */}
        <g transform="translate(86, 86)">
          <circle r="54" fill="#EC5A9D" fillOpacity="0.9" />
          <text textAnchor="middle" dy="-2" fill="#FFFFFF" fontSize="20" fontWeight="700">
            {pctOpen}%
          </text>
          <text textAnchor="middle" dy="15" fill="#FFE4F0" fontSize="10" fontWeight="500">
            Open ({openCount})
          </text>
        </g>

        {/* Secondary bubble: Resolved */}
        <g transform="translate(174, 108)">
          <circle r="40" fill="#5865F2" fillOpacity="0.92" />
          <text textAnchor="middle" dy="-2" fill="#FFFFFF" fontSize="15" fontWeight="700">
            {pctResolved}%
          </text>
          <text textAnchor="middle" dy="13" fill="#E0E4FF" fontSize="9.5" fontWeight="500">
            Resolved
          </text>
        </g>

        {/* Tertiary bubble: Investigating/Mitigated */}
        <g transform="translate(166, 44)">
          <circle r="29" fill="#202431" stroke="#27D7C5" strokeWidth="1.5" />
          <text textAnchor="middle" dy="-1" fill="#27D7C5" fontSize="12" fontWeight="700">
            {pctInvestigating}%
          </text>
          <text textAnchor="middle" dy="12" fill="#969BAA" fontSize="8">
            Active
          </text>
        </g>
      </svg>
    </div>
  );
}
