import type { DatabaseSync } from "node:sqlite";
import bcrypt from "bcryptjs";
import crypto from "crypto";

function makeHash(parts: (string | number)[]): string {
  return crypto
    .createHash("sha256")
    .update(parts.map((p) => String(p).trim().toLowerCase()).join("|"))
    .digest("hex");
}

export function seedMinimalDefaults(db: DatabaseSync): void {
  const distCount = db
    .prepare("SELECT COUNT(*) as cnt FROM distributors")
    .get() as { cnt: number };

  if (distCount.cnt === 0) {
    const insertDist = db.prepare(`
      INSERT INTO distributors (name, code, default_currency, column_mapping_json, is_active)
      VALUES (?, ?, ?, ?, 1)
    `);
    insertDist.run(
      "Believe Digital",
      "believe",
      "EUR",
      JSON.stringify({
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
      })
    );
    insertDist.run(
      "TuneCore",
      "tunecore",
      "USD",
      JSON.stringify({
        reporting_period: "Reporting Period",
        platform: "Store Name",
        artist: "Artist",
        track_title: "Song Title",
        isrc: "ISRC",
        streams: "Units Sold",
        gross_royalty: "Gross Revenue",
        net_royalty: "Net Revenue",
        currency: "Currency",
        territory: "Country of Sale",
      })
    );
    insertDist.run(
      "DistroKid",
      "distrokid",
      "USD",
      JSON.stringify({
        reporting_period: "Sale Month",
        platform: "Store",
        artist: "Artist",
        track_title: "Title",
        isrc: "ISRC",
        streams: "Quantity",
        gross_royalty: "Earnings (USD)",
        net_royalty: "Earnings (USD)",
        currency: "Currency",
        territory: "Country",
      })
    );
    insertDist.run(
      "The Orchard",
      "orchard",
      "IDR",
      JSON.stringify({
        reporting_period: "Period",
        platform: "DSP",
        artist: "Primary Artist",
        track_title: "Track",
        isrc: "ISRC",
        streams: "Streams",
        gross_royalty: "Gross IDR",
        net_royalty: "Net IDR",
        currency: "Currency",
        territory: "Territory",
      })
    );
  }

  const settingCount = db
    .prepare("SELECT COUNT(*) as cnt FROM app_settings")
    .get() as { cnt: number };

  if (settingCount.cnt === 0) {
    const insertSetting = db.prepare(`
      INSERT INTO app_settings (key, value_json, updated_by) VALUES (?, ?, NULL)
    `);
    insertSetting.run(
      "label_info",
      JSON.stringify({
        label_name: "TIGAPULUHSATU Records",
        legal_entity: "PT Tiga Puluh Satu Musik Indonesia",
        email: "royalties@tigapuluhsatu.id",
        address: "Jl. Kemang Raya No. 31, Jakarta Selatan 12730",
        tax_id: "",
      })
    );
    insertSetting.run(
      "currency_settings",
      JSON.stringify({
        primary_currency: "IDR",
        display_format: "Rp12.500.000",
        default_usd_to_idr: 15850,
        lock_historical_rates: true,
      })
    );
    insertSetting.run(
      "royalty_settings",
      JSON.stringify({
        default_artist_percentage: 90,
        default_label_percentage: 10,
        minimum_payout_idr: 500000,
        auto_detect_duplicates: true,
      })
    );
    insertSetting.run(
      "notification_settings",
      JSON.stringify({
        notify_on_import: true,
        notify_on_payout: true,
        notify_on_split_change: true,
      })
    );
  }
}

