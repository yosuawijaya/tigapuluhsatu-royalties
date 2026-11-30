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

export default function ArtistReportsPage() {
  const [type, setType] = useState("monthly");
  const [period, setPeriod] = useState("");
  const [columns, setColumns] = useState<ReportColumn[]>([]);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [periods, setPeriods] = useState<string[]>([]);
  const [artistName, setArtistName] = useState("");

  useEffect(() => {
    const params = new URLSearchParams({ type });
    if (period) params.set("period", period);
    fetch(`/api/artist/reports?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        setColumns(d.columns ?? []);
        setRows(d.rows ?? []);
        setPeriods(d.periods ?? []);
        setArtistName(d.artist?.stage_name ?? "");
      });
  }, [type, period]);

  function renderCell(val: unknown, format?: "idr" | "number" | "text") {
    if (format === "idr") return formatIDR(Number(val ?? 0));
    if (format === "number") return formatNumber(Number(val ?? 0));
    return String(val ?? "-");
  }

  return (
    <PortalPage
      title="Download Royalty Statements"
      subtitle="Export your personal monthly royalty statements and earnings reports as CSV or PDF"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3 rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-4">
        <div className="flex flex-wrap gap-3 text-xs">
          <div>
            <label className="mb-1 block text-[#525C56]">Statement Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
            >
              <option value="monthly">Monthly Royalty Statements</option>
              <option value="track">Earnings by Track</option>
              <option value="platform">Earnings by Platform</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[#525C56]">Period Filter</label>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
            >
              <option value="">All Periods</option>
              {periods.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() =>
              exportRowsToCsv(`royalty_statement_${type}`, columns, rows)
            }
            disabled={!rows.length}
            className="flex items-center gap-1.5 rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3.5 py-2 text-xs font-medium text-[#111613] hover:border-[#187A32]/40 hover:text-[#187A32] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            onClick={() =>
              exportRowsToPdf(
                `royalty_statement_${type}`,
                `Artist Royalty Statement: ${artistName}`,
                `Period: ${period || "All"} | Report: ${type}`,
                columns,
                rows
              )
            }
            disabled={!rows.length}
            className="flex items-center gap-1.5 rounded-lg bg-[#187A32] px-3.5 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#146629] disabled:opacity-40"
          >
            <FileText className="h-3.5 w-3.5" /> PDF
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
              {rows.map((r, i) => (
                <tr key={i} className="hover:bg-[#F0F2F0]/40">
                  {columns.map((c) => (
                    <td
                      key={c.key}
                      className={`px-4 py-3 ${
                        c.format === "idr" || c.format === "number"
                          ? "text-right font-medium"
                          : "text-[#111613]"
                      }`}
                    >
                      {renderCell(r[c.key], c.format)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PortalPage>
  );
}
