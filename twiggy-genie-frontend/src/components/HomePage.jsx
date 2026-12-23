import { useEffect, useState } from "react";
import {
  addToCartApi,
  cancelOrderApi,
  clearCartApi,
  fetchCart,
  fetchMenu,
  fetchOrders,
  fetchRestaurants,
  placeOrderApi,
  previewOrderApi,
  trackOrderApi,
  updateCartItemApi,
  updateProfile,
} from "../api";
import FoodVector from "./FoodVector";
import { streamGenieChat } from "../lib/chatStream";
import { ToolTrace } from "./ToolTrace";
const CATEGORIES = [
  "South Indian",
  "North Indian",
  "Chinese",
  "Fast Food",
  "Pizza",
  "Biryani",
];

const CATEGORY_TO_VECTOR = {
  "South Indian": "Sandwich",
  "North Indian": "Chicken",
  Chinese: "Fries",
  "Fast Food": "Burger",
  Pizza: "Pizza",
  Biryani: "Chicken",
};

const CATEGORY_GRADIENTS = {
  "South Indian": "from-lime-50 to-emerald-100",
  "North Indian": "from-rose-50 to-orange-100",
  Chinese: "from-yellow-50 to-amber-100",
  "Fast Food": "from-orange-50 to-yellow-100",
  Pizza: "from-amber-50 to-orange-100",
  Biryani: "from-red-50 to-amber-100",
};

