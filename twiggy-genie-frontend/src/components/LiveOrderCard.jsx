import { useEffect, useState } from "react";

const STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];

export default function LiveOrderCard({ orderId, token, apiUrl }) {
  const [order, setOrder] = useState(null);

  useEffect(() => {
    if (!orderId) return;
    let stopped = false;

    const fetchStatus = async () => {
      try {
        const res = await fetch(`${apiUrl}/api/orders/${orderId}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!stopped) setOrder(data);
        if (["DELIVERED", "CANCELLED"].includes(data.status)) {
          stopped = true;
        }
      } catch {
        // Ignore transient network errors during polling
      }
    };

    fetchStatus();
    const timer = setInterval(() => {
      if (!stopped) fetchStatus();
      else clearInterval(timer);
    }, 4000);

    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [orderId, token, apiUrl]);

  const status = order?.status || "PLACED";
  const activeIdx = STEPS.indexOf(status);

  return (
    <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs">
      <div className="flex items-center justify-between font-medium text-emerald-900">
        <span>Live Order: {orderId}</span>
        <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] text-white">
          {status}
        </span>
      </div>

      <div className="mt-2 flex items-center gap-1">
        {STEPS.map((step, i) => (
          <div
            key={step}
            title={step}
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              i <= activeIdx ? "bg-emerald-600" : "bg-emerald-200"
            }`}
          />
        ))}
      </div>

      {order?.eta_minutes && status !== "DELIVERED" && (
        <p className="mt-1.5 text-[11px] text-emerald-800">
          ETA: ~{order.eta_minutes} min
        </p>
      )}
    </div>
  );
}