"use client";

import React, { useState, useEffect } from "react";
import { Search, Plus, Link as LinkIcon, Loader2, AlertCircle } from "lucide-react";
import { extractYoutubeVideoId, type YoutubeSearchResult } from "@/types/jam";

interface SearchPanelProps {
  onAddTrack: (track: { videoId: string; title: string; thumbnail: string }) => Promise<void>;
}

export default function SearchPanel({ onAddTrack }: SearchPanelProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<YoutubeSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);

  const detectedVideoId = extractYoutubeVideoId(query);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || extractYoutubeVideoId(trimmed)) {
      setResults([]);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/youtube/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        const data = await res.json();
        if (!res.ok) {
          setError(data?.error || "Search failed.");
          setResults([]);
        } else {
          setResults(Array.isArray(data?.results) ? data.results : []);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError("Could not reach search API.");
        }
      } finally {
        setLoading(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleAddDirectUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detectedVideoId) return;
    setAddingId(detectedVideoId);
    setError(null);
    try {
      await onAddTrack({
        videoId: detectedVideoId,
        title: `YouTube Track (${detectedVideoId})`,
        thumbnail: `https://i.ytimg.com/vi/${detectedVideoId}/hqdefault.jpg`,
      });
      setQuery("");
      setResults([]);
    } catch {
      setError("Failed to add video to queue.");
    } finally {
      setAddingId(null);
    }
  };

  const handleAddSearchResult = async (item: YoutubeSearchResult) => {
    setAddingId(item.videoId);
    setError(null);
    try {
      await onAddTrack({
        videoId: item.videoId,
        title: item.title,
        thumbnail: item.thumbnail,
      });
    } catch {
      setError("Failed to add track to queue.");
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5 space-y-4 shadow-xl">
      <form onSubmit={handleAddDirectUrl} className="flex gap-2.5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search songs/artists or paste a YouTube / YT Music link..."
            className="w-full rounded-xl bg-zinc-950 border border-zinc-800 focus:border-emerald-500 focus:outline-none pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-500"
          />
        </div>

        {detectedVideoId && (
          <button
            type="submit"
            disabled={addingId === detectedVideoId}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold px-4 py-2.5 text-sm transition shrink-0 cursor-pointer disabled:opacity-50"
          >
            {addingId === detectedVideoId ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LinkIcon className="h-4 w-4" />
            )}
            Add Link
          </button>
        )}
      </form>

      {detectedVideoId && (
        <div className="flex items-center justify-between rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 text-xs text-emerald-300">
          <span>
            Detected YouTube Video ID: <strong className="font-mono">{detectedVideoId}</strong>
          </span>
          <span>Press Enter or click Add Link</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-2.5 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center py-8 text-zinc-400 text-sm gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
          Searching YouTube...
        </div>
      )}

      {!loading && results.length > 0 && (
        <div className="divide-y divide-zinc-800/80 max-h-96 overflow-y-auto pr-1">
          {results.map((item) => (
            <div
              key={item.videoId}
              className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={item.thumbnail}
                  alt={item.title}
                  className="h-12 w-20 rounded-lg object-cover border border-zinc-800 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-100 truncate">{item.title}</p>
                  <p className="text-xs text-zinc-400 truncate">{item.channelTitle}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleAddSearchResult(item)}
                disabled={addingId === item.videoId}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 hover:bg-emerald-500 hover:text-zinc-950 text-zinc-100 border border-zinc-700 px-3 py-1.5 text-xs font-medium transition shrink-0 cursor-pointer disabled:opacity-50"
              >
                {addingId === item.videoId ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                Add to Queue
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}