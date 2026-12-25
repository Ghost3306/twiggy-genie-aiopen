import { useEffect, useState } from "react";
import { clearToken, fetchProfile, getToken } from "./api";
import AuthPage from "./components/AuthPage";
import HomePage from "./components/HomePage";
import HotelDashboard from "./components/HotelDashboard";

export default function App() {
  const [isHotelRoute, setIsHotelRoute] = useState(
    () =>
      window.location.pathname.startsWith("/hotel") ||
      window.location.hash.startsWith("#/hotel")
  );

  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(!isHotelRoute);

  useEffect(() => {
    const handleHashChange = () => {
      setIsHotelRoute(
        window.location.pathname.startsWith("/hotel") ||
          window.location.hash.startsWith("#/hotel")
      );
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  useEffect(() => {
    if (isHotelRoute) {
      setCheckingAuth(false);
      return;
    }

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

  function openHotel() {
    window.location.hash = "#/hotel";
    setIsHotelRoute(true);
  }

  function openCustomerApp() {
    window.location.hash = "";
    setIsHotelRoute(false);
  }

  function handleLogout() {
    clearToken();
    setUser(null);
  }

  if (isHotelRoute) {
    return <HotelDashboard onBack={openCustomerApp} />;
  }

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-sm text-slate-600">
        Verifying session with backend...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthPage
        onAuthSuccess={(u) => setUser(u)}
        onOpenHotel={openHotel}
      />
    );
  }

  return (
    <HomePage
      user={user}
      onUserUpdated={(updated) => setUser(updated)}
      onLogout={handleLogout}
    />
  );
}