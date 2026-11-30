"use client";

import { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { PortalPage } from "@/components/ui/UserContext";
import {
  exportRowsToCsv,
  exportRowsToPdf,
  type ReportColumn,
} from "@/lib/export-utils";
import { formatIDR, formatNumber } from "@/lib/format";

const REPORT_TYPES = [
  { id: "monthly", label: "Monthly Royalty Statement" },
  { id: "artist", label: "Artist Royalty Report" },
  { id: "platform", label: "Platform Report" },
  { id: "track", label: "Track Report" },
  { id: "payout", label: "Payout Report" },
];

export default function AdminReportsPage() {
  const [type, setType] = useState("monthly");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [artistId, setArtistId] = useState("");
  const [columns, setColumns] = useState<ReportColumn[]>([]);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [artists, setArtists] = useState<{ id: number; stage_name: string }[]>([]);

  useEffect(() => {
    const params = new URLSearchParams({ type });
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (artistId) params.set("artistId", artistId);
    fetch(`/api/admin/reports?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        setColumns(d.columns ?? []);
        setRows(d.rows ?? []);
        setArtists(d.artists ?? []);
      });
  }, [type, from, to, artistId]);

  const currentLabel =
    REPORT_TYPES.find((r) => r.id === type)?.label || "Royalty Report";

  function renderCell(val: unknown, format?: "idr" | "number" | "text") {
    if (format === "idr") return formatIDR(Number(val ?? 0));
    if (format === "number") return formatNumber(Number(val ?? 0));
    return String(val ?? "-");
  }

  return (
    <PortalPage
      title="Financial Reports & Exports"
      subtitle="Generate ledger-backed statements and export directly to CSV or PDF"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3 rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-4">
        <div className="flex flex-wrap gap-3 text-xs">
          <div>
            <label className="mb-1 block text-[#525C56]">Report Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
            >
              {REPORT_TYPES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[#525C56]">From Period</label>
            <input
              type="month"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[#525C56]">To Period</label>
            <input
              type="month"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[#525C56]">Artist Filter</label>
            <select
              value={artistId}
              onChange={(e) => setArtistId(e.target.value)}
              className="rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
            >
              <option value="">All Artists</option>
              {artists.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.stage_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() =>
              exportRowsToCsv(`tigapuluhsatu_${type}_report`, columns, rows)
            }
            disabled={!rows.length}
            className="flex items-center gap-1.5 rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3.5 py-2 text-xs font-medium text-[#111613] hover:border-[#187A32]/40 hover:text-[#187A32] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            onClick={() =>
              exportRowsToPdf(
                `tigapuluhsatu_${type}_report`,
                currentLabel,
                `TIGAPULUHSATU Internal Financial Statement (${rows.length} rows)`,
                columns,
                rows
              )
            }
            disabled={!rows.length}
            className="flex items-center gap-1.5 rounded-lg bg-[#187A32] px-3.5 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#146629] disabled:opacity-40"
          >
            <FileText className="h-3.5 w-3.5" /> Export PDF
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E2E6E3] bg-[#FFFFFF]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E6E3] bg-[#F0F2F0]/60 text-[11px] uppercase text-[#525C56]">
              <tr>
                {columns.map((c) => (
                  <th
                    key={c.key}
                    className={`px-4 py-3 ${
                      c.format === "idr" || c.format === "number"
                        ? "text-right"
                        : ""
                    }`}
                  >
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6E3]">
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={Math.max(1, columns.length)}
                    className="px-4 py-8 text-center text-[#525C56]"
                  >
                    No records match the current report filters.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#F0F2F0]/40">
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={`px-4 py-3 ${
                          c.format === "idr" || c.format === "number"
                            ? "text-right font-medium"
                            : "text-[#111613]"
                        }`}
                      >
                        {renderCell(row[c.key], c.format)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </PortalPage>
  );
}
