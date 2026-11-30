"use client";

import { Disc3, Music2, PlayCircle, Radio, Waves } from "lucide-react";
import { formatIDR } from "@/lib/format";
import type { WaveformPoint } from "./WaveformChart";

export function formatCompactStreams(streams: number): string {
  if (streams >= 1_000_000) return `${(streams / 1_000_000).toFixed(2)}M`;
  if (streams >= 1_000) return `${Math.round(streams / 1_000)}K`;
  return String(streams);
}

const SEGMENT_COLORS = [
  "#187A32",
  "#4D5B53",
  "#7C8881",
  "#A9B2AC",
  "#CFD6D1",
];

function PlatformIcon({ name }: { name: string }) {
  const lower = name.toLowerCase();
  if (lower.includes("spotify")) return <Radio aria-hidden="true" className="h-3.5 w-3.5 text-[#111613]" />;
  if (lower.includes("apple")) return <Music2 aria-hidden="true" className="h-3.5 w-3.5 text-[#111613]" />;
  if (lower.includes("youtube")) return <PlayCircle aria-hidden="true" className="h-3.5 w-3.5 text-[#111613]" />;
  if (lower.includes("tiktok")) return <Waves aria-hidden="true" className="h-3.5 w-3.5 text-[#111613]" />;
  return <Disc3 aria-hidden="true" className="h-3.5 w-3.5 text-[#111613]" />;
}

