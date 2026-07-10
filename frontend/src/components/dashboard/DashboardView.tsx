"use client";

import React, { useRef, useEffect } from "react";

interface User {
  name: string;
}

interface DashboardViewProps {
  user: User;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  submitSearch: (q: string) => void;
  view: string;
}

export default function DashboardView({ user, searchQuery, setSearchQuery, submitSearch, view }: DashboardViewProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);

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

  return (
    <div className="max-w-3xl mx-auto w-full my-auto flex flex-col justify-center space-y-10 animate-slide-up">
      <div className="text-center space-y-3">
        <h2 className="text-4xl font-extrabold tracking-tight">
          Good day, <span className="text-gradient-tech">{user.name.split(" ")[0]}</span> 👋
        </h2>
        <p className="text-gray-400 text-base max-w-md mx-auto">
          AI agents are ready to scan reviews, pricing, and Reddit to find the perfect match for you.
        </p>
      </div>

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
  );
}
