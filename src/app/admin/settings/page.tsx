"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Copy, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { PortalPage, usePortalUser } from "@/components/ui/UserContext";
import { formatDateShort } from "@/lib/format";
import {
  provisionFirebaseAccount,
  SUPER_ADMIN_FIRESTORE_TEMPLATE,
} from "@/lib/firebase";

interface SettingsPayload {
  settings: {
    label_info?: {
      label_name: string;
      legal_entity: string;
      email: string;
      address: string;
      tax_id: string;
    };
  };
  distributors: {
    id: number;
    name: string;
    code: string;
    default_currency: string;
  }[];
  users: {
    id: number;
    name: string;
    email: string;
    role: string;
    is_active: number;
    created_at: string;
  }[];
  auditLogs: {
    id: number;
    user_email: string;
    user_role: string;
    action: string;
    entity_type: string;
    entity_id: string;
    details_json: string;
    created_at: string;
  }[];
  isSuperAdmin: boolean;
}

export default function AdminSettingsPage() {
  const currentUser = usePortalUser();
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [tab, setTab] = useState<"label" | "distributors" | "users" | "audit">(
    "label"
  );
  const [savedMsg, setSavedMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [copiedFormat, setCopiedFormat] = useState(false);

  const [labelForm, setLabelForm] = useState({
    label_name: "",
    legal_entity: "",
    email: "",
    address: "",
    tax_id: "",
  });

  const [newUser, setNewUser] = useState({
    name: "",
    stage_name: "",
    email: "",
    password: "",
    role: "admin" as "super_admin" | "admin" | "artist",
    sync_firebase: true,
  });

  const [newDist, setNewDist] = useState({
    name: "",
    code: "",
    default_currency: "IDR",
  });

  async function load() {
    const res = await fetch("/api/admin/settings");
    if (res.ok) {
      const json = (await res.json()) as SettingsPayload;
      setData(json);
      if (json.settings.label_info) {
        setLabelForm(json.settings.label_info);
      }
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function saveLabelInfo(e: React.FormEvent) {
    e.preventDefault();
    setSavedMsg("");
    setErrorMsg("");
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_setting",
        key: "label_info",
        value: labelForm,
      }),
    });
    if (res.ok) {
      setSavedMsg("Label configuration saved.");
      load();
    }
  }

  async function createDistributor(e: React.FormEvent) {
    e.preventDefault();
    setSavedMsg("");
    setErrorMsg("");
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_distributor", ...newDist }),
    });
    if (res.ok) {
      setNewDist({ name: "", code: "", default_currency: "IDR" });
      setSavedMsg("Distributor added.");
      load();
    }
  }

  async function createAccount(e: React.FormEvent) {
    e.preventDefault();
    setSavedMsg("");
    setErrorMsg("");

    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_user", ...newUser }),
    });
    const payload = await res.json();
    if (!res.ok) {
      setErrorMsg(payload.error || "Failed to create account");
      return;
    }

    let fbNote = "";
    if (newUser.sync_firebase) {
      try {
        const fbRes = await provisionFirebaseAccount({
          name: newUser.name,
          stageName: newUser.role === "artist" ? newUser.stage_name || newUser.name : undefined,
          email: newUser.email,
          password: newUser.password,
          role: newUser.role,
          artistId: payload.artist_id ?? null,
          createdByEmail: currentUser.email,
        });
        fbNote = fbRes.warning
          ? ` (${fbRes.warning})`
          : ` Synced to Firebase Auth & Firestore (UID: ${fbRes.uid.slice(0, 8)}...).`;
      } catch (err) {
        fbNote = ` Local account created; Firebase sync notice: ${
          err instanceof Error ? err.message : "check Firebase Email/Password Auth"
        }.`;
      }
    }

    setNewUser({
      name: "",
      stage_name: "",
      email: "",
      password: "",
      role: "admin",
      sync_firebase: true,
    });
    setSavedMsg(`Account created.${fbNote}`);
    load();
  }

  async function deleteUser(userId: number) {
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_user", user_id: userId }),
    });
    if (res.ok) load();
  }

  function copyTemplate() {
    navigator.clipboard.writeText(SUPER_ADMIN_FIRESTORE_TEMPLATE);
    setCopiedFormat(true);
    setTimeout(() => setCopiedFormat(false), 1800);
  }

  return (
    <PortalPage
      title="System Settings & Governance"
      subtitle="Label identity, distributor presets, Firebase account provisioning, and audit logs"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-lg border border-[#E2E6E3] bg-[#FFFFFF] p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab("label")}
            className={`rounded-md px-3 py-1.5 font-medium ${
              tab === "label"
                ? "bg-[#F0F2F0] text-[#187A32]"
                : "text-[#525C56]"
            }`}
          >
            Label & Currency
          </button>
          <button
            type="button"
            onClick={() => setTab("distributors")}
            className={`rounded-md px-3 py-1.5 font-medium ${
              tab === "distributors"
                ? "bg-[#F0F2F0] text-[#187A32]"
                : "text-[#525C56]"
            }`}
          >
            Distributors
          </button>
          <button
            type="button"
            onClick={() => setTab("users")}
            className={`rounded-md px-3 py-1.5 font-medium ${
              tab === "users"
                ? "bg-[#F0F2F0] text-[#187A32]"
                : "text-[#525C56]"
            }`}
          >
            User Management
          </button>
          <button
            type="button"
            onClick={() => setTab("audit")}
            className={`rounded-md px-3 py-1.5 font-medium ${
              tab === "audit"
                ? "bg-[#F0F2F0] text-[#187A32]"
                : "text-[#525C56]"
            }`}
          >
            Audit Logs
          </button>
        </div>

        {savedMsg && (
          <div className="flex items-center gap-1.5 rounded-lg border border-[#187A32]/30 bg-[#187A32]/10 px-3 py-1.5 text-xs text-[#187A32]">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">
            {errorMsg}
          </div>
        )}
      </div>

      {tab === "label" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <form
            onSubmit={saveLabelInfo}
            className="space-y-3 rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5 text-xs"
          >
            <h2 className="text-sm font-semibold text-[#111613]">
              Label Information
            </h2>
            <div>
              <label className="mb-1 block text-[#525C56]">Label Name</label>
              <input
                value={labelForm.label_name}
                onChange={(e) =>
                  setLabelForm({ ...labelForm, label_name: e.target.value })
                }
                className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#525C56]">Legal Entity</label>
              <input
                value={labelForm.legal_entity}
                onChange={(e) =>
                  setLabelForm({ ...labelForm, legal_entity: e.target.value })
                }
                className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#525C56]">Finance Email</label>
              <input
                value={labelForm.email}
                onChange={(e) =>
                  setLabelForm({ ...labelForm, email: e.target.value })
                }
                className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#525C56]">Address</label>
              <input
                value={labelForm.address}
                onChange={(e) =>
                  setLabelForm({ ...labelForm, address: e.target.value })
                }
                className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[#187A32] px-4 py-2 font-semibold text-[#FFFFFF]"
            >
              Save Label Settings
            </button>
          </form>

          <div className="space-y-4 rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5 text-xs">
            <h2 className="text-sm font-semibold text-[#111613]">
              Currency, Split & Firebase Integration
            </h2>
            <div className="space-y-2.5 text-[#525C56]">
              <div className="flex justify-between rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2.5">
                <span>Primary Currency</span>
                <strong className="text-[#187A32]">IDR (Rp12.500.000)</strong>
              </div>
              <div className="flex justify-between rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2.5">
                <span>Standard Split (All Artists)</span>
                <strong className="text-[#111613]">90% Artist / 10% Label</strong>
              </div>
              <div className="flex justify-between rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2.5">
                <span>Firebase Project</span>
                <strong className="font-mono text-[#111613]">tigapuluhsatu</strong>
              </div>
              <div className="flex justify-between rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2.5">
                <span>Storage Bucket</span>
                <strong className="font-mono text-[#111613]">
                  tigapuluhsatu.firebasestorage.app
                </strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "distributors" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5 lg:col-span-7">
            <h2 className="mb-3 text-sm font-semibold text-[#111613]">
              Configured Distributors
            </h2>
            <div className="space-y-2">
              {(data?.distributors ?? []).map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#111613]">{d.name}</div>
                    <div className="font-mono text-[11px] text-[#525C56]">
                      code: {d.code}
                    </div>
                  </div>
                  <span className="rounded-full bg-[#F0F2F0] px-2.5 py-0.5 text-[11px] text-[#187A32]">
                    {d.default_currency}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={createDistributor}
            className="space-y-3 rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5 text-xs lg:col-span-5"
          >
            <h2 className="text-sm font-semibold text-[#111613]">
              Add Distributor
            </h2>
            <input
              required
              placeholder="Distributor Name (e.g. CD Baby)"
              value={newDist.name}
              onChange={(e) => setNewDist({ ...newDist, name: e.target.value })}
              className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
            />
            <select
              value={newDist.default_currency}
              onChange={(e) =>
                setNewDist({ ...newDist, default_currency: e.target.value })
              }
              className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
            >
              <option value="IDR">IDR</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
            </select>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#187A32] py-2 font-semibold text-[#FFFFFF]"
            >
              <Plus className="h-3.5 w-3.5" /> Add Distributor
            </button>
          </form>
        </div>
      )}

      {tab === "users" &&
        (!data?.isSuperAdmin ? (
          <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-50 p-5 text-xs text-amber-800">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <span>
              User & Admin account management is restricted to Super Admin accounts.
            </span>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5 lg:col-span-7">
                <h2 className="mb-3 text-sm font-semibold text-[#111613]">
                  System Accounts ({data.users.length})
                </h2>
                <div className="space-y-2">
                  {data.users.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center justify-between rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[#111613]">
                          {u.name}
                        </div>
                        <div className="text-[11px] text-[#525C56]">
                          {u.email}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full border border-[#E2E6E3] bg-[#FFFFFF] px-2.5 py-0.5 font-mono text-[10px] uppercase text-[#187A32]">
                          {u.role}
                        </span>
                        {u.role !== "super_admin" && (
                          <button
                            type="button"
                            onClick={() => deleteUser(u.id)}
                            className="rounded p-1 text-[#525C56] hover:text-red-600"
                            title="Delete account"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <form
                onSubmit={createAccount}
                className="space-y-3 rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5 text-xs lg:col-span-5"
              >
                <h2 className="text-sm font-semibold text-[#111613]">
                  Create Account (Super Admin)
                </h2>
                <p className="text-[11px] text-[#525C56]">
                  Create a Super Admin, Admin, or Artist account and sync directly
                  to Firebase Auth + Firestore.
                </p>

                <div>
                  <label className="mb-1 block text-[#525C56]">Role *</label>
                  <select
                    value={newUser.role}
                    onChange={(e) =>
                      setNewUser({
                        ...newUser,
                        role: e.target.value as "super_admin" | "admin" | "artist",
                      })
                    }
                    className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                  >
                    <option value="admin">Admin (Label Operations)</option>
                    <option value="artist">Artist (90/10 Standard Split)</option>
                    <option value="super_admin">Super Admin (Full Access)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[#525C56]">Full Name *</label>
                  <input
                    required
                    placeholder="Full Legal Name"
                    value={newUser.name}
                    onChange={(e) =>
                      setNewUser({ ...newUser, name: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                  />
                </div>

                {newUser.role === "artist" && (
                  <div>
                    <label className="mb-1 block text-[#525C56]">
                      Stage Name (optional)
                    </label>
                    <input
                      placeholder="Defaults to Full Name"
                      value={newUser.stage_name}
                      onChange={(e) =>
                        setNewUser({ ...newUser, stage_name: e.target.value })
                      }
                      className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-[#525C56]">Email *</label>
                  <input
                    type="email"
                    required
                    placeholder="account@tigapuluhsatu.id"
                    value={newUser.email}
                    onChange={(e) =>
                      setNewUser({ ...newUser, email: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[#525C56]">
                    Password (min 6 chars) *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Minimum 6 characters"
                    value={newUser.password}
                    onChange={(e) =>
                      setNewUser({ ...newUser, password: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                  />
                </div>

                <label className="flex items-center gap-2 pt-1 text-[11px] text-[#525C56]">
                  <input
                    type="checkbox"
                    checked={newUser.sync_firebase}
                    onChange={(e) =>
                      setNewUser({ ...newUser, sync_firebase: e.target.checked })
                    }
                  />
                  Sync to Firebase Auth & Firestore (`users` collection)
                </label>

                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#187A32] py-2.5 font-semibold text-[#FFFFFF] hover:bg-[#146629]"
                >
                  Create Account
                </button>
              </form>
            </div>

            <div className="rounded-xl border border-[#E2E6E3] bg-[#FFFFFF] p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#111613]">
                    Super Admin Firestore Document Format
                  </h2>
                  <p className="text-[11px] text-[#525C56]">
                    Use this schema in Firestore (`users` collection) when creating
                    or verifying a Super Admin manually in Firebase Console.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={copyTemplate}
                  className="flex items-center gap-1.5 rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-1.5 text-xs font-medium text-[#111613] hover:border-[#187A32]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{copiedFormat ? "Copied" : "Copy JSON"}</span>
                </button>
              </div>
              <pre className="mt-3 overflow-x-auto rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] p-4 font-mono text-[11px] leading-relaxed text-[#111613]">
                {SUPER_ADMIN_FIRESTORE_TEMPLATE}
              </pre>
            </div>
          </div>
        ))}

      {tab === "audit" &&
        (!data?.isSuperAdmin ? (
          <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-50 p-5 text-xs text-amber-800">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <span>Audit logs are restricted to Super Admin accounts.</span>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-[#E2E6E3] bg-[#FFFFFF]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E6E3] bg-[#F0F2F0] text-[11px] uppercase text-[#525C56]">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Entity</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E6E3]">
                  {data.auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-2.5 text-[#525C56]">
                        {formatDateShort(log.created_at)}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="text-[#111613]">{log.user_email}</div>
                        <div className="text-[10px] uppercase text-[#525C56]">
                          {log.user_role}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-medium text-[#187A32]">
                        {log.action}
                      </td>
                      <td className="px-4 py-2.5 text-[#525C56]">
                        {log.entity_type} #{log.entity_id}
                      </td>
                      <td className="max-w-xs truncate px-4 py-2.5 font-mono text-[10px] text-[#525C56]">
                        {log.details_json}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
    </PortalPage>
  );
}
