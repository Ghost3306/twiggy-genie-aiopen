import { useEffect, useState } from "react";
import {
  clearHotelToken,
  fetchHotelMe,
  fetchHotelOrders,
  fetchHotelRestaurants,
  getHotelToken,
  hotelLoginApi,
  setHotelToken,
  updateHotelOrderStatus,
} from "../api";

const NEXT_ACTION = {
  PLACED: { label: "Accept Order", next: "ACCEPTED", color: "bg-sky-600 hover:bg-sky-700" },
  ACCEPTED: { label: "Start Preparing", next: "PREPARING", color: "bg-amber-500 hover:bg-amber-600" },
  PREPARING: { label: "Out for Delivery", next: "OUT_FOR_DELIVERY", color: "bg-indigo-600 hover:bg-indigo-700" },
  OUT_FOR_DELIVERY: { label: "Mark Delivered", next: "DELIVERED", color: "bg-emerald-600 hover:bg-emerald-700" },
};

export default function HotelDashboard({ onBack }) {
  const [hotel, setHotel] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Login form state
  const [restaurants, setRestaurants] = useState([]);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  // Orders state
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    fetchHotelRestaurants().then(setRestaurants).catch(() => {});

    const token = getHotelToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    fetchHotelMe()
      .then((h) => setHotel(h))
      .catch(() => {
        clearHotelToken();
        setHotel(null);
      })
      .finally(() => setCheckingAuth(false));
  }, []);

  async function loadOrders() {
    setLoading(true);
    try {
      const data = await fetchHotelOrders();
      setOrders(data);
    } catch (err) {
      setToast(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!hotel) return;
    loadOrders();
    const timer = setInterval(loadOrders, 6000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hotel]);

  async function handleLogin(e) {
    e.preventDefault();
    setLoginError("");
    setLoggingIn(true);
    try {
      const res = await hotelLoginApi(username, password);
      setHotelToken(res.token);
      setHotel(res.hotel);
      setUsername("");
      setPassword("");
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    clearHotelToken();
    setHotel(null);
    setOrders([]);
  }

  async function handleStatusChange(orderId, newStatus) {
    try {
      await updateHotelOrderStatus(orderId, newStatus);
      setToast(`Order ${orderId} updated to ${newStatus}`);
      setTimeout(() => setToast(""), 3000);
      await loadOrders();
    } catch (err) {
      setToast(err.message);
    }
  }

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-sm text-slate-600">
        Verifying hotel session...
      </div>
    );
  }

  // Hotel Login Screen
  if (!hotel) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-100 to-sky-50 p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-8 shadow-xl"
        >
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              Hotel Partner Login
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Use your hotel name as username and password <code className="rounded bg-slate-100 px-1 py-0.5 font-semibold">root</code>
            </p>
          </div>

          {loginError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {loginError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Hotel Name (Username)
            </label>
            <input
              type="text"
              list="hotel-names"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. Chaat Hub 1"
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
            />
            <datalist id="hotel-names">
              {restaurants.map((r) => (
                <option key={r.id} value={r.name} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="root"
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
            />
          </div>

          <button
            type="submit"
            disabled={loggingIn}
            className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
          >
            {loggingIn ? "Signing in..." : "Sign In to Kitchen Dashboard"}
          </button>

          <button
            type="button"
            onClick={onBack}
            className="block w-full text-center text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline"
          >
            ← Back to Customer App
          </button>
        </form>
      </div>
    );
  }

  // Logged-In Kitchen Dashboard
  return (
    <div className="min-h-screen bg-slate-100 p-4 sm:p-6">
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-5 py-2 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      <div className="mx-auto max-w-5xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 shadow-sm">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              {hotel.name}
            </h1>
            <p className="text-xs text-slate-500">
              {hotel.id} • {hotel.city} • {hotel.cuisine}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={loadOrders}
              className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Refresh
            </button>
            <button
              onClick={handleLogout}
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-100"
            >
              Logout
            </button>
          </div>
        </header>

        {loading && orders.length === 0 ? (
          <div className="rounded-2xl bg-white p-10 text-center text-sm text-slate-500">
            Loading incoming orders...
          </div>
        ) : orders.length === 0 ? (
          <div className="rounded-2xl bg-white p-10 text-center text-sm text-slate-500">
            No orders yet for <strong>{hotel.name}</strong>. Place an order on the customer app (`/`)!
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {orders.map((ord) => {
              const action = NEXT_ACTION[ord.status];
              return (
                <div
                  key={ord.order_id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          Order {ord.order_id}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          ETA {ord.eta_minutes}m
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                          ord.status === "DELIVERED"
                            ? "bg-emerald-100 text-emerald-700"
                            : ord.status === "CANCELLED"
                            ? "bg-red-100 text-red-700"
                            : "bg-sky-100 text-sky-700"
                        }`}
                      >
                        {ord.status}
                      </span>
                    </div>

                    <ul className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-700">
                      {(ord.items || []).map((item) => (
                        <li key={item.dish_id} className="flex justify-between">
                          <span>
                            {item.name} × {item.quantity}
                          </span>
                          <span className="font-semibold">
                            ₹{item.unit_price * item.quantity}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <span className="text-xs font-bold text-slate-900">
                      Total: ₹{ord.total}
                    </span>
                    <div className="flex gap-2">
                      {action && (
                        <button
                          onClick={() => handleStatusChange(ord.order_id, action.next)}
                          className={`rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition active:scale-95 ${action.color}`}
                        >
                          {action.label}
                        </button>
                      )}
                      {["PLACED", "ACCEPTED"].includes(ord.status) && (
                        <button
                          onClick={() => handleStatusChange(ord.order_id, "CANCELLED")}
                          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100"
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}