export default function HomePage({ user, onUserUpdated, onLogout }) {
  // UI States
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [vegOnly, setVegOnly] = useState(user.diet === "veg" || user.diet === "jain");
  const [openOnly, setOpenOnly] = useState(false);

  const [selectedRestaurant, setSelectedRestaurant] = useState(null);
  const [showCart, setShowCart] = useState(false);
  const [showOrders, setShowOrders] = useState(false);
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [toast, setToast] = useState(null); // { type: 'ok' | 'error', text: string }

  // Backend Data States
  const [restaurants, setRestaurants] = useState([]);
  const [loadingRestaurants, setLoadingRestaurants] = useState(true);

  const [menuData, setMenuData] = useState(null);
  const [loadingMenu, setLoadingMenu] = useState(false);

  const [cart, setCart] = useState({
    items: [],
    item_count: 0,
    subtotal: 0,
    delivery_fee: 0,
    total: 0,
  });
  const [preview, setPreview] = useState(null);
  const [highValueAck, setHighValueAck] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);

  const [activeOrder, setActiveOrder] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Address / Geolocation
  const [address, setAddress] = useState(user.address || user.city || "Pune");
  const [selectedCity, setSelectedCity] = useState(user.city || "Pune");
  const [geoStatus, setGeoStatus] = useState("");

  // Genie Chat (placeholder until /api/chat SSE is wired)
  const [chatInput, setChatInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: `Hi ${user.name}! Tell me what you're craving — I'll keep it ${user.diet}-friendly.`,
    },
  ]);

  function showToast(text, type = "ok") {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  }

  // Load restaurants, cart & orders on mount / filter change
  async function loadRestaurants(overrides = {}) {
    setLoadingRestaurants(true);
    try {
      const data = await fetchRestaurants({
        city: overrides.city !== undefined ? overrides.city : user.city,
        cuisine: overrides.cuisine !== undefined ? overrides.cuisine : selectedCategory,
        query: overrides.query !== undefined ? overrides.query : searchQuery,
        veg_only: overrides.vegOnly !== undefined ? overrides.vegOnly : vegOnly,
        open_only: overrides.openOnly !== undefined ? overrides.openOnly : openOnly,
        limit: 30,
      });
      setRestaurants(data);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setLoadingRestaurants(false);
    }
  }

  async function loadCart() {
    try {
      const data = await fetchCart();
      setCart(data);
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  async function loadOrders() {
    setLoadingOrders(true);
    try {
      const data = await fetchOrders();
      setOrders(data);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setLoadingOrders(false);
    }
  }

  useEffect(() => {
    loadRestaurants();
    loadCart();
    loadOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.city, selectedCategory, vegOnly, openOnly]);

  // Poll active order status every 5s to reflect the backend simulator
  useEffect(() => {
    if (!activeOrder || ["DELIVERED", "CANCELLED"].includes(activeOrder.status)) {
      return;
    }
    const timer = setInterval(async () => {
      try {
        const updated = await trackOrderApi(activeOrder.order_id);
        setActiveOrder(updated);
      } catch {
        // stop polling quietly on transient error
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [activeOrder]);

  // Auto-search as the user types (300ms debounce)
  useEffect(() => {
    const timer = setTimeout(() => {
      loadRestaurants({ query: searchQuery });
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  async function openRestaurantMenu(restaurant) {
    setSelectedRestaurant(restaurant);
    setMenuData(null);
    setLoadingMenu(true);
    try {
      const data = await fetchMenu(restaurant.id, { veg_only: vegOnly });
      setMenuData(data);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setLoadingMenu(false);
    }
  }

  async function handleAddToCart(dish) {
    try {
      const updatedCart = await addToCartApi(dish.id, 1);
      setCart(updatedCart);
      setPreview(null);
      showToast(`Added ${dish.name} to cart`);
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  async function handleUpdateQty(dishId, newQty) {
    try {
      const updatedCart = await updateCartItemApi(dishId, newQty);
      setCart(updatedCart);
      setPreview(null);
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  async function handleClearCart() {
    try {
      const updatedCart = await clearCartApi();
      setCart(updatedCart);
      setPreview(null);
      showToast("Cart cleared");
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  async function handlePreviewOrder() {
    setCheckingOut(true);
    try {
      const data = await previewOrderApi();
      setPreview(data);
      setHighValueAck(false);
      showToast("Order preview ready. Review and confirm.");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setCheckingOut(false);
    }
  }

  async function handlePlaceOrder() {
    if (!preview) {
      showToast("Please click Preview Order first.", "error");
      return;
    }
    setCheckingOut(true);
    try {
      const order = await placeOrderApi(preview.confirmation_id, highValueAck);
      setActiveOrder(order);
      setPreview(null);
      setHighValueAck(false);
      setShowCart(false);
      await loadCart();
      await loadOrders();
      showToast(`Order ${order.order_id} placed!`);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setCheckingOut(false);
    }
  }

  async function handleCancelOrder(orderId) {
    try {
      await cancelOrderApi(orderId);
      const updated = await trackOrderApi(orderId);
      setActiveOrder(updated);
      await loadOrders();
      showToast("Order cancelled");
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  async function handleSendChat(e) {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || isTyping) return;

    const activeToken =
      localStorage.getItem("twiggy_token") ||
      localStorage.getItem("token") ||
      localStorage.getItem("auth_token") ||
      "";

    if (!activeToken) {
      showToast("Session token not found. Please log in again.", "error");
      return;
    }

    const userMsg = { role: "user", text };
    const nextHistory = [...messages, userMsg];

    // Add user message + empty assistant placeholder for streaming
    setMessages([
      ...nextHistory,
      { role: "assistant", text: "", toolCalls: [] },
    ]);
    setChatInput("");
    setIsTyping(true);

    // Backend /api/chat expects { role, content }
    const apiMessages = nextHistory.map((m) => ({
      role: m.role,
      content: m.text,
    }));

    try {
      await streamGenieChat({
        token: activeToken,
        messages: apiMessages,
        onToolStart: ({ name, args }) => {
          setMessages((prev) => {
            const updated = [...prev];
            const last = { ...updated[updated.length - 1] };
            last.toolCalls = [
              ...(last.toolCalls || []),
              { name, args, status: "running" },
            ];
            updated[updated.length - 1] = last;
            return updated;
          });
        },
        onToolEnd: ({ name, args, result }) => {
          setMessages((prev) => {
            const updated = [...prev];
            const last = { ...updated[updated.length - 1] };
            const calls = [...(last.toolCalls || [])];
            for (let i = calls.length - 1; i >= 0; i--) {
              if (calls[i].name === name && calls[i].status === "running") {
                calls[i] = { ...calls[i], args, result, status: "done" };
                break;
              }
            }
            last.toolCalls = calls;
            updated[updated.length - 1] = last;
            return updated;
          });

          // Sync MCP tool results directly into the main UI cards
          try {
            const parsed = typeof result === "string" ? JSON.parse(result) : result;

            if (name === "search_restaurants" && parsed?.ok && Array.isArray(parsed.restaurants)) {
              setSelectedRestaurant(null);
              setMenuData(null);
              setRestaurants(parsed.restaurants);
              showToast(`Genie found ${parsed.restaurants.length} matching restaurants`);
            }

            if (name === "get_menu" && parsed?.ok) {
              const restaurantMatch =
                parsed.restaurant || {
                  id: parsed.restaurant_id || args?.restaurant_id,
                  name: parsed.restaurant_name || "Menu",
                  cuisine: parsed.cuisine || "",
                };
              setSelectedRestaurant(restaurantMatch);
              setMenuData(parsed);
            }
          } catch {
            // ignore non-JSON tool outputs
          }

          // Auto-refresh cart & orders UI when mutation tools run
          if (["add_to_cart", "place_order", "cancel_order","remove_from_cart"].includes(name)) {
            loadCart();
            loadOrders();
          }
        },
        onDelta: (chunk) => {
          setMessages((prev) => {
            const updated = [...prev];
            const last = { ...updated[updated.length - 1] };
            last.text = (last.text || "") + chunk;
            updated[updated.length - 1] = last;
            return updated;
          });
        },
        onDone: (finalText) => {
          setMessages((prev) => {
            const updated = [...prev];
            const last = { ...updated[updated.length - 1] };
            if (!last.text && finalText) last.text = finalText;
            updated[updated.length - 1] = last;
            return updated;
          });
          setIsTyping(false);
        },
        onError: (errMsg) => {
          setMessages((prev) => {
            const updated = [...prev];
            const last = { ...updated[updated.length - 1] };
            last.text = `Error: ${errMsg}`;
            updated[updated.length - 1] = last;
            return updated;
          });
          setIsTyping(false);
        },
      });
    } catch (err) {
      setMessages((prev) => {
        const updated = [...prev];
        const last = { ...updated[updated.length - 1] };
        last.text = `Connection failed: ${err.message}`;
        updated[updated.length - 1] = last;
        return updated;
      });
    } finally {
      setIsTyping(false);
    }
  }

  function handleUseGeolocation() {
    if (!navigator.geolocation) {
      setGeoStatus("Geolocation is not supported in this browser.");
      return;
    }
    setGeoStatus("Detecting location...");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const label = `Lat ${latitude.toFixed(4)}, Lng ${longitude.toFixed(4)}`;
        setAddress(label);
        try {
          const updated = await updateProfile({ lat: latitude, lng: longitude, address: label });
          onUserUpdated(updated);
          setGeoStatus("Coordinates saved! ETAs now use your live location.");
          loadRestaurants();
        } catch {
          setGeoStatus("Detected coordinates, but failed to save.");
        }
      },
      () => {
        setGeoStatus("Could not access location. Please type your address manually.");
      }
    );
  }

  const SUPPORTED_CITIES = [
  "Pune",
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
];

  async function handleSaveAddress(e) {
    e.preventDefault();
    try {
      const updated = await updateProfile({
        address: selectedCity,
        city: selectedCity,
      });
      onUserUpdated(updated);
      setAddress(updated.city);
      setShowAddressModal(false);
      setSelectedRestaurant(null);
      await loadRestaurants({ city: updated.city, query: searchQuery });
      showToast(`Location updated to ${updated.city}`);
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-orange-50/40">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`animate-message fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-full px-5 py-2.5 text-xs font-semibold text-white shadow-lg ${
            toast.type === "error" ? "bg-red-600" : "bg-slate-900"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Frosted Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-4">
            <h1 className="bg-gradient-to-r from-orange-600 to-amber-500 bg-clip-text text-2xl font-extrabold tracking-tight text-transparent sm:text-3xl">
              Twiggy Genie
            </h1>
            <button
              onClick={() => setShowAddressModal(true)}
              className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:border-orange-300 hover:shadow sm:flex"
            >
              <span className="text-orange-500">📍</span>
              <span className="max-w-[180px] truncate">{user.city || selectedCity}</span>
              <span className="text-slate-400">▾</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            {activeOrder && (
              <button
                onClick={() => trackOrderApi(activeOrder.order_id).then(setActiveOrder)}
                className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 sm:block"
              >
                Order: {activeOrder.status}
              </button>
            )}
            <button
              onClick={() => {
                setShowOrders(true);
                loadOrders();
              }}
              className="group flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 shadow-sm transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 active:scale-95"
            >
              <span>Orders</span>
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-sky-500 px-1.5 text-[10px] font-bold text-white">
                {orders.length}
              </span>
            </button>
            <button
              onClick={() => setShowCart(true)}
              className="group flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 shadow-sm transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-600 active:scale-95"
            >
              <span>Cart</span>
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-orange-500 px-1.5 text-[10px] font-bold text-white">
                {cart.item_count || 0}
              </span>
            </button>
            <button
              onClick={() => setShowProfileModal(true)}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-slate-900 to-slate-700 text-sm font-bold text-white shadow-md transition hover:scale-105"
            >
              {user.name?.charAt(0)?.toUpperCase() || "U"}
            </button>
          </div>
        </div>
      </header>

      {/* Main 2-Column Workspace */}
      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 p-4 sm:p-6 lg:grid-cols-12">
        {/* LEFT PANEL */}
        <section className="animate-fade-up rounded-3xl border border-slate-200/80 bg-white/90 p-5 shadow-sm sm:p-6 lg:col-span-8">
          {/* Categories */}
          <div className="no-scrollbar flex items-center gap-4 overflow-x-auto pb-4">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory((prev) => (prev === cat ? null : cat))}
                  className="group flex shrink-0 flex-col items-center gap-2 focus:outline-none"
                >
                  <div
                    className={`flex h-16 w-16 items-center justify-center rounded-full border-2 bg-white shadow-sm transition duration-200 group-hover:-translate-y-1 ${
                      active
                        ? "border-orange-500 ring-4 ring-orange-100 scale-105"
                        : "border-slate-100 group-hover:border-orange-200"
                    }`}
                  >
                    <FoodVector
                      category={CATEGORY_TO_VECTOR[cat] || cat}
                      className="hover-float h-12 w-12"
                    />
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      active ? "text-orange-600" : "text-slate-600"
                    }`}
                  >
                    {cat}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search & Filters */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadRestaurants({ query: searchQuery });
            }}
            className="mb-4 flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search restaurant or dish..."
              className="flex-1 min-w-[180px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs outline-none focus:border-orange-400 focus:bg-white"
            />
            <button
              type="button"
              onClick={() => setVegOnly((v) => !v)}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                vegOnly
                  ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-white text-slate-600"
              }`}
            >
              Veg Only
            </button>
            <button
              type="button"
              onClick={() => setOpenOnly((v) => !v)}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                openOnly
                  ? "border-sky-500 bg-sky-50 text-sky-700"
                  : "border-slate-200 bg-white text-slate-600"
              }`}
            >
              Open Now
            </button>
            <button
              type="submit"
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Search
            </button>
          </form>

          {/* Heading */}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Food Delivery Restaurants in {user.city || "Pune"}
              </h2>
              <p className="text-xs text-slate-500">
                {loadingRestaurants
                  ? "Loading from API..."
                  : `${restaurants.length} restaurants found`}
              </p>
            </div>
            {selectedCategory && (
              <button
                onClick={() => setSelectedCategory(null)}
                className="rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-600 hover:bg-orange-100"
              >
                Clear filter ×
              </button>
            )}
          </div>

          {/* 3-Column Restaurant Grid */}
          <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3">
            {restaurants.map((rest, idx) => (
              <button
                key={rest.id}
                onClick={() => openRestaurantMenu(rest)}
                style={{ animationDelay: `${Math.min(idx * 40, 300)}ms` }}
                className="animate-fade-up group overflow-hidden rounded-2xl border border-slate-200/80 bg-white text-left shadow-sm transition duration-300 hover:-translate-y-1.5 hover:border-orange-200 hover:shadow-xl"
              >
                <div
                  className={`relative flex h-28 items-center justify-center bg-gradient-to-br ${
                    CATEGORY_GRADIENTS[rest.cuisine] || "from-slate-50 to-slate-100"
                  }`}
                >
                  <FoodVector
                    category={CATEGORY_TO_VECTOR[rest.cuisine] || "Pizza"}
                    className="h-16 w-16 transition duration-300 group-hover:scale-110"
                  />
                  {!rest.is_open && (
                    <span className="absolute inset-0 flex items-center justify-center bg-slate-900/50 text-xs font-bold uppercase tracking-wider text-white">
                      Closed
                    </span>
                  )}
                  <span className="absolute bottom-2 left-2 rounded-lg bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white">
                    {rest.distance_km} km
                  </span>
                </div>

                <div className="p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-bold text-slate-900 group-hover:text-orange-600">
                      {rest.name}
                    </p>
                    <span className="shrink-0 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {rest.rating} ★
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="truncate">{rest.cuisine}</span>
                    {rest.min_dish_price && (
                      <span className="shrink-0 font-medium text-slate-700">
                        from ₹{rest.min_dish_price}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-[10px] font-medium">
                    <span className="text-slate-500">{rest.eta_minutes} mins</span>
                    <span className={rest.is_open ? "text-emerald-600" : "text-red-500"}>
                      {rest.is_open ? "Open" : "Closed"}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* RIGHT PANEL: Genie Chatbot */}
        <aside className="animate-fade-up flex h-[600px] flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm lg:sticky lg:top-24 lg:col-span-4 lg:h-[calc(100vh-8rem)]">
          <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-sky-500 to-blue-600 px-5 py-3.5 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-sm">
                ✦
              </div>
              <div>
                <h3 className="text-sm font-bold leading-tight">Genie Assistant</h3>
                <p className="text-[10px] text-sky-100">MCP-powered • Ready to connect</p>
              </div>
            </div>
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-300 ring-4 ring-white/20" />
          </div>

          <div className="custom-scroll flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4">
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "text-right" : "text-left"}>
                {/* Existing message text bubble */}
                <div className="rounded-lg px-3 py-2 ...">
                  {m.text}
                </div>

                {/* 👇 Add this right here, under m.text */}
                {m.role === "assistant" && m.toolCalls?.length > 0 && (
                  <ToolTrace toolCalls={m.toolCalls} />
                )}
              </div>
            ))}
            {isTyping && (
              <div className="flex justify-start">
                <div className="flex items-center gap-1.5 rounded-2xl border bg-white px-4 py-3 shadow-sm">
                  <span className="typing-dot h-2 w-2 rounded-full bg-slate-400" />
                  <span className="typing-dot h-2 w-2 rounded-full bg-slate-400" />
                  <span className="typing-dot h-2 w-2 rounded-full bg-slate-400" />
                </div>
              </div>
            )}
          </div>

          <form onSubmit={handleSendChat} className="border-t border-slate-100 bg-white p-3.5">
            <div className="relative flex items-center">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask to Genie..."
                className="w-full rounded-full border border-slate-200 bg-slate-50 py-3 pl-5 pr-12 text-sm outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              />
              <button
                type="submit"
                disabled={!chatInput.trim()}
                className="absolute right-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-sky-500 text-sm font-bold text-white disabled:opacity-40"
              >
                ↑
              </button>
            </div>
          </form>
        </aside>
      </main>

      {/* MENU MODAL */}
      {selectedRestaurant && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
          onClick={() => setSelectedRestaurant(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop flex max-h-[85vh] w-full max-w-2xl flex-col rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{selectedRestaurant.name}</h3>
                <p className="text-xs text-slate-500">
                  {selectedRestaurant.cuisine} • {selectedRestaurant.eta_minutes} mins •{" "}
                  {selectedRestaurant.open_hours}
                </p>
              </div>
              <button
                onClick={() => setSelectedRestaurant(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-sm"
              >
                ✕
              </button>
            </div>

            <div className="custom-scroll mt-4 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {loadingMenu ? (
                <p className="py-10 text-center text-sm text-slate-500">Loading menu...</p>
              ) : menuData?.dishes?.length ? (
                menuData.dishes.map((dish) => (
                  <div
                    key={dish.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-block h-2.5 w-2.5 rounded-full ${
                            dish.veg_type === "veg"
                              ? "bg-emerald-600"
                              : dish.veg_type === "egg"
                              ? "bg-amber-500"
                              : "bg-red-600"
                          }`}
                        />
                        <p className="text-sm font-semibold text-slate-900">{dish.name}</p>
                        {dish.jain_friendly && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                            JAIN
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Spice {dish.spice_level}/5 • {dish.eta_minutes} mins • ★ {dish.rating}
                        {dish.allergens?.length > 0 && (
                          <span className="ml-2 font-semibold text-red-600">
                            Allergens: {dish.allergens.join(", ")}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-slate-900">₹{dish.price}</span>
                      <button
                        onClick={() => handleAddToCart(dish)}
                        disabled={!selectedRestaurant.is_open}
                        className="rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-600 disabled:bg-slate-300"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="py-10 text-center text-sm text-slate-500">
                  No dishes match your current filters.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CART & TWO-STEP PAYOUT DRAWER */}
      {showCart && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs"
          onClick={() => setShowCart(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-slide-right flex h-full w-full max-w-sm flex-col bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-lg font-bold">Your Cart</h3>
                {cart.restaurant_name && (
                  <p className="text-xs text-slate-500">{cart.restaurant_name}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {cart.items?.length > 0 && (
                  <button
                    onClick={handleClearCart}
                    className="text-xs font-semibold text-red-500 hover:underline"
                  >
                    Clear
                  </button>
                )}
                <button
                  onClick={() => setShowCart(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="custom-scroll flex-1 overflow-y-auto py-4 text-sm">
              {!cart.items?.length ? (
                <p className="py-12 text-center text-slate-400">Your cart is empty.</p>
              ) : (
                cart.items.map((item) => (
                  <div
                    key={item.dish_id}
                    className="flex items-center justify-between border-b border-slate-100 py-3"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">{item.name}</p>
                      <p className="text-xs text-slate-500">₹{item.unit_price} each</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleUpdateQty(item.dish_id, item.quantity - 1)}
                        className="h-6 w-6 rounded-full border text-xs font-bold"
                      >
                        −
                      </button>
                      <span className="w-4 text-center text-xs font-bold">{item.quantity}</span>
                      <button
                        onClick={() => handleUpdateQty(item.dish_id, item.quantity + 1)}
                        className="h-6 w-6 rounded-full border text-xs font-bold"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2 border-t pt-4 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>₹{cart.subtotal || 0}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Delivery Fee</span>
                <span>₹{cart.delivery_fee || 0}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900">
                <span>Total</span>
                <span>₹{cart.total || 0}</span>
              </div>

              {preview && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                  <p className="font-bold">Preview Locked ✓</p>
                  <p className="font-mono text-[10px]">ID: {preview.confirmation_id}</p>
                  {preview.requires_high_value_ack && (
                    <label className="mt-2 flex items-center gap-2 font-semibold text-red-700">
                      <input
                        type="checkbox"
                        checked={highValueAck}
                        onChange={(e) => setHighValueAck(e.target.checked)}
                      />
                      Confirm high-value order (&gt; ₹{preview.max_auto_order_budget})
                    </label>
                  )}
                </div>
              )}

              <button
                onClick={handlePreviewOrder}
                disabled={checkingOut || !cart.items?.length}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
              >
                1. Preview Order
              </button>
              <button
                onClick={handlePlaceOrder}
                disabled={
                  checkingOut ||
                  !preview ||
                  (preview.requires_high_value_ack && !highValueAck)
                }
                className="w-full rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
              >
                2. Confirm & Place Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ORDERED ITEMS DRAWER */}
      {showOrders && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs"
          onClick={() => setShowOrders(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-slide-right flex h-full w-full max-w-md flex-col bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Your Orders</h3>
                <p className="text-xs text-slate-500">Live status &amp; ordered items</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={loadOrders}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Refresh
                </button>
                <button
                  onClick={() => setShowOrders(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="custom-scroll flex-1 space-y-3 overflow-y-auto py-4">
              {loadingOrders ? (
                <p className="py-12 text-center text-sm text-slate-400">Loading orders...</p>
              ) : orders.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">
                  No orders yet. Place your first order from the Cart!
                </p>
              ) : (
                orders.map((ord) => (
                  <div
                    key={ord.order_id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">
                          {ord.restaurant_name || "Restaurant"}
                        </p>
                        <p className="font-mono text-[10px] text-slate-400">
                          {ord.order_id}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          ord.status === "CANCELLED"
                            ? "bg-red-100 text-red-700"
                            : ord.status === "DELIVERED"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-sky-100 text-sky-700"
                        }`}
                      >
                        {ord.status}
                      </span>
                    </div>

                    {/* Ordered Items List */}
                    <div className="mt-3 space-y-1 border-t border-slate-200/80 pt-2">
                      {(ord.items || []).map((item) => (
                        <div
                          key={item.dish_id}
                          className="flex justify-between text-slate-700"
                        >
                          <span>
                            {item.name} × {item.quantity}
                          </span>
                          <span className="font-semibold">
                            ₹{item.unit_price * item.quantity}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Progress Bar */}
                    {ord.status !== "CANCELLED" && (
                      <div className="mt-3 flex gap-1">
                        {(ord.stages || []).map((stage) => {
                          const reached =
                            ord.stages.indexOf(stage) <= ord.stages.indexOf(ord.status);
                          return (
                            <div
                              key={stage}
                              title={stage}
                              className={`h-1.5 flex-1 rounded-full ${
                                reached ? "bg-emerald-500" : "bg-slate-200"
                              }`}
                            />
                          );
                        })}
                      </div>
                    )}

                    {/* Footer */}
                    <div className="mt-3 flex items-center justify-between border-t border-slate-200/80 pt-2">
                      <span className="font-bold text-slate-900">
                        Total: ₹{ord.total} • ETA {ord.eta_minutes}m
                      </span>
                      {["PLACED", "ACCEPTED"].includes(ord.status) && (
                        <button
                          onClick={() => handleCancelOrder(ord.order_id)}
                          className="font-semibold text-red-600 hover:underline"
                        >
                          Cancel Order
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* LIVE ORDER TRACKER BANNER */}
      {activeOrder && (
        <div className="fixed bottom-4 right-4 z-40 w-80 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-slate-900">Order {activeOrder.order_id}</p>
            <button
              onClick={() => setActiveOrder(null)}
              className="text-xs text-slate-400 hover:text-slate-800"
            >
              ✕
            </button>
          </div>
          <p className="mt-1 text-sm font-extrabold text-emerald-600">{activeOrder.status}</p>
          <div className="mt-2 flex gap-1">
            {(activeOrder.stages || []).map((stage) => {
              const reached =
                activeOrder.status !== "CANCELLED" &&
                activeOrder.stages.indexOf(stage) <= activeOrder.stages.indexOf(activeOrder.status);
              return (
                <div
                  key={stage}
                  className={`h-1.5 flex-1 rounded-full ${
                    reached ? "bg-emerald-500" : "bg-slate-200"
                  }`}
                  title={stage}
                />
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>₹{activeOrder.total} • ETA {activeOrder.eta_minutes}m</span>
            {["PLACED", "ACCEPTED"].includes(activeOrder.status) && (
              <button
                onClick={() => handleCancelOrder(activeOrder.order_id)}
                className="font-semibold text-red-600 hover:underline"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {/* ADDRESS & GEOLOCATION MODAL */}
      {showAddressModal && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
          onClick={() => setShowAddressModal(false)}
        >
          <form
            onSubmit={handleSaveAddress}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-md space-y-3 rounded-3xl bg-white p-6 shadow-2xl"
          >
            <h3 className="text-lg font-bold">Select Delivery Address</h3>
            <button
              type="button"
              onClick={handleUseGeolocation}
              className="w-full rounded-xl border border-sky-200 bg-sky-50 py-2.5 text-xs font-semibold text-sky-700"
            >
              📍 Use Current Geolocation (Updates Live ETAs)
            </button>
            {geoStatus && <p className="text-xs text-slate-500">{geoStatus}</p>}
            <select
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-orange-400"
            >
              <option value="Pune">Pune</option>
              <option value="Bengaluru">Bengaluru</option>
              <option value="Mumbai">Mumbai</option>
              <option value="Delhi">Delhi</option>
              <option value="Hyderabad">Hyderabad</option>
              <option value="Chennai">Chennai</option>
            </select>
            {/* <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street, area, landmark"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
            /> */}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddressModal(false)}
                className="rounded-xl border px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-orange-500 px-5 py-2 text-xs font-semibold text-white"
              >
                Save Address
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PROFILE MODAL */}
      {showProfileModal && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
          onClick={() => setShowProfileModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-sm space-y-4 rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold">{user.name}</h3>
                <p className="text-xs text-slate-500">{user.email}</p>
              </div>
              <button
                onClick={() => setShowProfileModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100"
              >
                ✕
              </button>
            </div>
            <div className="space-y-1.5 rounded-2xl bg-slate-50 p-4 text-xs">
              <p><strong>City:</strong> {user.city}</p>
              <p><strong>Diet:</strong> <span className="font-semibold uppercase text-emerald-600">{user.diet}</span></p>
              <p><strong>Allergens:</strong> {user.allergens?.join(", ") || "None"}</p>
              <p><strong>Default Budget:</strong> ₹{user.default_budget}</p>
            </div>
            <button
              onClick={onLogout}
              className="w-full rounded-xl bg-red-500 py-2.5 text-sm font-semibold text-white hover:bg-red-600"
            >
              Logout
            </button>
          </div>
        </div>
      )}
    </div>
  );
}