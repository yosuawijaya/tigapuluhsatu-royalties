import type { DbClient } from "./db";
import bcrypt from "bcryptjs";
import crypto from "crypto";

function makeHash(parts: (string | number)[]): string {
  return crypto
    .createHash("sha256")
    .update(parts.map((p) => String(p).trim().toLowerCase()).join("|"))
    .digest("hex");
}

export async function seedMinimalDefaults(db: DbClient): Promise<void> {
  const distCount = (await db.get<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM distributors"
  )) ?? { cnt: 0 };

  if (Number(distCount.cnt) === 0) {
    const sql = `
      INSERT INTO distributors (name, code, default_currency, column_mapping_json, is_active)
      VALUES (?, ?, ?, ?, 1)
    `;
    await db.run(sql, [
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
      }),
    ]);
    await db.run(sql, [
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
      }),
    ]);
    await db.run(sql, [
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
      }),
    ]);
    await db.run(sql, [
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
      }),
    ]);
  }

  const settingCount = (await db.get<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM app_settings"
  )) ?? { cnt: 0 };

  if (Number(settingCount.cnt) === 0) {
    const sql = `
      INSERT INTO app_settings (key, value_json, updated_by) VALUES (?, ?, NULL)
    `;
    await db.run(sql, [
      "label_info",
      JSON.stringify({
        label_name: "TIGAPULUHSATU Records",
        legal_entity: "PT Tiga Puluh Satu Musik Indonesia",
        email: "royalties@tigapuluhsatu.id",
        address: "Jl. Kemang Raya No. 31, Jakarta Selatan 12730",
        tax_id: "",
      }),
    ]);
    await db.run(sql, [
      "currency_settings",
      JSON.stringify({
        primary_currency: "IDR",
        display_format: "Rp12.500.000",
        default_usd_to_idr: 15850,
        lock_historical_rates: true,
      }),
    ]);
    await db.run(sql, [
      "royalty_settings",
      JSON.stringify({
        default_artist_percentage: 90,
        default_label_percentage: 10,
        minimum_payout_idr: 500000,
        auto_detect_duplicates: true,
      }),
    ]);
    await db.run(sql, [
      "notification_settings",
      JSON.stringify({
        notify_on_import: true,
        notify_on_payout: true,
        notify_on_split_change: true,
      }),
    ]);
  }
}

