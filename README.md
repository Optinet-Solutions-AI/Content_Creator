# Content creator

Make short vertical video ads by copying one you like, with every frame approved before any video is paid for.

The flow for each video:

1. **Shot list.** A reference video (or a written idea) is broken into shots. You edit what each shot shows.
2. **Frames.** One still per shot, made by an image model from your product photos. Approve each, or say what to change. A redo costs cents.
3. **Draft.** Each approved frame becomes a low-resolution clip, to judge movement and pace.
4. **Final.** The same frames again at full quality, then joined into one video with your logo.

The cost of each step is shown on its button before it runs.

## Run it

```bash
npm install
npm run dev
```

With no keys set it runs on local files (`.data/`), with placeholder frames and free "moving stills" clips, so the whole flow can be tried at no cost.

## Connect the real services

Copy `.env.example` to `.env.local` and fill in what you have. Each video maker is paid directly with its own key. The Models page in the app shows which are connected and what each costs.

For Supabase, run `supabase/migrations/0001_init.sql` in the SQL editor, add the two Supabase values to `.env.local`, and create users under Authentication in the dashboard.

## Deploy to Vercel

1. Import the GitHub repository in Vercel. No build settings need changing.
2. Under Settings, Environment Variables, add every line from your `.env` that has a value. Supabase is required there: Vercel has no disk to fall back on.
3. Deploy, then sign in with a user created in the Supabase dashboard.

Uploads go from the browser straight to Supabase Storage, so they are not limited by Vercel's 4.5 MB request cap. Supabase's own cap applies instead (50 MB a file on the free plan).

## Where things are

| Path | What it holds |
|---|---|
| `src/lib/models.ts` | The model list and prices |
| `src/lib/pipeline.ts` | The four steps |
| `src/lib/providers/` | One adapter per outside service (video, frames, reading a video) |
| `src/lib/store/` | Database and file storage: Supabase, or local files |
| `src/components/Studio.tsx` | The storyboard screen |

## Not built yet

- The Mac mini worker. The model is listed and the `jobs` table has a `queued` state ready for it.
- Finding ads to copy (ad library search) and reading a business from its website.
- Scheduling and posting to social accounts.
- Sound, and burning the on-screen text into the video.
