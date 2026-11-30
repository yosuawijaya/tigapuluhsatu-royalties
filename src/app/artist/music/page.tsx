"use client";

import { useEffect, useState } from "react";
import { PortalPage } from "@/components/ui/UserContext";
import { formatDateShort, formatIDR, formatNumber } from "@/lib/format";

interface ArtistTrack {
  id: number;
  title: string;
  isrc: string;
  collaborating_artists: string;
  genre: string;
  release_title: string;
  upc: string;
  release_type: string;
  release_date: string;
  streams: number;
  net_royalty_idr: number;
  artist_earnings_idr: number;
  split: {
    scope: string;
    artistPercentage: number;
    labelPercentage: number;
  };
}

export default function ArtistMusicPage() {
  const [tracks, setTracks] = useState<ArtistTrack[]>([]);

  useEffect(() => {
    fetch("/api/artist/music")
      .then((r) => r.json())
      .then((d) => setTracks(d.tracks ?? []));
  }, []);

  return (
    <PortalPage
      title="My Music Catalog"
      subtitle="Your released tracks, ISRC/UPC identifiers, streaming stats, and per-track earnings"
    >
      <div className="overflow-hidden rounded-xl border border-[#E2E6E3] bg-[#FFFFFF]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E6E3] bg-[#F0F2F0]/60 text-[11px] uppercase text-[#525C56]">
              <tr>
                <th className="px-4 py-3">Track & ISRC</th>
                <th className="px-4 py-3">Release & UPC</th>
                <th className="px-4 py-3">Release Date</th>
                <th className="px-4 py-3">Your Split</th>
                <th className="px-4 py-3 text-right">Streams</th>
                <th className="px-4 py-3 text-right">Track Net Royalty</th>
                <th className="px-4 py-3 text-right">Your Earnings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6E3]">
              {tracks.map((t) => (
                <tr key={t.id} className="hover:bg-[#F0F2F0]/40">
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-[#111613]">{t.title}</div>
                    <div className="font-mono text-[11px] text-[#525C56]">
                      {t.isrc}
                      {t.collaborating_artists
                        ? ` · feat. ${t.collaborating_artists}`
                        : ""}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="text-[#111613]">{t.release_title}</div>
                    <div className="text-[11px] text-[#525C56]">
                      {t.release_type} · UPC {t.upc}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-[#525C56]">
                    {formatDateShort(t.release_date)}
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="rounded-full border border-[#187A32]/30 bg-[#187A32]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#187A32]">
                      {t.split.artistPercentage}% ({t.split.scope})
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    {formatNumber(t.streams)}
                  </td>
                  <td className="px-4 py-3.5 text-right text-[#525C56]">
                    {formatIDR(t.net_royalty_idr)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-[#187A32]">
                    {formatIDR(t.artist_earnings_idr)}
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
