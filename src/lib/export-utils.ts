"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatIDR, formatNumber } from "./format";

export interface ReportColumn {
  key: string;
  label: string;
  format?: "idr" | "number" | "text";
}

function formatCell(
  value: unknown,
  format: "idr" | "number" | "text" = "text"
): string {
  if (format === "idr") return formatIDR(Number(value ?? 0));
  if (format === "number") return formatNumber(Number(value ?? 0));
  return String(value ?? "");
}

export function exportRowsToCsv(
  filename: string,
  columns: ReportColumn[],
  rows: Record<string, unknown>[]
): void {
  const escape = (val: string) =>
    /[",\n]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;

  const headerLine = columns.map((c) => escape(c.label)).join(",");
  const dataLines = rows.map((row) =>
    columns
      .map((c) => escape(formatCell(row[c.key], c.format)))
      .join(",")
  );
  const csv = [headerLine, ...dataLines].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportRowsToPdf(
  filename: string,
  title: string,
  subtitle: string,
  columns: ReportColumn[],
  rows: Record<string, unknown>[]
): void {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });

  doc.setFillColor(13, 15, 15);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 72, "F");

  doc.setTextColor(101, 214, 74);
  doc.setFontSize(11);
  doc.text("TIGAPULUHSATU ROYALTY MANAGEMENT", 36, 28);

  doc.setTextColor(244, 245, 244);
  doc.setFontSize(16);
  doc.text(title, 36, 48);

  doc.setTextColor(136, 143, 139);
  doc.setFontSize(9);
  doc.text(`${subtitle}  |  Generated: ${new Date().toLocaleString("en-GB")}`, 36, 63);

  autoTable(doc, {
    startY: 88,
    head: [columns.map((c) => c.label)],
    body: rows.map((r) => columns.map((c) => formatCell(r[c.key], c.format))),
    styles: {
      fontSize: 9,
      cellPadding: 6,
      textColor: [24, 24, 27],
    },
    headStyles: {
      fillColor: [21, 24, 24],
      textColor: [101, 214, 74],
      fontStyle: "bold",
    },
    alternateRowStyles: {
      fillColor: [246, 248, 247],
    },
  });

  doc.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}
