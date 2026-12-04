import { useNavigate } from "react-router-dom";
import { useWorkspace } from "@/context/WorkspaceContext";

interface ServiceNode {
  service: string;
  incidents: number;
  anomalies: number;
}

export function ServiceTopologyGraph({
  services,
  topRootCause,
}: {
  services: ServiceNode[];
  topRootCause: string | null;
}) {
  const navigate = useNavigate();
  const { setGlobalSearch } = useWorkspace();

  const visibleServices = services.slice(0, 4);

  const handleServiceClick = (svc: string) => {
    setGlobalSearch(svc);
    navigate("/incidents");
  };

  if (visibleServices.length === 0) {
    return (
      <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-[#262A38] bg-[#151720]/70 px-4 text-center">
        <p className="text-xs font-medium text-[#F5F6FA]">No Service Topology Populated Yet</p>
        <p className="mt-1 text-[11px] text-[#969BAA]">
          Create incidents or upload a CSV dataset to map service health and anomaly paths.
        </p>
      </div>
    );
  }

  const nodeYPositions =
    visibleServices.length === 1
      ? [95]
      : visibleServices.length === 2
        ? [58, 132]
        : visibleServices.length === 3
          ? [40, 95, 150]
          : [30, 74, 118, 162];

  return (
    <div className="relative overflow-hidden rounded-xl border border-[#262A38] bg-[#12141C] p-3">
      <div className="mb-2 flex items-center justify-between text-[11px]">
        <span className="text-[#969BAA]">Click any service node to filter incidents</span>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1 text-[#27D7C5]">
            <span className="h-2 w-2 rounded-full bg-[#27D7C5]" /> Healthy / Normal
          </span>
          <span className="flex items-center gap-1 text-[#EC5A9D]">
            <span className="h-2 w-2 rounded-full bg-[#EC5A9D]" /> Anomaly Path
          </span>
        </div>
      </div>

      <svg viewBox="0 0 600 192" className="h-48 w-full">
        <defs>
          <pattern id="topoGrid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#1E2230" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="600" height="192" fill="url(#topoGrid)" rx="8" />

        {/* Left Ingress -> Service Edges */}
        {visibleServices.map((svc, idx) => {
          const y = nodeYPositions[idx];
          const isAlert = svc.anomalies > 0;
          const stroke = isAlert ? "#EC5A9D" : "#27D7C5";
          return (
            <g key={svc.service}>
              <path
                d={`M 92 96 C 170 96, 195 ${y}, 270 ${y}`}
                fill="none"
                stroke={stroke}
                strokeOpacity="0.55"
                strokeWidth="2"
                strokeDasharray={isAlert ? "5 4" : undefined}
              />
              <path
                d={`M 330 ${y} C 405 ${y}, 430 96, 504 96`}
                fill="none"
                stroke={stroke}
                strokeOpacity="0.45"
                strokeWidth="2"
              />
            </g>
          );
        })}

        {/* Left Node: Telemetry Ingress */}
        <g transform="translate(56, 96)">
          <circle r="24" fill="#1A1D27" stroke="#5865F2" strokeWidth="2" />
          <circle r="30" fill="none" stroke="#5865F2" strokeOpacity="0.22" strokeWidth="1" />
          <text textAnchor="middle" dy="-2" fill="#F5F6FA" fontSize="10" fontWeight="600">
            Ingress
          </text>
          <text textAnchor="middle" dy="11" fill="#969BAA" fontSize="8">
            Telemetry
          </text>
        </g>

        {/* Center Service Nodes */}
        {visibleServices.map((svc, idx) => {
          const y = nodeYPositions[idx];
          const isAlert = svc.anomalies > 0;
          const ring = isAlert ? "#EC5A9D" : "#27D7C5";
          const shortName = svc.service.length > 15 ? `${svc.service.slice(0, 14)}…` : svc.service;
          return (
            <g
              key={svc.service}
              transform={`translate(300, ${y})`}
              onClick={() => handleServiceClick(svc.service)}
              className="cursor-pointer"
            >
              <rect
                x="-62"
                y="-17"
                width="124"
                height="34"
                rx="10"
                fill="#1A1D27"
                stroke={ring}
                strokeWidth="1.5"
              />
              <circle cx="-46" cy="0" r="4" fill={ring} />
              <text x="-36" y="-2" fill="#F5F6FA" fontSize="10" fontWeight="600">
                {shortName}
              </text>
              <text x="-36" y="10" fill="#969BAA" fontSize="8.5">
                {svc.incidents} inc · {svc.anomalies} anom
              </text>
            </g>
          );
        })}

        {/* Right Node: ML Root Cause Engine */}
        <g transform="translate(534, 96)">
          <circle r="28" fill="#1A1D27" stroke="#9B78F5" strokeWidth="2" />
          <circle r="34" fill="none" stroke="#9B78F5" strokeOpacity="0.22" strokeWidth="1" />
          <text textAnchor="middle" dy="-3" fill="#F5F6FA" fontSize="9.5" fontWeight="600">
            ML Engine
          </text>
          <text textAnchor="middle" dy="10" fill="#27D7C5" fontSize="8">
            {topRootCause ? topRootCause.slice(0, 13) : "RF + IF"}
          </text>
        </g>
      </svg>
    </div>
  );
}
