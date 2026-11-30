import { cn } from "@frontend/lib/utils";

export function CoverageTrendChart() {
  const points = [
    [0, 150],
    [70, 132],
    [140, 138],
    [210, 105],
    [280, 72],
    [350, 82],
    [420, 40],
    [490, 58],
    [560, 28],
    [600, 34],
  ];

  const line =
    "M0 150 C35 145 45 134 70 132 S120 142 140 138 S180 116 210 105 S250 78 280 72 S320 86 350 82 S390 52 420 40 S460 62 490 58 S530 34 560 28 S585 30 600 34";
  const area = `${line} L600 180 L0 180 Z`;

  return (
    <div className="mt-2 w-full">
      <div className="relative h-[110px] w-full">
        <svg
          viewBox="0 0 600 180"
          preserveAspectRatio="none"
          className="h-full w-full overflow-visible"
          role="img"
          aria-label="Roster coverage trend rising from 86 percent to 98 percent"
        >
          <defs>
            <linearGradient id="coverage-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#b9f64a" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#b9f64a" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="coverage-line" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#6e9d2c" />
              <stop offset="100%" stopColor="#c6ff42" />
            </linearGradient>
          </defs>
          {[30, 70, 110, 150].map((y) => (
            <line
              key={y}
              x1="0"
              x2="600"
              y1={y}
              y2={y}
              stroke="rgba(255,255,255,0.055)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={area} fill="url(#coverage-area)" />
          <path
            d={line}
            fill="none"
            stroke="url(#coverage-line)"
            strokeWidth="2.5"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="420"
            x2="420"
            y1="40"
            y2="180"
            stroke="rgba(198,255,66,0.25)"
            strokeDasharray="4 5"
            vectorEffect="non-scaling-stroke"
          />
          {points.map(([x, y], index) => (
            <circle
              key={index}
              cx={x}
              cy={y}
              r={index === 6 ? 4 : 2.6}
              fill="#11150d"
              stroke="#c6ff42"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <g transform="translate(398 8)">
            <rect width="48" height="22" rx="6" fill="#202a14" />
            <text
              x="24"
              y="15"
              textAnchor="middle"
              fill="#d9ff8a"
              fontSize="10"
              fontWeight="600"
            >
              98%
            </text>
          </g>
        </svg>
      </div>
      <div className="mt-1 grid grid-cols-7 text-[9px] font-medium text-[#69725f]">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
          <span key={day} className="text-center">
            {day}
          </span>
        ))}
      </div>
    </div>
  );
}

export function HealthDonut({ value = 94 }: { value?: number }) {
  return (
    <div className="relative mx-auto mt-3 size-[174px]">
      <svg viewBox="0 0 180 180" className="size-full -rotate-90" role="img" aria-label={`${value}% of roster rules validated`}>
        <defs>
          <linearGradient id="health-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#83b52f" />
            <stop offset="100%" stopColor="#d5ff72" />
          </linearGradient>
        </defs>
        <circle cx="90" cy="90" r="70" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="10" />
        <circle
          cx="90"
          cy="90"
          r="70"
          fill="none"
          stroke="url(#health-ring)"
          strokeWidth="10"
          strokeLinecap="round"
          pathLength="100"
          strokeDasharray={`${value} ${100 - value}`}
        />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <span className="text-[38px] font-medium leading-none tracking-[-0.06em] text-foreground">{value}%</span>
        <span className="mt-2 text-[10px] font-medium text-[#8d9781]">Validated</span>
      </div>
    </div>
  );
}

export function MiniTrend({ tone = "green" }: { tone?: "green" | "red" }) {
  const isGreen = tone === "green";
  const path = isGreen
    ? "M0 48 C18 46 22 38 38 40 S62 44 78 30 S108 36 124 22 S154 28 170 14 S202 20 240 4"
    : "M0 14 C20 18 28 12 44 22 S72 18 88 30 S118 24 134 36 S168 30 184 42 S214 38 240 50";

  return (
    <svg viewBox="0 0 240 60" preserveAspectRatio="none" className="h-[44px] w-full" aria-hidden="true">
      <defs>
        <linearGradient id={`mini-${tone}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={isGreen ? "#9ddd3d" : "#ff8175"} stopOpacity="0.2" />
          <stop offset="100%" stopColor={isGreen ? "#9ddd3d" : "#ff8175"} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${path} L240 60 L0 60 Z`} fill={`url(#mini-${tone})`} />
      <path
        d={path}
        fill="none"
        stroke={isGreen ? "#89bd36" : "#ff8175"}
        strokeWidth="1.8"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

const roles = ["Operations", "Customer care", "Field team", "Supervisors"];
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const coverage = [
  [5, 5, 4, 5, 5, 3, 2],
  [5, 4, 5, 5, 4, 3, 2],
  [4, 5, 5, 4, 5, 2, 1],
  [5, 5, 4, 5, 5, 4, 3],
];

export function CoverageGrid() {
  return (
    <div className="mt-5">
      <div className="grid grid-cols-[104px_repeat(7,minmax(0,1fr))] gap-x-3 gap-y-3">
        <div />
        {days.map((day) => (
          <div key={day} className="text-center text-[9px] font-medium uppercase tracking-[0.1em] text-[#646e59]">
            {day}
          </div>
        ))}
        {roles.map((role, roleIndex) => (
          <div key={role} className="contents">
            <div className="flex items-center text-[10px] font-medium text-[#9aa48d]">{role}</div>
            {coverage[roleIndex].map((value, dayIndex) => (
              <div key={dayIndex} className="flex min-w-0 flex-col gap-[3px]">
                {Array.from({ length: 5 }, (_, barIndex) => {
                  const active = barIndex < value;
                  const isGap = active && value <= 2;
                  return (
                    <span
                      key={barIndex}
                      className={cn(
                        "h-[3px] w-full rounded-full",
                        !active && "bg-white/[0.045]",
                        active && !isGap && "bg-[#37c976]/75",
                        isGap && "bg-[#d6a54b]/70",
                      )}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
