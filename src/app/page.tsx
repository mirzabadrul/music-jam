"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ref, set, serverTimestamp } from "firebase/database";
import { Radio, Sparkles, ArrowRight, Users } from "lucide-react";
import { db } from "@/lib/firebase";

const NAME_STORAGE_KEY = "yt_jam_display_name";
const USER_ID_STORAGE_KEY = "yt_jam_user_id";

function generateRoomCode(length = 6): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < length; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function generateUserId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `user_${Math.random().toString(36).slice(2, 11)}`;
}

export default function LobbyPage() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [userId, setUserId] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const savedName = window.localStorage.getItem(NAME_STORAGE_KEY) || "";
    let savedId = window.localStorage.getItem(USER_ID_STORAGE_KEY);
    if (!savedId) {
      savedId = generateUserId();
      window.localStorage.setItem(USER_ID_STORAGE_KEY, savedId);
    }
    setDisplayName(savedName);
    setUserId(savedId);
  }, []);

  const persistName = (name: string) => {
    const clean = name.trim();
    if (clean) {
      window.localStorage.setItem(NAME_STORAGE_KEY, clean);
    }
    return clean || "Guest Listener";
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const activeName = persistName(displayName);
    const activeUserId = userId || generateUserId();
    if (!userId) {
      window.localStorage.setItem(USER_ID_STORAGE_KEY, activeUserId);
      setUserId(activeUserId);
    }

    setCreating(true);
    try {
      const roomCode = generateRoomCode(6);
      const roomRef = ref(db, `rooms/${roomCode}`);

      await set(roomRef, {
        metadata: {
          hostId: activeUserId,
          allowGuestControls: true,
          createdAt: serverTimestamp(),
        },
        playback: {
          videoId: null,
          title: "",
          thumbnail: "",
          addedBy: "",
          isPlaying: false,
          currentTime: 0,
          updatedAt: serverTimestamp(),
        },
        queue: {},
        participants: {
          [activeUserId]: {
            name: activeName,
            online: true,
            lastSeen: serverTimestamp(),
          },
        },
      });

      router.push(`/room/${roomCode}`);
    } catch (err) {
      console.error("Error creating room:", err);
      setError("Failed to create jam room. Check your Firebase Realtime Database setup.");
      setCreating(false);
    }
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanedCode = joinCode.trim().toUpperCase();
    if (cleanedCode.length !== 6) {
      setError("Please enter a valid 6-character room code.");
      return;
    }
    persistName(displayName);
    router.push(`/room/${cleanedCode}`);
  };

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center space-y-2">
          <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 mb-2">
            <Radio className="h-7 w-7" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white">YT Jam</h1>
          <p className="text-sm text-zinc-400">
            Synchronized YouTube listening sessions with real-time queue & voting.
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-6 space-y-6 shadow-2xl">
          <div className="space-y-2">
            <label htmlFor="displayName" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Your Display Name
            </label>
            <input
              id="displayName"
              type="text"
              value={displayName}
              onChange={(e) => {
                setDisplayName(e.target.value);
                window.localStorage.setItem(NAME_STORAGE_KEY, e.target.value);
              }}
              placeholder="e.g., Alex"
              maxLength={28}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 focus:border-emerald-500 focus:outline-none px-4 py-2.5 text-sm text-white placeholder:text-zinc-600"
            />
          </div>

          <form onSubmit={handleCreateRoom}>
            <button
              type="submit"
              disabled={creating}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold py-3 px-4 text-sm transition shadow-lg shadow-emerald-500/15 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {creating ? "Creating Jam Room..." : "Create a New Jam Room"}
            </button>
          </form>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-zinc-800" />
            <span className="mx-3 text-xs uppercase tracking-wider text-zinc-500">or join</span>
            <div className="flex-grow border-t border-zinc-800" />
          </div>

          <form onSubmit={handleJoinRoom} className="space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Users className="h-4 w-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="6-CHAR CODE"
                  maxLength={6}
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 focus:border-emerald-500 focus:outline-none pl-10 pr-4 py-2.5 text-sm font-mono tracking-widest uppercase text-white placeholder:text-zinc-600"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-medium px-4 py-2.5 text-sm border border-zinc-700 transition cursor-pointer"
              >
                Join
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>

          {error && (
            <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}