export function seedDatabase(db: DatabaseSync): void {
  const existingUsers = db
    .prepare("SELECT COUNT(*) as cnt FROM users")
    .get() as { cnt: number };
  if (existingUsers.cnt > 0) return;

  const passwordSuper = bcrypt.hashSync("Super31#2026", 10);
  const passwordAdmin = bcrypt.hashSync("Admin31#2026", 10);
  const passwordArtist = bcrypt.hashSync("Artist31#2026", 10);

  const insertArtist = db.prepare(`
    INSERT INTO artists (name, stage_name, email, status, bio, country)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const nadiaId = Number(
    insertArtist.run(
      "Nadia Paramita",
      "Nadia Senja",
      "nadia@tigapuluhsatu.id",
      "active",
      "Jakarta-based neo-soul & indie R&B songwriter signed to TIGAPULUHSATU.",
      "Indonesia"
    ).lastInsertRowid
  );
  const rakaId = Number(
    insertArtist.run(
      "Raka Pratama",
      "Raka Koma",
      "raka@tigapuluhsatu.id",
      "active",
      "Electronic producer and multi-instrumentalist blending synthwave and Nusantara grooves.",
      "Indonesia"
    ).lastInsertRowid
  );
  const soraId = Number(
    insertArtist.run(
      "Sora Wijaya",
      "SORA",
      "sora@tigapuluhsatu.id",
      "active",
      "Alternative pop vocalist and producer from Bandung.",
      "Indonesia"
    ).lastInsertRowid
  );
  const baraId = Number(
    insertArtist.run(
      "Bara Kusuma",
      "Bara Collective",
      "bara@tigapuluhsatu.id",
      "active",
      "Lo-fi jazz and instrumental beatmaker collective.",
      "Indonesia"
    ).lastInsertRowid
  );

  const insertProfile = db.prepare(`
    INSERT INTO artist_profiles (artist_id, legal_name, phone, bank_name, bank_account_number, bank_account_holder, tax_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertProfile.run(nadiaId, "Nadia Paramita Putri", "+62 812-8800-3101", "BCA", "5410992811", "Nadia Paramita Putri", "09.310.112.4-011.000");
  insertProfile.run(rakaId, "Raka Pratama Putra", "+62 811-9021-3102", "Bank Mandiri", "1240098871234", "Raka Pratama Putra", "08.420.221.8-012.000");
  insertProfile.run(soraId, "Sora Wijaya Kusuma", "+62 813-7712-3103", "BNI", "0412987612", "Sora Wijaya Kusuma", "07.110.994.2-041.000");
  insertProfile.run(baraId, "Bara Kusuma Wardhana", "+62 815-6600-3104", "BCA", "6021883490", "Bara Kusuma Wardhana", "06.512.339.1-021.000");

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, artist_id, is_active)
    VALUES (?, ?, ?, ?, ?, 1)
  `);
  const superAdminId = Number(
    insertUser.run("Aria Mahendra", "superadmin@tigapuluhsatu.id", passwordSuper, "super_admin", null).lastInsertRowid
  );
  const adminId = Number(
    insertUser.run("Dina Larasati", "admin@tigapuluhsatu.id", passwordAdmin, "admin", null).lastInsertRowid
  );
  insertUser.run("Nadia Senja", "nadia@tigapuluhsatu.id", passwordArtist, "artist", nadiaId);
  insertUser.run("Raka Koma", "raka@tigapuluhsatu.id", passwordArtist, "artist", rakaId);
  insertUser.run("SORA", "sora@tigapuluhsatu.id", passwordArtist, "artist", soraId);
  insertUser.run("Bara Collective", "bara@tigapuluhsatu.id", passwordArtist, "artist", baraId);

  const insertRelease = db.prepare(`
    INSERT INTO releases (title, upc, release_type, release_date, primary_artist_id, cover_color, status)
    VALUES (?, ?, ?, ?, ?, ?, 'published')
  `);
  const rel1 = Number(insertRelease.run("Lampu Malam EP", "8993100010011", "EP", "2026-02-14", nadiaId, "#65D64A").lastInsertRowid);
  const rel2 = Number(insertRelease.run("Gelombang Kota", "8993100010028", "Album", "2026-03-20", rakaId, "#3B82F6").lastInsertRowid);
  const rel3 = Number(insertRelease.run("Kaca & Hujan", "8993100010035", "Single", "2026-04-10", soraId, "#A855F7").lastInsertRowid);
  const rel4 = Number(insertRelease.run("Ruang Sunyi", "8993100010042", "EP", "2026-05-01", baraId, "#F59E0B").lastInsertRowid);

  const insertTrack = db.prepare(`
    INSERT INTO tracks (release_id, title, isrc, primary_artist_id, collaborating_artists, duration_seconds, genre, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'active')
  `);
  const t1 = Number(insertTrack.run(rel1, "Lampu Malam", "IDTP12600001", nadiaId, "", 214, "Neo-Soul").lastInsertRowid);
  const t2 = Number(insertTrack.run(rel1, "Setelah Hujan", "IDTP12600002", nadiaId, "Raka Koma", 198, "Indie R&B").lastInsertRowid);
  const t3 = Number(insertTrack.run(rel2, "Neon Sudirman", "IDTP12600003", rakaId, "", 242, "Electronic").lastInsertRowid);
  const t4 = Number(insertTrack.run(rel2, "Frekuensi 31", "IDTP12600004", rakaId, "SORA", 206, "Synthwave").lastInsertRowid);
  const t5 = Number(insertTrack.run(rel3, "Kaca & Hujan", "IDTP12600005", soraId, "", 225, "Alt Pop").lastInsertRowid);
  const t6 = Number(insertTrack.run(rel4, "Kopi Pagi", "IDTP12600006", baraId, "", 168, "Lo-Fi Jazz").lastInsertRowid);
  const t7 = Number(insertTrack.run(rel4, "Senja di Kemang", "IDTP12600007", baraId, "Nadia Senja", 189, "Jazzhop").lastInsertRowid);

  const insertAgreement = db.prepare(`
    INSERT INTO artist_agreements (artist_id, title, artist_percentage, label_percentage, effective_date, status, notes, created_by)
    VALUES (?, ?, ?, ?, ?, 'active', ?, ?)
  `);
  const insertSplit = db.prepare(`
    INSERT INTO royalty_splits (scope_type, artist_id, release_id, track_id, artist_percentage, label_percentage, effective_date, status, agreement_id, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
  `);

  const agrNadia = Number(insertAgreement.run(nadiaId, "TIGAPULUHSATU Standard Split 90/10", 90, 10, "2026-01-01", "Standard split: 90% artist / 10% TIGAPULUHSATU", superAdminId).lastInsertRowid);
  const agrRaka = Number(insertAgreement.run(rakaId, "TIGAPULUHSATU Standard Split 90/10", 90, 10, "2026-01-01", "Standard split: 90% artist / 10% TIGAPULUHSATU", superAdminId).lastInsertRowid);
  const agrSora = Number(insertAgreement.run(soraId, "TIGAPULUHSATU Standard Split 90/10", 90, 10, "2026-01-01", "Standard split: 90% artist / 10% TIGAPULUHSATU", superAdminId).lastInsertRowid);
  const agrBara = Number(insertAgreement.run(baraId, "TIGAPULUHSATU Standard Split 90/10", 90, 10, "2026-01-01", "Standard split: 90% artist / 10% TIGAPULUHSATU", superAdminId).lastInsertRowid);

  const splitNadia = Number(insertSplit.run("artist", nadiaId, null, null, 90, 10, "2026-01-01", agrNadia, superAdminId).lastInsertRowid);
  const splitRaka = Number(insertSplit.run("artist", rakaId, null, null, 90, 10, "2026-01-01", agrRaka, superAdminId).lastInsertRowid);
  const splitSora = Number(insertSplit.run("artist", soraId, null, null, 90, 10, "2026-01-01", agrSora, superAdminId).lastInsertRowid);
  const splitBara = Number(insertSplit.run("artist", baraId, null, null, 90, 10, "2026-01-01", agrBara, superAdminId).lastInsertRowid);

  const insertDist = db.prepare(`
    INSERT INTO distributors (name, code, default_currency, column_mapping_json, is_active)
    VALUES (?, ?, ?, ?, 1)
  `);
  const distTunecore = Number(
    insertDist.run(
      "TuneCore",
      "tunecore",
      "USD",
      JSON.stringify({
        reporting_period: "Reporting Period",
        platform: "Store Name",
        artist: "Artist",
        track_title: "Song Title",
        isrc: "ISRC",
        streams: "Units Sold",
        gross_royalty: "Gross Revenue",
        net_royalty: "Net Revenue",
        currency: "Currency",
        territory: "Country of Sale",
      })
    ).lastInsertRowid
  );
  const distBelieve = Number(
    insertDist.run(
      "Believe Digital",
      "believe",
      "IDR",
      JSON.stringify({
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
      })
    ).lastInsertRowid
  );
  insertDist.run(
    "DistroKid",
    "distrokid",
    "USD",
    JSON.stringify({
      reporting_period: "Sale Month",
      platform: "Store",
      artist: "Artist",
      track_title: "Title",
      isrc: "ISRC",
      streams: "Quantity",
      gross_royalty: "Earnings (USD)",
      net_royalty: "Earnings (USD)",
      currency: "Currency",
      territory: "Country",
    })
  );
  insertDist.run(
    "The Orchard",
    "orchard",
    "IDR",
    JSON.stringify({
      reporting_period: "Period",
      platform: "DSP",
      artist: "Primary Artist",
      track_title: "Track",
      isrc: "ISRC",
      streams: "Streams",
      gross_royalty: "Gross IDR",
      net_royalty: "Net IDR",
      currency: "Currency",
      territory: "Territory",
    })
  );

  const insertBatch = db.prepare(`
    INSERT INTO import_batches (filename, distributor_id, reporting_period, source_currency, exchange_rate, status, total_rows, valid_rows, error_rows, duplicate_rows, total_idr, uploaded_by, imported_at)
    VALUES (?, ?, ?, ?, ?, 'Imported', ?, ?, 0, 0, ?, ?, datetime('now'))
  `);

  const insertTx = db.prepare(`
    INSERT INTO royalty_transactions (
      batch_id, import_row_id, artist_id, track_id, release_id, platform, territory,
      reporting_period, transaction_date, streams, original_currency, original_gross,
      original_net, exchange_rate, conversion_date, converted_idr_gross, converted_idr_net, row_hash
    ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAlloc = db.prepare(`
    INSERT INTO royalty_allocations (
      transaction_id, artist_id, track_id, release_id, split_id, split_scope,
      artist_percentage, label_percentage, artist_earnings_idr, label_earnings_idr
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const periods = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
  const trackConfigs = [
    { trackId: t1, releaseId: rel1, artistId: nadiaId, splitId: splitNadia, scope: "artist", aPct: 90, lPct: 10, baseStreams: 185000, ratePerStream: 42 },
    { trackId: t2, releaseId: rel1, artistId: nadiaId, splitId: splitNadia, scope: "artist", aPct: 90, lPct: 10, baseStreams: 142000, ratePerStream: 41 },
    { trackId: t3, releaseId: rel2, artistId: rakaId, splitId: splitRaka, scope: "artist", aPct: 90, lPct: 10, baseStreams: 164000, ratePerStream: 44 },
    { trackId: t4, releaseId: rel2, artistId: rakaId, splitId: splitRaka, scope: "artist", aPct: 90, lPct: 10, baseStreams: 118000, ratePerStream: 40 },
    { trackId: t5, releaseId: rel3, artistId: soraId, splitId: splitSora, scope: "artist", aPct: 90, lPct: 10, baseStreams: 129000, ratePerStream: 43 },
    { trackId: t6, releaseId: rel4, artistId: baraId, splitId: splitBara, scope: "artist", aPct: 90, lPct: 10, baseStreams: 96000, ratePerStream: 38 },
    { trackId: t7, releaseId: rel4, artistId: baraId, splitId: splitBara, scope: "artist", aPct: 90, lPct: 10, baseStreams: 88000, ratePerStream: 39 },
  ];

  const platforms = [
    { name: "Spotify", share: 0.46, territory: "ID" },
    { name: "Apple Music", share: 0.24, territory: "ID" },
    { name: "YouTube Music", share: 0.16, territory: "MY" },
    { name: "TikTok", share: 0.09, territory: "SG" },
    { name: "Joox", share: 0.05, territory: "ID" },
  ];

  const growthFactors = [0.76, 0.84, 0.91, 0.98, 1.08, 1.18];

  periods.forEach((period, pIdx) => {
    const isUsdBatch = pIdx % 2 === 1;
    const distId = isUsdBatch ? distTunecore : distBelieve;
    const currency = isUsdBatch ? "USD" : "IDR";
    const fxRate = isUsdBatch ? 15850 : 1;
    const filename = isUsdBatch
      ? `tunecore_statement_${period}.csv`
      : `believe_digital_${period}.csv`;

    let batchTotalIdr = 0;
    const rowCount = trackConfigs.length * platforms.length;
    const batchId = Number(
      insertBatch.run(filename, distId, period, currency, fxRate, rowCount, rowCount, 0, adminId).lastInsertRowid
    );

    trackConfigs.forEach((tc, tIdx) => {
      platforms.forEach((pl, plIdx) => {
        const variance = 1 + (((pIdx + tIdx + plIdx) % 5) - 2) * 0.04;
        const streams = Math.round(tc.baseStreams * growthFactors[pIdx] * pl.share * variance);
        const netIdr = Math.round(streams * tc.ratePerStream);
        const grossIdr = Math.round(netIdr * 1.12);
        const originalNet = isUsdBatch ? Number((netIdr / fxRate).toFixed(2)) : netIdr;
        const originalGross = isUsdBatch ? Number((grossIdr / fxRate).toFixed(2)) : grossIdr;
        const day = String(((tIdx * 3 + plIdx * 5) % 26) + 1).padStart(2, "0");
        const txDate = `${period}-${day}`;
        const rowHash = makeHash([period, pl.name, tc.trackId, tc.artistId, streams, netIdr, currency, pl.territory]);

        const txId = Number(
          insertTx.run(
            batchId,
            tc.artistId,
            tc.trackId,
            tc.releaseId,
            pl.name,
            pl.territory,
            period,
            txDate,
            streams,
            currency,
            originalGross,
            originalNet,
            fxRate,
            `${period}-28`,
            grossIdr,
            netIdr,
            rowHash
          ).lastInsertRowid
        );

        const artistEarnings = Math.round((netIdr * tc.aPct) / 100);
        const labelEarnings = netIdr - artistEarnings;
        insertAlloc.run(
          txId,
          tc.artistId,
          tc.trackId,
          tc.releaseId,
          tc.splitId,
          tc.scope,
          tc.aPct,
          tc.lPct,
          artistEarnings,
          labelEarnings
        );
        batchTotalIdr += netIdr;
      });
    });

    db.prepare("UPDATE import_batches SET total_idr = ? WHERE id = ?").run(batchTotalIdr, batchId);
  });

  const insertPayout = db.prepare(`
    INSERT INTO payouts (artist_id, amount_idr, status, payment_method, payment_reference, payment_date, notes, created_by, updated_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertPayoutTx = db.prepare(`
    INSERT INTO payout_transactions (payout_id, artist_id, event_type, previous_status, new_status, amount_idr, payment_reference, notes, actor_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const p1 = Number(
    insertPayout.run(nadiaId, 28500000, "Paid", "BCA Bank Transfer", "TRF-31-20260901", "2026-09-05", "Q3 royalty settlement", adminId, adminId).lastInsertRowid
  );
  insertPayoutTx.run(p1, nadiaId, "CREATED", "", "Pending", 28500000, "TRF-31-20260901", "Initial payout batch", adminId);
  insertPayoutTx.run(p1, nadiaId, "STATUS_CHANGED", "Pending", "Paid", 28500000, "TRF-31-20260901", "Bank transfer settled", adminId);

  const p2 = Number(
    insertPayout.run(rakaId, 21000000, "Paid", "Mandiri Transfer", "TRF-31-20261002", "2026-10-08", "September settlement", adminId, adminId).lastInsertRowid
  );
  insertPayoutTx.run(p2, rakaId, "CREATED", "", "Pending", 21000000, "TRF-31-20261002", "Initial payout batch", adminId);
  insertPayoutTx.run(p2, rakaId, "STATUS_CHANGED", "Pending", "Paid", 21000000, "TRF-31-20261002", "Bank transfer settled", adminId);

  const p3 = Number(
    insertPayout.run(soraId, 12500000, "Processing", "BNI Transfer", "TRF-31-20261118", "2026-11-25", "November batch in clearing", adminId, adminId).lastInsertRowid
  );
  insertPayoutTx.run(p3, soraId, "CREATED", "", "Pending", 12500000, "TRF-31-20261118", "Queued for payout", adminId);
  insertPayoutTx.run(p3, soraId, "STATUS_CHANGED", "Pending", "Processing", 12500000, "TRF-31-20261118", "Sent to treasury queue", adminId);

  const p4 = Number(
    insertPayout.run(baraId, 8000000, "Pending", "BCA Bank Transfer", "TRF-31-20261126", "2026-11-27", "Scheduled weekly payout", adminId, adminId).lastInsertRowid
  );
  insertPayoutTx.run(p4, baraId, "CREATED", "", "Pending", 8000000, "TRF-31-20261126", "Scheduled weekly payout", adminId);

  const insertSetting = db.prepare(`
    INSERT INTO app_settings (key, value_json, updated_by) VALUES (?, ?, ?)
  `);
  insertSetting.run(
    "label_info",
    JSON.stringify({
      label_name: "TIGAPULUHSATU Records",
      legal_entity: "PT Tiga Puluh Satu Musik Indonesia",
      email: "royalties@tigapuluhsatu.id",
      address: "Jl. Kemang Raya No. 31, Jakarta Selatan 12730",
      tax_id: "01.310.884.2-019.000",
    }),
    superAdminId
  );
  insertSetting.run(
    "currency_settings",
    JSON.stringify({
      primary_currency: "IDR",
      display_format: "Rp12.500.000",
      default_usd_to_idr: 15850,
      lock_historical_rates: true,
    }),
    superAdminId
  );
  insertSetting.run(
    "royalty_settings",
    JSON.stringify({
      default_artist_percentage: 90,
      default_label_percentage: 10,
      minimum_payout_idr: 500000,
      auto_detect_duplicates: true,
    }),
    superAdminId
  );
  insertSetting.run(
    "notification_settings",
    JSON.stringify({
      notify_on_import: true,
      notify_on_payout: true,
      notify_on_split_change: true,
    }),
    superAdminId
  );

  const insertAudit = db.prepare(`
    INSERT INTO audit_logs (user_id, user_email, user_role, action, entity_type, entity_id, details_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertAudit.run(superAdminId, "superadmin@tigapuluhsatu.id", "super_admin", "SYSTEM_SEEDED", "system", "1", JSON.stringify({ artists: 4, tracks: 7, batches: 6 }));
  insertAudit.run(superAdminId, "superadmin@tigapuluhsatu.id", "super_admin", "SPLIT_CONFIGURED", "royalty_split", String(splitNadia), JSON.stringify({ scope: "all_artists", artist_percentage: 90, label_percentage: 10 }));
  insertAudit.run(adminId, "admin@tigapuluhsatu.id", "admin", "IMPORT_CONFIRMED", "import_batch", "6", JSON.stringify({ period: "2026-11", filename: "tunecore_statement_2026-11.csv" }));
  insertAudit.run(adminId, "admin@tigapuluhsatu.id", "admin", "PAYOUT_STATUS_UPDATED", "payout", String(p3), JSON.stringify({ status: "Processing", amount_idr: 12500000 }));
}
