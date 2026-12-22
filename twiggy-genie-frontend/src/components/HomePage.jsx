import { useState } from "react";
import { updateProfile } from "../api";

export default function HomePage({ user, onUserUpdated, onLogout }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    name: user.name || "",
    address: user.address || "",
    city: user.city || "",
    diet: user.diet || "veg",
    allergens: (user.allergens || []).join(", "),
    default_budget: user.default_budget || 500,
  });

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setStatusMsg("");

    try {
      const updated = await updateProfile({
        name: form.name,
        address: form.address,
        city: form.city,
        diet: form.diet,
        allergens: form.allergens
          .split(",")
          .map((a) => a.trim().toLowerCase())
          .filter(Boolean),
        default_budget: Number(form.default_budget),
      });
      onUserUpdated(updated);
      setEditing(false);
      setStatusMsg("Profile updated and saved to backend.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Twiggy Genie</h1>
          <p className="text-xs text-slate-500">Authenticated Home</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-slate-700">
            Hi, <strong>{user.name}</strong>
          </span>
          <button
            onClick={onLogout}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Logout
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-3xl space-y-4 p-6">
        {statusMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">
            {statusMsg}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* User Profile Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Your Profile (Verified from Backend)
            </h2>
            {!editing && (
              <button
                onClick={() => {
                  setEditing(true);
                  setStatusMsg("");
                }}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                Edit Profile
              </button>
            )}
          </div>

          {!editing ? (
            <div className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">User ID</p>
                <p className="font-mono text-xs text-slate-900">{user.id}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Email</p>
                <p className="font-medium text-slate-900">{user.email}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">City & Address</p>
                <p className="font-medium text-slate-900">
                  {user.city} {user.address ? `— ${user.address}` : ""}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Diet</p>
                <p className="font-semibold uppercase text-emerald-700">
                  {user.diet}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Allergens</p>
                <p className="font-medium text-red-700">
                  {user.allergens?.length > 0
                    ? user.allergens.join(", ")
                    : "None"}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Default Budget</p>
                <p className="font-medium text-slate-900">
                  ₹{user.default_budget}
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSave} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Name
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    City
                  </label>
                  <input
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Address
                  </label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) =>
                      setForm({ ...form, address: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Diet
                  </label>
                  <select
                    value={form.diet}
                    onChange={(e) => setForm({ ...form, diet: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="veg">Veg</option>
                    <option value="jain">Jain</option>
                    <option value="eggetarian">Eggetarian</option>
                    <option value="nonveg">Non-Veg</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Default Budget (₹)
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={50000}
                    value={form.default_budget}
                    onChange={(e) =>
                      setForm({ ...form, default_budget: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Allergens (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={form.allergens}
                    onChange={(e) =>
                      setForm({ ...form, allergens: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Placeholder for upcoming modules */}
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          Auth & Profile verified. Next up: Restaurants, Menu Browser, Live
          Cart & Genie Chat.
        </section>
      </main>
    </div>
  );
}