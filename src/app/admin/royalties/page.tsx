"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { PortalPage } from "@/components/ui/UserContext";
import { formatCurrency, formatDateShort, formatIDR, formatNumber } from "@/lib/format";

interface RoyaltiesResponse {
  monthlyStatements: {
    period: string;
    transaction_count: number;
    streams: number;
    gross_idr: number;
    net_idr: number;
    artist_earnings_idr: number;
    label_earnings_idr: number;
  }[];
  platformBreakdown: {
    platform: string;
    streams: number;
    net_idr: number;
    artist_earnings_idr: number;
    label_earnings_idr: number;
  }[];
  trackBreakdown: {
    id: number;
    title: string;
    isrc: string;
    artist_name: string;
    streams: number;
    net_idr: number;
    artist_earnings_idr: number;
  }[];
  artistBreakdown: {
    id: number;
    stage_name: string;
    streams: number;
    net_idr: number;
    artist_earnings_idr: number;
    label_earnings_idr: number;
  }[];
  ledgerTransactions: {
    id: number;
    reporting_period: string;
    platform: string;
    territory: string;
    streams: number;
    original_currency: string;
    original_net: number;
    exchange_rate: number;
    converted_idr_net: number;
    artist_name: string;
    track_title: string;
    isrc: string;
    split_scope: string;
    artist_percentage: number;
    artist_earnings_idr: number;
    label_earnings_idr: number;
  }[];
  adjustments: {
    id: number;
    artist_name: string;
    track_title: string | null;
    reporting_period: string;
    adjustment_type: string;
    amount_idr: number;
    artist_earnings_idr: number;
    reason: string;
    created_at: string;
  }[];
  importHistory: {
    id: number;
    filename: string;
    distributor_name: string;
    reporting_period: string;
    source_currency: string;
    exchange_rate: number;
    status: string;
    valid_rows: number;
    error_rows: number;
    duplicate_rows: number;
    total_idr: number;
    imported_at: string;
  }[];
  artists: { id: number; stage_name: string }[];
  tracks: { id: number; title: string; primary_artist_id: number }[];
}

