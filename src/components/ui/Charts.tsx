"use client";

import { useState } from "react";
import { formatIDR, formatNumber, formatPeriodLabel } from "@/lib/format";

export interface SeriesPoint {
  label: string;
  primary: number;
  secondary?: number;
  streams?: number;
}

export function RevenueAreaChart({
  data,
  primaryLabel = "Total Net Revenue",
  secondaryLabel = "Artist Earnings",
  height = 240,
}: {
  data: SeriesPoint[];
  primaryLabel?: string;
  secondaryLabel?: string;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!data.length) {
    return (
      <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-[#D5DCD7] text-xs text-[#525C56]">
        No ledger data for selected filters
      </div>
    );
  }

  const width = 680;
  const padLeft = 18;
  const padRight = 18;
  const padTop = 20;
  const padBottom = 34;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.primary, d.secondary ?? 0))
  );

  const points = data.map((d, idx) => {
    const x =
      data.length === 1
        ? padLeft + chartW / 2
        : padLeft + (idx / (data.length - 1)) * chartW;
    const y = padTop + chartH - (d.primary / maxVal) * chartH;
    const y2 =
      d.secondary !== undefined
        ? padTop + chartH - (d.secondary / maxVal) * chartH
        : null;
    return { ...d, x, y, y2, idx };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(
          padTop + chartH
        ).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`
      : "";

  const secondaryPath = points.every((p) => p.y2 !== null)
    ? points
        .map(
          (p, i) =>
            `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${(p.y2 ?? 0).toFixed(1)}`
        )
        .join(" ")
    : "";

  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="relative w-full select-none">
      {activePoint && (
        <div className="pointer-events-none absolute right-2 top-1 z-10 rounded-lg border border-[#D5DCD7] bg-[#FFFFFF] px-3 py-2 text-xs shadow-md">
          <div className="font-medium text-[#111613]">
            {formatPeriodLabel(activePoint.label)}
          </div>
          <div className="mt-1 flex items-center gap-2 text-[#187A32]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#187A32]" />
            {primaryLabel}: {formatIDR(activePoint.primary)}
          </div>
          {activePoint.secondary !== undefined && (
            <div className="mt-0.5 flex items-center gap-2 text-[#525C56]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#8A948E]" />
              {secondaryLabel}: {formatIDR(activePoint.secondary)}
            </div>
          )}
          {activePoint.streams !== undefined && (
            <div className="mt-0.5 text-[#525C56]">
              Streams: {formatNumber(activePoint.streams)}
            </div>
          )}
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
      >
        <defs>
          <linearGradient id="tpsAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#187A32" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#187A32" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75, 1].map((step) => {
          const y = padTop + chartH * (1 - step);
          return (
            <line
              key={step}
              x1={padLeft}
              x2={width - padRight}
              y1={y}
              y2={y}
              stroke="#E2E6E3"
              strokeDasharray="3 4"
              strokeWidth="1"
            />
          );
        })}

        <path d={areaPath} fill="url(#tpsAreaGrad)" />

        {secondaryPath && (
          <path
            d={secondaryPath}
            fill="none"
            stroke="#8A948E"
            strokeWidth="1.75"
            strokeDasharray="4 4"
          />
        )}

        <path
          d={linePath}
          fill="none"
          stroke="#187A32"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="animate-draw-path"
        />

        {points.map((p) => (
          <g key={p.label}>
            {hoverIdx === p.idx && (
              <line
                x1={p.x}
                x2={p.x}
                y1={padTop}
                y2={padTop + chartH}
                stroke="#D5DCD7"
                strokeWidth="1"
              />
            )}
            <circle
              cx={p.x}
              cy={p.y}
              r={hoverIdx === p.idx ? 5 : 3.2}
              fill={hoverIdx === p.idx ? "#187A32" : "#FFFFFF"}
              stroke="#187A32"
              strokeWidth="2"
            />
            <text
              x={p.x}
              y={height - 10}
              textAnchor="middle"
              className="fill-[#525C56] text-[10px]"
            >
              {formatPeriodLabel(p.label)}
            </text>
            <rect
              x={p.x - 24}
              y={padTop}
              width={48}
              height={chartH + 24}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(p.idx)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

const PLATFORM_COLORS = [
  "#187A32",
  "#2F9E4A",
  "#5D7366",
  "#8A9C92",
  "#BCC7C0",
];

export function PlatformDonutChart({
  data,
}: {
  data: { platform: string; revenue: number; streams: number }[];
}) {
  const total = data.reduce((acc, item) => acc + item.revenue, 0);
  if (!data.length || total <= 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-[#525C56]">
        No platform revenue recorded
      </div>
    );
  }

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 150 150" className="h-full w-full -rotate-90">
          <circle
            cx="75"
            cy="75"
            r={radius}
            fill="none"
            stroke="#EEF0EE"
            strokeWidth="18"
          />
          {data.map((item, idx) => {
            const pct = item.revenue / total;
            const dash = pct * circumference;
            const offset = -cumulative * circumference;
            cumulative += pct;
            return (
              <circle
                key={item.platform}
                cx="75"
                cy="75"
                r={radius}
                fill="none"
                stroke={PLATFORM_COLORS[idx % PLATFORM_COLORS.length]}
                strokeWidth="18"
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={offset}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] uppercase tracking-wider text-[#525C56]">
            Platforms
          </span>
          <span className="text-base font-semibold text-[#111613]">
            {data.length} DSPs
          </span>
        </div>
      </div>

      <div className="w-full space-y-2.5">
        {data.map((item, idx) => {
          const share = Math.round((item.revenue / total) * 100);
          return (
            <div key={item.platform} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor:
                        PLATFORM_COLORS[idx % PLATFORM_COLORS.length],
                    }}
                  />
                  <span className="font-medium text-[#111613]">
                    {item.platform}
                  </span>
                </div>
                <span className="text-[#525C56]">
                  {formatIDR(item.revenue)} ({share}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EEF0EE]">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(3, share)}%`,
                    backgroundColor:
                      PLATFORM_COLORS[idx % PLATFORM_COLORS.length],
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
