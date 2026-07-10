"use client";

import React from "react";

interface StreamStep {
  step: string;
  message: string;
  status: "active" | "complete" | "done";
}

interface StreamProgressProps {
  searchQuery: string;
  streamSteps: StreamStep[];
}

export default function StreamProgress({ searchQuery, streamSteps }: StreamProgressProps) {
  return (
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
  );
}
