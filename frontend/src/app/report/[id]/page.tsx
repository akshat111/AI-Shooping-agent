"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import ReportViewer from "@/components/search/ReportViewer";

const BACKEND_URL = "http://127.0.0.1:8080/api/v1";

export default function SharedReportPage() {
  const { id } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reportData, setReportData] = useState<any>(null);

  useEffect(() => {
    if (!id) return;

    const fetchReport = async () => {
      try {
        setLoading(true);
        setError("");
        const res = await fetch(`${BACKEND_URL}/search/history/${id}`);
        if (!res.ok) {
          if (res.status === 404) {
            throw new Error("Report not found");
          }
          throw new Error("Failed to load report");
        }
        const data = await res.json();
        setReportData(data);
      } catch (err: any) {
        console.error("Fetch report error:", err);
        setError(err.message || "Something went wrong while loading this report.");
      } finally {
        setLoading(false);
      }
    };

    fetchReport();
  }, [id]);

  return (
    <div className="min-h-screen flex flex-col bg-[#080b11] bg-grid-tech relative text-gray-100 font-sans print:bg-white print:text-black">
      
      {/* Decorative top ambient light leaks */}
      <div className="absolute top-0 left-1/4 w-[40rem] h-[25rem] bg-cyan-500/5 rounded-full filter blur-[100px] pointer-events-none animate-pulse-slow print:hidden"></div>
      <div className="absolute top-20 right-1/4 w-[30rem] h-[30rem] bg-blue-500/5 rounded-full filter blur-[100px] pointer-events-none animate-pulse-slow print:hidden"></div>

      {/* HEADER LOGO BAR */}
      <header className="w-full h-16 border-b border-white/5 flex items-center justify-between px-6 z-10 glass print:border-black/10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-tech flex items-center justify-center font-bold text-white shadow-[0_0_15px_rgba(6,182,212,0.4)] print:shadow-none print:bg-cyan-700">
            AI
          </div>
          <span className="font-semibold text-lg tracking-tight text-white print:text-black">
            Shopping<span className="text-gradient-tech font-bold font-mono print:text-cyan-700">.Agent</span>
          </span>
        </div>
        <div className="text-xs font-mono text-gray-500 uppercase tracking-widest print:hidden">
          Shared Report
        </div>
      </header>

      {/* VIEWER AREA */}
      <main className="flex-1 max-w-4xl mx-auto w-full p-8 z-10">
        {loading && (
          <div className="my-auto py-24 flex flex-col items-center justify-center space-y-4">
            <div className="w-12 h-12 rounded-full border-2 border-cyan-500/20 border-t-cyan-400 animate-spin"></div>
            <p className="text-gray-400 font-mono text-xs animate-pulse">Retrieving archived agent parameters...</p>
          </div>
        )}

        {error && (
          <div className="my-auto py-20 flex flex-col items-center justify-center space-y-6 text-center max-w-md mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-red-950/20 border border-red-500/30 flex items-center justify-center text-red-500 text-3xl font-bold">
              !
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-bold">Failed to Load Report</h3>
              <p className="text-sm text-gray-400">{error}</p>
            </div>
            <a
              href="/"
              className="px-5 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm font-semibold hover:bg-white/10 transition-colors"
            >
              Go to Home Page
            </a>
          </div>
        )}

        {!loading && !error && reportData && (
          <ReportViewer
            searchResult={reportData.result}
            searchQuery={reportData.query}
            jobId={reportData.id}
            showBackButton={false}
          />
        )}
      </main>
    </div>
  );
}
