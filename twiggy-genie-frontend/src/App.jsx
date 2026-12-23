import { useEffect, useState } from "react";
import { clearToken, fetchProfile, getToken } from "./api";
import AuthPage from "./components/AuthPage";
import HomePage from "./components/HomePage";
import HotelDashboard from "./components/HotelDashboard";

export default function App() {
  const isHotelRoute = window.location.pathname.startsWith("/hotel");

  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(!isHotelRoute);

  useEffect(() => {
    if (isHotelRoute) return;

    const token = getToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }

    fetchProfile()
      .then((profile) => setUser(profile))
      .catch(() => {
        clearToken();
        setUser(null);
      })
      .finally(() => setCheckingAuth(false));
  }, [isHotelRoute]);

  // Separate URL for hotels: /hotel
  if (isHotelRoute) {
    return <HotelDashboard />;
  }

  function handleLogout() {
    clearToken();
    setUser(null);
  }

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-sm text-slate-600">
        Verifying session with backend...
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthSuccess={(u) => setUser(u)} />;
  }

  return (
    <HomePage
      user={user}
      onUserUpdated={(updated) => setUser(updated)}
      onLogout={handleLogout}
    />
  );
}