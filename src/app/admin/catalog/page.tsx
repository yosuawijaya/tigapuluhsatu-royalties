"use client";

import { useEffect, useState } from "react";
import { Disc3, Music2, Plus, Sliders, X } from "lucide-react";
import { PortalPage } from "@/components/ui/UserContext";
import { formatDateShort, formatIDR, formatNumber } from "@/lib/format";

interface ReleaseRow {
  id: number;
  title: string;
  upc: string;
  release_type: string;
  release_date: string;
  primary_artist_id: number;
  primary_artist_name: string;
  track_count: number;
  total_streams: number;
  total_net_idr: number;
  effective_split: {
    scope: string;
    artistPercentage: number;
    labelPercentage: number;
  };
}

interface TrackRow {
  id: number;
  release_id: number;
  title: string;
  isrc: string;
  release_title: string;
  primary_artist_id: number;
  primary_artist_name: string;
  collaborating_artists: string;
  genre: string;
  total_streams: number;
  total_net_idr: number;
  effective_split: {
    scope: string;
    artistPercentage: number;
    labelPercentage: number;
  };
}

export default function AdminCatalogPage() {
  const [tab, setTab] = useState<"tracks" | "releases">("tracks");
  const [tracks, setTracks] = useState<TrackRow[]>([]);
  const [releases, setReleases] = useState<ReleaseRow[]>([]);
  const [artists, setArtists] = useState<{ id: number; stage_name: string }[]>([]);
  const [modal, setModal] = useState<
    null | "release" | "track" | { type: "split"; scope: "track" | "release"; artistId: number; releaseId?: number; trackId?: number; label: string }
  >(null);
  const [error, setError] = useState("");

  const [releaseForm, setReleaseForm] = useState({
    title: "",
    upc: "",
    release_type: "Single",
    release_date: new Date().toISOString().slice(0, 10),
    primary_artist_id: "",
  });

  const [trackForm, setTrackForm] = useState({
    title: "",
    isrc: "",
    release_id: "",
    primary_artist_id: "",
    collaborating_artists: "",
    genre: "Indie Pop",
  });

  const [splitForm, setSplitForm] = useState({
    artist_percentage: 90,
    label_percentage: 10,
  });

  async function load() {
    const res = await fetch("/api/admin/catalog");
    const data = await res.json();
    setTracks(data.tracks ?? []);
    setReleases(data.releases ?? []);
    setArtists(data.artists ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!modal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModal(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modal]);

  async function submitRelease(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/admin/catalog", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_release", ...releaseForm }),
    });
    const d = await res.json();
    if (!res.ok) return setError(d.error || "Failed");
    setModal(null);
    load();
  }

  async function submitTrack(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/admin/catalog", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_track", ...trackForm }),
    });
    const d = await res.json();
    if (!res.ok) return setError(d.error || "Failed");
    setModal(null);
    load();
  }

  async function submitSplit(e: React.FormEvent) {
    e.preventDefault();
    if (!modal || typeof modal === "string") return;
    setError("");
    const res = await fetch("/api/admin/catalog", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "set_split",
        scope_type: modal.scope,
        artist_id: modal.artistId,
        release_id: modal.releaseId,
        track_id: modal.trackId,
        ...splitForm,
      }),
    });
    const d = await res.json();
    if (!res.ok) return setError(d.error || "Failed");
    setModal(null);
    load();
  }

  return (
    <PortalPage
      title="Music Catalog & Split Overrides"
      subtitle="ISRC/UPC catalog registry with Track > Release > Artist royalty split hierarchy"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-lg border border-[#E2E6E3] bg-[#FFFFFF] p-1 text-xs">
          <button
            onClick={() => setTab("tracks")}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
              tab === "tracks"
                ? "bg-[#F0F2F0] text-[#187A32]"
                : "text-[#525C56] hover:text-[#111613]"
            }`}
          >
            <Music2 className="h-3.5 w-3.5" /> Tracks ({tracks.length})
          </button>
          <button
            onClick={() => setTab("releases")}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
              tab === "releases"
                ? "bg-[#F0F2F0] text-[#187A32]"
                : "text-[#525C56] hover:text-[#111613]"
            }`}
          >
            <Disc3 className="h-3.5 w-3.5" /> Releases ({releases.length})
          </button>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => {
              setError("");
              setModal("release");
            }}
            className="flex items-center gap-1.5 rounded-lg border border-[#E2E6E3] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#111613] hover:border-[#187A32]/40"
          >
            <Plus className="h-3.5 w-3.5 text-[#187A32]" /> New Release
          </button>
          <button
            onClick={() => {
              setError("");
              setModal("track");
            }}
            className="flex items-center gap-1.5 rounded-lg bg-[#187A32] px-3.5 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#146629]"
          >
            <Plus className="h-3.5 w-3.5" /> New Track
          </button>
        </div>
      </div>

      {tab === "tracks" ? (
        <div className="overflow-hidden rounded-xl border border-[#E2E6E3] bg-[#FFFFFF]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E6E3] bg-[#F0F2F0]/60 text-[11px] uppercase tracking-wider text-[#525C56]">
                <tr>
                  <th className="px-4 py-3">Track & ISRC</th>
                  <th className="px-4 py-3">Release</th>
                  <th className="px-4 py-3">Primary / Collab</th>
                  <th className="px-4 py-3">Effective Split</th>
                  <th className="px-4 py-3 text-right">Streams</th>
                  <th className="px-4 py-3 text-right">Net Revenue</th>
                  <th className="px-4 py-3 text-right">Override</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6E3]">
                {tracks.map((t) => (
                  <tr key={t.id} className="hover:bg-[#F0F2F0]/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#111613]">{t.title}</div>
                      <div className="font-mono text-[11px] text-[#525C56]">
                        {t.isrc} · {t.genre}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#525C56]">{t.release_title}</td>
                    <td className="px-4 py-3">
                      <div className="text-[#111613]">{t.primary_artist_name}</div>
                      {t.collaborating_artists && (
                        <div className="text-[11px] text-[#525C56]">
                          feat. {t.collaborating_artists}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full border border-[#187A32]/30 bg-[#187A32]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#187A32]">
                        {t.effective_split.artistPercentage}% /{" "}
                        {t.effective_split.labelPercentage}% ({t.effective_split.scope})
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-[#111613]">
                      {formatNumber(t.total_streams)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#111613]">
                      {formatIDR(t.total_net_idr)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => {
                          setError("");
                          setSplitForm({
                            artist_percentage: t.effective_split.artistPercentage,
                            label_percentage: t.effective_split.labelPercentage,
                          });
                          setModal({
                            type: "split",
                            scope: "track",
                            artistId: t.primary_artist_id,
                            releaseId: t.release_id,
                            trackId: t.id,
                            label: `Track: ${t.title}`,
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-2.5 py-1 text-[11px] text-[#525C56] hover:border-[#187A32]/40 hover:text-[#187A32]"
                      >
                        <Sliders className="h-3 w-3" /> Split
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#E2E6E3] bg-[#FFFFFF]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E6E3] bg-[#F0F2F0]/60 text-[11px] uppercase tracking-wider text-[#525C56]">
                <tr>
                  <th className="px-4 py-3">Release & UPC</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Primary Artist</th>
                  <th className="px-4 py-3">Release Date</th>
                  <th className="px-4 py-3">Release Split</th>
                  <th className="px-4 py-3 text-right">Tracks</th>
                  <th className="px-4 py-3 text-right">Net Revenue</th>
                  <th className="px-4 py-3 text-right">Override</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6E3]">
                {releases.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F0F2F0]/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#111613]">{r.title}</div>
                      <div className="font-mono text-[11px] text-[#525C56]">
                        UPC: {r.upc}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#525C56]">{r.release_type}</td>
                    <td className="px-4 py-3 text-[#111613]">
                      {r.primary_artist_name}
                    </td>
                    <td className="px-4 py-3 text-[#525C56]">
                      {formatDateShort(r.release_date)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full border border-[#E2E6E3] bg-[#F0F2F0] px-2.5 py-0.5 text-[11px] text-[#111613]">
                        {r.effective_split.artistPercentage}% /{" "}
                        {r.effective_split.labelPercentage}% ({r.effective_split.scope})
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-[#111613]">
                      {r.track_count}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#187A32]">
                      {formatIDR(r.total_net_idr)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => {
                          setError("");
                          setSplitForm({
                            artist_percentage: r.effective_split.artistPercentage,
                            label_percentage: r.effective_split.labelPercentage,
                          });
                          setModal({
                            type: "split",
                            scope: "release",
                            artistId: r.primary_artist_id,
                            releaseId: r.id,
                            label: `Release: ${r.title}`,
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-2.5 py-1 text-[11px] text-[#525C56] hover:border-[#187A32]/40 hover:text-[#187A32]"
                      >
                        <Sliders className="h-3 w-3" /> Split
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111613]/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#E2E6E3] bg-[#FFFFFF] p-6 text-xs">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111613]">
                {modal === "release"
                  ? "Create New Release"
                  : modal === "track"
                    ? "Create New Track"
                    : `Override Split: ${modal.label}`}
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setModal(null)}
                className="text-[#525C56] hover:text-[#111613]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            {error && (
              <div className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-red-400">
                {error}
              </div>
            )}

            {modal === "release" && (
              <form onSubmit={submitRelease} className="space-y-3">
                <input
                  required
                  placeholder="Release Title"
                  value={releaseForm.title}
                  onChange={(e) =>
                    setReleaseForm({ ...releaseForm, title: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                />
                <input
                  required
                  placeholder="UPC (e.g. 8993100010099)"
                  value={releaseForm.upc}
                  onChange={(e) =>
                    setReleaseForm({ ...releaseForm, upc: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={releaseForm.release_type}
                    onChange={(e) =>
                      setReleaseForm({
                        ...releaseForm,
                        release_type: e.target.value,
                      })
                    }
                    className="rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                  >
                    <option value="Single">Single</option>
                    <option value="EP">EP</option>
                    <option value="Album">Album</option>
                  </select>
                  <input
                    type="date"
                    required
                    value={releaseForm.release_date}
                    onChange={(e) =>
                      setReleaseForm({
                        ...releaseForm,
                        release_date: e.target.value,
                      })
                    }
                    className="rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                  />
                </div>
                <select
                  required
                  value={releaseForm.primary_artist_id}
                  onChange={(e) =>
                    setReleaseForm({
                      ...releaseForm,
                      primary_artist_id: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                >
                  <option value="">Select Primary Artist...</option>
                  {artists.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.stage_name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#187A32] py-2 font-semibold text-[#FFFFFF]"
                >
                  Create Release
                </button>
              </form>
            )}

            {modal === "track" && (
              <form onSubmit={submitTrack} className="space-y-3">
                <input
                  required
                  placeholder="Track Title"
                  value={trackForm.title}
                  onChange={(e) =>
                    setTrackForm({ ...trackForm, title: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                />
                <input
                  required
                  placeholder="ISRC (12 chars e.g. IDTP12600008)"
                  value={trackForm.isrc}
                  onChange={(e) =>
                    setTrackForm({ ...trackForm, isrc: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                />
                <select
                  required
                  value={trackForm.release_id}
                  onChange={(e) =>
                    setTrackForm({ ...trackForm, release_id: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                >
                  <option value="">Select Release...</option>
                  {releases.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.primary_artist_name})
                    </option>
                  ))}
                </select>
                <select
                  required
                  value={trackForm.primary_artist_id}
                  onChange={(e) =>
                    setTrackForm({
                      ...trackForm,
                      primary_artist_id: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                >
                  <option value="">Select Primary Artist...</option>
                  {artists.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.stage_name}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="Collaborating Artists (optional)"
                  value={trackForm.collaborating_artists}
                  onChange={(e) =>
                    setTrackForm({
                      ...trackForm,
                      collaborating_artists: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-[#E2E6E3] bg-[#F7F8F7] px-3 py-2 text-[#111613]"
                />
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#187A32] py-2 font-semibold text-[#FFFFFF]"
                >
                  Create Track
                </button>
              </form>
            )}

            {typeof modal === "object" && (
              <form onSubmit={submitSplit} className="space-y-3">
                <p className="text-[#525C56]">
                  Priority order: Track split overrides Release split, which
                  overrides Artist default split. Historical imports are preserved.
                </p>
                <div className="grid grid-cols-2 gap-3">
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
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#187A32] py-2 font-semibold text-[#FFFFFF]"
                >
                  Save {modal.scope} Split Override
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </PortalPage>
  );
}
