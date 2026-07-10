"use client";

import React, { useState } from "react";

interface SidebarProps {
  view: string;
  setView: (view: "dashboard" | "wishlist") => void;
  selectedProfile: any;
  profiles: any[];
  searchHistory: any[];
  onSelectProfile: (profile: any) => void;
  onDeleteProfile: (id: string) => void;
  onSearchHistoryClick: (query: string) => void;
  setShowProfileModal: (show: boolean) => void;
}

export default function Sidebar({
  view,
  setView,
  selectedProfile,
  profiles,
  searchHistory,
  onSelectProfile,
  onDeleteProfile,
  onSearchHistoryClick,
  setShowProfileModal
}: SidebarProps) {
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);

  return (
    <aside className="w-64 border-r border-white/5 hidden md:flex flex-col p-4 space-y-2 bg-[#090c12]/40 z-10">
      <div className="px-3 py-2 text-xs font-mono uppercase tracking-wider text-gray-500">Navigation</div>
      
      <button 
        onClick={() => setView("dashboard")}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${view === "dashboard" || view === "searching" || view === "result" ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 font-medium" : "text-gray-400 hover:bg-white/5 hover:text-white"}`}
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"></path></svg>
        Dashboard
      </button>
      
      <button 
        onClick={() => setView("wishlist")}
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
            onClick={() => onSearchHistoryClick(item.query)}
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
                          onSelectProfile(p);
                          setProfileDropdownOpen(false);
                        }}
                        className="flex-1 flex items-center gap-2.5 px-3 py-2 text-left"
                      >
                        <span className="text-lg">{p.avatar_emoji}</span>
                        <span className="text-xs text-gray-300">{p.name}</span>
                      </button>
                      {profiles.length > 1 && (
                        <button
                          onClick={() => onDeleteProfile(p.id)}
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
  );
}
