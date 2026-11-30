"use client";

import { useEffect, useMemo, useState } from "react";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Upload,
} from "lucide-react";
import { PortalPage, usePortalUser } from "@/components/ui/UserContext";
import { formatCurrency, formatDateShort, formatIDR, formatNumber } from "@/lib/format";
import {
  mirrorImportBatchToFirestore,
  uploadCsvToFirebaseStorage,
} from "@/lib/firebase";
import {
  STANDARD_FIELDS,
  type ColumnMapping,
  type PreviewValidationSummary,
  type StandardField,
} from "@/lib/csv-engine";

interface DistributorRow {
  id: number;
  name: string;
  code: string;
  default_currency: string;
  column_mapping_json: string;
}

interface BatchRow {
  id: number;
  filename: string;
  distributor_name: string;
  reporting_period: string;
  source_currency: string;
  exchange_rate: number;
  status: string;
  total_rows: number;
  valid_rows: number;
  error_rows: number;
  duplicate_rows: number;
  total_idr: number;
  uploaded_by_name: string | null;
  imported_at: string | null;
  created_at: string;
}

const SAMPLE_CSV_IDR = `reporting_period,platform,artist_name,track_title,isrc,streams,gross_royalty,net_royalty,currency,territory
2026-12,Spotify,Nadia Senja,Lampu Malam,IDTP12600001,95000,4500000,4000000,IDR,ID
2026-12,Apple Music,Nadia Senja,Setelah Hujan,IDTP12600002,62000,3100000,2800000,IDR,ID
2026-12,Spotify,Raka Koma,Neon Sudirman,IDTP12600003,81000,3900000,3500000,IDR,SG
2026-12,YouTube Music,SORA,Kaca & Hujan,IDTP12600005,44000,2000000,1800000,IDR,MY`;

const SAMPLE_CSV_USD = `Reporting Period,Store Name,Artist,Song Title,ISRC,Units Sold,Gross Revenue,Net Revenue,Currency,Country of Sale
2026-12,Spotify,Bara Collective,Kopi Pagi,IDTP12600006,54000,152.50,138.20,USD,US
2026-12,Apple Music,Raka Koma,Frekuensi 31,IDTP12600004,39000,118.00,106.40,USD,GB`;

const EMPTY_MAPPING: ColumnMapping = {
  reporting_period: "",
  platform: "",
  artist: "",
  track_title: "",
  isrc: "",
  streams: "",
  gross_royalty: "",
  net_royalty: "",
  currency: "",
  territory: "",
};

function buildTranslatedText(
  summary: PreviewValidationSummary,
  meta: {
    filename: string;
    reportingPeriod: string;
    sourceCurrency: string;
    exchangeRate: number;
  }
): string {
  const headerLines = [
    "LAPORAN ROYALTI TIGAPULUHSATU (HASIL TRANSLATE CSV)",
    `File: ${meta.filename || "pasted_input.csv"} | Periode: ${meta.reportingPeriod} | Mata Uang: ${meta.sourceCurrency} (Kurs: ${formatNumber(meta.sourceCurrency === "IDR" ? 1 : meta.exchangeRate)})`,
    `Status Batch: ${summary.batchStatus} | Total Baris: ${summary.totalRows} (${summary.validRows} valid, ${summary.duplicateRows} duplikat, ${summary.errorRows} error)`,
    `Total Net Royalti: ${formatIDR(summary.totalNetIdr)}`,
    `Total Bagian Artist: ${formatIDR(summary.totalArtistIdr)} | Total Bagian Label: ${formatIDR(summary.totalLabelIdr)}`,
    "--------------------------------------------------------------------",
  ];

  const rowLines = summary.rows.map((r) => {
    const tag = r.validation_status.toUpperCase();
    if (r.validation_status === "valid") {
      const fxInfo =
        r.currency !== "IDR"
          ? ` (${formatCurrency(r.net_royalty, r.currency)} -> ${formatIDR(r.converted_idr_net)})`
          : ` (${formatIDR(r.converted_idr_net)})`;
      return [
        `${r.rowNumber}. [${tag}] ${r.artist_name} - "${r.track_title}" [${r.isrc}]`,
        `   Platform: ${r.platform} (${r.territory}) | Periode: ${r.reporting_period} | ${formatNumber(r.streams)} streams`,
        `   Net Royalti: ${formatIDR(r.converted_idr_net)}${fxInfo}`,
        `   Split ${r.artist_percentage}%/${r.label_percentage}% -> Artist: ${formatIDR(r.artist_earnings_idr)} | Label: ${formatIDR(r.label_earnings_idr)}`,
      ].join("\n");
    }

    return [
      `${r.rowNumber}. [${tag}] ${r.artist_name || "Unknown Artist"} - "${r.track_title || "Unknown Track"}" [${r.isrc || "-"}]`,
      `   Catatan: ${r.validation_errors.join("; ")}`,
    ].join("\n");
  });

  return [...headerLines, ...rowLines].join("\n");
}