export default function AdminRoyaltiesPage() {
  const [data, setData] = useState<RoyaltiesResponse | null>(null);
  const [tab, setTab] = useState<
    "statements" | "platform" | "track" | "artist" | "ledger" | "adjustments" | "imports"
  >("statements");
  const [periodFilter, setPeriodFilter] = useState("");
  const [showAdjModal, setShowAdjModal] = useState(false);
  const [adjForm, setAdjForm] = useState({
    artist_id: "",
    track_id: "",
    reporting_period: "2026-11",
    adjustment_type: "credit",
    amount_idr: "",
    reason: "",
  });

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (periodFilter) params.set("period", periodFilter);
    const res = await fetch(`/api/admin/royalties?${params.toString()}`);
    if (res.ok) setData(await res.json());
  }, [periodFilter]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!showAdjModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowAdjModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showAdjModal]);

  async function submitAdjustment(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/royalties", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(adjForm),
    });
    if (res.ok) {
      setShowAdjModal(false);
      setAdjForm({
        artist_id: "",
        track_id: "",
        reporting_period: "2026-11",
        adjustment_type: "credit",
        amount_idr: "",
        reason: "",
      });
      load();
    }
  }

  const tabs = [
    { id: "statements", label: "Monthly Statements" },
    { id: "platform", label: "Platform" },
    { id: "track", label: "Tracks" },
    { id: "artist", label: "Artists" },
    { id: "ledger", label: "Append-Only Ledger" },
    { id: "adjustments", label: "Adjustments" },
    { id: "imports", label: "Import History" },
  ] as const;

  return (
    <PortalPage
      title="Royalties & Append-Only Ledger"
      subtitle="Monthly statements, DSP breakdowns, immutable split snapshots, and ledger adjustments"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg border border-[#E2E6E3] bg-[#FFFFFF] p-1 text-xs">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                tab === t.id
                  ? "bg-[#F0F2F0] text-[#187A32]"
                  : "text-[#525C56] hover:text-[#111613]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="month"
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="rounded-lg border border-[#E2E6E3] bg-[#FFFFFF] px-3 py-1.5 text-xs text-[#111613]"
          />
          {periodFilter && (
            <button
              onClick={() => setPeriodFilter("")}
              className="text-xs text-[#187A32] hover:underline"
            >
              Clear
            </button>
          )}
          <button
            onClick={() => setShowAdjModal(true)}
            className="flex items-center gap-1.5 rounded-lg bg-[#187A32] px-3 py-1.5 text-xs font-semibold text-[#FFFFFF]"
          >
            <Plus className="h-3.5 w-3.5" /> New Adjustment
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E2E6E3] bg-[#FFFFFF]">
        <div className="overflow-x-auto">
          {tab === "statements" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E6E3] bg-[#F0F2F0]/60 text-[11px] uppercase text-[#525C56]">
                <tr>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3 text-right">Ledger Entries</th>
                  <th className="px-4 py-3 text-right">Streams</th>
                  <th className="px-4 py-3 text-right">Gross (IDR)</th>
                  <th className="px-4 py-3 text-right">Net (IDR)</th>
                  <th className="px-4 py-3 text-right">Artist Share</th>
                  <th className="px-4 py-3 text-right">Label Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6E3]">
                {(data?.monthlyStatements ?? []).map((m) => (
                  <tr key={m.period} className="hover:bg-[#F0F2F0]/40">
                    <td className="px-4 py-3 font-semibold text-[#111613]">
                      {m.period}
                    </td>
                    <td className="px-4 py-3 text-right text-[#525C56]">
                      {m.transaction_count}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatNumber(m.streams)}
                    </td>
                    <td className="px-4 py-3 text-right text-[#525C56]">
                      {formatIDR(m.gross_idr)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#111613]">
                      {formatIDR(m.net_idr)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#187A32]">
                      {formatIDR(m.artist_earnings_idr)}
                    </td>
                    <td className="px-4 py-3 text-right text-[#111613]">
                      {formatIDR(m.label_earnings_idr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "platform" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E6E3] bg-[#F0F2F0]/60 text-[11px] uppercase text-[#525C56]">
                <tr>
                  <th className="px-4 py-3">Platform</th>
                  <th className="px-4 py-3 text-right">Streams</th>
                  <th className="px-4 py-3 text-right">Net Royalty</th>
                  <th className="px-4 py-3 text-right">Artist Share</th>
                  <th className="px-4 py-3 text-right">Label Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6E3]">
                {(data?.platformBreakdown ?? []).map((p) => (
                  <tr key={p.platform} className="hover:bg-[#F0F2F0]/40">
                    <td className="px-4 py-3 font-semibold text-[#111613]">
                      {p.platform}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatNumber(p.streams)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatIDR(p.net_idr)}
                    </td>
                    <td className="px-4 py-3 text-right text-[#187A32]">
                      {formatIDR(p.artist_earnings_idr)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatIDR(p.label_earnings_idr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "track" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E6E3] bg-[#F0F2F0]/60 text-[11px] uppercase text-[#525C56]">
                <tr>
                  <th className="px-4 py-3">Track</th>
                  <th className="px-4 py-3">Artist</th>
                  <th className="px-4 py-3 text-right">Streams</th>
                  <th className="px-4 py-3 text-right">Net Royalty</th>
                  <th className="px-4 py-3 text-right">Artist Earnings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6E3]">
                {(data?.trackBreakdown ?? []).map((t) => (
                  <tr key={t.id} className="hover:bg-[#F0F2F0]/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#111613]">{t.title}</div>
                      <div className="font-mono text-[11px] text-[#525C56]">
                        {t.isrc}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#525C56]">{t.artist_name}</td>
                    <td className="px-4 py-3 text-right">
                      {formatNumber(t.streams)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatIDR(t.net_idr)}
                    </td>
                    <td className="px-4 py-3 text-right text-[#187A32]">
                      {formatIDR(t.artist_earnings_idr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "artist" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E6E3] bg-[#F0F2F0]/60 text-[11px] uppercase text-[#525C56]">
                <tr>
                  <th className="px-4 py-3">Artist</th>
                  <th className="px-4 py-3 text-right">Streams</th>
                  <th className="px-4 py-3 text-right">Net Royalty</th>
                  <th className="px-4 py-3 text-right">Artist Share</th>
                  <th className="px-4 py-3 text-right">Label Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6E3]">
                {(data?.artistBreakdown ?? []).map((a) => (
                  <tr key={a.id} className="hover:bg-[#F0F2F0]/40">
                    <td className="px-4 py-3 font-semibold text-[#111613]">
                      {a.stage_name}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatNumber(a.streams)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatIDR(a.net_idr)}
                    </td>
                    <td className="px-4 py-3 text-right text-[#187A32]">
                      {formatIDR(a.artist_earnings_idr)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatIDR(a.label_earnings_idr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "ledger" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E6E3] bg-[#F0F2F0]/60 text-[11px] uppercase text-[#525C56]">
                <tr>
                  <th className="px-4 py-3">Period / DSP</th>
                  <th className="px-4 py-3">Artist / Track</th>
                  <th className="px-4 py-3 text-right">Original</th>
                  <th className="px-4 py-3 text-right">FX Rate</th>
                  <th className="px-4 py-3 text-right">Net IDR</th>
                  <th className="px-4 py-3">Split</th>
                  <th className="px-4 py-3 text-right">Artist / Label</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6E3]">
                {(data?.ledgerTransactions ?? []).map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#F0F2F0]/40">
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#111613]">
                        {tx.reporting_period} · {tx.platform}
                      </div>
                      <div className="text-[11px] text-[#525C56]">
                        {tx.territory} · {formatNumber(tx.streams)} streams
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#111613]">
                        {tx.track_title}
                      </div>
                      <div className="text-[11px] text-[#525C56]">
                        {tx.artist_name} · {tx.isrc}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right text-[#525C56]">
                      {formatCurrency(tx.original_net, tx.original_currency)}
                    </td>
                    <td className="px-4 py-3 text-right text-[#525C56]">
                      {tx.original_currency === "IDR"
                        ? "1"
                        : formatNumber(tx.exchange_rate)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#111613]">
                      {formatIDR(tx.converted_idr_net)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-[#F0F2F0] px-2 py-0.5 text-[10px] text-[#525C56]">
                        {tx.artist_percentage}% ({tx.split_scope})
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="text-[#187A32]">
                        {formatIDR(tx.artist_earnings_idr)}
                      </div>
                      <div className="text-[10px] text-[#525C56]">
                        {formatIDR(tx.label_earnings_idr)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "adjustments" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E6E3] bg-[#F0F2F0]/60 text-[11px] uppercase text-[#525C56]">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Artist</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3 text-right">Amount (IDR)</th>
                  <th className="px-4 py-3 text-right">Artist Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6E3]">
                {(data?.adjustments ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[#525C56]">
                      No royalty adjustments recorded.
                    </td>
                  </tr>
                ) : (
                  (data?.adjustments ?? []).map((adj) => (
                    <tr key={adj.id}>
                      <td className="px-4 py-3 text-[#525C56]">
                        {formatDateShort(adj.created_at)}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#111613]">
                        {adj.artist_name}
                      </td>
                      <td className="px-4 py-3">{adj.reporting_period}</td>
                      <td className="px-4 py-3 uppercase text-[#187A32]">
                        {adj.adjustment_type}
                      </td>
                      <td className="px-4 py-3 text-[#525C56]">{adj.reason}</td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {formatIDR(adj.amount_idr)}
                      </td>
                      <td className="px-4 py-3 text-right text-[#187A32]">
                        {formatIDR(adj.artist_earnings_idr)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "imports" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E6E3] bg-[#F0F2F0]/60 text-[11px] uppercase text-[#525C56]">
                <tr>
                  <th className="px-4 py-3">Filename</th>
                  <th className="px-4 py-3">Distributor</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Currency / FX</th>
                  <th className="px-4 py-3 text-right">Rows</th>
                  <th className="px-4 py-3 text-right">Total IDR</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6E3]">
                {(data?.importHistory ?? []).map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3 font-medium text-[#111613]">
                      {b.filename}
                    </td>
                    <td className="px-4 py-3 text-[#525C56]">
                      {b.distributor_name}
                    </td>
                    <td className="px-4 py-3">{b.reporting_period}</td>
                    <td className="px-4 py-3 text-[#525C56]">
                      {b.source_currency} @ {formatNumber(b.exchange_rate)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {b.valid_rows} valid / {b.duplicate_rows} dup / {b.error_rows} err
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#187A32]">
                      {formatIDR(b.total_idr)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-[#187A32]/10 px-2 py-0.5 text-[10px] font-medium text-[#187A32]">
                        {b.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {showAdjModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111613]/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#E2E6E3] bg-[#FFFFFF] p-6 text-xs">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111613]">
                Record Append-Only Royalty Adjustment
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowAdjModal(false)}
                className="text-[#525C56]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitAdjustment} className="space-y-3">
              <select
                required
                value={adjForm.artist_id}
                onChange={(e) =>
                  setAdjForm({ ...adjForm, artist_id: e.target.value })
                }
                className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
              >
                <option value="">Select Artist...</option>
                {data?.artists.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.stage_name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={adjForm.adjustment_type}
                  onChange={(e) =>
                    setAdjForm({ ...adjForm, adjustment_type: e.target.value })
                  }
                  className="rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                >
                  <option value="credit">Credit (+)</option>
                  <option value="debit">Debit (-)</option>
                  <option value="reversal">Reversal (-)</option>
                </select>
                <input
                  type="month"
                  required
                  value={adjForm.reporting_period}
                  onChange={(e) =>
                    setAdjForm({ ...adjForm, reporting_period: e.target.value })
                  }
                  className="rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                />
              </div>
              <input
                type="number"
                required
                min={1}
                placeholder="Net Amount (IDR)"
                value={adjForm.amount_idr}
                onChange={(e) =>
                  setAdjForm({ ...adjForm, amount_idr: e.target.value })
                }
                className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
              />
              <textarea
                required
                rows={2}
                placeholder="Audit reason for adjustment..."
                value={adjForm.reason}
                onChange={(e) =>
                  setAdjForm({ ...adjForm, reason: e.target.value })
                }
                className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-[#187A32] py-2 font-semibold text-[#FFFFFF]"
              >
                Commit Ledger Adjustment
              </button>
            </form>
          </div>
        </div>
      )}
    </PortalPage>
  );
}
