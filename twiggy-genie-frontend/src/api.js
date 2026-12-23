export const API_BASE =
  import.meta.env.VITE_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

const TOKEN_KEY = "twiggy_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function saveToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request(path, { method = "GET", body = null, auth = false } = {}) {
  const headers = { "Content-Type": "application/json" };

  if (auth) {
    const token = getToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : null,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const message = data?.detail || `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }

  return data;
}

export function signupUser(payload) {
  return request("/api/auth/signup", { method: "POST", body: payload });
}

export function loginUser(payload) {
  return request("/api/auth/login", { method: "POST", body: payload });
}

export function fetchProfile() {
  return request("/api/profile", { method: "GET", auth: true });
}

export function updateProfile(payload) {
  return request("/api/profile", { method: "PUT", body: payload, auth: true });
}


// ------------------------------------------------------------------
// M2 COMMERCE API HELPERS
// ------------------------------------------------------------------
export function fetchRestaurants(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "" && v !== false) {
      qs.set(k, String(v));
    }
  });
  const queryStr = qs.toString() ? `?${qs.toString()}` : "";
  return request(`/api/restaurants${queryStr}`, { method: "GET", auth: true });
}

export function fetchMenu(restaurantId, params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "" && v !== false) {
      qs.set(k, String(v));
    }
  });
  const queryStr = qs.toString() ? `?${qs.toString()}` : "";
  return request(`/api/restaurants/${restaurantId}/menu${queryStr}`, {
    method: "GET",
    auth: true,
  });
}

export function fetchCart() {
  return request("/api/cart", { method: "GET", auth: true });
}

export function addToCartApi(dishId, quantity = 1, notes = "") {
  return request("/api/cart/items", {
    method: "POST",
    body: { dish_id: dishId, quantity, notes },
    auth: true,
  });
}

export function updateCartItemApi(dishId, quantity) {
  return request(`/api/cart/items/${dishId}`, {
    method: "PUT",
    body: { quantity },
    auth: true,
  });
}

export function clearCartApi() {
  return request("/api/cart", { method: "DELETE", auth: true });
}

export function previewOrderApi() {
  return request("/api/orders/preview", { method: "POST", auth: true });
}

export function placeOrderApi(confirmationId, highValueConfirmed = false) {
  return request("/api/orders/place", {
    method: "POST",
    body: {
      confirmation_id: confirmationId,
      high_value_confirmed: highValueConfirmed,
    },
    auth: true,
  });
}

export function fetchOrders() {
  return request("/api/orders", { method: "GET", auth: true });
}

export function trackOrderApi(orderId) {
  return request(`/api/orders/${orderId}`, { method: "GET", auth: true });
}

export function cancelOrderApi(orderId) {
  return request(`/api/orders/${orderId}/cancel`, { method: "POST", auth: true });
}

// ------------------------------------------------------------------
// HOTEL PARTNER PORTAL API HELPERS (/hotel)
// ------------------------------------------------------------------
export function fetchHotelRestaurants() {
  return request("/api/hotel/restaurants", { method: "GET" });
}

export function fetchHotelOrders(restaurantId = "") {
  const qs = restaurantId ? `?restaurant_id=${encodeURIComponent(restaurantId)}` : "";
  return request(`/api/hotel/orders${qs}`, { method: "GET" });
}

export function updateHotelOrderStatus(orderId, status) {
  return request(`/api/hotel/orders/${orderId}/status`, {
    method: "PATCH",
    body: { status },
  });
}