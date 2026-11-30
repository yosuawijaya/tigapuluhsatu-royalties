"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Plus, Wallet, X } from "lucide-react";
import { PortalPage } from "@/components/ui/UserContext";
import { formatDateShort, formatIDR } from "@/lib/format";

interface ArtistBalanceItem {
  id: number;
  stage_name: string;
  bank_name: string;
  bank_account_number: string;
  balance: {
    netArtistEntitlementIdr: number;
    paidPayoutsIdr: number;
    pendingPayoutsIdr: number;
    availableBalanceIdr: number;
  };
}

interface PayoutItem {
  id: number;
  artist_id: number;
  artist_name: string;
  amount_idr: number;
  status: string;
  payment_method: string;
  payment_reference: string;
  payment_date: string;
  notes: string;
}

interface PayoutTxItem {
  id: number;
  payout_id: number;
  artist_name: string;
  event_type: string;
  previous_status: string;
  new_status: string;
  amount_idr: number;
  payment_reference: string;
  actor_name: string | null;
  created_at: string;
}

const STATUS_STYLES: Record<string, string> = {
  Pending: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  Processing: "bg-blue-500/10 text-blue-400 border-blue-500/30",
  Paid: "bg-[#187A32]/10 text-[#187A32] border-[#187A32]/30",
  Failed: "bg-red-500/10 text-red-400 border-red-500/30",
  Cancelled: "bg-[#E2E6E3] text-[#525C56] border-[#E2E6E3]",
};

