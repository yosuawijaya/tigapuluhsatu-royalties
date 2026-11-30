"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, KeyRound, Shield } from "lucide-react";
import { PortalPage } from "@/components/ui/UserContext";
import { formatDateShort, formatIDR, formatNumber } from "@/lib/format";

interface ArtistDetailData {
  artist: {
    id: number;
    name: string;
    stage_name: string;
    email: string;
    status: string;
    bio: string;
    country: string;
  };
  profile: {
    legal_name: string;
    phone: string;
    bank_name: string;
    bank_account_number: string;
    bank_account_holder: string;
    tax_id: string;
  } | null;
  account: {
    id: number;
    email: string;
    is_active: number;
  } | null;
  balance: {
    totalNetIdr: number;
    totalArtistEarningsIdr: number;
    adjustmentsIdr: number;
    paidPayoutsIdr: number;
    pendingPayoutsIdr: number;
    availableBalanceIdr: number;
  };
  activeSplit: {
    artistPercentage: number;
    labelPercentage: number;
  };
  agreements: {
    id: number;
    title: string;
    artist_percentage: number;
    label_percentage: number;
    effective_date: string;
    status: string;
    notes: string;
  }[];
  tracks: {
    id: number;
    title: string;
    isrc: string;
    release_title: string;
    total_streams: number;
    total_net_idr: number;
    artist_earnings_idr: number;
  }[];
  payouts: {
    id: number;
    amount_idr: number;
    status: string;
    payment_method: string;
    payment_reference: string;
    payment_date: string;
  }[];
}

