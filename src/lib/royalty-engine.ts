import type { DbClient } from "./db";

export interface ResolvedSplit {
  splitId: number | null;
  scope: "track" | "release" | "artist";
  artistPercentage: number;
  labelPercentage: number;
}

/**
 * Resolves effective royalty split using strict PRD priority:
 * 1. Track-level split
 * 2. Release-level split
 * 3. Artist default split
 */
export async function resolveRoyaltySplit(
  db: DbClient,
  params: {
    artistId: number;
    releaseId?: number | null;
    trackId?: number | null;
  }
): Promise<ResolvedSplit> {
  if (params.trackId) {
    const trackSplit = await db.get<{
      id: number;
      artist_percentage: number;
      label_percentage: number;
    }>(
      `SELECT id, artist_percentage, label_percentage
       FROM royalty_splits
       WHERE scope_type = 'track' AND track_id = ? AND status = 'active'
       ORDER BY effective_date DESC, id DESC LIMIT 1`,
      [params.trackId]
    );

    if (trackSplit) {
      return {
        splitId: Number(trackSplit.id),
        scope: "track",
        artistPercentage: Number(trackSplit.artist_percentage),
        labelPercentage: Number(trackSplit.label_percentage),
      };
    }
  }

  if (params.releaseId) {
    const releaseSplit = await db.get<{
      id: number;
      artist_percentage: number;
      label_percentage: number;
    }>(
      `SELECT id, artist_percentage, label_percentage
       FROM royalty_splits
       WHERE scope_type = 'release' AND release_id = ? AND status = 'active'
       ORDER BY effective_date DESC, id DESC LIMIT 1`,
      [params.releaseId]
    );

    if (releaseSplit) {
      return {
        splitId: Number(releaseSplit.id),
        scope: "release",
        artistPercentage: Number(releaseSplit.artist_percentage),
        labelPercentage: Number(releaseSplit.label_percentage),
      };
    }
  }

  const artistSplit = await db.get<{
    id: number;
    artist_percentage: number;
    label_percentage: number;
  }>(
    `SELECT id, artist_percentage, label_percentage
     FROM royalty_splits
     WHERE scope_type = 'artist' AND artist_id = ? AND status = 'active'
     ORDER BY effective_date DESC, id DESC LIMIT 1`,
    [params.artistId]
  );

  if (artistSplit) {
    return {
      splitId: Number(artistSplit.id),
      scope: "artist",
      artistPercentage: Number(artistSplit.artist_percentage),
      labelPercentage: Number(artistSplit.label_percentage),
    };
  }

  return {
    splitId: null,
    scope: "artist",
    artistPercentage: 90,
    labelPercentage: 10,
  };
}

export function calculateSplitAmounts(
  netRoyaltyIdr: number,
  artistPercentage: number,
  labelPercentage: number
): { artistEarningsIdr: number; labelEarningsIdr: number } {
  const totalPct = artistPercentage + labelPercentage;
  if (Math.abs(totalPct - 100) > 0.01) {
    throw new Error(
      `Invalid split percentages: ${artistPercentage}% + ${labelPercentage}% != 100%`
    );
  }
  const roundedNet = Number(netRoyaltyIdr.toFixed(2));
  const artistEarningsIdr = Number(
    ((roundedNet * artistPercentage) / 100).toFixed(2)
  );
  const labelEarningsIdr = Number((roundedNet - artistEarningsIdr).toFixed(2));
  return { artistEarningsIdr, labelEarningsIdr };
}

export function convertToIdr(
  amount: number,
  currency: string,
  exchangeRate: number
): number {
  const code = (currency || "IDR").trim().toUpperCase();
  if (code === "IDR") {
    return Number(amount.toFixed(2));
  }
  if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) {
    throw new Error(`Valid exchange rate required for currency ${code}`);
  }
  return Number((amount * exchangeRate).toFixed(2));
}

export interface ArtistFinancialBalance {
  artistId: number;
  totalGrossIdr: number;
  totalNetIdr: number;
  totalArtistEarningsIdr: number;
  adjustmentsIdr: number;
  netArtistEntitlementIdr: number;
  paidPayoutsIdr: number;
  pendingPayoutsIdr: number;
  availableBalanceIdr: number;
}

export async function getArtistBalance(
  db: DbClient,
  artistId: number
): Promise<ArtistFinancialBalance> {
  const ledger = (await db.get<{
    total_gross: number;
    total_net: number;
    artist_earnings: number;
  }>(
    `SELECT
       COALESCE(SUM(rt.converted_idr_gross), 0) AS total_gross,
       COALESCE(SUM(rt.converted_idr_net), 0) AS total_net,
       COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings
     FROM royalty_allocations ra
     JOIN royalty_transactions rt ON rt.id = ra.transaction_id
     WHERE ra.artist_id = ?`,
    [artistId]
  )) ?? { total_gross: 0, total_net: 0, artist_earnings: 0 };

  const adj = (await db.get<{ adj_total: number }>(
    `SELECT COALESCE(SUM(artist_earnings_idr), 0) AS adj_total
     FROM royalty_adjustments
     WHERE artist_id = ?`,
    [artistId]
  )) ?? { adj_total: 0 };

  const payouts = (await db.get<{
    paid_total: number;
    pending_total: number;
  }>(
    `SELECT
       COALESCE(SUM(CASE WHEN status = 'Paid' THEN amount_idr ELSE 0 END), 0) AS paid_total,
       COALESCE(SUM(CASE WHEN status IN ('Pending', 'Processing') THEN amount_idr ELSE 0 END), 0) AS pending_total
     FROM payouts
     WHERE artist_id = ?`,
    [artistId]
  )) ?? { paid_total: 0, pending_total: 0 };

  const netArtistEntitlementIdr =
    Number(ledger.artist_earnings) + Number(adj.adj_total);
  const paidPayoutsIdr = Number(payouts.paid_total);
  const pendingPayoutsIdr = Number(payouts.pending_total);
  const availableBalanceIdr = Math.max(
    0,
    Number((netArtistEntitlementIdr - paidPayoutsIdr - pendingPayoutsIdr).toFixed(2))
  );

  return {
    artistId,
    totalGrossIdr: Number(ledger.total_gross),
    totalNetIdr: Number(ledger.total_net),
    totalArtistEarningsIdr: Number(ledger.artist_earnings),
    adjustmentsIdr: Number(adj.adj_total),
    netArtistEntitlementIdr,
    paidPayoutsIdr,
    pendingPayoutsIdr,
    availableBalanceIdr,
  };
}
