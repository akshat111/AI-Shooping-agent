"use client";

import React from "react";

interface WishlistViewProps {
  selectedProfile: any;
  wishlistLoading: boolean;
  wishlist: any[];
  setView: (view: "dashboard") => void;
  deleteWishlistItem: (id: string) => void;
}

export default function WishlistView({ 
  selectedProfile, 
  wishlistLoading, 
  wishlist, 
  setView, 
  deleteWishlistItem 
}: WishlistViewProps) {
  return (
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
  );
}
