"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, KeyRound } from "lucide-react";
import { PortalPage } from "@/components/ui/UserContext";

export default function ArtistProfilePage() {
  const [artist, setArtist] = useState<{
    name: string;
    stage_name: string;
    email: string;
    country: string;
  } | null>(null);
  const [form, setForm] = useState({
    phone: "",
    bank_name: "",
    bank_account_number: "",
    bank_account_holder: "",
    notification_email: true,
    notification_payout: true,
    notification_statement: true,
  });
  const [pwForm, setPwForm] = useState({
    current_password: "",
    new_password: "",
  });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/artist/profile")
      .then((r) => r.json())
      .then((d) => {
        setArtist(d.artist);
        if (d.profile) {
          setForm({
            phone: d.profile.phone || "",
            bank_name: d.profile.bank_name || "",
            bank_account_number: d.profile.bank_account_number || "",
            bank_account_holder: d.profile.bank_account_holder || "",
            notification_email: Boolean(d.profile.notification_email),
            notification_payout: Boolean(d.profile.notification_payout),
            notification_statement: Boolean(d.profile.notification_statement),
          });
        }
      });
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setError("");
    const res = await fetch("/api/artist/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_profile", ...form }),
    });
    if (res.ok) setMsg("Profile and notification preferences updated.");
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setError("");
    const res = await fetch("/api/artist/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "change_password", ...pwForm }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || "Password update failed");
      return;
    }
    setPwForm({ current_password: "", new_password: "" });
    setMsg("Password changed successfully.");
  }

  return (
    <PortalPage
      title="Artist Profile & Security"
      subtitle="Manage payout banking details, notification preferences, and account password"
    >
      {msg && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#187A32]/30 bg-[#187A32]/10 px-4 py-2.5 text-xs text-[#187A32]">
          <CheckCircle2 className="h-4 w-4" />
          <span>{msg}</span>
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-400">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <form
          onSubmit={saveProfile}
          className="space-y-4 rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5 text-xs lg:col-span-7"
        >
          <h2 className="text-sm font-semibold text-[#111613]">
            Account & Banking Details
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[#525C56]">Stage Name</label>
              <input
                disabled
                value={artist?.stage_name ?? ""}
                className="w-full rounded-lg border border-[#E2E6E3] bg-[#F0F2F0] px-3 py-2 text-[#525C56]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#525C56]">Email</label>
              <input
                disabled
                value={artist?.email ?? ""}
                className="w-full rounded-lg border border-[#E2E6E3] bg-[#F0F2F0] px-3 py-2 text-[#525C56]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[#525C56]">Phone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#525C56]">Bank Name</label>
              <input
                value={form.bank_name}
                onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[#525C56]">Account Number</label>
              <input
                value={form.bank_account_number}
                onChange={(e) =>
                  setForm({ ...form, bank_account_number: e.target.value })
                }
                className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#525C56]">Account Holder</label>
              <input
                value={form.bank_account_holder}
                onChange={(e) =>
                  setForm({ ...form, bank_account_holder: e.target.value })
                }
                className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-[#E2E6E3] pt-3">
            <div className="font-medium text-[#111613]">
              Notification Preferences
            </div>
            <label className="flex items-center gap-2 text-[#525C56]">
              <input
                type="checkbox"
                checked={form.notification_statement}
                onChange={(e) =>
                  setForm({ ...form, notification_statement: e.target.checked })
                }
              />
              Notify when monthly royalty statement is published
            </label>
            <label className="flex items-center gap-2 text-[#525C56]">
              <input
                type="checkbox"
                checked={form.notification_payout}
                onChange={(e) =>
                  setForm({ ...form, notification_payout: e.target.checked })
                }
              />
              Notify when payout status changes
            </label>
          </div>

          <button
            type="submit"
            className="rounded-lg bg-[#187A32] px-4 py-2 font-semibold text-[#FFFFFF]"
          >
            Save Preferences
          </button>
        </form>

        <form
          onSubmit={changePassword}
          className="space-y-3 rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5 text-xs lg:col-span-5"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#187A32]" />
            <h2 className="text-sm font-semibold text-[#111613]">
              Change Password
            </h2>
          </div>
          <div>
            <label className="mb-1 block text-[#525C56]">Current Password</label>
            <input
              type="password"
              required
              value={pwForm.current_password}
              onChange={(e) =>
                setPwForm({ ...pwForm, current_password: e.target.value })
              }
              className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[#525C56]">
              New Password (min 6 chars)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={pwForm.new_password}
              onChange={(e) =>
                setPwForm({ ...pwForm, new_password: e.target.value })
              }
              className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-lg border border-[#E2E6E3] bg-[#F0F2F0] py-2 font-semibold text-[#111613] hover:border-[#187A32]/40 hover:text-[#187A32]"
          >
            Update Password
          </button>
        </form>
      </div>
    </PortalPage>
  );
}
