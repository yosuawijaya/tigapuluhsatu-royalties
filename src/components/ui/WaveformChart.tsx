"use client";

import { useState } from "react";
import { formatIDR, formatNumber, formatPeriodLabel } from "@/lib/format";

export interface WaveformPoint {
  label: string;
  value: number;
  streams?: number;
  kind: "baseline" | "surge" | "forecast";
}

export function WaveformChart({
  points,
  title = "DAILY EARNINGS",
  rightControls,
}: {
  points: WaveformPoint[];
  title?: string;
  rightControls?: React.ReactNode;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!points.length) {
    return (
      <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] px-4 text-center">
        <p className="text-xs font-medium text-[#111613]">
          No ledger entries match the active filters
        </p>
        <p className="mt-1 text-xs text-[#525C56]">
          Clear your filters or import a distributor CSV statement to populate earnings.
        </p>
      </div>
    );
  }

  const maxVal = Math.max(1, ...points.map((p) => p.value));
  const peakIdx = points.reduce(
    (best, p, i) => (p.kind !== "forecast" && p.value > points[best].value ? i : best),
    0
  );
  const peakPoint = points[peakIdx];

  const firstForecastIdx = points.findIndex((p) => p.kind === "forecast");
  const todayIdx = firstForecastIdx > 0 ? firstForecastIdx - 1 : points.length - 1;
  const todayPoint = points[todayIdx];

  const hovered = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="relative rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] px-5 py-5 shadow-[0_1px_2px_rgba(17,22,19,0.03)] sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#525C56]">
            {title}
          </span>
          {rightControls}
        </div>

        {peakPoint && (
          <div className="hidden items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#525C56] md:flex">
            <span>PEAK</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#111613]">{formatPeriodLabel(peakPoint.label)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-[#187A32]">{formatIDR(peakPoint.value)}</span>
          </div>
        )}

        <div className="flex items-center gap-4 font-mono text-[10px] uppercase tracking-wider text-[#525C56]">
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-2.5 w-[2px] rounded-full bg-[#9BA59F]" />
            BASELINE
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-2.5 w-[2px] rounded-full bg-[#22A142]" />
            SURGE
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-2.5 w-[2px] rounded-full bg-[#D0D7D2]" />
            FORECAST
          </span>
        </div>
      </div>

      {hovered && (
        <div
          role="status"
          className="pointer-events-none absolute right-6 top-12 z-20 rounded-lg border border-[#D5DCD7] bg-[#FFFFFF] px-3 py-2 font-mono text-[11px] shadow-md"
        >
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#111613]">
              {formatPeriodLabel(hovered.label)}
            </span>
            <span className="rounded border border-[#E2E6E3] bg-[#F7F8F7] px-1.5 py-0.5 text-[9px] uppercase text-[#525C56]">
              {hovered.kind}
            </span>
          </div>
          <div className="mt-1 text-xs font-semibold text-[#187A32]">
            {formatIDR(hovered.value)}
          </div>
          {hovered.streams !== undefined && hovered.streams > 0 && (
            <div className="mt-0.5 text-[10px] text-[#525C56]">
              {formatNumber(hovered.streams)} streams
            </div>
          )}
        </div>
      )}

      <div className="relative mt-6 flex h-56 items-center gap-[3px] sm:gap-[4px]">
        {points.map((p, idx) => {
          const ratio = Math.max(0.08, p.value / maxVal);
          const heightPct = Math.round(ratio * 100);
          const isHovered = hoverIdx === idx;
          const isToday = idx === todayIdx && firstForecastIdx > 0;
          const isPeak = idx === peakIdx;

          const barColor =
            p.kind === "surge"
              ? isHovered
                ? "bg-[#15692A]"
                : "bg-[#22A142]"
              : p.kind === "forecast"
                ? isHovered
                  ? "bg-[#A9B4AD]"
                  : "bg-[#D5DCD7]"
                : isHovered
                  ? "bg-[#6E7A73]"
                  : "bg-[#A3ADA7]";

          return (
            <button
              key={`${p.label}-${idx}`}
              type="button"
              aria-label={`${formatPeriodLabel(p.label)}: ${formatIDR(p.value)}`}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              onFocus={() => setHoverIdx(idx)}
              onBlur={() => setHoverIdx(null)}
              className="relative flex h-full flex-1 items-center justify-center rounded-sm bg-transparent p-0"
            >
              {isPeak && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-4 left-1/2 h-4 w-px -translate-x-1/2 bg-[#187A32]/50"
                />
              )}

              {isToday && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-3 -top-4 right-0 z-10 flex flex-col items-center"
                >
                  <div className="h-0 w-0 border-x-[3px] border-t-[4px] border-x-transparent border-t-[#111613]" />
                  <div className="h-full border-r border-dashed border-[#C0C8C3]" />
                </div>
              )}

              <div
                style={{ height: `${heightPct}%` }}
                className={`w-full max-w-[5px] rounded-full transition-colors duration-150 ${barColor}`}
              />
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#525C56]">
        <span>{formatPeriodLabel(points[0]?.label ?? "")}</span>
        <span className="hidden sm:inline">
          {formatPeriodLabel(points[Math.floor(points.length * 0.28)]?.label ?? "")}
        </span>
        <span className="hidden md:inline">
          {formatPeriodLabel(points[Math.floor(points.length * 0.55)]?.label ?? "")}
        </span>
        <div className="flex items-center gap-3">
          {todayPoint && (
            <span className="rounded border border-[#D5DCD7] bg-[#F0F2F0] px-2 py-0.5 text-[9px] font-medium text-[#111613]">
              TODAY · {formatPeriodLabel(todayPoint.label)}
            </span>
          )}
          <span className="text-[#525C56]">[EST.]</span>
        </div>
      </div>
    </div>
  );
}
