# YT Jam

Listen to YouTube together in real time. Create a jam room, share the invite link, and everyone in the room hears the same track at the same moment. Anyone can add songs to a shared queue and upvote what should play next.

## Features

- **Jam rooms**: create a room with a 6-character code, or join one by entering its code.
- **Synced playback**: play, pause, seek and skip stay in sync for every listener.
- **Search or paste**: search YouTube from inside the app, or paste a YouTube link or video ID.
- **Voted queue**: the most upvoted track plays next. Ties go to whichever track was added first.
- **Host controls**: the room creator can let everyone control playback, or limit it to the host.
- **Live listener list**: shows who is online right now and which person is the host.

## Tech stack

- [Next.js](https://nextjs.org) 16 (App Router) with React 19 and TypeScript
- [Tailwind CSS](https://tailwindcss.com) 4
- [Firebase Realtime Database](https://firebase.google.com/docs/database) for rooms, playback state, queue and presence
- [YouTube IFrame Player API](https://developers.google.com/youtube/iframe_api_reference) for playback
- [YouTube Data API v3](https://developers.google.com/youtube/v3) for search
- [Lucide](https://lucide.dev) icons

## Getting started

### Prerequisites

- Node.js 20 or newer
- A Firebase project with a **Realtime Database**
- A Google Cloud API key with **YouTube Data API v3** enabled

### 1. Install dependencies

```bash
git clone https://github.com/mirzabadrul/music-jam.git
cd music-jam
npm install
```

### 2. Set up environment variables

Copy the template and fill in your own values:

```bash
cp .env.example .env.local
```

On Windows PowerShell, use `Copy-Item .env.example .env.local`.

| Variable | Where to find it |
| --- | --- |
| `YOUTUBE_API_KEY` | Google Cloud Console, under **APIs & Services > Credentials** |
| `NEXT_PUBLIC_FIREBASE_*` | Firebase Console, under **Project settings > General > Your apps > Web app config** |

`YOUTUBE_API_KEY` is only used on the server, by the search API route, so it never reaches the browser. The `NEXT_PUBLIC_FIREBASE_*` values are included in the browser bundle. That is normal for Firebase, which is why your database security rules matter (see [Security](#security)).

`.env.local` is ignored by git. Never commit real keys.

### 3. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), create a room, then open the invite link in a second browser or a private window to join as another listener.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |

## Project structure

```text
src/
├── app/
│   ├── page.tsx                  # Lobby: set your name, create or join a room
│   ├── room/[roomId]/page.tsx    # Jam room: player, search, queue, listeners
│   └── api/youtube/search/
│       └── route.ts              # Server-side YouTube search (keeps the API key private)
├── components/
│   ├── YoutubePlayer.tsx         # YouTube player that syncs with the room's playback state
│   ├── SearchPanel.tsx           # Search YouTube or paste a link to add a track
│   └── QueueList.tsx             # Upcoming tracks with upvote and remove buttons
├── lib/
│   └── firebase.ts               # Firebase app and Realtime Database setup
└── types/
    └── jam.ts                    # Shared types and the YouTube link parser
```

## How it works

Each room is stored in the Realtime Database under `rooms/{roomId}`:

```text
rooms/{roomId}
├── metadata       # hostId, allowGuestControls, createdAt
├── playback       # videoId, title, thumbnail, addedBy, isPlaying, currentTime, updatedAt
├── queue/{itemId} # videoId, title, thumbnail, addedBy, addedByName, addedAt, upvotes
└── participants/{userId}  # name, online, lastSeen
```

To keep listeners in sync, the room stores *when* playback last changed rather than streaming the current position. Each browser works out where the track should be:

- If paused, the position is `currentTime`.
- If playing, the position is `currentTime` plus the seconds since `updatedAt`.

If a listener's player drifts more than 2 seconds from that position, it seeks to catch up.

Users don't sign in. Each browser gets a random user ID and a display name, both saved in `localStorage`. Firebase's `onDisconnect` marks a listener as offline when they close the tab.

Browsers block autoplay with sound, so each listener has to click once in the player to turn the audio on.

## Security

The app doesn't use Firebase Authentication, so the database rules are the only thing protecting your data. Firebase's test-mode rules allow anyone to read and write your whole database and expire after 30 days. Before sharing the app publicly, write rules that at least limit access to the `rooms` path, and keep an eye on usage in the Firebase Console.

## Known limitations

- The YouTube Data API has a daily quota, and each search uses a large share of it. When the quota runs out, search stops working until it resets, but pasting a YouTube link still works.
- When a track ends, every open browser tries to start the next one. With several listeners, a track can occasionally be skipped.
- Host status is tied to the browser that created the room. Clearing site data or switching browsers loses it.

## Deployment

The app can be deployed to [Vercel](https://vercel.com/new) or any host that runs Next.js. Add the same environment variables from `.env.local` to your hosting provider's settings.
