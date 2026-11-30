"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SlidersHorizontal, X } from "lucide-react";
import { PortalPage } from "@/components/ui/UserContext";
import { AnimatedCounter } from "@/components/ui/AnimatedCounter";
import { WaveformChart } from "@/components/ui/WaveformChart";
import {
  buildWaveformSeries,
  formatCompactStreams,
  PlatformSplitCard,
  TracksTelemetryCard,
} from "@/components/ui/EditorialWidgets";
import { formatIDR, formatPeriodLabel } from "@/lib/format";

interface OverviewData {
  summary: {
    totalRoyaltyRevenue: number;
    totalGrossRevenue: number;
    totalArtistEarnings: number;
    totalLabelEarnings: number;
    totalStreams: number;
    activeArtists: number;
    pendingPayoutsIdr: number;
    pendingPayoutsCount: number;
  };
  monthlySeries: {
    period: string;
    revenue: number;
    artist_earnings: number;
    label_earnings: number;
    streams: number;
  }[];
  dailySeries: { date: string; revenue: number; streams: number }[];
  platformBreakdown: { platform: string; revenue: number; streams: number }[];
  topArtists: {
    id: number;
    stage_name: string;
    name: string;
    revenue: number;
    artist_earnings: number;
    streams: number;
  }[];
  topTracks: {
    id: number;
    title: string;
    isrc: string;
    artist_name: string;
    revenue: number;
    streams: number;
  }[];
  filterOptions: {
    artists: { id: number; stage_name: string }[];
    tracks: { id: number; title: string }[];
    platforms: string[];
    territories: string[];
    periods: string[];
  };
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"daily" | "monthly">("daily");
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    from: "",
    to: "",
    artistId: "",
    platform: "",
    territory: "",
  });

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    try {
      const res = await fetch(`/api/admin/overview?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load overview ledger");
      setData(await res.json());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not fetch overview data"
      );
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const months = data?.monthlySeries ?? [];
  const latestMonth = months[months.length - 1];
  const prevMonth = months[months.length - 2];
  const growthPct =
    latestMonth && prevMonth && prevMonth.revenue > 0
      ? ((latestMonth.revenue - prevMonth.revenue) / prevMonth.revenue) * 100
      : 0;

  const topDriver = data?.topTracks?.[0];

  const rawWaveform =
    mode === "daily"
      ? (data?.dailySeries ?? []).map((d) => ({
          label: d.date,
          value: d.revenue,
          streams: d.streams,
        }))
      : months.map((m) => ({
          label: m.period,
          value: m.revenue,
          streams: m.streams,
        }));

  const waveformPoints = buildWaveformSeries(rawWaveform);

  const trackRows = (data?.topTracks ?? []).map((t, i) => ({
    id: t.id,
    title: t.title,
    subtitle: `${t.artist_name} · ${t.isrc}`,
    streams: t.streams,
    revenue: t.revenue,
    status: (i < 2 ? "PAID" : "PENDING") as "PAID" | "PENDING",
  }));

  const hasActiveFilter = Object.values(filters).some(Boolean);

  return (
    <PortalPage title="Overview" hidePageHeader>
      <h1 className="sr-only">TIGAPULUHSATU Label Royalty Overview</h1>

      {error && (
        <div
          role="alert"
          className="mb-5 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={loadOverview}
            className="rounded border border-red-300 px-2.5 py-1 font-mono text-[10px] uppercase text-red-700 hover:bg-red-100"
          >
            Retry
          </button>
        </div>
      )}

      <section className="border-b border-[#E2E6E3] pb-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#525C56]">
              ROYALTIES ·{" "}
              {latestMonth
                ? formatPeriodLabel(latestMonth.period).toUpperCase()
                : "ALL PERIODS"}
            </div>
            <div className="mt-1.5 font-mono text-3xl font-semibold tracking-tight text-[#187A32] tabular-nums sm:text-4xl">
              <AnimatedCounter value={data?.summary.totalRoyaltyRevenue ?? 0} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <span className="font-semibold text-[#111613]">
                {growthPct >= 0 ? "▲" : "▼"} {Math.abs(growthPct).toFixed(1)}%
              </span>
              <span className="text-[#525C56]">
                VS. {prevMonth ? formatPeriodLabel(prevMonth.period).toUpperCase() : "PREV"} ·{" "}
                {formatIDR(prevMonth?.revenue ?? 0)}
              </span>
            </div>
          </div>

          <div className="lg:col-span-3">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#525C56]">
              SURGE DRIVER
            </div>
            {topDriver ? (
              <div className="mt-2 flex items-center gap-3">
                <div
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#D3E0D6] bg-[#EDF3EE] font-mono text-[10px] font-semibold text-[#187A32]"
                >
                  01
                </div>
                <div className="min-w-0">
                  <div className="truncate font-mono text-sm font-semibold uppercase tracking-wide text-[#111613]">
                    {topDriver.title}
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[10px] uppercase text-[#525C56]">
                    {topDriver.artist_name} · +{formatIDR(topDriver.revenue)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-2 text-xs text-[#525C56]">No tracks recorded</div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-4 lg:col-span-5">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#525C56]">
                STREAMS
              </div>
              <div className="mt-1.5 font-mono text-lg font-semibold text-[#111613] tabular-nums">
                {formatCompactStreams(data?.summary.totalStreams ?? 0)}
              </div>
              <div className="mt-1 font-mono text-[10px] uppercase text-[#525C56]">
                {data?.summary.activeArtists ?? 0} ACTIVE ARTISTS
              </div>
            </div>

            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#525C56]">
                LABEL SHARE
              </div>
              <div className="mt-1.5 font-mono text-base font-semibold text-[#111613] tabular-nums">
                {formatIDR(data?.summary.totalLabelEarnings ?? 0)}
              </div>
              <div className="mt-1">
                <span className="inline-block rounded border border-[#D5DCD7] bg-[#F0F2F0] px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#525C56]">
                  NET IDR
                </span>
              </div>
            </div>

            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#525C56]">
                PENDING PAYOUT
              </div>
              <div className="mt-1.5 font-mono text-base font-semibold text-[#111613] tabular-nums">
                {formatIDR(data?.summary.pendingPayoutsIdr ?? 0)}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <Link
                  href="/admin/payouts"
                  className="inline-block rounded border border-[#D5DCD7] bg-[#F0F2F0] px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#525C56] hover:border-[#187A32]/40 hover:text-[#187A32]"
                >
                  PENDING ({data?.summary.pendingPayoutsCount ?? 0})
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {showFilters && (
        <div className="mt-4 flex flex-wrap items-center gap-2.5 rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-3">
          <select
            aria-label="Filter from period"
            value={filters.from}
            onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
            className="rounded-lg border border-[#D5DCD7] bg-[#F7F8F7] px-2.5 py-1.5 font-mono text-[11px] text-[#111613]"
          >
            <option value="">FROM: ALL</option>
            {data?.filterOptions.periods.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter to period"
            value={filters.to}
            onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
            className="rounded-lg border border-[#D5DCD7] bg-[#F7F8F7] px-2.5 py-1.5 font-mono text-[11px] text-[#111613]"
          >
            <option value="">TO: ALL</option>
            {data?.filterOptions.periods.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by artist"
            value={filters.artistId}
            onChange={(e) =>
              setFilters((f) => ({ ...f, artistId: e.target.value }))
            }
            className="rounded-lg border border-[#D5DCD7] bg-[#F7F8F7] px-2.5 py-1.5 font-mono text-[11px] text-[#111613]"
          >
            <option value="">ARTIST: ALL</option>
            {data?.filterOptions.artists.map((a) => (
              <option key={a.id} value={a.id}>
                {a.stage_name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by platform"
            value={filters.platform}
            onChange={(e) =>
              setFilters((f) => ({ ...f, platform: e.target.value }))
            }
            className="rounded-lg border border-[#D5DCD7] bg-[#F7F8F7] px-2.5 py-1.5 font-mono text-[11px] text-[#111613]"
          >
            <option value="">PLATFORM: ALL</option>
            {data?.filterOptions.platforms.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by territory"
            value={filters.territory}
            onChange={(e) =>
              setFilters((f) => ({ ...f, territory: e.target.value }))
            }
            className="rounded-lg border border-[#D5DCD7] bg-[#F7F8F7] px-2.5 py-1.5 font-mono text-[11px] text-[#111613]"
          >
            <option value="">TERRITORY: ALL</option>
            {data?.filterOptions.territories.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={() =>
                setFilters({
                  from: "",
                  to: "",
                  artistId: "",
                  platform: "",
                  territory: "",
                })
              }
              className="ml-auto flex items-center gap-1 font-mono text-[10px] uppercase text-[#187A32] hover:underline"
            >
              <X aria-hidden="true" className="h-3 w-3" /> CLEAR
            </button>
          )}
        </div>
      )}

      <section className="mt-5">
        {loading ? (
          <div
            aria-busy="true"
            className="flex h-72 items-center justify-center rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] font-mono text-xs text-[#525C56]"
          >
            Loading royalty telemetry...
          </div>
        ) : (
          <WaveformChart
            points={waveformPoints}
            title={mode === "daily" ? "DAILY EARNINGS" : "MONTHLY EARNINGS"}
            rightControls={
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMode(mode === "daily" ? "monthly" : "daily")}
                  className="rounded border border-[#D5DCD7] bg-[#F7F8F7] px-2 py-0.5 font-mono text-[9px] uppercase text-[#525C56] hover:border-[#187A32]/40 hover:text-[#111613]"
                >
                  {mode === "daily" ? "SWITCH MONTHLY" : "SWITCH DAILY"}
                </button>
                <button
                  type="button"
                  aria-expanded={showFilters}
                  onClick={() => setShowFilters(!showFilters)}
                  className={`flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[9px] uppercase transition-colors ${
                    showFilters || hasActiveFilter
                      ? "border-[#187A32]/40 bg-[#187A32]/10 text-[#187A32]"
                      : "border-[#D5DCD7] bg-[#F7F8F7] text-[#525C56] hover:text-[#111613]"
                  }`}
                >
                  <SlidersHorizontal aria-hidden="true" className="h-2.5 w-2.5" />
                  FILTERS
                </button>
              </div>
            }
          />
        )}
      </section>

      <section className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <PlatformSplitCard platforms={data?.platformBreakdown ?? []} />
        </div>
        <div className="lg:col-span-7">
          <TracksTelemetryCard tracks={trackRows} />
        </div>
      </section>
    </PortalPage>
  );
}
