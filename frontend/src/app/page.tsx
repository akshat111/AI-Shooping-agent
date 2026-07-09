"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import ReportViewer from "@/components/search/ReportViewer";

const BACKEND_URL = "http://127.0.0.1:8080/api/v1";

interface User {
  id: string;
  name: string;
  email: string;
  plan: string;
  created_at: string;
}

interface StreamStep {
  step: string;
  message: string;
  status: "active" | "complete" | "done";
}

interface ProductComparison {
  products: string[];
  features: {
    name: string;
    values: string[];
    winner: string;
  }[];
  scores: Record<string, number>;
}

interface SearchResult {
  top_pick: string;
  top_pick_reason: string;
  runner_up: string;
  runner_up_reason: string;
  buy_link: string;
  trade_offs: string[];
  comparison: ProductComparison;
}

export default function App() {
  const [view, setView] = useState<"auth" | "dashboard" | "searching" | "result" | "wishlist">("auth");
  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [user, setUser] = useState<User | null>(null);
  
  // Auth Form states
  const [nameInput, setNameInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // Search states
  const [searchQuery, setSearchQuery] = useState("");
  const [streamSteps, setStreamSteps] = useState<StreamStep[]>([]);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [activeJobId, setActiveJobId] = useState("");
  const [searchHistory, setSearchHistory] = useState<Array<{ id: string; query: string; date: string }>>([]);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Profile states
  const [profiles, setProfiles] = useState<any[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<any>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [newProfileName, setNewProfileName] = useState("");
  const [newProfileEmoji, setNewProfileEmoji] = useState("👩");
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);

  // Wishlist and Notifications states
  const [wishlist, setWishlist] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [wishlistLoading, setWishlistLoading] = useState(false);

  const fetchWishlist = async (profileId: string) => {
    if (!profileId) return;
    const token = localStorage.getItem("access_token");
    if (!token) return;
    setWishlistLoading(true);
    try {
      const res = await fetch(`${BACKEND_URL}/wishlist?profile_id=${profileId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setWishlist(data);
      }
    } catch (err) {
      console.error("Fetch wishlist error:", err);
    } finally {
      setWishlistLoading(false);
    }
  };

  const fetchNotifications = async () => {
    const token = localStorage.getItem("access_token");
    if (!token) return;
    try {
      const res = await fetch(`${BACKEND_URL}/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        // Token expired or invalid — clear and force re-login
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
        setUser(null);
        setView("auth");
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setNotifications(data);
      }
    } catch (err) {
      // Network error — silently ignore, don't logout
      console.warn("Fetch notifications error (network):", err);
    }
  };

  const deleteWishlistItem = async (itemId: string) => {
    const token = localStorage.getItem("access_token");
    if (!token) return;
    try {
      const res = await fetch(`${BACKEND_URL}/wishlist/${itemId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setWishlist(prev => prev.filter(item => item.id !== itemId));
      }
    } catch (err) {
      console.error("Delete wishlist item error:", err);
    }
  };

  const markNotificationAsRead = async (notificationId: string) => {
    const token = localStorage.getItem("access_token");
    if (!token) return;
    try {
      const res = await fetch(`${BACKEND_URL}/notifications/${notificationId}/read`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setNotifications(prev => prev.map(n => n.id === notificationId ? { ...n, is_read: true } : n));
      }
    } catch (err) {
      console.error("Mark notification as read error:", err);
    }
  };

  const markAllNotificationsAsRead = async () => {
    const token = localStorage.getItem("access_token");
    if (!token) return;
    try {
      const res = await fetch(`${BACKEND_URL}/notifications/read-all`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      }
    } catch (err) {
      console.error("Mark all notifications as read error:", err);
    }
  };

  const deleteNotification = async (notificationId: string) => {
    const token = localStorage.getItem("access_token");
    if (!token) return;
    try {
      const res = await fetch(`${BACKEND_URL}/notifications/${notificationId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setNotifications(prev => prev.filter(n => n.id !== notificationId));
      }
    } catch (err) {
      console.error("Delete notification error:", err);
    }
  };


  const fetchSearchHistory = async (profileId: string, token: string) => {
    try {
      const res = await fetch(`${BACKEND_URL}/search/history?profile_id=${profileId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const historyData = await res.json();
        setSearchHistory(historyData.map((item: any) => ({
          id: item.id,
          query: item.query,
          date: new Date(item.created_at).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
          })
        })));
      }
    } catch (err) {
      console.error("Fetch search history error:", err);
    }
  };

  const fetchProfiles = async (token: string) => {
    try {
      const res = await fetch(`${BACKEND_URL}/profiles`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const profilesList = await res.json();
        setProfiles(profilesList);
        if (profilesList.length > 0) {
          setSelectedProfile((prev: any) => {
            const found = profilesList.find((p: any) => p.id === prev?.id);
            const active = found || profilesList[0];
            fetchSearchHistory(active.id, token);
            return active;
          });
        }
      }
    } catch (err) {
      console.error("Fetch profiles error:", err);
    }
  };

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;
    const token = localStorage.getItem("access_token");
    if (!token) return;

    try {
      const res = await fetch(`${BACKEND_URL}/profiles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ name: newProfileName, avatar_emoji: newProfileEmoji }),
      });
      if (res.ok) {
        const newProfile = await res.json();
        setProfiles(prev => [...prev, newProfile]);
        setSelectedProfile(newProfile);
        fetchSearchHistory(newProfile.id, token);
        setNewProfileName("");
        setNewProfileEmoji("👩");
        setShowProfileModal(false);
      }
    } catch (err) {
      console.error("Create profile error:", err);
    }
  };

  const handleDeleteProfile = async (profileId: string) => {
    const token = localStorage.getItem("access_token");
    if (!token) return;

    try {
      const res = await fetch(`${BACKEND_URL}/profiles/${profileId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        fetchProfiles(token);
      }
    } catch (err) {
      console.error("Delete profile error:", err);
    }
  };

  // Auto-login check on mount
  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (token) {
      fetchCurrentUser(token);
    }
  }, []);

  // Periodic notifications checks when user is authenticated
  useEffect(() => {
    if (!user) return;
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000);
    return () => clearInterval(interval);
  }, [user]);

  // Load wishlist when active profile or view shifts to wishlist
  useEffect(() => {
    if (selectedProfile && view === "wishlist") {
      fetchWishlist(selectedProfile.id);
    }
  }, [selectedProfile, view]);

  // Keyboard shortcut Ctrl+K / / to focus search input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey && e.key === "k") || e.key === "/") {
        if (view === "dashboard" && searchInputRef.current) {
          e.preventDefault();
          searchInputRef.current.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [view]);

  const fetchCurrentUser = async (token: string) => {
    try {
      const res = await fetch(`${BACKEND_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 200) {
        const userData = await res.json();
        setUser(userData);
        setView("dashboard");
        fetchProfiles(token);
        fetchNotifications();
      } else {
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
        setView("auth");
      }
    } catch (err) {
      console.error("Auto login error:", err);
      setView("auth");
    }
  };

  const loadMockHistory = () => {
    setSearchHistory([
      { id: "h1", query: "best gaming laptop under 70k for ML", date: "Today" },
      { id: "h2", query: "noise cancelling headphones budget in India", date: "Yesterday" },
      { id: "h3", query: "dishwasher for Indian kitchen setup", date: "4 days ago" },
    ]);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);

    const endpoint = authTab === "login" ? "login" : "register";
    const payload = authTab === "login" 
      ? { email: emailInput, password: passwordInput }
      : { name: nameInput, email: emailInput, password: passwordInput };

    try {
      const res = await fetch(`${BACKEND_URL}/auth/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.detail || "Authentication failed");
      }

      if (authTab === "login") {
        localStorage.setItem("access_token", data.access_token);
        localStorage.setItem("refresh_token", data.refresh_token);
        await fetchCurrentUser(data.access_token);
      } else {
        // Automatically switch to login on registration success, or trigger login directly
        setAuthTab("login");
        setAuthError("Registration successful! Please login.");
        setNameInput("");
        setPasswordInput("");
      }
    } catch (err: any) {
      setAuthError(err.message || "Something went wrong. Please check your inputs.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    const refreshToken = localStorage.getItem("refresh_token");
    if (refreshToken) {
      try {
        await fetch(`${BACKEND_URL}/auth/logout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
      } catch (err) {
        console.error("Logout backend error:", err);
      }
    }
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    setUser(null);
    setView("auth");
    setSearchResult(null);
    setStreamSteps([]);
    setSearchQuery("");
  };

  const submitSearch = async (queryText: string) => {
    if (!queryText.trim()) return;
    setView("searching");
    setStreamSteps([]);
    setSearchResult(null);

    const token = localStorage.getItem("access_token") || "";
    const profileId = selectedProfile?.id;
    if (!profileId) {
      console.error("No active profile selected.");
      setView("dashboard");
      return;
    }

    try {
      // Step 1: Create search job with the active profile
      const searchRes = await fetch(`${BACKEND_URL}/search`, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ query: queryText, profile_id: profileId }),
      });

      if (!searchRes.ok) {
        throw new Error("Failed to start search job");
      }

      const { job_id } = await searchRes.json();
      setActiveJobId(job_id);

      // Step 2: Establish Server-Sent Events connection
      const eventSource = new EventSource(`${BACKEND_URL}/search/${job_id}/stream`);
      let pipelineDone = false;

      eventSource.onmessage = (event) => {
        const stepData: StreamStep = JSON.parse(event.data);
        
        setStreamSteps(prev => {
          const existingIndex = prev.findIndex(s => s.step === stepData.step && s.message === stepData.message);
          if (existingIndex > -1) {
            const updated = [...prev];
            updated[existingIndex] = stepData;
            return updated;
          }
          const cleaned = prev.map(s => s.status === "active" ? { ...s, status: "complete" as const } : s);
          return [...cleaned, stepData];
        });

        if (stepData.step === "done" && stepData.status === "done") {
          pipelineDone = true;
          eventSource.close();
          fetchFinalResults(job_id);
          // Refresh search history list after compilation
          setTimeout(() => {
            fetchSearchHistory(profileId, token);
          }, 3000);
        }
      };

      eventSource.onerror = () => {
        eventSource.close();
        // If pipeline already sent "done" event, this is a normal graceful close — ignore
        if (!pipelineDone) {
          // Pipeline did not complete normally — try to fetch any partial result
          console.warn("SSE stream closed before pipeline completion, fetching result...");
          fetchFinalResults(job_id);
        }
      };

    } catch (err) {
      console.error(err);
      setView("dashboard");
    }
  };

  const fetchFinalResults = async (jobId: string) => {
    try {
      const res = await fetch(`${BACKEND_URL}/search/${jobId}/result`);
      if (res.ok) {
        const data = await res.json();
        setSearchResult(data.result);
        setView("result");
      } else {
        setView("dashboard");
      }
    } catch (err) {
      console.error("Fetch results error:", err);
      setView("dashboard");
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#080b11] bg-grid-tech relative text-gray-100">
      
      {/* Decorative top header grid lines & ambient light leaks */}
      <div className="absolute top-0 left-1/4 w-[40rem] h-[25rem] bg-cyan-500/5 rounded-full filter blur-[100px] pointer-events-none animate-pulse-slow"></div>
      <div className="absolute top-20 right-1/4 w-[30rem] h-[30rem] bg-blue-500/5 rounded-full filter blur-[100px] pointer-events-none animate-pulse-slow"></div>

      {/* HEADER LOGO BAR */}
      <header className="w-full h-16 border-b border-white/5 flex items-center justify-between px-6 z-10 glass">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-tech flex items-center justify-center font-bold text-white shadow-[0_0_15px_rgba(6,182,212,0.4)]">
            AI
          </div>
          <span className="font-semibold text-lg tracking-tight">
            Shopping<span className="text-gradient-tech font-bold font-mono">.Agent</span>
          </span>
        </div>
        {user && (
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/5 text-sm">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>{user.name}</span>
              <span className="text-xs text-cyan-400 font-mono ml-1 uppercase bg-cyan-950/40 px-1.5 py-0.5 rounded border border-cyan-900/30">
                {user.plan}
              </span>
            </div>

            {/* Notification Bell with Dropdown */}
            <div className="relative">
              <button
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="p-2 rounded-lg bg-white/5 border border-white/5 hover:border-cyan-500/30 text-gray-400 hover:text-cyan-400 transition-all flex items-center justify-center relative"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                {notifications.filter(n => !n.is_read).length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4.5 h-4.5 rounded-full bg-cyan-500 text-white text-[9px] font-bold font-mono flex items-center justify-center animate-pulse">
                    {notifications.filter(n => !n.is_read).length}
                  </span>
                )}
              </button>

              {/* Notification Dropdown Menu */}
              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-[#0f1420] border border-white/10 rounded-xl shadow-2xl z-30 overflow-hidden divide-y divide-white/5 animate-slide-up">
                  <div className="p-3.5 flex items-center justify-between">
                    <span className="text-xs font-mono uppercase tracking-wider text-gray-400 font-bold">Notifications</span>
                    {notifications.filter(n => !n.is_read).length > 0 && (
                      <button
                        onClick={markAllNotificationsAsRead}
                        className="text-[10px] text-cyan-400 hover:text-cyan-300 font-semibold font-mono"
                      >
                        Mark all as read
                      </button>
                    )}
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-white/5">
                    {notifications.length > 0 ? (
                      notifications.map(n => (
                        <div
                          key={n.id}
                          className={`p-3 space-y-1 transition-all ${!n.is_read ? "bg-cyan-500/[0.03]" : ""}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold text-gray-200">{n.title}</span>
                            <div className="flex items-center gap-1.5">
                              {!n.is_read && (
                                <button
                                  onClick={() => markNotificationAsRead(n.id)}
                                  className="text-[10px] text-cyan-400 hover:text-cyan-300"
                                  title="Mark Read"
                                >
                                  ✓
                                </button>
                              )}
                              <button
                                onClick={() => deleteNotification(n.id)}
                                className="text-[10px] text-gray-500 hover:text-red-400"
                                title="Dismiss"
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-gray-400 leading-relaxed font-sans">{n.message}</p>
                          <div className="text-[9px] text-gray-600 font-mono">
                            {new Date(n.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-6 text-center text-xs text-gray-500 font-mono">
                        No notifications
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <button 
              onClick={handleLogout} 
              className="px-3 py-1.5 rounded-lg border border-white/10 hover:border-red-500/30 hover:bg-red-950/10 text-xs transition-colors flex items-center gap-1.5 text-gray-400 hover:text-red-400"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path></svg>
              Logout
            </button>
          </div>
        )}
      </header>

      {/* VIEW ENGINE */}
      <main className="flex-1 flex w-full z-10">

        {/* 1. AUTHENTICATION VIEW */}
        {view === "auth" && (
          <div className="flex-1 flex items-center justify-center p-6 animate-slide-up">
            <div className="w-full max-w-md glass rounded-2xl overflow-hidden shadow-2xl border border-white/10">
              
              <div className="flex border-b border-white/5">
                <button
                  onClick={() => { setAuthTab("login"); setAuthError(""); }}
                  className={`flex-1 py-4 text-center font-medium transition-all ${authTab === "login" ? "text-cyan-400 border-b-2 border-cyan-500 bg-white/[0.02]" : "text-gray-400 hover:text-gray-200"}`}
                >
                  Sign In
                </button>
                <button
                  onClick={() => { setAuthTab("register"); setAuthError(""); }}
                  className={`flex-1 py-4 text-center font-medium transition-all ${authTab === "register" ? "text-cyan-400 border-b-2 border-cyan-500 bg-white/[0.02]" : "text-gray-400 hover:text-gray-200"}`}
                >
                  Register
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="p-8 space-y-6">
                <h3 className="text-xl font-bold text-center">
                  {authTab === "login" ? "Welcome Back Developer" : "Create Account"}
                </h3>
                
                {authError && (
                  <div className={`p-3 rounded-lg border text-sm text-center ${authError.includes("success") ? "bg-emerald-950/20 border-emerald-500/30 text-emerald-400" : "bg-red-950/20 border-red-500/30 text-red-400"}`}>
                    {authError}
                  </div>
                )}

                {authTab === "register" && (
                  <div className="space-y-2">
                    <label className="text-xs text-gray-400 uppercase font-mono tracking-wider">Full Name</label>
                    <input
                      type="text"
                      required
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="e.g. Akshat Kumar"
                      className="w-full px-4 py-3 rounded-lg bg-white/5 border border-white/10 focus:border-cyan-500/50 focus:outline-none transition-colors text-sm font-sans"
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <label className="text-xs text-gray-400 uppercase font-mono tracking-wider">Email Address</label>
                  <input
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="name@domain.com"
                    className="w-full px-4 py-3 rounded-lg bg-white/5 border border-white/10 focus:border-cyan-500/50 focus:outline-none transition-colors text-sm font-sans"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs text-gray-400 uppercase font-mono tracking-wider">Password</label>
                  <input
                    type="password"
                    required
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-4 py-3 rounded-lg bg-white/5 border border-white/10 focus:border-cyan-500/50 focus:outline-none transition-colors text-sm font-sans"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-3.5 rounded-lg bg-gradient-tech text-white font-semibold hover:shadow-[0_0_20px_rgba(6,182,212,0.4)] disabled:opacity-50 transition-all text-sm font-mono mt-2"
                >
                  {authLoading ? "Executing Process..." : authTab === "login" ? "AUTHENTICATE" : "PROVISION ACCOUNT"}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* DASHBOARD, STREAMING, AND RESULT (WITH SIDEBAR) */}
        {user && view !== "auth" && (
          <div className="flex-1 flex">
            
            {/* SIDEBAR NAVIGATION */}
            <aside className="w-64 border-r border-white/5 hidden md:flex flex-col p-4 space-y-2 bg-[#090c12]/40">
              <div className="px-3 py-2 text-xs font-mono uppercase tracking-wider text-gray-500">Navigation</div>
              <button 
                onClick={() => setView("dashboard")}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${view === "dashboard" ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 font-medium" : "text-gray-400 hover:bg-white/5 hover:text-white"}`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"></path></svg>
                Dashboard
              </button>
              
              <button 
                onClick={() => {
                  setView("wishlist");
                  if (selectedProfile) fetchWishlist(selectedProfile.id);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${view === "wishlist" ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 font-medium" : "text-gray-400 hover:bg-white/5 hover:text-white"}`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"></path></svg>
                Wishlist
              </button>
              
              <div className="pt-4 px-3 py-2 text-xs font-mono uppercase tracking-wider text-gray-500">History</div>
              <div className="flex-1 overflow-y-auto space-y-1 pr-1">
                {searchHistory.map(item => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setSearchQuery(item.query);
                      submitSearch(item.query);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs text-gray-400 hover:bg-white/5 hover:text-gray-200 truncate transition-colors"
                    title={item.query}
                  >
                    {item.query}
                  </button>
                ))}
              </div>
              
              <div className="border-t border-white/5 pt-4 space-y-1 relative">
                <div className="px-3 py-1 text-[10px] font-mono text-gray-500 uppercase tracking-widest flex items-center justify-between">
                  <span>Profile Config</span>
                  <button 
                    onClick={() => setShowProfileModal(true)}
                    className="text-cyan-400 hover:text-cyan-300 text-[10px] font-bold"
                  >
                    + Add
                  </button>
                </div>
                
                {selectedProfile && (
                  <div className="relative">
                    <button
                      onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                      className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg bg-white/[0.02] border border-white/5 hover:border-cyan-500/20 transition-all text-left"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-xl">{selectedProfile.avatar_emoji}</span>
                        <div className="flex flex-col">
                          <span className="text-xs font-medium text-gray-300">{selectedProfile.name}</span>
                          <span className="text-[10px] text-cyan-400 font-mono">Active Profile</span>
                        </div>
                      </div>
                      <span className="text-xs text-gray-500">▼</span>
                    </button>

                    {profileDropdownOpen && (
                      <div className="absolute bottom-full left-0 w-full mb-1 bg-[#0f1420] border border-white/10 rounded-lg shadow-xl z-20 overflow-hidden divide-y divide-white/5">
                        {profiles
                          .filter(p => p.id !== selectedProfile.id)
                          .map(p => (
                            <div key={p.id} className="flex items-center justify-between hover:bg-white/[0.03]">
                              <button
                                onClick={() => {
                                  setSelectedProfile(p);
                                  const token = localStorage.getItem("access_token") || "";
                                  fetchSearchHistory(p.id, token);
                                  setProfileDropdownOpen(false);
                                }}
                                className="flex-1 flex items-center gap-2.5 px-3 py-2 text-left"
                              >
                                <span className="text-lg">{p.avatar_emoji}</span>
                                <span className="text-xs text-gray-300">{p.name}</span>
                              </button>
                              {profiles.length > 1 && (
                                <button
                                  onClick={() => handleDeleteProfile(p.id)}
                                  className="p-2 text-gray-500 hover:text-red-400 text-xs mr-1"
                                  title="Delete Profile"
                                >
                                  🗑️
                                </button>
                              )}
                            </div>
                          ))}
                        {profiles.length <= 1 && (
                          <div className="p-3 text-[10px] text-gray-500 text-center font-mono">
                            No other profiles
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </aside>

            {/* MAIN CONTENT AREA */}
            <div className="flex-1 flex flex-col overflow-y-auto p-8">

              {/* 2. DASHBOARD SEARCH STATE */}
              {view === "dashboard" && (
                <div className="max-w-3xl mx-auto w-full my-auto flex flex-col justify-center space-y-10 animate-slide-up">
                  
                  <div className="text-center space-y-3">
                    <h2 className="text-4xl font-extrabold tracking-tight">
                      Good day, <span className="text-gradient-tech">{user.name.split(" ")[0]}</span> 👋
                    </h2>
                    <p className="text-gray-400 text-base max-w-md mx-auto">
                      AI agents are ready to scan reviews, pricing, and Reddit to find the perfect match for you.
                    </p>
                  </div>

                  {/* LARGE SEARCH BAR CONTAINER */}
                  <div className="glass rounded-2xl p-2 shadow-2xl relative border border-white/10 group focus-within:border-cyan-500/40 focus-within:shadow-[0_0_30px_rgba(6,182,212,0.15)] transition-all">
                    <div className="flex items-center">
                      <div className="pl-4 pr-2 text-gray-500">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
                      </div>
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && submitSearch(searchQuery)}
                        placeholder="What product are you researching today? (Press '/' to focus)"
                        className="w-full py-4 px-2 bg-transparent text-gray-100 placeholder-gray-500 text-lg border-none outline-none focus:ring-0"
                      />
                      <button
                        onClick={() => submitSearch(searchQuery)}
                        className="mr-1 px-6 py-3.5 rounded-xl bg-gradient-tech text-white font-semibold hover:shadow-[0_0_15px_rgba(6,182,212,0.3)] transition-all hover:scale-[1.02] flex items-center gap-1.5"
                      >
                        Search
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 5l7 7-7 7M5 5l7 7-7 7"></path></svg>
                      </button>
                    </div>
                  </div>

                  {/* QUICK ACCESS CHIPS */}
                  <div className="space-y-3">
                    <div className="text-xs uppercase font-mono tracking-wider text-gray-500 text-center">Suggested queries</div>
                    <div className="flex flex-wrap gap-2.5 justify-center">
                      {[
                        "best gaming laptop under 70k for ML",
                        "best smartphone under 40k in India",
                        "lightweight active noise cancelling headphones",
                        "reliable dishwasher setup Indian kitchen"
                      ].map((chip, idx) => (
                        <button
                          key={idx}
                          onClick={() => {
                            setSearchQuery(chip);
                            submitSearch(chip);
                          }}
                          className="px-3.5 py-1.5 rounded-full bg-white/5 border border-white/5 hover:border-cyan-500/30 hover:bg-cyan-950/10 text-xs text-gray-400 hover:text-cyan-400 transition-all font-mono"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 3. SSE PROGRESS STREAMING VIEW */}
              {view === "searching" && (
                <div className="max-w-2xl mx-auto w-full my-auto flex flex-col space-y-8 animate-slide-up">
                  
                  <div className="text-center space-y-4">
                    <div className="w-16 h-16 rounded-2xl bg-cyan-950/40 border border-cyan-500/20 flex items-center justify-center mx-auto shadow-[0_0_25px_rgba(6,182,212,0.15)] relative">
                      <div className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse"></div>
                      <div className="w-12 h-12 rounded-full border-2 border-cyan-500/20 border-t-cyan-400 animate-spin absolute"></div>
                    </div>
                    <h3 className="text-2xl font-bold">Researching Query</h3>
                    <p className="text-gray-400 text-sm max-w-sm mx-auto font-mono bg-white/[0.02] px-3 py-1.5 rounded border border-white/5">
                      "{searchQuery}"
                    </p>
                  </div>

                  {/* PIPELINE STREAM PROCESS VISUAL CARD */}
                  <div className="glass rounded-2xl p-6 border border-white/10 space-y-4">
                    <div className="text-xs uppercase font-mono tracking-widest text-cyan-400 border-b border-white/5 pb-3">
                      Multi-Agent Pipeline Stream
                    </div>

                    <div className="space-y-4">
                      {streamSteps.map((stepItem, idx) => (
                        <div
                          key={idx}
                          className={`flex items-start gap-4 p-3 rounded-lg border transition-all duration-300 ${
                            stepItem.status === "active"
                              ? "bg-cyan-500/5 border-cyan-500/20 animate-pulse-glow"
                              : stepItem.status === "complete"
                              ? "bg-white/[0.01] border-white/5"
                              : "bg-emerald-500/5 border-emerald-500/20"
                          }`}
                        >
                          {/* STATUS ORB INDICATOR */}
                          <div className="mt-0.5">
                            {stepItem.status === "active" ? (
                              <div className="w-5 h-5 rounded-full bg-cyan-950 flex items-center justify-center border border-cyan-400">
                                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping"></span>
                              </div>
                            ) : stepItem.status === "complete" || stepItem.status === "done" ? (
                              <div className="w-5 h-5 rounded-full bg-emerald-950 flex items-center justify-center border border-emerald-400 text-emerald-400 text-xs font-bold">
                                ✓
                              </div>
                            ) : (
                              <div className="w-5 h-5 rounded-full bg-gray-950 border border-white/20"></div>
                            )}
                          </div>

                          <div className="flex-1 flex flex-col">
                            <div className="flex items-center justify-between">
                              <span className="text-xs uppercase font-mono font-bold tracking-wider text-gray-500">
                                {stepItem.step} Agent
                              </span>
                              <span className={`text-[10px] uppercase font-mono font-bold ${
                                stepItem.status === "active" ? "text-cyan-400" : "text-emerald-400"
                              }`}>
                                {stepItem.status}
                              </span>
                            </div>
                            <span className="text-sm text-gray-200 mt-1 font-sans">
                              {stepItem.message}
                            </span>
                          </div>
                        </div>
                      ))}

                      {streamSteps.length === 0 && (
                        <div className="text-center py-6 text-sm text-gray-500 font-mono">
                          Initializing broker connectivity...
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 4. SEARCH REPORT RESULT STATE */}
              {view === "result" && searchResult && (
                <ReportViewer
                  searchResult={searchResult}
                  searchQuery={searchQuery}
                  jobId={activeJobId}
                  showBackButton={true}
                  onBackClick={() => setView("dashboard")}
                  profileId={selectedProfile?.id}
                />
              )}

              {/* 5. WISHLIST VIEW STATE */}
              {view === "wishlist" && (
                <div className="max-w-4xl mx-auto w-full animate-slide-up space-y-6">
                  <div className="border-b border-white/5 pb-4 flex items-center justify-between">
                    <div>
                      <h3 className="text-2xl font-bold">Monitored Wishlist</h3>
                      <p className="text-xs text-gray-400 font-mono mt-1">
                        Active Profile: {selectedProfile?.avatar_emoji} {selectedProfile?.name}
                      </p>
                    </div>
                    <button
                      onClick={() => setView("dashboard")}
                      className="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-mono transition-colors border border-white/10 text-gray-300"
                    >
                      ← Back to Search
                    </button>
                  </div>

                  {wishlistLoading ? (
                    <div className="py-24 flex flex-col items-center justify-center space-y-4">
                      <div className="w-10 h-10 rounded-full border-2 border-cyan-500/20 border-t-cyan-400 animate-spin"></div>
                      <p className="text-gray-400 font-mono text-xs animate-pulse">Loading wishlist items...</p>
                    </div>
                  ) : wishlist.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {wishlist.map((item) => (
                        <div
                          key={item.id}
                          className="glass rounded-xl p-5 border border-white/5 hover:border-cyan-500/20 transition-all flex flex-col justify-between space-y-4 relative"
                        >
                          <div className="space-y-2">
                            <div className="flex justify-between items-start gap-2">
                              <span className="px-2 py-0.5 bg-cyan-950/40 border border-cyan-900/30 text-cyan-400 rounded text-[10px] font-mono capitalize">
                                {item.category || "General"}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold tracking-wider ${
                                  item.status === "triggered"
                                    ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 animate-pulse"
                                    : "bg-amber-500/10 text-amber-400 border border-amber-500/30"
                                }`}
                              >
                                {item.status}
                              </span>
                            </div>
                            <h4 className="font-bold text-sm text-gray-200 line-clamp-2 min-h-[40px]">
                              {item.product_name}
                            </h4>
                          </div>

                          <div className="border-t border-white/5 pt-3.5 space-y-3">
                            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                              <div>
                                <span className="text-gray-500">Target Price:</span>
                                <div className="text-sm font-bold text-gray-200 mt-0.5">
                                  ₹{item.target_price.toLocaleString("en-IN")}
                                </div>
                              </div>
                              <div>
                                <span className="text-gray-500">Current Price:</span>
                                <div className="text-sm font-bold text-cyan-400 mt-0.5">
                                  {item.current_price ? `₹${item.current_price.toLocaleString("en-IN")}` : "Crawl Pending..."}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-[10px] text-gray-500 font-mono">
                              <span>Checked: {new Date(item.last_checked_at).toLocaleDateString("en-IN")}</span>
                              <button
                                onClick={() => deleteWishlistItem(item.id)}
                                className="px-2.5 py-1 rounded bg-red-950/15 border border-red-500/10 hover:border-red-500/30 text-red-400 hover:bg-red-950/30 transition-colors"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="glass rounded-xl p-10 border border-white/5 text-center space-y-4">
                      <p className="text-gray-400 text-sm">
                        No products monitored in this profile's wishlist.
                      </p>
                      <button
                        onClick={() => setView("dashboard")}
                        className="px-5 py-2.5 bg-gradient-tech text-white text-xs font-mono font-bold rounded-xl"
                      >
                        Add your first item
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* 5. PROFILE CREATION MODAL OVERLAY */}
      {showProfileModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="w-full max-w-sm glass rounded-xl border border-white/10 p-6 space-y-4 shadow-2xl">
            <h4 className="text-lg font-bold text-gray-200">Create Family Profile</h4>
            <form onSubmit={handleCreateProfile} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono text-gray-500 uppercase tracking-widest">Name</label>
                <input
                  type="text"
                  required
                  value={newProfileName}
                  onChange={(e) => setNewProfileName(e.target.value)}
                  placeholder="e.g. Brother, Mom"
                  className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 focus:border-cyan-500/50 focus:outline-none text-sm text-gray-200"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono text-gray-500 uppercase tracking-widest">Avatar Emoji</label>
                <div className="flex gap-2.5">
                  {["👩", "👨", "👦", "👧", "👵", "👴"].map(emoji => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setNewProfileEmoji(emoji)}
                      className={`w-9 h-9 rounded-lg flex items-center justify-center text-xl transition-all ${newProfileEmoji === emoji ? "bg-cyan-500/20 border border-cyan-500/50" : "bg-white/5 border border-white/5 hover:bg-white/10"}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="flex-1 py-2 text-xs font-mono rounded-lg border border-white/10 text-gray-400 hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 text-xs font-mono rounded-lg bg-gradient-tech text-white font-bold"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
