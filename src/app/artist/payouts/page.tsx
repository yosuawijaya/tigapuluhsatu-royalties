"use client";

import { useEffect, useState } from "react";
import { PortalPage } from "@/components/ui/UserContext";
import { formatDateShort, formatIDR } from "@/lib/format";

interface ArtistPayoutsData {
  balance: {
    netArtistEntitlementIdr: number;
    availableBalanceIdr: number;
    pendingPayoutsIdr: number;
    paidPayoutsIdr: number;
  };
  payouts: {
    id: number;
    amount_idr: number;
    status: string;
    payment_method: string;
    payment_reference: string;
    payment_date: string;
    notes: string;
  }[];
}

export default function ArtistPayoutsPage() {
  const [data, setData] = useState<ArtistPayoutsData | null>(null);

  useEffect(() => {
    fetch("/api/artist/payouts")
      .then((r) => r.json())
      .then((d) => setData(d));
  }, []);

  return (
    <PortalPage
      title="My Payouts"
      subtitle="Available royalty balance, settlement status, and transfer references"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-4">
          <div className="text-xs text-[#525C56]">Available Balance</div>
          <div className="mt-1.5 text-xl font-semibold text-[#187A32]">
            {formatIDR(data?.balance.availableBalanceIdr ?? 0)}
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-4">
          <div className="text-xs text-[#525C56]">Pending / Processing</div>
          <div className="mt-1.5 text-xl font-semibold text-amber-700">
            {formatIDR(data?.balance.pendingPayoutsIdr ?? 0)}
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-4">
          <div className="text-xs text-[#525C56]">Total Paid Out</div>
          <div className="mt-1.5 text-xl font-semibold text-[#111613]">
            {formatIDR(data?.balance.paidPayoutsIdr ?? 0)}
          </div>
        </div>
      </div>

      <div className="mt-5 overflow-hidden rounded-xl border border-[#E2E6E3] bg-[#FFFFFF]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E6E3] bg-[#F0F2F0]/60 text-[11px] uppercase text-[#525C56]">
              <tr>
                <th className="px-4 py-3">Payment Date</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6E3]">
              {(data?.payouts ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[#525C56]">
                    No payouts recorded yet.
                  </td>
                </tr>
              ) : (
                (data?.payouts ?? []).map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 text-[#525C56]">
                      {formatDateShort(p.payment_date)}
                    </td>
                    <td className="px-4 py-3 text-[#111613]">
                      {p.payment_method}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#525C56]">
                      {p.payment_reference || "-"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-[#187A32]/10 px-2.5 py-0.5 text-[10px] font-medium text-[#187A32]">
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#111613]">
                      {formatIDR(p.amount_idr)}
                    </td>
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