export default function AdminArtistDetailPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<ArtistDetailData | null>(null);
  const [msg, setMsg] = useState("");
  const [splitForm, setSplitForm] = useState({
    artist_percentage: 90,
    label_percentage: 10,
    effective_date: new Date().toISOString().slice(0, 10),
    title: "",
    notes: "",
  });
  const [newPassword, setNewPassword] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/artists/${params.id}`);
    if (res.ok) {
      const json = await res.json();
      setData(json);
      setSplitForm((prev) => ({
        ...prev,
        artist_percentage: json.activeSplit.artistPercentage,
        label_percentage: json.activeSplit.labelPercentage,
      }));
    }
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleUpdateSplit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const res = await fetch(`/api/admin/artists/${params.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_split", ...splitForm }),
    });
    if (res.ok) {
      setMsg(
        "New agreement saved. Historical royalty ledger allocations remain untouched."
      );
      load();
    }
  }

  async function handleToggleAccount() {
    await fetch(`/api/admin/artists/${params.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_account" }),
    });
    load();
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!newPassword) return;
    const res = await fetch(`/api/admin/artists/${params.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset_password", password: newPassword }),
    });
    if (res.ok) {
      setNewPassword("");
      setMsg("Artist portal password updated.");
    }
  }

  if (!data) {
    return (
      <PortalPage title="Artist Profile" subtitle="Loading artist workspace...">
        <div className="h-48 animate-pulse rounded-xl bg-[#FFFFFF]" />
      </PortalPage>
    );
  }

  return (
    <PortalPage
      title={data.artist.stage_name}
      subtitle={`${data.artist.name} · ${data.artist.email}`}
    >
      <div className="mb-5 flex items-center justify-between">
        <Link
          href="/admin/artists"
          className="inline-flex items-center gap-1.5 text-xs text-[#525C56] hover:text-[#187A32]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Artists
        </Link>
        {msg && (
          <div className="flex items-center gap-1.5 rounded-lg border border-[#187A32]/30 bg-[#187A32]/10 px-3 py-1.5 text-xs text-[#187A32]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{msg}</span>
          </div>
        )}
      </div>

      {/* Financial Overview */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-4">
          <div className="text-xs text-[#525C56]">Total Artist Earnings</div>
          <div className="mt-1.5 text-xl font-semibold text-[#111613]">
            {formatIDR(data.balance.totalArtistEarningsIdr)}
          </div>
          <div className="mt-1 text-[11px] text-[#525C56]">
            From {formatIDR(data.balance.totalNetIdr)} net royalties
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-4">
          <div className="text-xs text-[#525C56]">Available Balance</div>
          <div className="mt-1.5 text-xl font-semibold text-[#187A32]">
            {formatIDR(data.balance.availableBalanceIdr)}
          </div>
          <div className="mt-1 text-[11px] text-[#525C56]">
            Ready for payout
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-4">
          <div className="text-xs text-[#525C56]">Paid / Pending Payouts</div>
          <div className="mt-1.5 text-xl font-semibold text-[#111613]">
            {formatIDR(data.balance.paidPayoutsIdr)}
          </div>
          <div className="mt-1 text-[11px] text-amber-700">
            Pending: {formatIDR(data.balance.pendingPayoutsIdr)}
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-4">
          <div className="text-xs text-[#525C56]">Current Default Split</div>
          <div className="mt-1.5 text-xl font-semibold text-[#111613]">
            {data.activeSplit.artistPercentage}% /{" "}
            {data.activeSplit.labelPercentage}%
          </div>
          <div className="mt-1 text-[11px] text-[#525C56]">
            Artist / TIGAPULUHSATU
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Royalty Agreement Management */}
        <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5 lg:col-span-6">
          <h2 className="text-sm font-semibold text-[#111613]">
            Royalty Agreement & Split Configuration
          </h2>
          <p className="mt-0.5 text-xs text-[#525C56]">
            Updating an agreement applies prospectively to future imports without
            altering historical statements.
          </p>

          <form onSubmit={handleUpdateSplit} className="mt-4 space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-[#525C56]">Artist (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={splitForm.artist_percentage}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setSplitForm({
                      ...splitForm,
                      artist_percentage: v,
                      label_percentage: Math.max(0, 100 - v),
                    });
                  }}
                  className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[#525C56]">Label (%)</label>
                <input
                  type="number"
                  readOnly
                  value={splitForm.label_percentage}
                  className="w-full rounded-lg border border-[#E2E6E3] bg-[#F0F2F0] px-3 py-2 text-[#525C56]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[#525C56]">
                  Effective Date
                </label>
                <input
                  type="date"
                  value={splitForm.effective_date}
                  onChange={(e) =>
                    setSplitForm({ ...splitForm, effective_date: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[#525C56]">Agreement Title</label>
              <input
                placeholder="e.g. 2026 Renewal Agreement"
                value={splitForm.title}
                onChange={(e) =>
                  setSplitForm({ ...splitForm, title: e.target.value })
                }
                className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[#187A32] px-4 py-2 font-semibold text-[#FFFFFF] hover:bg-[#146629]"
            >
              Save New Agreement Version
            </button>
          </form>

          <div className="mt-5 border-t border-[#E2E6E3] pt-4">
            <h3 className="mb-2 text-xs font-medium text-[#525C56]">
              Agreement History
            </h3>
            <div className="space-y-2">
              {data.agreements.map((agr) => (
                <div
                  key={agr.id}
                  className="flex items-center justify-between rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-medium text-[#111613]">{agr.title}</div>
                    <div className="text-[11px] text-[#525C56]">
                      Effective {formatDateShort(agr.effective_date)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold text-[#111613]">
                      {agr.artist_percentage}% / {agr.label_percentage}%
                    </div>
                    <span
                      className={`text-[10px] ${
                        agr.status === "active"
                          ? "text-[#187A32]"
                          : "text-[#525C56]"
                      }`}
                    >
                      {agr.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Profile & Account Management */}
        <div className="space-y-5 lg:col-span-6">
          <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#187A32]" />
                <h2 className="text-sm font-semibold text-[#111613]">
                  Artist Portal Account
                </h2>
              </div>
              <button
                onClick={handleToggleAccount}
                className={`rounded-lg border px-3 py-1 text-xs font-medium ${
                  data.account?.is_active
                    ? "border-red-500/30 bg-red-500/10 text-red-400"
                    : "border-[#187A32]/30 bg-[#187A32]/10 text-[#187A32]"
                }`}
              >
                {data.account
                  ? data.account.is_active
                    ? "Disable Login"
                    : "Activate Login"
                  : "Create Portal Login"}
              </button>
            </div>
            <div className="mt-3 text-xs text-[#525C56]">
              Portal Email:{" "}
              <span className="text-[#111613]">
                {data.account?.email ?? data.artist.email}
              </span>
            </div>

            {data.account && (
              <form
                onSubmit={handleResetPassword}
                className="mt-3 flex items-center gap-2"
              >
                <input
                  type="password"
                  placeholder="Set new portal password..."
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="flex-1 rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-1.5 text-xs text-[#111613]"
                />
                <button
                  type="submit"
                  className="flex items-center gap-1 rounded-lg border border-[#E2E6E3] bg-[#F0F2F0] px-3 py-1.5 text-xs font-medium text-[#111613] hover:border-[#187A32]/40"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Reset
                </button>
              </form>
            )}
          </div>

          <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5">
            <h2 className="mb-3 text-sm font-semibold text-[#111613]">
              Banking & Legal Details
            </h2>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-[#525C56]">Legal Name</dt>
                <dd className="mt-0.5 font-medium text-[#111613]">
                  {data.profile?.legal_name || data.artist.name}
                </dd>
              </div>
              <div>
                <dt className="text-[#525C56]">Phone</dt>
                <dd className="mt-0.5 font-medium text-[#111613]">
                  {data.profile?.phone || "-"}
                </dd>
              </div>
              <div>
                <dt className="text-[#525C56]">Bank</dt>
                <dd className="mt-0.5 font-medium text-[#111613]">
                  {data.profile?.bank_name || "-"}
                </dd>
              </div>
              <div>
                <dt className="text-[#525C56]">Account Number</dt>
                <dd className="mt-0.5 font-medium text-[#111613]">
                  {data.profile?.bank_account_number || "-"}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* Artist Catalog & Payout History */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5">
          <h2 className="mb-3 text-sm font-semibold text-[#111613]">
            Artist Catalog Performance
          </h2>
          <div className="space-y-2">
            {data.tracks.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2.5 text-xs"
              >
                <div>
                  <div className="font-semibold text-[#111613]">{t.title}</div>
                  <div className="text-[11px] text-[#525C56]">
                    {t.release_title} · {t.isrc}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-semibold text-[#187A32]">
                    {formatIDR(t.artist_earnings_idr)}
                  </div>
                  <div className="text-[11px] text-[#525C56]">
                    {formatNumber(t.total_streams)} streams
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5">
          <h2 className="mb-3 text-sm font-semibold text-[#111613]">
            Payout History
          </h2>
          {data.payouts.length === 0 ? (
            <div className="text-xs text-[#525C56]">No payouts recorded yet.</div>
          ) : (
            <div className="space-y-2">
              {data.payouts.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#111613]">
                      {formatIDR(p.amount_idr)}
                    </div>
                    <div className="text-[11px] text-[#525C56]">
                      {p.payment_method} · {p.payment_reference || "Pending ref"}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="rounded-full bg-[#F0F2F0] px-2 py-0.5 text-[10px] font-medium text-[#187A32]">
                      {p.status}
                    </span>
                    <div className="mt-0.5 text-[10px] text-[#525C56]">
                      {formatDateShort(p.payment_date)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </PortalPage>
  );
}