export async function seedDatabase(db: DbClient): Promise<void> {
  const existingUsers = (await db.get<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM users"
  )) ?? { cnt: 0 };
  if (Number(existingUsers.cnt) > 0) return;

  const passwordSuper = bcrypt.hashSync("Super31#2026", 10);
  const passwordAdmin = bcrypt.hashSync("Admin31#2026", 10);
  const passwordArtist = bcrypt.hashSync("Artist31#2026", 10);

  const artistSql = `
    INSERT INTO artists (name, stage_name, email, status, bio, country)
    VALUES (?, ?, ?, ?, ?, ?)
  `;
  const nadiaId = (
    await db.run(artistSql, [
      "Nadia Paramita",
      "Nadia Senja",
      "nadia@tigapuluhsatu.id",
      "active",
      "Jakarta-based neo-soul & indie R&B songwriter signed to TIGAPULUHSATU.",
      "Indonesia",
    ])
  ).lastInsertRowid;
  const rakaId = (
    await db.run(artistSql, [
      "Raka Pratama",
      "Raka Koma",
      "raka@tigapuluhsatu.id",
      "active",
      "Electronic producer and multi-instrumentalist blending synthwave and Nusantara grooves.",
      "Indonesia",
    ])
  ).lastInsertRowid;
  const soraId = (
    await db.run(artistSql, [
      "Sora Wijaya",
      "SORA",
      "sora@tigapuluhsatu.id",
      "active",
      "Alternative pop vocalist and producer from Bandung.",
      "Indonesia",
    ])
  ).lastInsertRowid;
  const baraId = (
    await db.run(artistSql, [
      "Bara Kusuma",
      "Bara Collective",
      "bara@tigapuluhsatu.id",
      "active",
      "Lo-fi jazz and instrumental beatmaker collective.",
      "Indonesia",
    ])
  ).lastInsertRowid;

  const profileSql = `
    INSERT INTO artist_profiles (artist_id, legal_name, phone, bank_name, bank_account_number, bank_account_holder, tax_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `;
  await db.run(profileSql, [nadiaId, "Nadia Paramita Putri", "+62 812-8800-3101", "BCA", "5410992811", "Nadia Paramita Putri", "09.310.112.4-011.000"]);
  await db.run(profileSql, [rakaId, "Raka Pratama Putra", "+62 811-9021-3102", "Bank Mandiri", "1240098871234", "Raka Pratama Putra", "08.420.221.8-012.000"]);
  await db.run(profileSql, [soraId, "Sora Wijaya Kusuma", "+62 813-7712-3103", "BNI", "0412987612", "Sora Wijaya Kusuma", "07.110.994.2-041.000"]);
  await db.run(profileSql, [baraId, "Bara Kusuma Wardhana", "+62 815-6600-3104", "BCA", "6021883490", "Bara Kusuma Wardhana", "06.512.339.1-021.000"]);

  const userSql = `
    INSERT INTO users (name, email, password_hash, role, artist_id, is_active)
    VALUES (?, ?, ?, ?, ?, 1)
  `;
  const superAdminId = (
    await db.run(userSql, ["Aria Mahendra", "superadmin@tigapuluhsatu.id", passwordSuper, "super_admin", null])
  ).lastInsertRowid;
  const adminId = (
    await db.run(userSql, ["Dina Larasati", "admin@tigapuluhsatu.id", passwordAdmin, "admin", null])
  ).lastInsertRowid;
  await db.run(userSql, ["Nadia Senja", "nadia@tigapuluhsatu.id", passwordArtist, "artist", nadiaId]);
  await db.run(userSql, ["Raka Koma", "raka@tigapuluhsatu.id", passwordArtist, "artist", rakaId]);
  await db.run(userSql, ["SORA", "sora@tigapuluhsatu.id", passwordArtist, "artist", soraId]);
  await db.run(userSql, ["Bara Collective", "bara@tigapuluhsatu.id", passwordArtist, "artist", baraId]);

  const relSql = `
    INSERT INTO releases (title, upc, release_type, release_date, primary_artist_id, cover_color, status)
    VALUES (?, ?, ?, ?, ?, ?, 'published')
  `;
  const rel1 = (await db.run(relSql, ["Lampu Malam EP", "8993100010011", "EP", "2026-02-14", nadiaId, "#187A32"])).lastInsertRowid;
  const rel2 = (await db.run(relSql, ["Gelombang Kota", "8993100010028", "Album", "2026-03-20", rakaId, "#3B82F6"])).lastInsertRowid;
  const rel3 = (await db.run(relSql, ["Kaca & Hujan", "8993100010035", "Single", "2026-04-10", soraId, "#A855F7"])).lastInsertRowid;
  const rel4 = (await db.run(relSql, ["Ruang Sunyi", "8993100010042", "EP", "2026-05-01", baraId, "#F59E0B"])).lastInsertRowid;

  const trackSql = `
    INSERT INTO tracks (release_id, title, isrc, primary_artist_id, collaborating_artists, duration_seconds, genre, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'active')
  `;
  const t1 = (await db.run(trackSql, [rel1, "Lampu Malam", "IDTP12600001", nadiaId, "", 214, "Neo-Soul"])).lastInsertRowid;
  const t2 = (await db.run(trackSql, [rel1, "Setelah Hujan", "IDTP12600002", nadiaId, "Raka Koma", 198, "Indie R&B"])).lastInsertRowid;
  const t3 = (await db.run(trackSql, [rel2, "Neon Sudirman", "IDTP12600003", rakaId, "", 242, "Electronic"])).lastInsertRowid;
  const t4 = (await db.run(trackSql, [rel2, "Frekuensi 31", "IDTP12600004", rakaId, "SORA", 206, "Synthwave"])).lastInsertRowid;
  const t5 = (await db.run(trackSql, [rel3, "Kaca & Hujan", "IDTP12600005", soraId, "", 225, "Alt Pop"])).lastInsertRowid;
  const t6 = (await db.run(trackSql, [rel4, "Kopi Pagi", "IDTP12600006", baraId, "", 168, "Lo-Fi Jazz"])).lastInsertRowid;
  const t7 = (await db.run(trackSql, [rel4, "Senja di Kemang", "IDTP12600007", baraId, "Nadia Senja", 189, "Jazzhop"])).lastInsertRowid;

  const agrSql = `
    INSERT INTO artist_agreements (artist_id, title, artist_percentage, label_percentage, effective_date, status, notes, created_by)
    VALUES (?, ?, ?, ?, ?, 'active', ?, ?)
  `;
  const splitSql = `
    INSERT INTO royalty_splits (scope_type, artist_id, release_id, track_id, artist_percentage, label_percentage, effective_date, status, agreement_id, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
  `;

  const agrNadia = (await db.run(agrSql, [nadiaId, "TIGAPULUHSATU Standard Split 90/10", 90, 10, "2026-01-01", "Standard split: 90% artist / 10% TIGAPULUHSATU", superAdminId])).lastInsertRowid;
  const agrRaka = (await db.run(agrSql, [rakaId, "TIGAPULUHSATU Standard Split 90/10", 90, 10, "2026-01-01", "Standard split: 90% artist / 10% TIGAPULUHSATU", superAdminId])).lastInsertRowid;
  const agrSora = (await db.run(agrSql, [soraId, "TIGAPULUHSATU Standard Split 90/10", 90, 10, "2026-01-01", "Standard split: 90% artist / 10% TIGAPULUHSATU", superAdminId])).lastInsertRowid;
  const agrBara = (await db.run(agrSql, [baraId, "TIGAPULUHSATU Standard Split 90/10", 90, 10, "2026-01-01", "Standard split: 90% artist / 10% TIGAPULUHSATU", superAdminId])).lastInsertRowid;

  const splitNadia = (await db.run(splitSql, ["artist", nadiaId, null, null, 90, 10, "2026-01-01", agrNadia, superAdminId])).lastInsertRowid;
  const splitRaka = (await db.run(splitSql, ["artist", rakaId, null, null, 90, 10, "2026-01-01", agrRaka, superAdminId])).lastInsertRowid;
  const splitSora = (await db.run(splitSql, ["artist", soraId, null, null, 90, 10, "2026-01-01", agrSora, superAdminId])).lastInsertRowid;
  const splitBara = (await db.run(splitSql, ["artist", baraId, null, null, 90, 10, "2026-01-01", agrBara, superAdminId])).lastInsertRowid;

  await seedMinimalDefaults(db);

  const distRow = await db.get<{ id: number }>("SELECT id FROM distributors LIMIT 1");
  const distId = distRow?.id ?? 1;

  const batchSql = `
    INSERT INTO import_batches (filename, distributor_id, reporting_period, source_currency, exchange_rate, status, total_rows, valid_rows, error_rows, duplicate_rows, total_idr, uploaded_by, imported_at)
    VALUES (?, ?, ?, ?, ?, 'Imported', ?, ?, 0, 0, ?, ?, datetime('now'))
  `;
  const txSql = `
    INSERT INTO royalty_transactions (
      batch_id, import_row_id, artist_id, track_id, release_id, platform, territory,
      reporting_period, transaction_date, streams, original_currency, original_gross,
      original_net, exchange_rate, conversion_date, converted_idr_gross, converted_idr_net, row_hash
    ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  const allocSql = `
    INSERT INTO royalty_allocations (
      transaction_id, artist_id, track_id, release_id, split_id, split_scope,
      artist_percentage, label_percentage, artist_earnings_idr, label_earnings_idr
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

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

  for (let pIdx = 0; pIdx < periods.length; pIdx++) {
    const period = periods[pIdx];
    const isUsdBatch = pIdx % 2 === 1;
    const currency = isUsdBatch ? "USD" : "IDR";
    const fxRate = isUsdBatch ? 15850 : 1;
    const filename = isUsdBatch
      ? `tunecore_statement_${period}.csv`
      : `believe_digital_${period}.csv`;

    let batchTotalIdr = 0;
    const rowCount = trackConfigs.length * platforms.length;
    const batchId = (
      await db.run(batchSql, [filename, distId, period, currency, fxRate, rowCount, rowCount, 0, adminId])
    ).lastInsertRowid;

    for (let tIdx = 0; tIdx < trackConfigs.length; tIdx++) {
      const tc = trackConfigs[tIdx];
      for (let plIdx = 0; plIdx < platforms.length; plIdx++) {
        const pl = platforms[plIdx];
        const variance = 1 + (((pIdx + tIdx + plIdx) % 5) - 2) * 0.04;
        const streams = Math.round(tc.baseStreams * growthFactors[pIdx] * pl.share * variance);
        const netIdr = Math.round(streams * tc.ratePerStream);
        const grossIdr = Math.round(netIdr * 1.12);
        const originalNet = isUsdBatch ? Number((netIdr / fxRate).toFixed(2)) : netIdr;
        const originalGross = isUsdBatch ? Number((grossIdr / fxRate).toFixed(2)) : grossIdr;
        const day = String(((tIdx * 3 + plIdx * 5) % 26) + 1).padStart(2, "0");
        const txDate = `${period}-${day}`;
        const rowHash = makeHash([period, pl.name, tc.trackId, tc.artistId, streams, netIdr, currency, pl.territory]);

        const txId = (
          await db.run(txSql, [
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
            rowHash,
          ])
        ).lastInsertRowid;

        const artistEarnings = Math.round((netIdr * tc.aPct) / 100);
        const labelEarnings = netIdr - artistEarnings;
        await db.run(allocSql, [
          txId,
          tc.artistId,
          tc.trackId,
          tc.releaseId,
          tc.splitId,
          tc.scope,
          tc.aPct,
          tc.lPct,
          artistEarnings,
          labelEarnings,
        ]);
        batchTotalIdr += netIdr;
      }
    }

    await db.run("UPDATE import_batches SET total_idr = ? WHERE id = ?", [batchTotalIdr, batchId]);
  }
}