export default function AdminPayoutsPage() {
  const [artistBalances, setArtistBalances] = useState<ArtistBalanceItem[]>([]);
  const [payouts, setPayouts] = useState<PayoutItem[]>([]);
  const [transactions, setTransactions] = useState<PayoutTxItem[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    artist_id: "",
    amount_idr: "",
    payment_method: "BCA Bank Transfer",
    payment_reference: "",
    payment_date: new Date().toISOString().slice(0, 10),
    status: "Pending",
    notes: "",
  });

  async function load() {
    const res = await fetch("/api/admin/payouts");
    if (res.ok) {
      const data = await res.json();
      setArtistBalances(data.artistBalances ?? []);
      setPayouts(data.payouts ?? []);
      setTransactions(data.payoutTransactions ?? []);
    }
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

  const selectedArtist = artistBalances.find(
    (a) => String(a.id) === form.artist_id
  );

  async function handleCreatePayout(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/admin/payouts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to create payout");
      return;
    }
    setShowModal(false);
    setForm({
      artist_id: "",
      amount_idr: "",
      payment_method: "BCA Bank Transfer",
      payment_reference: "",
      payment_date: new Date().toISOString().slice(0, 10),
      status: "Pending",
      notes: "",
    });
    load();
  }

  async function handleStatusChange(payoutId: number, status: string) {
    await fetch(`/api/admin/payouts/${payoutId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    load();
  }

  return (
    <PortalPage
      title="Payout Management"
      subtitle="Manage artist balances, disburse settlements, and track immutable payout transactions"
    >
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#111613]">
          Available Artist Balances
        </h2>
        <button
          onClick={() => {
            setError("");
            setShowModal(true);
          }}
          className="flex items-center gap-1.5 rounded-lg bg-[#187A32] px-3.5 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#146629]"
        >
          <Plus className="h-3.5 w-3.5" /> Create Payout
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {artistBalances.map((a) => (
          <div
            key={a.id}
            className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-4 transition-colors hover:border-[#187A32]/40"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#111613]">
                {a.stage_name}
              </span>
              <Wallet className="h-3.5 w-3.5 text-[#187A32]" />
            </div>
            <div className="mt-2 text-lg font-semibold text-[#187A32]">
              {formatIDR(a.balance.availableBalanceIdr)}
            </div>
            <div className="mt-1 space-y-0.5 text-[11px] text-[#525C56]">
              <div>Paid: {formatIDR(a.balance.paidPayoutsIdr)}</div>
              <div>Pending: {formatIDR(a.balance.pendingPayoutsIdr)}</div>
              <div className="truncate">
                {a.bank_name || "No bank"} {a.bank_account_number}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5">
        <h2 className="mb-3 text-sm font-semibold text-[#111613]">
          Payout Queue & History
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E6E3] text-[11px] uppercase text-[#525C56]">
              <tr>
                <th className="py-2.5 pr-4">Date</th>
                <th className="py-2.5 pr-4">Artist</th>
                <th className="py-2.5 pr-4">Method & Reference</th>
                <th className="py-2.5 pr-4 text-right">Amount</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 text-right">Update Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6E3]">
              {payouts.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 pr-4 text-[#525C56]">
                    {formatDateShort(p.payment_date)}
                  </td>
                  <td className="py-3 pr-4 font-semibold text-[#111613]">
                    {p.artist_name}
                  </td>
                  <td className="py-3 pr-4">
                    <div className="text-[#111613]">{p.payment_method}</div>
                    <div className="font-mono text-[11px] text-[#525C56]">
                      {p.payment_reference || "-"}
                    </div>
                  </td>
                  <td className="py-3 pr-4 text-right font-semibold text-[#111613]">
                    {formatIDR(p.amount_idr)}
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${
                        STATUS_STYLES[p.status] || ""
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <select
                      value={p.status}
                      onChange={(e) => handleStatusChange(p.id, e.target.value)}
                      className="rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-2 py-1 text-[11px] text-[#111613]"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Processing">Processing</option>
                      <option value="Paid">Paid</option>
                      <option value="Failed">Failed</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5">
        <div className="mb-3 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#187A32]" />
          <h2 className="text-sm font-semibold text-[#111613]">
            Payout Transaction Ledger
          </h2>
        </div>
        <div className="space-y-2">
          {transactions.slice(0, 12).map((tx) => (
            <div
              key={tx.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3.5 py-2.5 text-xs"
            >
              <div>
                <span className="font-medium text-[#111613]">
                  {tx.artist_name}
                </span>{" "}
                <span className="text-[#525C56]">
                  · Payout #{tx.payout_id} · {tx.event_type} (
                  {tx.previous_status ? `${tx.previous_status} → ` : ""}
                  {tx.new_status})
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-semibold text-[#187A32]">
                  {formatIDR(tx.amount_idr)}
                </span>
                <span className="text-[11px] text-[#525C56]">
                  {formatDateShort(tx.created_at)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111613]/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#E2E6E3] bg-[#FFFFFF] p-6 text-xs">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111613]">
                Create Artist Payout
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowModal(false)}
                className="text-[#525C56]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            {error && (
              <div className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-red-400">
                {error}
              </div>
            )}
            <form onSubmit={handleCreatePayout} className="space-y-3">
              <div>
                <label className="mb-1 block text-[#525C56]">Artist *</label>
                <select
                  required
                  value={form.artist_id}
                  onChange={(e) =>
                    setForm({ ...form, artist_id: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                >
                  <option value="">Select Artist...</option>
                  {artistBalances.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.stage_name} (Avail: {formatIDR(a.balance.availableBalanceIdr)})
                    </option>
                  ))}
                </select>
              </div>
              {selectedArtist && (
                <div className="rounded-lg border border-[#187A32]/30 bg-[#187A32]/10 px-3 py-2 text-[11px] text-[#187A32]">
                  Available Balance: {formatIDR(selectedArtist.balance.availableBalanceIdr)}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[#525C56]">Amount (IDR) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={selectedArtist?.balance.availableBalanceIdr}
                    value={form.amount_idr}
                    onChange={(e) =>
                      setForm({ ...form, amount_idr: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[#525C56]">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={form.payment_date}
                    onChange={(e) =>
                      setForm({ ...form, payment_date: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[#525C56]">Method *</label>
                  <input
                    required
                    value={form.payment_method}
                    onChange={(e) =>
                      setForm({ ...form, payment_method: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[#525C56]">Initial Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                  >
                    <option value="Pending">Pending</option>
                    <option value="Processing">Processing</option>
                    <option value="Paid">Paid</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[#525C56]">
                  Transaction Reference
                </label>
                <input
                  placeholder="e.g. TRF-31-20261129"
                  value={form.payment_reference}
                  onChange={(e) =>
                    setForm({ ...form, payment_reference: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-[#187A32] py-2 font-semibold text-[#FFFFFF]"
              >
                Record Payout Transaction
              </button>
            </form>
          </div>
        </div>
      )}
    </PortalPage>
  );
}
