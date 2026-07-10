"use client";

import React, { useState, useEffect } from "react";
import AuthForm from "@/components/auth/AuthForm";
import Header from "@/components/layout/Header";
import Sidebar from "@/components/layout/Sidebar";
import DashboardView from "@/components/dashboard/DashboardView";
import StreamProgress from "@/components/search/StreamProgress";
import WishlistView from "@/components/dashboard/WishlistView";
import ReportViewer from "@/components/search/ReportViewer";

import { BACKEND_URL } from "@/lib/api";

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

export default function App() {
  const [view, setView] = useState<"auth" | "dashboard" | "searching" | "result" | "wishlist">("auth");
  const [user, setUser] = useState<User | null>(null);
  
  // Search states
  const [searchQuery, setSearchQuery] = useState("");
  const [streamSteps, setStreamSteps] = useState<StreamStep[]>([]);
  const [searchResult, setSearchResult] = useState<any>(null);
  const [activeJobId, setActiveJobId] = useState("");
  const [searchHistory, setSearchHistory] = useState<any[]>([]);

  // Profile states
  const [profiles, setProfiles] = useState<any[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<any>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [newProfileName, setNewProfileName] = useState("");
  const [newProfileEmoji, setNewProfileEmoji] = useState("👩");

  // Notifications and Wishlist
  const [wishlist, setWishlist] = useState<any[]>([]);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);

  // Data Fetching functions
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
        handleLogout();
      }
    } catch (err) {
      console.error("Auto login error:", err);
      handleLogout();
    }
  };

  const handleLogout = async () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    setUser(null);
    setView("auth");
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
            const active = profilesList.find((p: any) => p.id === prev?.id) || profilesList[0];
            fetchSearchHistory(active.id, token);
            return active;
          });
        }
      }
    } catch (err) {}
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
        })));
      }
    } catch (err) {}
  };

  const fetchNotifications = async () => {
    const token = localStorage.getItem("access_token");
    if (!token) return;
    try {
      const res = await fetch(`${BACKEND_URL}/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (res.ok) {
        setNotifications(await res.json());
      }
    } catch (err) {}
  };

  const fetchWishlist = async (profileId: string) => {
    if (!profileId) return;
    const token = localStorage.getItem("access_token");
    if (!token) return;
    setWishlistLoading(true);
    try {
      const res = await fetch(`${BACKEND_URL}/wishlist?profile_id=${profileId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setWishlist(await res.json());
    } finally {
      setWishlistLoading(false);
    }
  };

  const submitSearch = async (queryText: string) => {
    if (!queryText.trim() || !selectedProfile) return;
    setView("searching");
    setStreamSteps([]);
    const token = localStorage.getItem("access_token") || "";

    try {
      const searchRes = await fetch(`${BACKEND_URL}/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({ query: queryText, profile_id: selectedProfile.id }),
      });
      if (!searchRes.ok) throw new Error("Failed");
      const { job_id } = await searchRes.json();
      setActiveJobId(job_id);

      const eventSource = new EventSource(`${BACKEND_URL}/search/${job_id}/stream?token=${token}`);
      eventSource.onmessage = (event) => {
        const stepData = JSON.parse(event.data);
        setStreamSteps(prev => {
          const updated = prev.map(s => s.status === "active" ? { ...s, status: "complete" } as any : s);
          return [...updated.filter(s => s.step !== stepData.step), stepData];
        });
        if (stepData.step === "done" && stepData.status === "done") {
          eventSource.close();
          fetchFinalResults(job_id);
        }
      };
    } catch (err) {
      setView("dashboard");
    }
  };

  const fetchFinalResults = async (jobId: string) => {
    const token = localStorage.getItem("access_token");
    try {
      const res = await fetch(`${BACKEND_URL}/search/${jobId}/result`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setSearchResult(data.result);
        setView("result");
      }
    } catch (err) { setView("dashboard"); }
  };

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem("access_token");
    if (!token || !newProfileName) return;
    const res = await fetch(`${BACKEND_URL}/profiles`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: newProfileName, avatar_emoji: newProfileEmoji }),
    });
    if (res.ok) {
      fetchProfiles(token);
      setShowProfileModal(false);
      setNewProfileName("");
    }
  };

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (token) fetchCurrentUser(token);
  }, []);

  useEffect(() => {
    if (user) {
      const interval = setInterval(fetchNotifications, 15000);
      return () => clearInterval(interval);
    }
  }, [user]);

  useEffect(() => {
    if (selectedProfile && view === "wishlist") fetchWishlist(selectedProfile.id);
  }, [selectedProfile, view]);

  return (
    <div className="min-h-screen flex flex-col bg-[#080b11] bg-grid-tech relative text-gray-100">
      <div className="absolute top-0 left-1/4 w-[40rem] h-[25rem] bg-cyan-500/5 rounded-full filter blur-[100px] pointer-events-none animate-pulse-slow"></div>
      
      <Header 
        user={user} 
        notifications={notifications} 
        onLogout={handleLogout}
        markAllNotificationsAsRead={() => setNotifications(prev => prev.map(n => ({...n, is_read: true})))}
        markNotificationAsRead={(id) => setNotifications(prev => prev.map(n => n.id === id ? {...n, is_read: true} : n))}
        deleteNotification={(id) => setNotifications(prev => prev.filter(n => n.id !== id))}
      />

      <main className="flex-1 flex w-full z-10">
        {view === "auth" && <AuthForm onLoginSuccess={fetchCurrentUser} />}

        {user && view !== "auth" && (
          <div className="flex-1 flex">
            <Sidebar 
              view={view}
              setView={setView}
              selectedProfile={selectedProfile}
              profiles={profiles}
              searchHistory={searchHistory}
              onSelectProfile={(p) => { setSelectedProfile(p); fetchSearchHistory(p.id, localStorage.getItem("access_token") || ""); }}
              onDeleteProfile={async (id) => { 
                await fetch(`${BACKEND_URL}/profiles/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` }}); 
                fetchProfiles(localStorage.getItem("access_token") || "");
              }}
              onSearchHistoryClick={(q) => { setSearchQuery(q); submitSearch(q); }}
              setShowProfileModal={setShowProfileModal}
            />

            <div className="flex-1 flex flex-col overflow-y-auto p-8">
              {view === "dashboard" && (
                <DashboardView 
                  user={user} 
                  searchQuery={searchQuery} 
                  setSearchQuery={setSearchQuery} 
                  submitSearch={submitSearch} 
                  view={view} 
                />
              )}
              {view === "searching" && (
                <StreamProgress searchQuery={searchQuery} streamSteps={streamSteps} />
              )}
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
              {view === "wishlist" && (
                <WishlistView 
                  selectedProfile={selectedProfile}
                  wishlistLoading={wishlistLoading}
                  wishlist={wishlist}
                  setView={setView}
                  deleteWishlistItem={async (id) => {
                    await fetch(`${BACKEND_URL}/wishlist/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` }});
                    setWishlist(prev => prev.filter(i => i.id !== id));
                  }}
                />
              )}
            </div>
          </div>
        )}
      </main>

      {/* Profile Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="w-full max-w-sm glass rounded-xl border border-white/10 p-6 space-y-4 shadow-2xl">
            <h4 className="text-lg font-bold text-gray-200">Create Profile</h4>
            <form onSubmit={handleCreateProfile} className="space-y-4">
              <input type="text" value={newProfileName} onChange={e => setNewProfileName(e.target.value)} required placeholder="Name" className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-gray-200" />
              <div className="flex gap-2">
                {["👩", "👨", "👦", "👧"].map(emoji => (
                  <button key={emoji} type="button" onClick={() => setNewProfileEmoji(emoji)} className={`w-9 h-9 rounded-lg ${newProfileEmoji === emoji ? "bg-cyan-500/20 border border-cyan-500/50" : "bg-white/5"}`}>{emoji}</button>
                ))}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowProfileModal(false)} className="flex-1 py-2 text-xs border border-white/10 rounded-lg">Cancel</button>
                <button type="submit" className="flex-1 py-2 text-xs bg-gradient-tech rounded-lg font-bold">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