export default function AdminCsvImportPage() {
  const user = usePortalUser();
  const [distributors, setDistributors] = useState<DistributorRow[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [distributorId, setDistributorId] = useState<string>("");
  const [reportingPeriod, setReportingPeriod] = useState("2026-12");
  const [sourceCurrency, setSourceCurrency] = useState("EUR");
  const [exchangeRate, setExchangeRate] = useState("17200");
  const [autoCreateCatalog, setAutoCreateCatalog] = useState(true);
  const [inputMode, setInputMode] = useState<"file" | "paste">("file");
  const [pastedCsv, setPastedCsv] = useState("");
  const [filename, setFilename] = useState("");
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>(EMPTY_MAPPING);
  const [summary, setSummary] = useState<PreviewValidationSummary | null>(null);
  const [previewTab, setPreviewTab] = useState<"text" | "table">("text");
  const [copiedText, setCopiedText] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  async function loadHistory() {
    const res = await fetch("/api/admin/import");
    const data = await res.json();
    setDistributors(data.distributors ?? []);
    setBatches(data.batches ?? []);
    if (!distributorId && data.distributors?.length) {
      const first = data.distributors[0] as DistributorRow;
      setDistributorId(String(first.id));
      setSourceCurrency(first.default_currency || "IDR");
    }
  }

  useEffect(() => {
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const translatedText = useMemo(() => {
    if (!summary) return "";
    return buildTranslatedText(summary, {
      filename,
      reportingPeriod,
      sourceCurrency,
      exchangeRate: sourceCurrency === "IDR" ? 1 : Number(exchangeRate),
    });
  }, [summary, filename, reportingPeriod, sourceCurrency, exchangeRate]);

  function applyDistributorPreset(distIdStr: string, fileHeaders: string[]) {
    const dist = distributors.find((d) => String(d.id) === distIdStr);
    if (!dist) return EMPTY_MAPPING;
    setSourceCurrency(dist.default_currency || "IDR");
    try {
      const preset = JSON.parse(dist.column_mapping_json) as Partial<ColumnMapping>;
      const next = { ...EMPTY_MAPPING };
      for (const field of STANDARD_FIELDS) {
        const candidate = preset[field.key] ?? "";
        if (candidate && fileHeaders.includes(candidate)) {
          next[field.key] = candidate;
        }
      }
      setMapping(next);
      return next;
    } catch {
      return EMPTY_MAPPING;
    }
  }

  async function runPreview(
    rowsToValidate: Record<string, unknown>[],
    activeMapping: ColumnMapping,
    currencyOverride?: string,
    fxOverride?: number
  ) {
    setError("");
    setBusy(true);
    const activeCurr = currencyOverride || sourceCurrency;
    const activeFx = fxOverride ?? Number(exchangeRate);
    try {
      const res = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "preview",
          rows: rowsToValidate,
          mapping: activeMapping,
          reporting_period: reportingPeriod,
          exchange_rate: activeCurr === "IDR" ? 1 : activeFx,
          auto_create_catalog: autoCreateCatalog,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Validation failed");
      } else {
        setSummary(data.summary);
        setPreviewTab("text");
      }
    } finally {
      setBusy(false);
    }
  }

  async function processParsedInput(
    parsedHeaders: string[],
    parsedRows: Record<string, unknown>[],
    name: string
  ) {
    setHeaders(parsedHeaders);
    setRawRows(parsedRows);
    setFilename(name);

    let resolvedMapping = EMPTY_MAPPING;
    const guessRes = await fetch("/api/admin/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "guess_mapping", headers: parsedHeaders }),
    });
    if (guessRes.ok) {
      const { mapping: guessed } = await guessRes.json();
      resolvedMapping = guessed;
      setMapping(guessed);
    } else {
      resolvedMapping = applyDistributorPreset(distributorId, parsedHeaders);
    }

    // Detect currency and default FX rate from first row automatically if present.
    const firstCurr = resolvedMapping.currency
      ? String(parsedRows[0]?.[resolvedMapping.currency] ?? "").trim().toUpperCase()
      : "";
    const detectedCurrency = firstCurr || sourceCurrency;
    let detectedFx = Number(exchangeRate);
    if (firstCurr && firstCurr !== sourceCurrency) {
      setSourceCurrency(firstCurr);
      if (firstCurr === "EUR") {
        setExchangeRate("17200");
        detectedFx = 17200;
      } else if (firstCurr === "USD") {
        setExchangeRate("15850");
        detectedFx = 15850;
      } else if (firstCurr === "IDR") {
        setExchangeRate("1");
        detectedFx = 1;
      }
    }

    if (parsedRows.length > 0) {
      await runPreview(parsedRows, resolvedMapping, detectedCurrency, detectedFx);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setError("");
    setSuccessMsg("");
    setSummary(null);

    const files = Array.from(fileList);
    setUploadedFile(files[0]);

    const combinedRows: Record<string, unknown>[] = [];
    let firstHeaders: string[] = [];
    const textChunks: string[] = [];

    for (const file of files) {
      const ext = file.name.split(".").pop()?.toLowerCase();
      if (ext === "xlsx" || ext === "xls") {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: "array" });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
          defval: "",
        });
        if (!firstHeaders.length && rows.length) {
          firstHeaders = Object.keys(rows[0]);
        }
        combinedRows.push(...rows);
        textChunks.push(XLSX.utils.sheet_to_csv(sheet));
      } else {
        const text = await file.text();
        textChunks.push(text);
        const parsed = Papa.parse<Record<string, unknown>>(text, {
          header: true,
          skipEmptyLines: true,
          delimitersToGuess: [";", ",", "\t", "|"],
        });
        if (!firstHeaders.length && parsed.meta.fields?.length) {
          firstHeaders = parsed.meta.fields;
        }
        combinedRows.push(...parsed.data);
      }
    }

    setPastedCsv(textChunks.join("\n"));
    const labelName =
      files.length === 1
        ? files[0].name
        : `${files.length}_artist_files_${reportingPeriod}.csv`;
    await processParsedInput(firstHeaders, combinedRows, labelName);
  }

  async function handleTranslatePastedText() {
    if (!pastedCsv.trim()) {
      setError("Paste CSV or tab-separated text first.");
      return;
    }
    setError("");
    setSuccessMsg("");
    setSummary(null);
    setUploadedFile(null);

    const parsed = Papa.parse<Record<string, unknown>>(pastedCsv.trim(), {
      header: true,
      skipEmptyLines: true,
      delimitersToGuess: [";", ",", "\t", "|"],
    });
    const parsedRows = parsed.data;
    const parsedHeaders = parsed.meta.fields ?? [];
    if (!parsedHeaders.length || !parsedRows.length) {
      setError("Could not parse rows. Include a header row on line 1.");
      return;
    }
    await processParsedInput(
      parsedHeaders,
      parsedRows,
      `pasted_${reportingPeriod}.csv`
    );
  }

  async function handlePreview() {
    setSuccessMsg("");
    await runPreview(rawRows, mapping);
  }

  async function handleConfirmImport() {
    if (!summary || summary.validRows === 0) return;
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          filename: filename || `import_${reportingPeriod}.csv`,
          distributor_id: Number(distributorId),
          reporting_period: reportingPeriod,
          source_currency: sourceCurrency,
          exchange_rate: sourceCurrency === "IDR" ? 1 : Number(exchangeRate),
          auto_create_catalog: autoCreateCatalog,
          rows: rawRows,
          mapping,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Import commit failed");
      } else {
        let storageNote = "";
        const fileToStore =
          uploadedFile ??
          (pastedCsv
            ? new File([pastedCsv], filename || `pasted_${reportingPeriod}.csv`, {
                type: "text/csv",
              })
            : null);

        if (fileToStore) {
          const uploaded = await uploadCsvToFirebaseStorage(
            fileToStore,
            reportingPeriod
          );
          const mirrored = await mirrorImportBatchToFirestore({
            batchId: data.result.batchId,
            filename: filename || fileToStore.name,
            reportingPeriod,
            sourceCurrency,
            exchangeRate: sourceCurrency === "IDR" ? 1 : Number(exchangeRate),
            validRows: data.result.importedCount,
            totalNetIdr: summary.totalNetIdr,
            storagePath: uploaded?.path ?? null,
            uploadedBy: user.email,
          });
          if (uploaded || mirrored) {
            storageNote = " Synced to Firebase Storage & Firestore.";
          }
        }

        setSuccessMsg(
          `Batch #${data.result.batchId} imported: ${data.result.importedCount} ledger entries saved, ${data.result.skippedCount} skipped.${storageNote}`
        );
        setSummary(null);
        setRawRows([]);
        setHeaders([]);
        setFilename("");
        setUploadedFile(null);
        setPastedCsv("");
        loadHistory();
      }
    } finally {
      setBusy(false);
    }
  }

  function downloadFile(content: string, name: string, mime = "text/csv;charset=utf-8;") {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  function copyTranslatedText() {
    if (!translatedText) return;
    navigator.clipboard.writeText(translatedText);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 1800);
  }

  return (
    <PortalPage
      title="CSV & Excel Distributor Import"
      subtitle="Upload or paste statements to auto-translate into readable text, validate ISRCs & duplicates, and commit to the ledger"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-4">
        <div>
          <div className="text-xs font-semibold text-[#111613]">
            Need a test distributor file?
          </div>
          <div className="text-[11px] text-[#525C56]">
            Download sample CSVs or load directly into the Paste & Translate box.
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setInputMode("paste");
              setPastedCsv(SAMPLE_CSV_IDR);
              setSourceCurrency("IDR");
            }}
            className="flex items-center gap-1.5 rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-1.5 text-xs text-[#111613] hover:border-[#187A32]/40 hover:text-[#187A32]"
          >
            <FileText className="h-3.5 w-3.5" /> Load Sample to Text Box
          </button>
          <button
            type="button"
            onClick={() => downloadFile(SAMPLE_CSV_IDR, "believe_sample_2026-12_idr.csv")}
            className="flex items-center gap-1.5 rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-1.5 text-xs text-[#111613] hover:border-[#187A32]/40 hover:text-[#187A32]"
          >
            <Download className="h-3.5 w-3.5" /> Sample IDR CSV
          </button>
          <button
            type="button"
            onClick={() => downloadFile(SAMPLE_CSV_USD, "tunecore_sample_2026-12_usd.csv")}
            className="flex items-center gap-1.5 rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-1.5 text-xs text-[#111613] hover:border-[#187A32]/40 hover:text-[#187A32]"
          >
            <Download className="h-3.5 w-3.5" /> Sample USD CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#187A32]/30 bg-[#187A32]/10 px-4 py-3 text-xs text-[#187A32]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#111613]">
            1. Distributor, Currency & Input Source
          </h2>
          <div className="flex rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setInputMode("file")}
              className={`rounded-md px-3 py-1 font-medium ${
                inputMode === "file"
                  ? "bg-[#FFFFFF] text-[#187A32] shadow-xs"
                  : "text-[#525C56]"
              }`}
            >
              Upload CSV / Excel
            </button>
            <button
              type="button"
              onClick={() => setInputMode("paste")}
              className={`rounded-md px-3 py-1 font-medium ${
                inputMode === "paste"
                  ? "bg-[#FFFFFF] text-[#187A32] shadow-xs"
                  : "text-[#525C56]"
              }`}
            >
              Paste CSV / Text
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs text-[#525C56]">
              Distributor
            </label>
            <select
              value={distributorId}
              onChange={(e) => {
                setDistributorId(e.target.value);
                if (headers.length) applyDistributorPreset(e.target.value, headers);
              }}
              className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-xs text-[#111613]"
            >
              {distributors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.default_currency})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#525C56]">
              Default Period (YYYY-MM)
            </label>
            <input
              type="month"
              value={reportingPeriod}
              onChange={(e) => setReportingPeriod(e.target.value)}
              className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-xs text-[#111613]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#525C56]">
              Source Currency
            </label>
            <select
              value={sourceCurrency}
              onChange={(e) => setSourceCurrency(e.target.value)}
              className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-xs text-[#111613]"
            >
              <option value="IDR">IDR (Indonesian Rupiah)</option>
              <option value="USD">USD (US Dollar)</option>
              <option value="EUR">EUR (Euro)</option>
              <option value="SGD">SGD (Singapore Dollar)</option>
              <option value="MYR">MYR (Malaysian Ringgit)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#525C56]">
              FX Rate to IDR {sourceCurrency === "IDR" ? "(Locked 1)" : "(Locked at import)"}
            </label>
            <input
              type="number"
              disabled={sourceCurrency === "IDR"}
              value={sourceCurrency === "IDR" ? "1" : exchangeRate}
              onChange={(e) => setExchangeRate(e.target.value)}
              className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-xs text-[#111613] disabled:opacity-50"
            />
          </div>
        </div>

        {inputMode === "file" ? (
          <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#D0D7D2] bg-[#F7F8F7] p-6 text-center transition-colors hover:border-[#187A32]/50">
            <Upload className="h-6 w-6 text-[#187A32]" />
            <span className="mt-2 text-xs font-medium text-[#111613]">
              {filename
                ? `Selected: ${filename} (${rawRows.length} rows detected & translated)`
                : "Click to upload one or multiple CSV / Excel files (.csv, .xlsx, .xls)"}
            </span>
            <span className="mt-0.5 text-[11px] text-[#525C56]">
              Supports comma & semicolon (;) delimiters, Indonesian headers, EUR/USD/IDR, and multi-artist batch upload
            </span>
            <input
              type="file"
              multiple
              accept=".csv,.xlsx,.xls"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        ) : (
          <div className="mt-4 space-y-2.5">
            <textarea
              rows={6}
              value={pastedCsv}
              onChange={(e) => setPastedCsv(e.target.value)}
              placeholder="Paste CSV or Excel rows here (include header row on line 1)..."
              className="w-full rounded-xl border border-[#E2E6E3] bg-[#F7F8F7] p-3 font-mono text-xs text-[#111613] placeholder-[#7B8680]"
            />
            <div className="flex justify-end">
              <button
                type="button"
                disabled={busy}
                onClick={handleTranslatePastedText}
                className="flex items-center gap-1.5 rounded-lg bg-[#187A32] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#146629] disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{busy ? "Translating..." : "Translate & Preview"}</span>
              </button>
            </div>
          </div>
        )}
        <label className="mt-3 flex items-center gap-2 text-xs text-[#525C56]">
          <input
            type="checkbox"
            checked={autoCreateCatalog}
            onChange={(e) => setAutoCreateCatalog(e.target.checked)}
          />
          Auto-register missing Artists, Releases (UPC), and Tracks (ISRC) with standard 90% Artist / 10% Label split
        </label>
      </div>

      {headers.length > 0 && (
        <div className="mt-5 rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#111613]">
                2. Flexible Column Mapping
              </h2>
              <p className="text-xs text-[#525C56]">
                Auto-mapped from your input. Adjust any column below and click Re-Translate if needed.
              </p>
            </div>
            <button
              type="button"
              onClick={handlePreview}
              disabled={busy}
              className="flex items-center gap-1.5 rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3.5 py-2 text-xs font-semibold text-[#111613] hover:border-[#187A32] hover:text-[#187A32] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
              <span>Re-Translate & Validate</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {STANDARD_FIELDS.map((field) => (
              <div key={field.key}>
                <label className="mb-1 block text-[11px] text-[#525C56]">
                  {field.label} {field.required && <span className="text-[#187A32]">*</span>}
                </label>
                <select
                  value={mapping[field.key]}
                  onChange={(e) =>
                    setMapping((m) => ({
                      ...m,
                      [field.key as StandardField]: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-2.5 py-1.5 text-xs text-[#111613]"
                >
                  <option value="">Not Mapped</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {summary && (
        <div className="mt-5 rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#111613]">
                3. Translated Statement & Validation Preview
              </h2>
              <p className="text-xs text-[#525C56]">
                Batch Status:{" "}
                <span className="font-medium text-[#187A32]">
                  {summary.batchStatus}
                </span>{" "}
                · Valid: {summary.validRows} · Duplicates: {summary.duplicateRows} · Errors: {summary.errorRows}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPreviewTab("text")}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    previewTab === "text"
                      ? "bg-[#FFFFFF] text-[#187A32]"
                      : "text-[#525C56]"
                  }`}
                >
                  Translated Text
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab("table")}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    previewTab === "table"
                      ? "bg-[#FFFFFF] text-[#187A32]"
                      : "text-[#525C56]"
                  }`}
                >
                  Table View
                </button>
              </div>

              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={busy || summary.validRows === 0}
                className="flex items-center gap-2 rounded-lg bg-[#187A32] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#146629] disabled:opacity-40"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  Confirm Import ({summary.validRows} valid ·{" "}
                  {formatIDR(summary.totalNetIdr)})
                </span>
              </button>
            </div>
          </div>

          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] p-3">
              <div className="text-[11px] text-[#525C56]">Valid Rows</div>
              <div className="mt-1 text-lg font-semibold text-[#187A32]">
                {summary.validRows}
              </div>
            </div>
            <div className="rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] p-3">
              <div className="text-[11px] text-[#525C56]">Duplicate Skipped</div>
              <div className="mt-1 text-lg font-semibold text-amber-700">
                {summary.duplicateRows}
              </div>
            </div>
            <div className="rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] p-3">
              <div className="text-[11px] text-[#525C56]">Error Rows</div>
              <div className="mt-1 text-lg font-semibold text-red-600">
                {summary.errorRows}
              </div>
            </div>
            <div className="rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] p-3">
              <div className="text-[11px] text-[#525C56]">Artist / Label Share</div>
              <div className="mt-1 text-xs font-semibold text-[#111613]">
                {formatIDR(summary.totalArtistIdr)} / {formatIDR(summary.totalLabelIdr)}
              </div>
            </div>
          </div>

          {previewTab === "text" ? (
            <div className="rounded-xl border border-[#E2E6E3] bg-[#F7F8F7] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#525C56]">
                  AUTO-TRANSLATED ROYALTY TEXT
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={copyTranslatedText}
                    className="flex items-center gap-1.5 rounded-lg border border-[#E2E6E3] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#111613] hover:border-[#187A32]"
                  >
                    <ClipboardCopy className="h-3.5 w-3.5" />
                    <span>{copiedText ? "Copied" : "Copy Text"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(
                        translatedText,
                        `translated_${reportingPeriod}.txt`,
                        "text/plain;charset=utf-8;"
                      )
                    }
                    className="flex items-center gap-1.5 rounded-lg border border-[#E2E6E3] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#111613] hover:border-[#187A32]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download .txt</span>
                  </button>
                </div>
              </div>
              <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border border-[#E2E6E3] bg-[#FFFFFF] p-4 font-mono text-xs leading-relaxed text-[#111613]">
                {translatedText}
              </pre>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[#E2E6E3]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E6E3] bg-[#F0F2F0] text-[11px] uppercase text-[#525C56]">
                  <tr>
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Artist / Track / ISRC</th>
                    <th className="px-3 py-2.5">DSP / Period</th>
                    <th className="px-3 py-2.5 text-right">Streams</th>
                    <th className="px-3 py-2.5 text-right">Source Net</th>
                    <th className="px-3 py-2.5 text-right">IDR Net</th>
                    <th className="px-3 py-2.5">Split / Issues</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E6E3]">
                  {summary.rows.map((r) => (
                    <tr key={r.rowNumber} className="hover:bg-[#F7F8F7]">
                      <td className="px-3 py-2.5 text-[#525C56]">{r.rowNumber}</td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase ${
                            r.validation_status === "valid"
                              ? "bg-[#187A32]/10 text-[#187A32]"
                              : r.validation_status === "duplicate"
                                ? "bg-amber-500/10 text-amber-700"
                                : "bg-red-500/10 text-red-600"
                          }`}
                        >
                          {r.validation_status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-[#111613]">
                          {r.track_title || "-"}
                        </div>
                        <div className="text-[11px] text-[#525C56]">
                          {r.artist_name || "-"} · {r.isrc || "-"}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[#525C56]">
                        {r.platform} · {r.reporting_period}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatNumber(r.streams)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#525C56]">
                        {formatCurrency(r.net_royalty, r.currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-[#111613]">
                        {formatIDR(r.converted_idr_net)}
                      </td>
                      <td className="px-3 py-2.5 text-[11px]">
                        {r.validation_status === "valid" ? (
                          <span className="text-[#187A32]">
                            {r.artist_percentage}% ({formatIDR(r.artist_earnings_idr)})
                          </span>
                        ) : (
                          <span className="text-red-600">
                            {r.validation_errors.join("; ")}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="mt-5 rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5">
        <div className="mb-3 flex items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 text-[#187A32]" />
          <h2 className="text-sm font-semibold text-[#111613]">
            Import Batch History
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E6E3] text-[11px] uppercase text-[#525C56]">
              <tr>
                <th className="py-2.5 pr-4">Batch File</th>
                <th className="py-2.5 pr-4">Distributor</th>
                <th className="py-2.5 pr-4">Period</th>
                <th className="py-2.5 pr-4">FX</th>
                <th className="py-2.5 pr-4 text-right">Valid / Dup / Err</th>
                <th className="py-2.5 pr-4 text-right">Total IDR</th>
                <th className="py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6E3]">
              {batches.map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 pr-4">
                    <div className="font-medium text-[#111613]">{b.filename}</div>
                    <div className="text-[10px] text-[#525C56]">
                      {formatDateShort(b.imported_at || b.created_at)}
                    </div>
                  </td>
                  <td className="py-2.5 pr-4 text-[#525C56]">{b.distributor_name}</td>
                  <td className="py-2.5 pr-4">{b.reporting_period}</td>
                  <td className="py-2.5 pr-4 text-[#525C56]">
                    {b.source_currency} @ {formatNumber(b.exchange_rate)}
                  </td>
                  <td className="py-2.5 pr-4 text-right">
                    {b.valid_rows} / {b.duplicate_rows} / {b.error_rows}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-semibold text-[#187A32]">
                    {formatIDR(b.total_idr)}
                  </td>
                  <td className="py-2.5">
                    <span className="rounded-full bg-[#187A32]/10 px-2 py-0.5 text-[10px] font-medium text-[#187A32]">
                      {b.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PortalPage>
  );
}
