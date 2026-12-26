export interface RoomMetadata {
    hostId: string;
    allowGuestControls: boolean;
    createdAt: number;
}

export interface Playback {
    videoId: string | null;
    title: string;
    thumbnail?: string;
    addedBy: string;
    isPlaying: boolean;
    currentTime: number;
    updatedAt: number;
}

export interface QueueItem {
    id: string;
    videoId: string;
    title: string;
    thumbnail: string;
    addedBy: string;
    addedByName: string;
    addedAt: number;
    upvotes: Record<string, boolean>;
}

export interface Participant {
    userId: string;
    name: string;
    online: boolean;
    lastSeen: number;
}

export interface YoutubeSearchResult {
    videoId: string;
    title: string;
    channelTitle: string;
    thumbnail: string;
}

export function extractYoutubeVideoId(input: string): string | null {
    const trimmed = input.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
        return trimmed;
    }

    try {
        const url = new URL(trimmed);
        const host = url.hostname.replace(/^www\./, "");

        if (
            host === "youtube.com" ||
            host === "m.youtube.com" ||
            host === "music.youtube.com"
        ) {
            if (url.pathname === "/watch") {
                const v = url.searchParams.get("v");
                return v && /^[a-zA-Z0-9_-]{11}$/.test(v) ? v : null;
            }
            const embedMatch = url.pathname.match(/^\/(?:embed|v|shorts|live)\/([a-zA-Z0-9_-]{11})/)
            if (embedMatch) {
                return embedMatch[1];
            }
        }

        if (host === "youtu.be") {
            const id = url.pathname.replace(/^\//, "").split("/")[0];
            return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
        }
    } catch (error) {
        return null;
    }
    return null;
}


