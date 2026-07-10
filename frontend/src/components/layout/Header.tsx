"use client";

import React, { useState } from "react";

interface User {
  id: string;
  name: string;
  email: string;
  plan: string;
  created_at: string;
}

interface HeaderProps {
  user: User | null;
  notifications: any[];
  onLogout: () => void;
  markAllNotificationsAsRead: () => void;
  markNotificationAsRead: (id: string) => void;
  deleteNotification: (id: string) => void;
}

export default function Header({ 
  user, 
  notifications, 
  onLogout,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  deleteNotification
}: HeaderProps) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  return (
    <header className="w-full h-16 border-b border-white/5 flex items-center justify-between px-6 z-10 glass">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-gradient-tech flex items-center justify-center font-bold text-white shadow-[0_0_15px_rgba(6,182,212,0.4)]">
          AI
        </div>
        <span className="font-semibold text-lg tracking-tight text-gray-100">
          Shopping<span className="text-gradient-tech font-bold font-mono">.Agent</span>
        </span>
      </div>
      {user && (
        <div className="flex items-center gap-4 text-gray-100">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/5 text-sm">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>{user.name}</span>
            <span className="text-xs text-cyan-400 font-mono ml-1 uppercase bg-cyan-950/40 px-1.5 py-0.5 rounded border border-cyan-900/30">
              {user.plan}
            </span>
          </div>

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
            onClick={onLogout} 
            className="px-3 py-1.5 rounded-lg border border-white/10 hover:border-red-500/30 hover:bg-red-950/10 text-xs transition-colors flex items-center gap-1.5 text-gray-400 hover:text-red-400"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path></svg>
            Logout
          </button>
        </div>
      )}
    </header>
  );
}
