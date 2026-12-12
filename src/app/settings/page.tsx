"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { api } from "@/lib/api-client";
import { useCurrentUserId, useCurrentHouseholdId } from "@/lib/identity";
import { RecurringEditor } from "@/components/RecurringEditor";
import { NotificationsCard } from "@/components/NotificationsCard";
import type { Category, Household, User } from "@/types";

export default function SettingsPage() {
  const router = useRouter();
  const [currentId, setCurrentId] = useCurrentUserId();
  const [householdId, setHouseholdId] = useCurrentHouseholdId();
  const [households, setHouseholds] = useState<Household[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [newHousemate, setNewHousemate] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [mergingId, setMergingId] = useState<string | null>(null);
  const [mateError, setMateError] = useState<string | null>(null);
  const [mateBusy, setMateBusy] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [newIcon, setNewIcon] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [householdName, setHouseholdName] = useState("");
  const [nameSaving, setNameSaving] = useState(false);
  const [nameStatus, setNameStatus] = useState<string | null>(null);

  const [splitWeights, setSplitWeights] = useState<Record<string, string>>({});
  const [splitSaving, setSplitSaving] = useState(false);
  const [splitStatus, setSplitStatus] = useState<string | null>(null);

  const refresh = () => {
    Promise.all([
      api.get<User[]>("/api/users"),
      api.get<Category[]>("/api/categories"),
      api.get<Household[]>("/api/households"),
      api
        .get<{ weights: Record<string, number> }>("/api/split-default")
        .then((r) => r.weights)
        .catch(() => ({}) as Record<string, number>),
    ]).then(([u, c, h, w]) => {
      setUsers(u);
      setCategories(c);
      setHouseholds(h);
      setSplitWeights(
        Object.fromEntries(u.map((user) => [user.id, String(w[user.id] ?? 1)])),
      );
    });
  };

  useEffect(refresh, []);

  const currentHouseholdName =
    households.find((h) => h.id === householdId)?.name ?? "";
  useEffect(() => {
    setHouseholdName(currentHouseholdName);
  }, [currentHouseholdName]);

  const saveHouseholdName = async () => {
    if (!householdId) return;
    setNameStatus(null);
    setNameSaving(true);
    try {
      await api.patch(`/api/households/${householdId}`, { name: householdName });
      setNameStatus("Saved.");
      refresh();
    } catch (e) {
      setNameStatus(e instanceof Error ? e.message : "Couldn't save the name.");
    } finally {
      setNameSaving(false);
    }
  };

  const startEdit = (u: User) => {
    setEditingId(u.id);
    setEditName(u.name);
  };

  const saveEdit = async () => {
    if (!editingId) return;
    setError(null);
    try {
      await api.patch<User>(`/api/users/${editingId}`, { name: editName });
      setEditingId(null);
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save.");
    }
  };

  const addHousemate = async () => {
    const name = newHousemate.trim();
    if (!name) return;
    setMateError(null);
    try {
      await api.post<User>("/api/users", { name });
      setNewHousemate("");
      refresh();
    } catch (e) {
      setMateError(e instanceof Error ? e.message : "Failed to add housemate.");
    }
  };

  const removeHousemate = async (u: User) => {
    setMateError(null);
    setMateBusy(true);
    try {
      await api.delete(`/api/users/${u.id}`);
      if (currentId === u.id) setCurrentId(null);
      refresh();
    } catch (e) {
      setMateError(e instanceof Error ? e.message : "Failed to remove housemate.");
    } finally {
      setConfirmRemoveId(null);
      setMateBusy(false);
    }
  };

  const mergeHousemate = async (from: User, into: User) => {
    setMateError(null);
    setMateBusy(true);
    try {
      await api.post(`/api/users/${from.id}/merge`, { intoId: into.id });
      if (currentId === from.id) setCurrentId(into.id);
      refresh();
    } catch (e) {
      setMateError(e instanceof Error ? e.message : "Failed to merge housemates.");
    } finally {
      setMergingId(null);
      setMateBusy(false);
    }
  };

  const saveSplitDefault = async () => {
    setSplitStatus(null);
    const weights: Record<string, number> = {};
    for (const u of users) {
      const n = parseInt(splitWeights[u.id] ?? "", 10);
      weights[u.id] = Number.isFinite(n) && n >= 0 ? n : 0;
    }
    if (!Object.values(weights).some((w) => w > 0)) {
      setSplitStatus("At least one share must be positive.");
      return;
    }
    setSplitSaving(true);
    try {
      await api.put("/api/split-default", { weights });
      setSplitStatus("Saved.");
    } catch (e) {
      setSplitStatus(e instanceof Error ? e.message : "Failed to save.");
    } finally {
      setSplitSaving(false);
    }
  };

  const addCategory = async () => {
    setError(null);
    if (!newCategory.trim()) return;
    try {
      await api.post<Category>("/api/categories", {
        name: newCategory.trim(),
        icon: newIcon.trim() || undefined,
      });
      setNewCategory("");
      setNewIcon("");
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to add.");
    }
  };

  return (
    <main className="flex-1 space-y-6 p-4">
      <header className="pt-2">
        <h1 className="text-2xl font-semibold">Settings</h1>
      </header>

      <section className="card p-5">
        <h2 className="mb-1 text-lg font-semibold">Household name</h2>
        <p className="mb-3 text-sm text-neutral-600">
          Shown as the title at the top of Home — your address works well.
        </p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            saveHouseholdName();
          }}
        >
          <input
            className="input flex-1"
            type="text"
            maxLength={40}
            aria-label="Household name"
            value={householdName}
            onChange={(e) => {
              setHouseholdName(e.target.value);
              setNameStatus(null);
            }}
          />
          <button
            className="btn-primary"
            disabled={
              nameSaving ||
              !householdName.trim() ||
              householdName.trim() === currentHouseholdName
            }
          >
            {nameSaving ? "Saving…" : "Save"}
          </button>
        </form>
        {nameStatus && (
          <p
            className={
              "mt-2 text-sm " +
              (nameStatus === "Saved." ? "text-green-700" : "text-red-600")
            }
          >
            {nameStatus}
          </p>
        )}
      </section>

      <section className="card p-5">
        <h2 className="mb-3 text-lg font-semibold">Housemates</h2>
        <ul className="divide-y divide-neutral-100">
          {users.map((u) => (
            <li key={u.id} className="flex items-center justify-between py-3">
              {editingId === u.id ? (
                <>
                  <input
                    className="input mr-2"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                  <button className="btn-primary px-3 py-1" onClick={saveEdit}>
                    Save
                  </button>
                  <button
                    className="btn-ghost px-2 py-1"
                    onClick={() => setEditingId(null)}
                  >
                    Cancel
                  </button>
                </>
              ) : confirmRemoveId === u.id ? (
                <>
                  <p className="text-sm">
                    Remove <strong>{u.name}</strong>?
                  </p>
                  <div className="flex items-center gap-1">
                    <button
                      className="btn-primary px-3 py-1"
                      disabled={mateBusy}
                      onClick={() => removeHousemate(u)}
                    >
                      {mateBusy ? "Removing…" : "Yes, remove"}
                    </button>
                    <button
                      className="btn-ghost px-2 py-1"
                      onClick={() => setConfirmRemoveId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </>
              ) : mergingId === u.id ? (
                <div className="w-full">
                  <p className="mb-2 text-sm">
                    Fold <strong>{u.name}</strong> and their expense history
                    into:
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {users
                      .filter((o) => o.id !== u.id)
                      .map((o) => (
                        <button
                          key={o.id}
                          className="chip"
                          disabled={mateBusy}
                          onClick={() => mergeHousemate(u, o)}
                        >
                          {mateBusy ? "…" : o.name}
                        </button>
                      ))}
                    <button
                      className="btn-ghost px-2 py-1"
                      onClick={() => setMergingId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <p className="font-medium">{u.name}</p>
                    {currentId === u.id && (
                      <p className="text-xs text-neutral-500">That&apos;s you</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button className="btn-ghost" onClick={() => startEdit(u)}>
                      Rename
                    </button>
                    <button
                      className="btn-ghost"
                      onClick={() => {
                        setMateError(null);
                        setConfirmRemoveId(null);
                        setMergingId(u.id);
                      }}
                    >
                      Merge
                    </button>
                    <button
                      className="btn-ghost text-red-600"
                      onClick={() => {
                        setMateError(null);
                        setMergingId(null);
                        setConfirmRemoveId(u.id);
                      }}
                    >
                      Remove
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
        {mateError && <p className="mt-2 text-sm text-red-600">{mateError}</p>}
        <div className="mt-3 flex gap-2">
          <input
            className="input flex-1"
            placeholder="New housemate name"
            value={newHousemate}
            onChange={(e) => setNewHousemate(e.target.value)}
            autoCapitalize="words"
            autoComplete="off"
          />
          <button className="btn-primary" onClick={addHousemate}>
            Add
          </button>
        </div>
        <p className="mt-2 text-xs text-neutral-500">
          A couple sharing money can be one housemate (e.g. &ldquo;Shy &amp;
          Jas&rdquo;): use <strong>Merge</strong> to fold one person and their
          expense history into another. Remove only works for housemates with
          no logged activity. After any change, re-check the bill splits and
          default expense split below.
        </p>
      </section>

      <section className="card p-5">
        <h2 className="mb-3 text-lg font-semibold">Your identity</h2>
        <p className="mb-3 text-sm text-neutral-600">
          You are currently signed in as{" "}
          <strong>{users.find((u) => u.id === currentId)?.name ?? "unknown"}</strong>
          {" "}in the{" "}
          <strong>
            {households.find((h) => h.id === householdId)?.name ?? "current"}
          </strong>{" "}
          household.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={() => setCurrentId(null)}>
            Switch user
          </button>
          <button
            className="btn-secondary"
            onClick={() => {
              setHouseholdId(null);
              router.push("/households");
            }}
          >
            Switch household
          </button>
        </div>
      </section>

      <NotificationsCard
        currentUserId={currentId}
        currentUserName={users.find((u) => u.id === currentId)?.name ?? null}
      />

      <section className="card p-5">
        <h2 className="mb-1 text-lg font-semibold">Default expense split</h2>
        <p className="mb-4 text-sm text-neutral-600">
          New expenses start with this split (as &ldquo;Shares&rdquo;). Give a
          couple 2 and a single person 1; you can still change the split on
          any expense.
        </p>
        <ul className="mb-3 space-y-2">
          {users.map((u) => {
            const w = parseInt(splitWeights[u.id] ?? "", 10);
            const weight = Number.isFinite(w) && w >= 0 ? w : 0;
            const total = users.reduce((s, x) => {
              const n = parseInt(splitWeights[x.id] ?? "", 10);
              return s + (Number.isFinite(n) && n >= 0 ? n : 0);
            }, 0);
            return (
              <li key={u.id} className="flex items-center gap-3">
                <span className="flex-1 truncate text-sm font-medium">{u.name}</span>
                <input
                  className="input w-20 py-1"
                  type="number"
                  step="1"
                  min="0"
                  inputMode="numeric"
                  value={splitWeights[u.id] ?? ""}
                  onChange={(e) =>
                    setSplitWeights((s) => ({ ...s, [u.id]: e.target.value }))
                  }
                />
                <span className="w-16 text-right text-sm text-neutral-500">
                  {total > 0 && weight > 0
                    ? `${((weight / total) * 100).toFixed(1)}%`
                    : "—"}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="btn-primary"
            onClick={saveSplitDefault}
            disabled={splitSaving}
          >
            {splitSaving ? "Saving…" : "Save default split"}
          </button>
          {splitStatus && (
            <span
              className={clsx(
                "text-sm",
                splitStatus === "Saved." ? "text-green-600" : "text-red-600",
              )}
            >
              {splitStatus}
            </span>
          )}
        </div>
      </section>

      <RecurringEditor users={users} categories={categories} />

      <section className="card p-5">
        <h2 className="mb-3 text-lg font-semibold">Categories</h2>
        <ul className="mb-3 flex flex-wrap gap-2">
          {categories.map((c) => (
            <li key={c.id} className="chip">
              {c.icon ? `${c.icon} ` : ""}
              {c.name}
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <input
            className="input flex-1"
            placeholder="New category name"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
          />
          <input
            className="input w-20"
            placeholder="🙂"
            maxLength={4}
            value={newIcon}
            onChange={(e) => setNewIcon(e.target.value)}
          />
          <button className="btn-primary" onClick={addCategory}>
            Add
          </button>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-1 text-lg font-semibold">Export</h2>
        <p className="mb-3 text-sm text-neutral-600">
          Download every expense as a CSV — one row per expense with each
          housemate&apos;s share in its own column.
        </p>
        <a
          className="btn-secondary inline-block"
          href={
            householdId
              ? `/api/expenses/export?hh=${encodeURIComponent(householdId)}`
              : "/api/expenses/export"
          }
          download
        >
          Download CSV
        </a>
      </section>

      {error && <p className="text-sm text-red-600">{error}</p>}
    </main>
  );
}
