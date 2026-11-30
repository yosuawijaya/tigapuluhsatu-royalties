import crypto from "crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  calculateSplitAmounts,
  convertToIdr,
  resolveRoyaltySplit,
} from "./royalty-engine";

export type StandardField =
  | "reporting_period"
  | "platform"
  | "artist"
  | "track_title"
  | "isrc"
  | "streams"
  | "gross_royalty"
  | "net_royalty"
  | "currency"
  | "territory";

export type ColumnMapping = Record<StandardField, string>;

export const STANDARD_FIELDS: {
  key: StandardField;
  label: string;
  required: boolean;
}[] = [
  { key: "reporting_period", label: "Reporting Period (YYYY-MM)", required: true },
  { key: "platform", label: "Platform (DSP)", required: true },
  { key: "artist", label: "Artist Name", required: true },
  { key: "track_title", label: "Track Title", required: true },
  { key: "isrc", label: "ISRC", required: true },
  { key: "streams", label: "Streams", required: true },
  { key: "gross_royalty", label: "Gross Royalty", required: false },
  { key: "net_royalty", label: "Net Royalty", required: true },
  { key: "currency", label: "Currency", required: true },
  { key: "territory", label: "Territory", required: false },
];

export const RECOGNIZED_CURRENCIES = new Set([
  "IDR",
  "USD",
  "EUR",
  "GBP",
  "SGD",
  "MYR",
  "AUD",
  "JPY",
]);

const ISRC_REGEX = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/i;
const PERIOD_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export interface ValidatedImportRow {
  rowNumber: number;
  rawData: Record<string, unknown>;
  reporting_period: string;
  platform: string;
  artist_name: string;
  track_title: string;
  release_title: string;
  upc: string;
  isrc: string;
  streams: number;
  gross_royalty: number;
  net_royalty: number;
  currency: string;
  territory: string;
  matched_artist_id: number | null;
  matched_track_id: number | null;
  matched_release_id: number | null;
  will_auto_create?: boolean;
  converted_idr_gross: number;
  converted_idr_net: number;
  artist_percentage: number | null;
  label_percentage: number | null;
  artist_earnings_idr: number | null;
  label_earnings_idr: number | null;
  validation_status: "valid" | "error" | "duplicate";
  validation_errors: string[];
  row_hash: string;
}

export interface PreviewValidationSummary {
  totalRows: number;
  validRows: number;
  errorRows: number;
  duplicateRows: number;
  totalNetIdr: number;
  totalArtistIdr: number;
  totalLabelIdr: number;
  rows: ValidatedImportRow[];
  batchStatus: "Needs Review" | "Ready to Import" | "Failed";
}

function normalizeStr(v: unknown): string {
  return String(v ?? "").trim();
}

export function normalizePeriod(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  if (PERIOD_REGEX.test(s)) return s;
  // DD/MM/YYYY or DD-MM-YYYY (e.g. 01/09/2026 -> 2026-09)
  const dmy = s.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2]}`;
  }
  // YYYY-MM-DD or YYYY/MM/DD
  const ymd = s.match(/^(\d{4})[/-](\d{2})[/-](\d{2})$/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2]}`;
  }
  // MM/YYYY
  const my = s.match(/^(\d{2})[/-](\d{4})$/);
  if (my) {
    return `${my[2]}-${my[1]}`;
  }
  return s;
}

export function parseNumeric(v: unknown): number {
  if (typeof v === "number") return v;
  const cleaned = String(v ?? "")
    .replace(/[^0-9.,-]/g, "")
    .trim();
  if (!cleaned) return NaN;

  if (cleaned.includes(",") && cleaned.includes(".")) {
    const lastComma = cleaned.lastIndexOf(",");
    const lastDot = cleaned.lastIndexOf(".");
    if (lastComma > lastDot) {
      return Number(cleaned.replace(/\./g, "").replace(",", "."));
    }
    return Number(cleaned.replace(/,/g, ""));
  }

  if (cleaned.includes(",") && !cleaned.includes(".")) {
    const parts = cleaned.split(",");
    // Single comma with leading 0 (e.g. 0,000396231737) or non-3-digit fractional part is a decimal comma.
    if (
      parts.length === 2 &&
      (parts[0] === "0" || parts[0] === "-0" || parts[1].length !== 3)
    ) {
      return Number(cleaned.replace(",", "."));
    }
    return Number(cleaned.replace(/,/g, ""));
  }

  return Number(cleaned);
}

