import { useEffect, useState } from "react";
import { clearToken, fetchProfile, getToken } from "./api";
import AuthPage from "./components/AuthPage";
import HomePage from "./components/HomePage";

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }

    fetchProfile()
      .then((profile) => setUser(profile))
      .catch(() => {
        // Token invalid or expired -> clear it and show login
        clearToken();
        setUser(null);
      })
      .finally(() => setCheckingAuth(false));
  }, []);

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