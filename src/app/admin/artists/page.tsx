"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus, Search, UserPlus, X } from "lucide-react";
import { PortalPage } from "@/components/ui/UserContext";
import { formatIDR, formatNumber } from "@/lib/format";

interface ArtistRow {
  id: number;
  name: string;
  stage_name: string;
  email: string;
  status: string;
  country: string;
  track_count: number;
  release_count: number;
  total_streams: number;
  account_active: number | null;
  balance: {
    totalArtistEarningsIdr: number;
    paidPayoutsIdr: number;
    pendingPayoutsIdr: number;
    availableBalanceIdr: number;
  };
  split: {
    artistPercentage: number;
    labelPercentage: number;
  };
}

export default function AdminArtistsPage() {
  const [artists, setArtists] = useState<ArtistRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    stage_name: "",
    email: "",
    country: "Indonesia",
    artist_percentage: 90,
    label_percentage: 10,
    bank_name: "BCA",
    bank_account_number: "",
    portal_password: "",
  });

  async function load() {
    setLoading(true);
    const res = await fetch("/api/admin/artists");
    const data = await res.json();
    setArtists(data.artists ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!showModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showModal]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/admin/artists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        portal_password: form.portal_password || "Artist31#2026",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to create artist");
      return;
    }
    setShowModal(false);
    setForm({
      name: "",
      stage_name: "",
      email: "",
      country: "Indonesia",
      artist_percentage: 70,
      label_percentage: 30,
      bank_name: "BCA",
      bank_account_number: "",
      portal_password: "",
    });
    load();
  }

  const filtered = artists.filter((a) =>
    `${a.stage_name} ${a.name} ${a.email}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <PortalPage
      title="Artists Directory"
      subtitle="Manage artist profiles, default royalty agreements, balances, and portal access"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#525C56]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search stage name, legal name, or email..."
            className="w-full rounded-lg border border-[#E2E6E3] bg-[#FFFFFF] py-2 pl-9 pr-3 text-xs text-[#111613] placeholder-[#525C56] focus:border-[#187A32]"
          />
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 rounded-lg bg-[#187A32] px-3.5 py-2 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#146629]"
        >
          <Plus className="h-4 w-4" />
          <span>Add Artist</span>
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E2E6E3] bg-[#FFFFFF]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E6E3] bg-[#F0F2F0]/60 text-[11px] uppercase tracking-wider text-[#525C56]">
              <tr>
                <th className="px-4 py-3">Artist</th>
                <th className="px-4 py-3">Default Split</th>
                <th className="px-4 py-3">Catalog</th>
                <th className="px-4 py-3 text-right">Streams</th>
                <th className="px-4 py-3 text-right">Total Earnings</th>
                <th className="px-4 py-3 text-right">Available Balance</th>
                <th className="px-4 py-3">Portal</th>
                <th className="px-4 py-3 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6E3]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#525C56]">
                    Loading artists...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#525C56]">
                    No matching artists found
                  </td>
                </tr>
              ) : (
                filtered.map((a) => (
                  <tr
                    key={a.id}
                    className="transition-colors hover:bg-[#F0F2F0]/50"
                  >
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[#111613]">
                        {a.stage_name}
                      </div>
                      <div className="text-[11px] text-[#525C56]">
                        {a.name} · {a.email}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-full border border-[#187A32]/30 bg-[#187A32]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#187A32]">
                        {a.split.artistPercentage}% / {a.split.labelPercentage}%
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-[#525C56]">
                      {a.release_count} releases · {a.track_count} tracks
                    </td>
                    <td className="px-4 py-3.5 text-right text-[#111613]">
                      {formatNumber(a.total_streams)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-medium text-[#111613]">
                      {formatIDR(a.balance.totalArtistEarningsIdr)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-[#187A32]">
                      {formatIDR(a.balance.availableBalanceIdr)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          a.account_active
                            ? "bg-[#187A32]/10 text-[#187A32]"
                            : "bg-[#E2E6E3] text-[#525C56]"
                        }`}
                      >
                        {a.account_active ? "Active" : "Disabled"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Link
                        href={`/admin/artists/${a.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-2.5 py-1 text-[11px] font-medium text-[#111613] hover:border-[#187A32]/50 hover:text-[#187A32]"
                      >
                        Manage <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111613]/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[#E2E6E3] bg-[#FFFFFF] p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-[#187A32]" />
                <h2 className="text-sm font-semibold text-[#111613]">
                  Onboard New Artist
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1 text-[#525C56] hover:text-[#111613]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-400">
                {error}
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[#525C56]">Legal Name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613] focus:border-[#187A32]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[#525C56]">Stage Name *</label>
                  <input
                    required
                    value={form.stage_name}
                    onChange={(e) =>
                      setForm({ ...form, stage_name: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613] focus:border-[#187A32]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[#525C56]">Email *</label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613] focus:border-[#187A32]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[#525C56]">Portal Password</label>
                  <input
                    type="password"
                    placeholder="Default: Artist31#2026"
                    value={form.portal_password}
                    onChange={(e) =>
                      setForm({ ...form, portal_password: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613] focus:border-[#187A32]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[#525C56]">
                    Artist Split (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.artist_percentage}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setForm({
                        ...form,
                        artist_percentage: v,
                        label_percentage: Math.max(0, 100 - v),
                      });
                    }}
                    className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613] focus:border-[#187A32]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[#525C56]">
                    Label Split (%)
                  </label>
                  <input
                    type="number"
                    readOnly
                    value={form.label_percentage}
                    className="w-full rounded-lg border border-[#E2E6E3] bg-[#F0F2F0] px-3 py-2 text-[#525C56]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[#525C56]">Bank Name</label>
                  <input
                    value={form.bank_name}
                    onChange={(e) =>
                      setForm({ ...form, bank_name: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613] focus:border-[#187A32]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[#525C56]">
                    Account Number
                  </label>
                  <input
                    value={form.bank_account_number}
                    onChange={(e) =>
                      setForm({ ...form, bank_account_number: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613] focus:border-[#187A32]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-[#E2E6E3] px-3.5 py-2 text-[#525C56] hover:text-[#111613]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#187A32] px-4 py-2 font-semibold text-[#FFFFFF] hover:bg-[#146629]"
                >
                  Create Artist
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PortalPage>
  );
}