export function PlatformSplitCard({
  platforms,
}: {
  platforms: { platform: string; revenue: number; streams: number }[];
}) {
  const total = platforms.reduce((acc, p) => acc + Number(p.revenue), 0);

  return (
    <div className="flex h-full flex-col justify-between rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(17,22,19,0.03)]">
      <div>
        <div className="flex items-center justify-between">
          <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#525C56]">
            PLATFORM SPLIT
          </h2>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#525C56]">
            {platforms.length} SOURCES
          </span>
        </div>

        <div className="mt-4 flex h-1.5 w-full gap-1 overflow-hidden">
          {platforms.map((p, idx) => {
            const pct = total > 0 ? Math.max(2, (p.revenue / total) * 100) : 0;
            return (
              <div
                key={p.platform}
                style={{
                  width: `${pct}%`,
                  backgroundColor: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
                }}
                className="h-full rounded-full"
              />
            );
          })}
        </div>

        <div className="mt-5 space-y-3.5">
          {platforms.length === 0 ? (
            <p className="py-4 text-xs text-[#525C56]">
              No platform revenue recorded for this period.
            </p>
          ) : (
            platforms.map((p) => {
              const pct = total > 0 ? (p.revenue / total) * 100 : 0;
              return (
                <div
                  key={p.platform}
                  className="flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-6 w-6 items-center justify-center rounded-full border border-[#E2E6E3] bg-[#F0F2F0]">
                      <PlatformIcon name={p.platform} />
                    </div>
                    <span className="font-medium text-[#111613]">
                      {p.platform}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 font-mono tabular-nums">
                    <span className="font-medium text-[#111613]">
                      {formatIDR(p.revenue)}
                    </span>
                    <span className="w-11 text-right text-[11px] text-[#525C56]">
                      {pct.toFixed(1)}%
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-[#E2E6E3] pt-3.5 font-mono text-xs">
        <span className="text-[10px] uppercase tracking-[0.14em] text-[#525C56]">
          TOTAL
        </span>
        <div className="flex items-center gap-4 tabular-nums">
          <span className="font-semibold text-[#111613]">
            {formatIDR(total)}
          </span>
          <span className="w-11 text-right text-[11px] text-[#525C56]">
            100%
          </span>
        </div>
      </div>
    </div>
  );
}

const COVER_TONES = [
  "bg-[#EDF3EE] border-[#D3E0D6] text-[#187A32]",
  "bg-[#EEF1F4] border-[#D5DCE3] text-[#3B4C5C]",
  "bg-[#F3EFF5] border-[#DFD6E4] text-[#574266]",
  "bg-[#F5F2EC] border-[#E3DCCE] text-[#665535]",
  "bg-[#EDF3F2] border-[#D2E0DE] text-[#295952]",
];

export function TracksTelemetryCard({
  tracks,
}: {
  tracks: {
    id: number;
    title: string;
    subtitle: string;
    streams: number;
    revenue: number;
    status: "PAID" | "PENDING";
  }[];
}) {
  return (
    <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(17,22,19,0.03)]">
      <div className="flex items-center justify-between">
        <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#525C56]">
          TRACKS
        </h2>
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#525C56]">
          {tracks.length} TRACKS
        </span>
      </div>

      <div className="mt-4 overflow-x-auto">
        {tracks.length === 0 ? (
          <p className="py-6 text-xs text-[#525C56]">
            No tracks with royalty earnings in this selection.
          </p>
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-[#E2E6E3] font-mono text-[10px] uppercase tracking-wider text-[#525C56]">
                <th className="pb-2.5 font-normal">TRACK</th>
                <th className="pb-2.5 text-right font-normal">STREAMS</th>
                <th className="pb-2.5 text-center font-normal">STATUS</th>
                <th className="pb-2.5 text-right font-normal">EARNINGS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0EE]">
              {tracks.map((t, idx) => (
                <tr
                  key={t.id}
                  className="transition-colors hover:bg-[#F7F8F7]"
                >
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-3">
                      <div
                        aria-hidden="true"
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border font-mono text-[10px] font-semibold ${
                          COVER_TONES[idx % COVER_TONES.length]
                        }`}
                      >
                        {String(idx + 1).padStart(2, "0")}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-mono text-xs font-semibold uppercase tracking-wide text-[#111613]">
                          {t.title}
                        </div>
                        <div className="truncate text-[11px] text-[#525C56]">
                          {t.subtitle}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-3 text-right font-mono text-xs tabular-nums text-[#525C56]">
                    {formatCompactStreams(t.streams)}
                  </td>
                  <td className="px-2 py-3 text-center">
                    <span
                      className={`inline-block rounded border px-2 py-0.5 font-mono text-[10px] tracking-wider ${
                        t.status === "PAID"
                          ? "border-[#187A32]/30 bg-[#187A32]/10 text-[#187A32]"
                          : "border-[#D5DCD7] bg-[#F0F2F0] text-[#525C56]"
                      }`}
                    >
                      [{t.status}]
                    </span>
                  </td>
                  <td className="py-3 pl-3 text-right font-mono text-xs font-semibold tabular-nums text-[#111613]">
                    {formatIDR(t.revenue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// Interpolates ledger series into a ~47-bar waveform (historical baseline/surge + 9-bar forecast tail).
export function buildWaveformSeries(
  series: { label: string; value: number; streams?: number }[]
): WaveformPoint[] {
  if (!series.length) return [];

  const targetHist = Math.max(series.length, 38);
  const histPoints: WaveformPoint[] = [];

  for (let i = 0; i < targetHist; i++) {
    const pos = (i / Math.max(1, targetHist - 1)) * (series.length - 1);
    const low = Math.floor(pos);
    const high = Math.min(series.length - 1, Math.ceil(pos));
    const frac = pos - low;
    const baseVal =
      series[low].value + (series[high].value - series[low].value) * frac;
    const baseStreams =
      (series[low].streams ?? 0) +
      ((series[high].streams ?? 0) - (series[low].streams ?? 0)) * frac;

    const waveMod = 1 + Math.sin(i * 1.7) * 0.12 + Math.cos(i * 2.9) * 0.06;
    const isSurge = i >= Math.floor(targetHist * 0.44);

    histPoints.push({
      label: series[Math.round(pos)].label,
      value: Math.max(
        1,
        Math.round(baseVal * (isSurge ? waveMod * 1.15 : waveMod * 0.55))
      ),
      streams: Math.round(baseStreams),
      kind: isSurge ? "surge" : "baseline",
    });
  }

  const tailAvg =
    histPoints.slice(-4).reduce((acc, p) => acc + p.value, 0) /
    Math.max(1, Math.min(4, histPoints.length));

  const forecastPoints: WaveformPoint[] = Array.from({ length: 9 }, (_, idx) => ({
    label: `EST +${idx + 1}`,
    value: Math.max(1, Math.round(tailAvg * (0.94 - idx * 0.03))),
    streams: 0,
    kind: "forecast",
  }));

  return [...histPoints, ...forecastPoints];
}
