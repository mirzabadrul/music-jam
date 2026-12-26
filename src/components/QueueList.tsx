"use client";

import React from "react";
import { ThumbsUp, Trash2, ListMusic } from "lucide-react";
import type { QueueItem } from "@/types/jam";

interface QueueListProps {
    items: QueueItem[];
    currentUserId: string;
    isHost: boolean;
    onToggleUpvote: (itemId: string) => void;
    onRemoveItem: (itemId: string) => void;
}

export default function QueueList({ 
    items,
    currentUserId,
    isHost,
    onToggleUpvote,
    onRemoveItem,
}: QueueListProps) {
    const sortedItems = [...items].sort((a, b) => {
        const votesA = Object.keys(a.upvotes || {}).length;
        const votesB = Object.keys(b.upvotes || {}).length;
        if (votesB !== votesA) return votesB - votesA;
        return a.addedAt - b.addedAt;
    });

    return (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                <ListMusic className="h-5 w-5 text-emerald-400" />
                <h3 className="text-base font-semibold text-white">Up Next</h3>
            </div>
                <span className="text-xs font-medium text-zinc-400 bg-zinc-800 px-2.5 py-1 rounded-full">
                {sortedItems.length} {sortedItems.length === 1 ? "track" : "tracks"}
                </span>
        </div>

        {sortedItems.length === 0 ? (
            <p className="text-sm text-zinc-500 py-6 text-center">
            No tracks queued yet. Add something above to keep the jam going!
            </p>
        ) : (
            <div className="space-y-2.5">
            {sortedItems.map((item, idx) => {
                const upvoteCount = Object.keys(item.upvotes || {}).length;
                const hasUpvoted = Boolean(item.upvotes?.[currentUserId]);
                const canRemove = isHost || item.addedBy === currentUserId;

                return (
                <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-zinc-950/80 border border-zinc-800/80 p-2.5"
                >
                    <div className="flex items-center gap-3 min-w-0">
                    <span className="w-5 text-center text-xs font-mono text-zinc-500 shrink-0">
                        {idx + 1}
                    </span>
                    <img
                        src={item.thumbnail}
                        alt={item.title}
                        className="h-11 w-16 rounded-md object-cover border border-zinc-800 shrink-0"
                    />
                    <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-100 truncate">{item.title}</p>
                        <p className="text-xs text-zinc-500 truncate">
                        Added by {item.addedByName || item.addedBy}
                        </p>
                    </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={() => onToggleUpvote(item.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition cursor-pointer ${
                        hasUpvoted
                            ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                            : "bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700"
                        }`}
                    >
                        <ThumbsUp className="h-3.5 w-3.5" />
                        <span>{upvoteCount}</span>
                    </button>

                    {canRemove && (
                        <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        title={isHost ? "Remove track (Host)" : "Remove your track"}
                        className="inline-flex items-center justify-center rounded-lg p-1.5 text-zinc-400 hover:text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 transition cursor-pointer"
                        >
                        <Trash2 className="h-4 w-4" />
                        </button>
                    )}
                    </div>
                </div>
                );
            })}
            </div>
        )}
        </div>
    );
}