"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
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

interface ArtistOverview {
  artist: { id: number; name: string; stage_name: string; email: string };
  balance: {
    netArtistEntitlementIdr: number;
    availableBalanceIdr: number;
    pendingPayoutsIdr: number;
    paidPayoutsIdr: number;
  };
  split: {
    artistPercentage: number;
    labelPercentage: number;
  };
  totalStreams: number;
  monthlyRevenue: {
    period: string;
    streams: number;
    gross_net_idr: number;
    artist_earnings_idr: number;
  }[];
  dailySeries: { date: string; revenue: number; streams: number }[];
  platformBreakdown: { platform: string; revenue: number; streams: number }[];
  topTracks: {
    id: number;
    title: string;
    isrc: string;
    release_title: string;
    release_date: string;
    streams: number;
    revenue: number;
  }[];
}

export default function ArtistOverviewPage() {
  const [data, setData] = useState<ArtistOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"daily" | "monthly">("daily");

  const loadArtistOverview = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/artist/overview");
      if (!res.ok) throw new Error("Failed to load your royalty summary");
      setData(await res.json());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load artist overview"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadArtistOverview();
  }, [loadArtistOverview]);

  const months = data?.monthlyRevenue ?? [];
  const latestMonth = months[months.length - 1];
  const prevMonth = months[months.length - 2];
  const growthPct =
    latestMonth && prevMonth && prevMonth.artist_earnings_idr > 0
      ? ((latestMonth.artist_earnings_idr - prevMonth.artist_earnings_idr) /
          prevMonth.artist_earnings_idr) *
        100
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
          value: m.artist_earnings_idr,
          streams: m.streams,
        }));

  const waveformPoints = buildWaveformSeries(rawWaveform);

  const trackRows = (data?.topTracks ?? []).map((t, idx) => ({
    id: t.id,
    title: t.title,
    subtitle: `${t.release_title} · ${t.release_date?.slice(0, 4) || "2026"}`,
    streams: t.streams,
    revenue: t.revenue,
    status: (idx === 0 ? "PAID" : "PENDING") as "PAID" | "PENDING",
  }));

  return (
    <PortalPage title="Overview" hidePageHeader>
      <h1 className="sr-only">Artist Royalty Overview</h1>

      {error && (
        <div
          role="alert"
          className="mb-5 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={loadArtistOverview}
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
              <AnimatedCounter
                value={data?.balance.netArtistEntitlementIdr ?? 0}
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <span className="font-semibold text-[#111613]">
                {growthPct >= 0 ? "▲" : "▼"} {Math.abs(growthPct).toFixed(1)}%
              </span>
              <span className="text-[#525C56]">
                VS. {prevMonth ? formatPeriodLabel(prevMonth.period).toUpperCase() : "PREV"} ·{" "}
                {formatIDR(prevMonth?.artist_earnings_idr ?? 0)}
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
                    {topDriver.release_title} · +{formatIDR(topDriver.revenue)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-2 text-xs text-[#525C56]">No tracks yet</div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-4 lg:col-span-5">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#525C56]">
                STREAMS
              </div>
              <div className="mt-1.5 font-mono text-lg font-semibold text-[#111613] tabular-nums">
                {formatCompactStreams(data?.totalStreams ?? 0)}
              </div>
              <div className="mt-1 font-mono text-[10px] uppercase text-[#525C56]">
                ACROSS {data?.topTracks?.length ?? 0} TRACKS
              </div>
            </div>

            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#525C56]">
                AVAILABLE
              </div>
              <div className="mt-1.5 font-mono text-base font-semibold text-[#111613] tabular-nums">
                {formatIDR(data?.balance.availableBalanceIdr ?? 0)}
              </div>
              <div className="mt-1">
                <span className="inline-block rounded border border-[#D5DCD7] bg-[#F0F2F0] px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#525C56]">
                  SPLIT {data?.split.artistPercentage ?? 0}%
                </span>
              </div>
            </div>

            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#525C56]">
                NEXT PAYOUT
              </div>
              <div className="mt-1.5 font-mono text-base font-semibold text-[#111613] tabular-nums">
                {formatIDR(data?.balance.pendingPayoutsIdr ?? 0)}
              </div>
              <div className="mt-1">
                <Link
                  href="/artist/payouts"
                  className="inline-block rounded border border-[#D5DCD7] bg-[#F0F2F0] px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#525C56] hover:border-[#187A32]/40 hover:text-[#187A32]"
                >
                  {data?.balance.pendingPayoutsIdr ? "PENDING" : "SETTLED"}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-5">
        {loading ? (
          <div
            aria-busy="true"
            className="flex h-72 items-center justify-center rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] font-mono text-xs text-[#525C56]"
          >
            Loading your royalty earnings...
          </div>
        ) : (
          <WaveformChart
            points={waveformPoints}
            title={mode === "daily" ? "DAILY EARNINGS" : "MONTHLY EARNINGS"}
            rightControls={
              <button
                type="button"
                onClick={() => setMode(mode === "daily" ? "monthly" : "daily")}
                className="rounded border border-[#D5DCD7] bg-[#F7F8F7] px-2 py-0.5 font-mono text-[9px] uppercase text-[#525C56] hover:border-[#187A32]/40 hover:text-[#111613]"
              >
                {mode === "daily" ? "SWITCH MONTHLY" : "SWITCH DAILY"}
              </button>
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
