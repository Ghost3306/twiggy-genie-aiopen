import { useEffect, useState } from "react";
import {
  fetchHotelOrders,
  fetchHotelRestaurants,
  updateHotelOrderStatus,
} from "../api";

const NEXT_ACTION = {
  PLACED: { label: "Accept Order", next: "ACCEPTED", color: "bg-sky-600 hover:bg-sky-700" },
  ACCEPTED: { label: "Start Preparing", next: "PREPARING", color: "bg-amber-500 hover:bg-amber-600" },
  PREPARING: { label: "Out for Delivery", next: "OUT_FOR_DELIVERY", color: "bg-indigo-600 hover:bg-indigo-700" },
  OUT_FOR_DELIVERY: { label: "Mark Delivered", next: "DELIVERED", color: "bg-emerald-600 hover:bg-emerald-700" },
};

export default function HotelDashboard() {
  const [restaurants, setRestaurants] = useState([]);
  const [selectedRestId, setSelectedRestId] = useState("");
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");

  async function loadOrders(restId = selectedRestId) {
    setLoading(true);
    try {
      const data = await fetchHotelOrders(restId);
      setOrders(data);
    } catch (err) {
      setToast(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchHotelRestaurants()
      .then(setRestaurants)
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadOrders(selectedRestId);
    const timer = setInterval(() => loadOrders(selectedRestId), 6000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRestId]);

  async function handleStatusChange(orderId, newStatus) {
    try {
      await updateHotelOrderStatus(orderId, newStatus);
      setToast(`Order ${orderId} updated to ${newStatus}`);
      setTimeout(() => setToast(""), 3000);
      await loadOrders(selectedRestId);
    } catch (err) {
      setToast(err.message);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 p-4 sm:p-6">
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-5 py-2 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      <div className="mx-auto max-w-5xl space-y-5">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 shadow-sm">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              Twiggy Genie — Hotel Partner Portal
            </h1>
            <p className="text-xs text-slate-500">
              Accept, prepare, and dispatch incoming orders
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={selectedRestId}
              onChange={(e) => setSelectedRestId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
            >
              <option value="">All Hotels</option>
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id} — {r.name} ({r.city})
                </option>
              ))}
            </select>
            <button
              onClick={() => loadOrders(selectedRestId)}
              className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Refresh
            </button>
            <a
              href="/"
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Customer App →
            </a>
          </div>
        </header>

        {/* Orders Grid */}
        {loading && orders.length === 0 ? (
          <div className="rounded-2xl bg-white p-10 text-center text-sm text-slate-500">
            Loading incoming orders...
          </div>
        ) : orders.length === 0 ? (
          <div className="rounded-2xl bg-white p-10 text-center text-sm text-slate-500">
            No orders found. Place an order on the customer app (`/`) and it will appear here!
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
                          {ord.restaurant_name}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {ord.order_id}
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