export function computeRowHash(params: {
  reporting_period: string;
  platform: string;
  isrc: string;
  track_title: string;
  artist_name: string;
  streams: number;
  net_royalty: number;
  currency: string;
  territory: string;
}): string {
  const canonical = [
    params.reporting_period.trim().toLowerCase(),
    params.platform.trim().toLowerCase(),
    params.isrc.replace(/-/g, "").trim().toUpperCase(),
    params.track_title.trim().toLowerCase(),
    params.artist_name.trim().toLowerCase(),
    String(Math.round(params.streams)),
    Number(params.net_royalty).toFixed(12),
    params.currency.trim().toUpperCase(),
    params.territory.trim().toUpperCase(),
  ].join("|");
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export function autoGuessMapping(headers: string[]): ColumnMapping {
  const lowerHeaders = headers.map((h) => ({
    raw: h,
    norm: h.toLowerCase().replace(/[^a-z0-9]/g, ""),
  }));

  const findHeader = (candidates: string[]): string => {
    for (const c of candidates) {
      const exact = lowerHeaders.find((h) => h.norm === c);
      if (exact) return exact.raw;
    }
    for (const c of candidates) {
      const partial = lowerHeaders.find((h) => h.norm.includes(c));
      if (partial) return partial.raw;
    }
    return "";
  };

  return {
    reporting_period: findHeader([
      "bulanlaporan",
      "reportingperiod",
      "period",
      "salemonth",
      "bulanpenjualan",
      "month",
    ]),
    platform: findHeader(["platform", "storename", "store", "dsp", "service"]),
    artist: findHeader(["namaartis", "artist", "artistname", "primaryartist"]),
    track_title: findHeader([
      "judultrack",
      "tracktitle",
      "songtitle",
      "track",
      "title",
      "song",
    ]),
    isrc: findHeader(["isrc", "recordingid"]),
    streams: findHeader([
      "kuantias",
      "kuantitas",
      "streams",
      "unitssold",
      "quantity",
      "units",
      "plays",
    ]),
    gross_royalty: findHeader([
      "pendapatankotor",
      "grossroyalty",
      "grossrevenue",
      "grossidr",
      "gross",
    ]),
    net_royalty: findHeader([
      "pendapatanbersih",
      "netroyalty",
      "netrevenue",
      "netidr",
      "earningsusd",
      "earnings",
      "net",
    ]),
    currency: findHeader([
      "matauangpembayaranklien",
      "matauang",
      "currency",
      "curr",
    ]),
    territory: findHeader([
      "negara",
      "territory",
      "countryofsale",
      "country",
      "region",
    ]),
  };
}

function extractExtraField(
  raw: Record<string, unknown>,
  candidates: string[]
): string {
  for (const key of Object.keys(raw)) {
    const norm = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (candidates.includes(norm)) {
      return normalizeStr(raw[key]);
    }
  }
  return "";
}

export function validateAndPreviewRows(
  db: DatabaseSync,
  rawRows: Record<string, unknown>[],
  mapping: ColumnMapping,
  options: {
    defaultPeriod?: string;
    exchangeRate?: number;
    autoCreateCatalog?: boolean;
  } = {}
): PreviewValidationSummary {
  const autoCreateCatalog = Boolean(options.autoCreateCatalog);

  const artists = db
    .prepare("SELECT id, name, stage_name FROM artists")
    .all() as { id: number; name: string; stage_name: string }[];

  const tracks = db
    .prepare("SELECT id, release_id, title, isrc, primary_artist_id FROM tracks")
    .all() as {
    id: number;
    release_id: number;
    title: string;
    isrc: string;
    primary_artist_id: number;
  }[];

  const existingHashes = new Set<string>(
    (
      db.prepare("SELECT row_hash FROM royalty_transactions").all() as {
        row_hash: string;
      }[]
    ).map((r) => r.row_hash)
  );

  const artistByName = new Map<string, number>();
  for (const a of artists) {
    artistByName.set(a.name.trim().toLowerCase(), a.id);
    artistByName.set(a.stage_name.trim().toLowerCase(), a.id);
  }

  const trackByIsrc = new Map<string, (typeof tracks)[0]>();
  const trackByTitle = new Map<string, (typeof tracks)[0]>();
  for (const t of tracks) {
    trackByIsrc.set(t.isrc.replace(/-/g, "").trim().toUpperCase(), t);
    trackByTitle.set(t.title.trim().toLowerCase(), t);
  }

  const seenHashesInFile = new Set<string>();
  const validatedRows: ValidatedImportRow[] = [];

  let validRows = 0;
  let errorRows = 0;
  let duplicateRows = 0;
  let totalNetIdr = 0;
  let totalArtistIdr = 0;
  let totalLabelIdr = 0;

  rawRows.forEach((raw, index) => {
    const errors: string[] = [];

    const rawPeriod =
      normalizeStr(raw[mapping.reporting_period]) ||
      normalizeStr(options.defaultPeriod);
    const reporting_period = normalizePeriod(rawPeriod);
    const platform = normalizeStr(raw[mapping.platform]);
    const artist_name = normalizeStr(raw[mapping.artist]);
    const track_title = normalizeStr(raw[mapping.track_title]);
    const release_title =
      extractExtraField(raw, ["judulrilis", "releasetitle", "album", "release"]) ||
      track_title;
    const upc = extractExtraField(raw, ["upc", "barcode"]);
    const isrc = normalizeStr(raw[mapping.isrc]).replace(/-/g, "").toUpperCase();
    const streamsNum = parseNumeric(raw[mapping.streams]);
    const netNum = parseNumeric(raw[mapping.net_royalty]);
    const grossRaw = mapping.gross_royalty
      ? parseNumeric(raw[mapping.gross_royalty])
      : netNum;
    const grossNum = Number.isFinite(grossRaw) ? grossRaw : netNum;
    const currency = (normalizeStr(raw[mapping.currency]) || "IDR").toUpperCase();
    const territory = normalizeStr(raw[mapping.territory]) || "ID";

    if (!reporting_period || !PERIOD_REGEX.test(reporting_period)) {
      errors.push("Invalid or missing reporting period (expected YYYY-MM or DD/MM/YYYY)");
    }
    if (!platform) {
      errors.push("Missing platform / DSP name");
    }
    if (!artist_name) {
      errors.push("Missing artist name");
    }
    if (!track_title) {
      errors.push("Missing track title");
    }
    if (!isrc || !ISRC_REGEX.test(isrc)) {
      errors.push("Invalid or missing ISRC format (expected 12 chars e.g. FRX452631365)");
    }
    if (!Number.isFinite(streamsNum) || streamsNum < 0 || !Number.isInteger(streamsNum)) {
      errors.push("Streams must be a non-negative integer");
    }
    if (!Number.isFinite(netNum) || netNum < 0) {
      errors.push("Net royalty must be a valid non-negative number");
    }
    if (!RECOGNIZED_CURRENCIES.has(currency)) {
      errors.push(`Unrecognized currency "${currency}"`);
    }

    const matchedArtistId = artistByName.get(artist_name.toLowerCase()) ?? null;
    if (!matchedArtistId && !autoCreateCatalog) {
      errors.push(`Artist "${artist_name || "-"}" not found in catalog`);
    }

    const matchedTrack =
      trackByIsrc.get(isrc) ?? trackByTitle.get(track_title.toLowerCase()) ?? null;
    if (!matchedTrack && !autoCreateCatalog) {
      errors.push(`Track "${track_title || isrc || "-"}" cannot be identified in catalog`);
    } else if (
      matchedTrack &&
      matchedArtistId &&
      matchedTrack.primary_artist_id !== matchedArtistId
    ) {
      // Verify ISRC and track title do not resolve to conflicting catalog rows.
      if (trackByIsrc.has(isrc) && trackByIsrc.get(isrc)!.id !== matchedTrack.id) {
        errors.push("ISRC and track title point to different catalog tracks");
      }
    }

    const fxRate = currency === "IDR" ? 1 : Number(options.exchangeRate ?? 0);
    if (currency !== "IDR" && (!Number.isFinite(fxRate) || fxRate <= 0)) {
      errors.push(`Exchange rate to IDR is required for ${currency}`);
    }

    const safeStreams = Number.isFinite(streamsNum) ? Math.round(streamsNum) : 0;
    const safeNet = Number.isFinite(netNum) ? netNum : 0;
    const safeGross = Number.isFinite(grossNum) ? grossNum : safeNet;

    const rowHash = computeRowHash({
      reporting_period,
      platform,
      isrc,
      track_title,
      artist_name,
      streams: safeStreams,
      net_royalty: safeNet,
      currency,
      territory,
    });

    const isDuplicate =
      existingHashes.has(rowHash) || seenHashesInFile.has(rowHash);
    seenHashesInFile.add(rowHash);

    let validation_status: "valid" | "error" | "duplicate" = "valid";
    if (isDuplicate) {
      validation_status = "duplicate";
      errors.push("Duplicate record (already exists in ledger or repeated in file)");
    } else if (errors.length > 0) {
      validation_status = "error";
    }

    let converted_idr_gross = 0;
    let converted_idr_net = 0;
    let artist_percentage: number | null = null;
    let label_percentage: number | null = null;
    let artist_earnings_idr: number | null = null;
    let label_earnings_idr: number | null = null;
    const willAutoCreate =
      validation_status === "valid" && (!matchedArtistId || !matchedTrack);

    if (
      validation_status === "valid" &&
      ((matchedArtistId && matchedTrack) || autoCreateCatalog)
    ) {
      converted_idr_net = convertToIdr(safeNet, currency, fxRate);
      converted_idr_gross = convertToIdr(safeGross, currency, fxRate);

      const split =
        matchedArtistId
          ? resolveRoyaltySplit(db, {
              artistId: matchedArtistId,
              releaseId: matchedTrack?.release_id ?? null,
              trackId: matchedTrack?.id ?? null,
            })
          : {
              splitId: null,
              scope: "artist" as const,
              artistPercentage: 90,
              labelPercentage: 10,
            };

      const calc = calculateSplitAmounts(
        converted_idr_net,
        split.artistPercentage,
        split.labelPercentage
      );
      artist_percentage = split.artistPercentage;
      label_percentage = split.labelPercentage;
      artist_earnings_idr = calc.artistEarningsIdr;
      label_earnings_idr = calc.labelEarningsIdr;

      validRows += 1;
      totalNetIdr = Number((totalNetIdr + converted_idr_net).toFixed(2));
      totalArtistIdr = Number((totalArtistIdr + artist_earnings_idr).toFixed(2));
      totalLabelIdr = Number((totalLabelIdr + label_earnings_idr).toFixed(2));
    } else if (validation_status === "duplicate") {
      duplicateRows += 1;
    } else {
      errorRows += 1;
    }

    validatedRows.push({
      rowNumber: index + 1,
      rawData: raw,
      reporting_period,
      platform,
      artist_name,
      track_title,
      release_title,
      upc,
      isrc,
      streams: safeStreams,
      gross_royalty: safeGross,
      net_royalty: safeNet,
      currency,
      territory,
      matched_artist_id: matchedArtistId,
      matched_track_id: matchedTrack?.id ?? null,
      matched_release_id: matchedTrack?.release_id ?? null,
      will_auto_create: willAutoCreate,
      converted_idr_gross,
      converted_idr_net,
      artist_percentage,
      label_percentage,
      artist_earnings_idr,
      label_earnings_idr,
      validation_status,
      validation_errors: errors,
      row_hash: rowHash,
    });
  });

  const batchStatus =
    validRows === 0
      ? "Failed"
      : errorRows > 0 || duplicateRows > 0
        ? "Needs Review"
        : "Ready to Import";

  return {
    totalRows: rawRows.length,
    validRows,
    errorRows,
    duplicateRows,
    totalNetIdr,
    totalArtistIdr,
    totalLabelIdr,
    rows: validatedRows,
    batchStatus,
  };
}

export function commitImportBatch(
  db: DatabaseSync,
  params: {
    filename: string;
    distributorId: number;
    reportingPeriod: string;
    sourceCurrency: string;
    exchangeRate: number;
    uploadedBy: number;
    summary: PreviewValidationSummary;
    autoCreateCatalog?: boolean;
  }
): { batchId: number; importedCount: number; skippedCount: number } {
  const { summary } = params;
  const autoCreateCatalog = Boolean(params.autoCreateCatalog);

  if (summary.validRows === 0) {
    throw new Error("No valid rows available to import");
  }

  db.exec("BEGIN IMMEDIATE;");
  try {
    const batchRes = db
      .prepare(
        `INSERT INTO import_batches (
           filename, distributor_id, reporting_period, source_currency, exchange_rate,
           status, total_rows, valid_rows, error_rows, duplicate_rows, total_idr,
           uploaded_by, imported_at
         ) VALUES (?, ?, ?, ?, ?, 'Imported', ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
      .run(
        params.filename,
        params.distributorId,
        params.reportingPeriod,
        params.sourceCurrency.toUpperCase(),
        params.sourceCurrency.toUpperCase() === "IDR" ? 1 : params.exchangeRate,
        summary.totalRows,
        summary.validRows,
        summary.errorRows,
        summary.duplicateRows,
        summary.totalNetIdr,
        params.uploadedBy
      );

    const batchId = Number(batchRes.lastInsertRowid);

    const insertImportRow = db.prepare(
      `INSERT INTO import_rows (
         batch_id, row_number, raw_data_json, reporting_period, platform, artist_name,
         track_title, isrc, streams, gross_royalty, net_royalty, currency, territory,
         matched_artist_id, matched_track_id, matched_release_id,
         validation_status, validation_errors_json, row_hash
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const insertTx = db.prepare(
      `INSERT INTO royalty_transactions (
         batch_id, import_row_id, artist_id, track_id, release_id, platform, territory,
         reporting_period, transaction_date, streams, original_currency, original_gross,
         original_net, exchange_rate, conversion_date, converted_idr_gross,
         converted_idr_net, row_hash
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, date('now'), ?, ?, ?)`
    );

    const insertAlloc = db.prepare(
      `INSERT INTO royalty_allocations (
         transaction_id, artist_id, track_id, release_id, split_id, split_scope,
         artist_percentage, label_percentage, artist_earnings_idr, label_earnings_idr
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const createdArtists = new Map<string, number>();
    const createdReleases = new Map<string, number>();
    const createdTracks = new Map<string, { id: number; release_id: number }>();

    let importedCount = 0;
    let skippedCount = 0;

    for (const row of summary.rows) {
      let artistId = row.matched_artist_id;
      let trackId = row.matched_track_id;
      let releaseId = row.matched_release_id;

      if (row.validation_status === "valid" && autoCreateCatalog) {
        if (!artistId) {
          const key = row.artist_name.trim().toLowerCase();
          if (createdArtists.has(key)) {
            artistId = createdArtists.get(key)!;
          } else {
            const existing = db
              .prepare(
                "SELECT id FROM artists WHERE lower(name) = ? OR lower(stage_name) = ?"
              )
              .get(key, key) as { id: number } | undefined;
            if (existing) {
              artistId = existing.id;
            } else {
              const slug = key.replace(/[^a-z0-9]+/g, ".") || "artist";
              const email = `${slug}.${Date.now().toString().slice(-4)}@tigapuluhsatu.id`;
              const aRes = db
                .prepare(
                  `INSERT INTO artists (name, stage_name, email, status, bio, country)
                   VALUES (?, ?, ?, 'active', '', 'Indonesia')`
                )
                .run(row.artist_name, row.artist_name, email);
              artistId = Number(aRes.lastInsertRowid);

              db.prepare(
                `INSERT INTO artist_profiles (artist_id, legal_name, bank_account_holder)
                 VALUES (?, ?, ?)`
              ).run(artistId, row.artist_name, row.artist_name);

              const agrRes = db
                .prepare(
                  `INSERT INTO artist_agreements (artist_id, title, artist_percentage, label_percentage, effective_date, status, notes, created_by)
                   VALUES (?, 'TIGAPULUHSATU Standard Split 90/10', 90, 10, date('now'), 'active', 'Auto-created via CSV import', ?)`
                )
                .run(artistId, params.uploadedBy);

              db.prepare(
                `INSERT INTO royalty_splits (scope_type, artist_id, artist_percentage, label_percentage, effective_date, status, agreement_id, created_by)
                 VALUES ('artist', ?, 90, 10, date('now'), 'active', ?, ?)`
              ).run(artistId, Number(agrRes.lastInsertRowid), params.uploadedBy);
            }
            createdArtists.set(key, artistId);
          }
        }

        if (!trackId) {
          const isrcKey = row.isrc.toUpperCase();
          if (createdTracks.has(isrcKey)) {
            const cached = createdTracks.get(isrcKey)!;
            trackId = cached.id;
            releaseId = cached.release_id;
          } else {
            const existingTrack = db
              .prepare("SELECT id, release_id FROM tracks WHERE upper(isrc) = ?")
              .get(isrcKey) as { id: number; release_id: number } | undefined;

            if (existingTrack) {
              trackId = existingTrack.id;
              releaseId = existingTrack.release_id;
            } else {
              const relUpc = row.upc || `AUTO-${isrcKey}`;
              if (createdReleases.has(relUpc)) {
                releaseId = createdReleases.get(relUpc)!;
              } else {
                const existingRel = db
                  .prepare("SELECT id FROM releases WHERE upc = ?")
                  .get(relUpc) as { id: number } | undefined;
                if (existingRel) {
                  releaseId = existingRel.id;
                } else {
                  const rRes = db
                    .prepare(
                      `INSERT INTO releases (title, upc, release_type, release_date, primary_artist_id, status)
                       VALUES (?, ?, 'Single', ?, ?, 'published')`
                    )
                    .run(
                      row.release_title || row.track_title,
                      relUpc,
                      `${row.reporting_period}-01`,
                      artistId
                    );
                  releaseId = Number(rRes.lastInsertRowid);
                }
                createdReleases.set(relUpc, releaseId);
              }

              const tRes = db
                .prepare(
                  `INSERT INTO tracks (release_id, title, isrc, primary_artist_id, collaborating_artists, duration_seconds, genre, status)
                   VALUES (?, ?, ?, ?, '', 180, 'Music Release', 'active')`
                )
                .run(releaseId, row.track_title, isrcKey, artistId);
              trackId = Number(tRes.lastInsertRowid);
            }
            createdTracks.set(isrcKey, { id: trackId, release_id: releaseId! });
          }
        }
      }

      const rowRes = insertImportRow.run(
        batchId,
        row.rowNumber,
        JSON.stringify(row.rawData),
        row.reporting_period,
        row.platform,
        row.artist_name,
        row.track_title,
        row.isrc,
        row.streams,
        row.gross_royalty,
        row.net_royalty,
        row.currency,
        row.territory,
        artistId,
        trackId,
        releaseId,
        row.validation_status,
        JSON.stringify(row.validation_errors),
        row.row_hash
      );

      if (
        row.validation_status !== "valid" ||
        !artistId ||
        !trackId ||
        !releaseId
      ) {
        skippedCount += 1;
        continue;
      }

      const fxRate = row.currency === "IDR" ? 1 : params.exchangeRate;
      const convertedNet = convertToIdr(row.net_royalty, row.currency, fxRate);
      const convertedGross = convertToIdr(row.gross_royalty, row.currency, fxRate);

      const split = resolveRoyaltySplit(db, {
        artistId,
        releaseId,
        trackId,
      });

      const { artistEarningsIdr, labelEarningsIdr } = calculateSplitAmounts(
        convertedNet,
        split.artistPercentage,
        split.labelPercentage
      );

      const txRes = insertTx.run(
        batchId,
        Number(rowRes.lastInsertRowid),
        artistId,
        trackId,
        releaseId,
        row.platform,
        row.territory,
        row.reporting_period,
        `${row.reporting_period}-15`,
        row.streams,
        row.currency,
        row.gross_royalty,
        row.net_royalty,
        fxRate,
        convertedGross,
        convertedNet,
        row.row_hash
      );

      insertAlloc.run(
        Number(txRes.lastInsertRowid),
        artistId,
        trackId,
        releaseId,
        split.splitId,
        split.scope,
        split.artistPercentage,
        split.labelPercentage,
        artistEarningsIdr,
        labelEarningsIdr
      );

      importedCount += 1;
    }

    db.exec("COMMIT;");
    return { batchId, importedCount, skippedCount };
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
}
