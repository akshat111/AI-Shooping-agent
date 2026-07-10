"use client";

import React, { useState } from "react";

const BACKEND_URL = "http://127.0.0.1:8080/api/v1";

interface AuthFormProps {
  onLoginSuccess: (token: string) => void;
}

export default function AuthForm({ onLoginSuccess }: AuthFormProps) {
  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [nameInput, setNameInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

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
        onLoginSuccess(data.access_token);
      } else {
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

  return (
    <div className="flex-1 flex items-center justify-center p-6 animate-slide-up w-full h-full z-10">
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
                className="w-full px-4 py-3 rounded-lg bg-white/5 border border-white/10 focus:border-cyan-500/50 focus:outline-none transition-colors text-sm font-sans text-gray-100"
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
              className="w-full px-4 py-3 rounded-lg bg-white/5 border border-white/10 focus:border-cyan-500/50 focus:outline-none transition-colors text-sm font-sans text-gray-100"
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
              className="w-full px-4 py-3 rounded-lg bg-white/5 border border-white/10 focus:border-cyan-500/50 focus:outline-none transition-colors text-sm font-sans text-gray-100"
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
  );
}
