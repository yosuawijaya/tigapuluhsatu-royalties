"use client";

import { useEffect, useState } from "react";
import { PortalPage } from "@/components/ui/UserContext";
import { PlatformDonutChart } from "@/components/ui/Charts";
import { formatDateShort, formatIDR, formatNumber } from "@/lib/format";

interface ArtistRoyaltiesData {
  monthlyStatements: {
    period: string;
    streams: number;
    total_net_idr: number;
    artist_earnings_idr: number;
  }[];
  platformBreakdown: {
    platform: string;
    streams: number;
    net_idr: number;
    artist_earnings_idr: number;
  }[];
  transactions: {
    id: number;
    reporting_period: string;
    platform: string;
    territory: string;
    streams: number;
    track_title: string;
    isrc: string;
    converted_idr_net: number;
    artist_percentage: number;
    artist_earnings_idr: number;
  }[];
  agreements: {
    id: number;
    title: string;
    artist_percentage: number;
    label_percentage: number;
    effective_date: string;
    status: string;
  }[];
}

export default function ArtistRoyaltiesPage() {
  const [data, setData] = useState<ArtistRoyaltiesData | null>(null);

  useEffect(() => {
    fetch("/api/artist/royalties")
      .then((r) => r.json())
      .then((d) => setData(d));
  }, []);

  return (
    <PortalPage
      title="My Royalties"
      subtitle="Monthly statements, streaming platform breakdown, and your royalty split agreements"
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5 lg:col-span-6">
          <h2 className="mb-4 text-sm font-semibold text-[#111613]">
            Platform Revenue Breakdown
          </h2>
          <PlatformDonutChart
            data={(data?.platformBreakdown ?? []).map((p) => ({
              platform: p.platform,
              revenue: p.artist_earnings_idr,
              streams: p.streams,
            }))}
          />
        </div>

        <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5 lg:col-span-6">
          <h2 className="mb-3 text-sm font-semibold text-[#111613]">
            Royalty Split Agreements
          </h2>
          <div className="space-y-2.5">
            {(data?.agreements ?? []).map((agr) => (
              <div
                key={agr.id}
                className="flex items-center justify-between rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3.5 py-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-[#111613]">{agr.title}</div>
                  <div className="text-[11px] text-[#525C56]">
                    Effective {formatDateShort(agr.effective_date)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-semibold text-[#187A32]">
                    {agr.artist_percentage}% Artist / {agr.label_percentage}% Label
                  </div>
                  <div className="text-[10px] uppercase text-[#525C56]">
                    {agr.status}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-5 rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5">
        <h2 className="mb-3 text-sm font-semibold text-[#111613]">
          Monthly Statements
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E6E3] text-[11px] uppercase text-[#525C56]">
              <tr>
                <th className="py-2.5 pr-4">Period</th>
                <th className="py-2.5 pr-4 text-right">Streams</th>
                <th className="py-2.5 pr-4 text-right">Total Net Royalty</th>
                <th className="py-2.5 text-right">Your Earnings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6E3]">
              {(data?.monthlyStatements ?? []).map((m) => (
                <tr key={m.period}>
                  <td className="py-3 pr-4 font-semibold text-[#111613]">
                    {m.period}
                  </td>
                  <td className="py-3 pr-4 text-right">
                    {formatNumber(m.streams)}
                  </td>
                  <td className="py-3 pr-4 text-right text-[#525C56]">
                    {formatIDR(m.total_net_idr)}
                  </td>
                  <td className="py-3 text-right font-semibold text-[#187A32]">
                    {formatIDR(m.artist_earnings_idr)}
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
