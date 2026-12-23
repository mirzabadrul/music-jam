import { NextRequest, NextResponse } from "next/server";
import type { YoutubeSearchResult } from "@/types/jam";

interface YoutubeApiItem {
    id?: { videoId?: string };
    snippet?: {
        title?: string;
        channelTitle?: string;
        thumbnails?: {
            default?: { url?: string };
            medium?: { url?: string };
            high?: { url?: string };
        };
    };
}

function decodeHtmlEntities(text: string): string {
    return text
    .replace(/&/g, "&")
    .replace(/"/g, '"')
    .replace(/'/g, "'")
    .replace(/</g, "<")
    .replace(/>/g, ">");
}

export async function GET(req: NextRequest) {
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) {
        return NextResponse.json(
            { 
                error: "YouTube API key is missing"
            },
            { status: 500 }
        );
    }

    const query = req.nextUrl.searchParams.get("q")?.trim();
    if (!query) {
        return NextResponse.json({ results: [] });
    }

    const endpoint = new URL("https://www.googleapis.com/youtube/v3/search");
    endpoint.searchParams.set("part", "snippet");
    endpoint.searchParams.set("type", "video");
    endpoint.searchParams.set("videoEmbeddable", "true");
    endpoint.searchParams.set("maxResults", "8");
    endpoint.searchParams.set("q", query);
    endpoint.searchParams.set("key", apiKey);

    try {
        const response = await fetch(endpoint.toString(), {
            cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
            const reason = data?.error?.errors?.[0]?.reason;
            const message = data?.error?.message || "Failed to fetch YouTube search results.";
            const status = response.status === 403 || reason === "quotaExceeded" ? 429 : response.status;
            return NextResponse.json(
                {
                error:
                    reason === "quotaExceeded"
                    ? "YouTube Data API daily quota exceeded. Try pasting a direct YouTube URL instead."
                    : message,
                },
                { status }
            );
        }

        const items: YoutubeApiItem[] = Array.isArray(data?.items) ? data.items : [];
        const results: YoutubeSearchResult[] = items
            .filter((item) => Boolean(item.id?.videoId))
            .map((item) => {
                const thumbs = item.snippet?.thumbnails;
                const thumbnail =
                    thumbs?.high?.url || thumbs?.medium?.url || thumbs?.default?.url || 'https://i.ytimg.com/vi/${item.id!.videoId}/hqdefault.jpg';

                return {
                    videoId: item.id!.videoId!,
                    title: decodeHtmlEntities(item.snippet?.title || "Untitles Track"),
                    channelTitle: decodeHtmlEntities(item.snippet?.channelTitle || "Unknown Artist"),
                    thumbnail,
                };
            });

        return NextResponse.json({results});
    } catch (error) {
        console.error("Error fetching YouTube search results:", error);
        return NextResponse.json(
            { error: "Failed to fetch YouTube search results." },
            { status: 502 }
        );
    }
}