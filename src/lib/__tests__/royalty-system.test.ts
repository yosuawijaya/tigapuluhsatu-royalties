import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createDatabase, type DbClient } from "../db";
import { formatIDR } from "../format";
import {
  calculateSplitAmounts,
  convertToIdr,
  getArtistBalance,
  resolveRoyaltySplit,
} from "../royalty-engine";
import {
  commitImportBatch,
  validateAndPreviewRows,
  type ColumnMapping,
} from "../csv-engine";
import { canPerformAdminAction, canPerformSuperAdminAction } from "../auth";

const MAPPING: ColumnMapping = {
  reporting_period: "reporting_period",
  platform: "platform",
  artist: "artist_name",
  track_title: "track_title",
  isrc: "isrc",
  streams: "streams",
  gross_royalty: "gross_royalty",
  net_royalty: "net_royalty",
  currency: "currency",
  territory: "territory",
};

describe("TIGAPULUHSATU Royalty Management Core Engine", () => {
  let db: DbClient;

  beforeEach(async () => {
    db = await createDatabase(":memory:");
  });

  afterEach(async () => {
    await db.close();
  });

  it("formats IDR cleanly as Rp12.500.000", () => {
    expect(formatIDR(12500000)).toBe("Rp12.500.000");
    expect(formatIDR(0)).toBe("Rp0");
    expect(formatIDR(-500000)).toBe("-Rp500.000");
  });

  it("calculates exact royalty split shares for Rp10.000.000 at 90/10", () => {
    const res = calculateSplitAmounts(10_000_000, 90, 10);
    expect(res.artistEarningsIdr).toBe(9_000_000);
    expect(res.labelEarningsIdr).toBe(1_000_000);
  });

  it("applies 90/10 split for all artists and still supports Track > Release > Artist overrides", async () => {
    const track1Split = await resolveRoyaltySplit(db, {
      artistId: 1,
      releaseId: 1,
      trackId: 1,
    });
    expect(track1Split.scope).toBe("artist");
    expect(track1Split.artistPercentage).toBe(90);
    expect(track1Split.labelPercentage).toBe(10);

    const artist2Split = await resolveRoyaltySplit(db, { artistId: 2 });
    expect(artist2Split.artistPercentage).toBe(90);
    expect(artist2Split.labelPercentage).toBe(10);

    await db.run(
      `INSERT INTO royalty_splits (scope_type, artist_id, release_id, artist_percentage, label_percentage, effective_date, status)
       VALUES ('release', 1, 1, 85, 15, '2026-11-01', 'active')`
    );
    await db.run(
      `INSERT INTO royalty_splits (scope_type, artist_id, release_id, track_id, artist_percentage, label_percentage, effective_date, status)
       VALUES ('track', 1, 1, 2, 80, 20, '2026-11-01', 'active')`
    );

    const afterReleaseT1 = await resolveRoyaltySplit(db, {
      artistId: 1,
      releaseId: 1,
      trackId: 1,
    });
    expect(afterReleaseT1.scope).toBe("release");
    expect(afterReleaseT1.artistPercentage).toBe(85);

    const afterTrackT2 = await resolveRoyaltySplit(db, {
      artistId: 1,
      releaseId: 1,
      trackId: 2,
    });
    expect(afterTrackT2.scope).toBe("track");
    expect(afterTrackT2.artistPercentage).toBe(80);
  });

  it("validates CSV rows, detects duplicates, converts USD to IDR, and prevents double earnings", async () => {
    const rows = [
      {
        reporting_period: "2026-12",
        platform: "Spotify",
        artist_name: "Nadia Senja",
        track_title: "Lampu Malam",
        isrc: "IDTP12600001",
        streams: "10000",
        gross_royalty: "110",
        net_royalty: "100",
        currency: "USD",
        territory: "US",
      },
      {
        reporting_period: "2026-12",
        platform: "Spotify",
        artist_name: "Nadia Senja",
        track_title: "Lampu Malam",
        isrc: "IDTP12600001",
        streams: "10000",
        gross_royalty: "110",
        net_royalty: "100",
        currency: "USD",
        territory: "US",
      },
      {
        reporting_period: "2026-12",
        platform: "Spotify",
        artist_name: "Unknown Artist",
        track_title: "Ghost Song",
        isrc: "BAD-ISRC",
        streams: "-5",
        gross_royalty: "10",
        net_royalty: "10",
        currency: "USD",
        territory: "US",
      },
    ];

    const preview = await validateAndPreviewRows(db, rows, MAPPING, {
      defaultPeriod: "2026-12",
      exchangeRate: 16000,
    });

    expect(preview.totalRows).toBe(3);
    expect(preview.validRows).toBe(1);
    expect(preview.duplicateRows).toBe(1);
    expect(preview.errorRows).toBe(1);
    expect(preview.totalNetIdr).toBe(1_600_000);
    expect(preview.totalArtistIdr).toBe(1_440_000);
    expect(preview.totalLabelIdr).toBe(160_000);

    const commit = await commitImportBatch(db, {
      filename: "test_usd.csv",
      distributorId: 1,
      reportingPeriod: "2026-12",
      sourceCurrency: "USD",
      exchangeRate: 16000,
      uploadedBy: 1,
      summary: preview,
    });
    expect(commit.importedCount).toBe(1);
    expect(commit.skippedCount).toBe(2);

    const secondPreview = await validateAndPreviewRows(db, [rows[0]], MAPPING, {
      defaultPeriod: "2026-12",
      exchangeRate: 16000,
    });
    expect(secondPreview.validRows).toBe(0);
    expect(secondPreview.duplicateRows).toBe(1);
  });

  it("preserves historical allocations when an artist's royalty split is updated", async () => {
    const before = (await db.get<{ total: number }>(
      "SELECT COALESCE(SUM(artist_earnings_idr), 0) AS total FROM royalty_allocations WHERE artist_id = 1"
    ))!;

    await db.run(
      "UPDATE royalty_splits SET status = 'archived' WHERE artist_id = 1 AND scope_type = 'artist'"
    );
    await db.run(
      `INSERT INTO royalty_splits (scope_type, artist_id, artist_percentage, label_percentage, effective_date, status)
       VALUES ('artist', 1, 80, 20, '2026-12-01', 'active')`
    );

    const after = (await db.get<{ total: number }>(
      "SELECT COALESCE(SUM(artist_earnings_idr), 0) AS total FROM royalty_allocations WHERE artist_id = 1"
    ))!;

    expect(after.total).toBe(before.total);
  });

  it("tracks available payout balance accurately across Pending, Paid, and Cancelled payouts", async () => {
    const initial = await getArtistBalance(db, 1);
    expect(initial.availableBalanceIdr).toBeGreaterThan(1_000_000);

    const pRes = await db.run(
      `INSERT INTO payouts (artist_id, amount_idr, status, payment_method, payment_reference, payment_date)
       VALUES (1, 1000000, 'Pending', 'BCA', 'REF-TEST-1', '2026-11-29')`
    );
    const payoutId = pRes.lastInsertRowid;

    const afterPending = await getArtistBalance(db, 1);
    expect(afterPending.availableBalanceIdr).toBe(
      initial.availableBalanceIdr - 1_000_000
    );

    await db.run("UPDATE payouts SET status = 'Cancelled' WHERE id = ?", [
      payoutId,
    ]);
    const afterCancel = await getArtistBalance(db, 1);
    expect(afterCancel.availableBalanceIdr).toBe(initial.availableBalanceIdr);
  });

  it("enforces RBAC role checks strictly", () => {
    const artistUser = {
      id: 3,
      name: "Nadia",
      email: "nadia@tigapuluhsatu.id",
      role: "artist" as const,
      artist_id: 1,
    };
    const adminUser = {
      id: 2,
      name: "Dina",
      email: "admin@tigapuluhsatu.id",
      role: "admin" as const,
      artist_id: null,
    };
    const superUser = {
      id: 1,
      name: "Aria",
      email: "superadmin@tigapuluhsatu.id",
      role: "super_admin" as const,
      artist_id: null,
    };

    expect(canPerformAdminAction(artistUser)).toBe(false);
    expect(canPerformAdminAction(adminUser)).toBe(true);
    expect(canPerformSuperAdminAction(adminUser)).toBe(false);
    expect(canPerformSuperAdminAction(superUser)).toBe(true);
    expect(convertToIdr(10, "USD", 15850)).toBe(158500);
  });

  it("parses Indonesian semicolon EUR CSV rows with DD/MM/YYYY dates, comma decimals, and auto-creates catalog", async () => {
    const idMapping: ColumnMapping = {
      reporting_period: "Bulan laporan",
      platform: "Platform",
      artist: "Nama Artis",
      track_title: "Judul track",
      isrc: "ISRC",
      streams: "Kuantias",
      gross_royalty: "",
      net_royalty: "Pendapatan Bersih",
      currency: "Mata Uang Pembayaran Klien",
      territory: "Negara",
    };

    const rows = [
      {
        "Bulan laporan": "01/09/2026",
        Platform: "Apple Music",
        Negara: "Indonesia",
        "Nama Artis": "Giovansyah Alfarizky",
        "Judul rilis": "Karena Tak Ada Kali Kedua",
        "Judul track": "Karena Tak Ada Kali Kedua",
        UPC: "3618114722175",
        ISRC: "FR-X45-26-31365",
        Kuantias: "3",
        "Mata Uang Pembayaran Klien": "EUR",
        "Pendapatan Bersih": "0,002168761054",
      },
    ];

    const preview = await validateAndPreviewRows(db, rows, idMapping, {
      exchangeRate: 17200,
      autoCreateCatalog: true,
    });

    expect(preview.validRows).toBe(1);
    expect(preview.errorRows).toBe(0);
    expect(preview.rows[0].reporting_period).toBe("2026-09");
    expect(preview.rows[0].isrc).toBe("FRX452631365");
    expect(preview.rows[0].net_royalty).toBeCloseTo(0.002168761054, 10);
    expect(preview.totalNetIdr).toBeCloseTo(37.3, 1);

    const committed = await commitImportBatch(db, {
      filename: "Giovansyah_Alfarizky.csv",
      distributorId: 1,
      reportingPeriod: "2026-09",
      sourceCurrency: "EUR",
      exchangeRate: 17200,
      uploadedBy: 1,
      summary: preview,
      autoCreateCatalog: true,
    });
    expect(committed.importedCount).toBe(1);
  });
});
