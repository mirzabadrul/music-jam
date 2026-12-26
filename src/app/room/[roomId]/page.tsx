"use client";

import React, { Suspense, useEffect, useState, useCallback, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ref,
  onValue,
  set,
  update,
  remove,
  push,
  onDisconnect,
  serverTimestamp,
} from "firebase/database";
import {
  Copy,
  Check,
  Crown,
  Shield,
  Users,
  Home,
} from "lucide-react";
import { db } from "@/lib/firebase";
import YouTubePlayer from "@/components/YoutubePlayer";
import SearchPanel from "@/components/SearchPanel";
import QueueList from "@/components/QueueList";
import type {
  RoomMetadata,
  Playback,
  QueueItem,
  Participant,
} from "@/types/jam";

const NAME_STORAGE_KEY = "yt_jam_display_name";
const USER_ID_STORAGE_KEY = "yt_jam_user_id";

function JamRoom() {
  const params = useParams<{ roomId: string }>();
  const router = useRouter();
  const roomId = (params?.roomId || "").toUpperCase();

  const [userId, setUserId] = useState<string>("");
  const [displayName, setDisplayName] = useState<string>("Guest Listener");
  const [copied, setCopied] = useState(false);

  const [metadata, setMetadata] = useState<RoomMetadata | null>(null);
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [queueItems, setQueueItems] = useState<QueueItem[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);

  useEffect(() => {
    let savedId = window.localStorage.getItem(USER_ID_STORAGE_KEY);
    if (!savedId) {
      savedId =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `user_${Math.random().toString(36).slice(2, 11)}`;
      window.localStorage.setItem(USER_ID_STORAGE_KEY, savedId);
    }

    const savedName =
      window.localStorage.getItem(NAME_STORAGE_KEY)?.trim() ||
      `Listener_${savedId.slice(0, 4)}`;

    setUserId(savedId);
    setDisplayName(savedName);
  }, []);

  useEffect(() => {
    if (!roomId || !userId) return;

    const metaRef = ref(db, `rooms/${roomId}/metadata`);
    const playbackRef = ref(db, `rooms/${roomId}/playback`);
    const queueRef = ref(db, `rooms/${roomId}/queue`);
    const participantsRef = ref(db, `rooms/${roomId}/participants`);
    const myPresenceRef = ref(db, `rooms/${roomId}/participants/${userId}`);
    const connectedRef = ref(db, ".info/connected");

    const unsubMeta = onValue(metaRef, (snap) => {
      setMetadata(snap.val() as RoomMetadata | null);
    });

    const unsubPlayback = onValue(playbackRef, (snap) => {
      setPlayback(snap.val() as Playback | null);
    });

    const unsubQueue = onValue(queueRef, (snap) => {
      const raw = snap.val() as Record<string, Omit<QueueItem, "id">> | null;
      if (!raw) {
        setQueueItems([]);
        return;
      }
      const parsed: QueueItem[] = Object.entries(raw).map(([id, val]) => ({
        id,
        videoId: val.videoId,
        title: val.title,
        thumbnail: val.thumbnail,
        addedBy: val.addedBy,
        addedByName: val.addedByName || val.addedBy,
        addedAt: val.addedAt || 0,
        upvotes: val.upvotes || {},
      }));
      setQueueItems(parsed);
    });

    const unsubParticipants = onValue(participantsRef, (snap) => {
      const raw = snap.val() as Record<string, Omit<Participant, "userId">> | null;
      if (!raw) {
        setParticipants([]);
        return;
      }
      const list: Participant[] = Object.entries(raw)
        .map(([uid, val]) => ({
          userId: uid,
          name: val.name,
          online: Boolean(val.online),
          lastSeen: val.lastSeen || 0,
        }))
        .filter((p) => p.online);
      setParticipants(list);
    });

    const unsubConnected = onValue(connectedRef, (snap) => {
      if (snap.val() === true) {
        onDisconnect(myPresenceRef).update({
          online: false,
          lastSeen: serverTimestamp(),
        });
        set(myPresenceRef, {
          name: displayName,
          online: true,
          lastSeen: serverTimestamp(),
        });
      }
    });

    return () => {
      unsubMeta();
      unsubPlayback();
      unsubQueue();
      unsubParticipants();
      unsubConnected();
    };
  }, [roomId, userId, displayName]);

  const isHost = Boolean(userId && metadata?.hostId && userId === metadata.hostId);
  const canControl = Boolean(isHost || metadata?.allowGuestControls);

  const sortedQueue = useMemo(() => {
    return [...queueItems].sort((a, b) => {
      const votesA = Object.keys(a.upvotes || {}).length;
      const votesB = Object.keys(b.upvotes || {}).length;
      if (votesB !== votesA) return votesB - votesA;
      return a.addedAt - b.addedAt;
    });
  }, [queueItems]);

  const playNextFromQueue = useCallback(async () => {
    if (!roomId) return;
    if (sortedQueue.length === 0) {
      await update(ref(db, `rooms/${roomId}/playback`), {
        isPlaying: false,
        currentTime: 0,
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const nextTrack = sortedQueue[0];
    await remove(ref(db, `rooms/${roomId}/queue/${nextTrack.id}`));
    await set(ref(db, `rooms/${roomId}/playback`), {
      videoId: nextTrack.videoId,
      title: nextTrack.title,
      thumbnail: nextTrack.thumbnail,
      addedBy: nextTrack.addedByName || nextTrack.addedBy,
      isPlaying: true,
      currentTime: 0,
      updatedAt: serverTimestamp(),
    });
  }, [roomId, sortedQueue]);

  const handleAddTrack = async (track: {
    videoId: string;
    title: string;
    thumbnail: string;
  }) => {
    if (!roomId || !userId) return;

    const hasActiveVideo = Boolean(playback?.videoId);
    if (!hasActiveVideo) {
      await set(ref(db, `rooms/${roomId}/playback`), {
        videoId: track.videoId,
        title: track.title,
        thumbnail: track.thumbnail,
        addedBy: displayName,
        isPlaying: true,
        currentTime: 0,
        updatedAt: serverTimestamp(),
      });
    } else {
      const newItemRef = push(ref(db, `rooms/${roomId}/queue`));
      await set(newItemRef, {
        videoId: track.videoId,
        title: track.title,
        thumbnail: track.thumbnail,
        addedBy: userId,
        addedByName: displayName,
        addedAt: Date.now(),
        upvotes: {
          [userId]: true,
        },
      });
    }
  };

  const handleTogglePlay = async (currentTime: number) => {
    if (!canControl || !playback?.videoId || !roomId) return;
    await update(ref(db, `rooms/${roomId}/playback`), {
      isPlaying: !playback.isPlaying,
      currentTime: Math.max(0, currentTime),
      updatedAt: serverTimestamp(),
    });
  };

  const handleSeek = async (targetTime: number) => {
    if (!canControl || !playback?.videoId || !roomId) return;
    await update(ref(db, `rooms/${roomId}/playback`), {
      currentTime: Math.max(0, targetTime),
      updatedAt: serverTimestamp(),
    });
  };

  const handleTogglePermissionMode = async () => {
    if (!isHost || !roomId) return;
    await update(ref(db, `rooms/${roomId}/metadata`), {
      allowGuestControls: !(metadata?.allowGuestControls ?? true),
    });
  };

  const handleToggleUpvote = async (itemId: string) => {
    if (!roomId || !userId) return;
    const target = queueItems.find((i) => i.id === itemId);
    const alreadyVoted = Boolean(target?.upvotes?.[userId]);
    await set(
      ref(db, `rooms/${roomId}/queue/${itemId}/upvotes/${userId}`),
      alreadyVoted ? null : true
    );
  };

  const handleRemoveItem = async (itemId: string) => {
    if (!roomId || !userId) return;
    const target = queueItems.find((i) => i.id === itemId);
    if (!target) return;
    if (!isHost && target.addedBy !== userId) return;
    await remove(ref(db, `rooms/${roomId}/queue/${itemId}`));
  };

  const handleCopyInviteLink = async () => {
    const shareUrl = `${window.location.origin}/room/${roomId}`;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800/80 bg-zinc-900/60 backdrop-blur sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.push("/")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-3 py-1.5 text-xs font-medium transition cursor-pointer"
            >
              <Home className="h-3.5 w-3.5" />
              Lobby
            </button>

            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-wider text-zinc-400">Room</span>
                <span className="font-mono text-sm font-bold tracking-widest text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 rounded-md">
                  {roomId}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyInviteLink}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 px-3 py-1.5 text-xs font-medium transition cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Copied Link
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Invite Link
                </>
              )}
            </button>
          </div>

          {isHost && (
            <button
              type="button"
              onClick={handleTogglePermissionMode}
              className="inline-flex items-center gap-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3.5 py-2 text-xs font-medium text-zinc-100 transition cursor-pointer"
            >
              <Shield className="h-4 w-4 text-emerald-400" />
              <span>
                {metadata?.allowGuestControls !== false
                  ? "Everyone Can Control"
                  : "Host Only Controls"}
              </span>
            </button>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <YouTubePlayer
            playback={playback}
            canControl={canControl}
            hasQueueItems={sortedQueue.length > 0}
            onTogglePlay={handleTogglePlay}
            onSeek={handleSeek}
            onSkip={playNextFromQueue}
            onTrackEnded={playNextFromQueue}
          />

          <SearchPanel onAddTrack={handleAddTrack} />
        </div>

        <aside className="lg:col-span-4 space-y-6">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-white">Listeners</h3>
              </div>
              <span className="text-xs font-mono text-zinc-400">
                {participants.length} online
              </span>
            </div>

            <div className="space-y-2">
              {participants.map((person) => {
                const personIsHost = person.userId === metadata?.hostId;
                return (
                  <div
                    key={person.userId}
                    className="flex items-center justify-between rounded-xl bg-zinc-950/70 border border-zinc-800/70 px-3 py-2 text-sm"
                  >
                    <span className="text-zinc-200 truncate">
                      {person.name}
                      {person.userId === userId && (
                        <span className="text-xs text-zinc-500 ml-1.5">(You)</span>
                      )}
                    </span>
                    {personIsHost && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[11px] font-semibold text-amber-300 shrink-0">
                        <Crown className="h-3 w-3" />
                        Host
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <QueueList
            items={sortedQueue}
            currentUserId={userId}
            isHost={isHost}
            onToggleUpvote={handleToggleUpvote}
            onRemoveItem={handleRemoveItem}
          />
        </aside>
      </main>
    </div>
  );
}

export default function JamRoomPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center">
          Loading room...
        </div>
      }
    >
      <JamRoom />
    </Suspense>
  );
}
