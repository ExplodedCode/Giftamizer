# Demo mode

Visitors can try Giftamizer from the landing page without an account ("Try the demo"). The demo runs entirely in the browser on sample data: nothing is sent to the backend, apart from the `url-metadata` lookup when someone pastes a store link (it reads the page and saves nothing). If the visitor then creates an account, what they made in the demo is offered to the new account.

## How it works

The app gets its Supabase client from `useSupabase().client`. In demo mode that client is a real supabase-js client whose `fetch` is answered in the browser (`src/lib/demo/client.ts`). supabase-js still builds every request, so the hooks, pages and dialogs don't know they're in a demo.

```
supabase-js request
  /rest/v1/<table>      → postgrest.ts   tables: select/embed/filter/order, insert/upsert/update/delete
  /rest/v1/rpc/<fn>     → rpc.ts         get_feed, save_*_order, search_profiles, ...
  /storage/v1/...       → storage.ts     pictures as Blobs (uploads) or URLs (samples)
  /functions/v1/<fn>    → functions.ts   url-metadata goes to the real backend; invites send nothing
  /auth/v1/...          → auth.ts        a session that never expires
```

| File | What it does |
| --- | --- |
| `flag.ts` | The only part loaded for everyone: is this tab a demo, marks the demo client, resolves demo pictures. |
| `DemoContext.tsx` | `useDemo()`: `isDemo`, `exit()`, `convert()`. |
| `session.ts` | Start, exit, keep for an account (`convertDemo`), resume, load a kept demo. Each switch reloads the page. |
| `db.ts`, `idb.ts` | The in-memory tables, saved to IndexedDB (`giftamizer-demo`) shortly after each change. |
| `schema.ts` | Primary keys and foreign keys (embedding, cascades). |
| `query.ts` | Parses PostgREST's `select`, filters and `order`. |
| `mutations.ts` | Every write, plus the database triggers the UI relies on (defaults, sort order, group owner, cascades, archive/trash switch-off). |
| `seed.ts` | The sample family and friends. |
| `importer.ts` | Brings the visitor's own work into a new account. |

Everything except `flag.ts` and `DemoContext.tsx` is loaded with `import()` only when a demo starts or a kept demo is waiting, so the main bundle doesn't grow.

Outside `lib/demo`, the demo touches:

- `index.tsx`: opens the demo client, skips the saved query cache and the connectivity monitor.
- `storageUrls.ts`: demo pictures are returned as they are, not signed.
- `useRealtime.tsx`: no subscriptions (there's no server to push changes).
- `Navigation.tsx` (`DemoBanner`, menu), `Account.tsx`, `WelcomeDialog.tsx`, `SignUp.tsx`, `Landing.tsx`, `DevAccountSwitcher.tsx`.
- `Routes.tsx`: `DemoImportGate` after sign-up.

## Lifetimes

- A demo lives in one tab: the session id is in `sessionStorage` (`giftamizer.demo`), the data in IndexedDB. Reloading keeps it. Closing the tab ends it, and its data is tidied up a day later.
- "Create free account" marks the demo as kept and puts its id in `localStorage` (`giftamizer.demo.pending`), so it survives a sign-up confirmation link opening in a new tab. A kept demo waits 7 days.
- "Back to the demo" on the sign-up page reopens a kept demo.

## Converting to an account

`DemoImportGate` asks once ("Add to my account" / "Start fresh"), and only to the account made for the demo, so an existing account never gets demo data:

- The sign-up form records the id of the account it creates (`giftamizer.demo.pending.user`), and only that account is offered the demo, including after an email confirmation opened in another tab.
- A Google or Apple sign-up can't record an id first, so then the account must have been created by this very sign-in (`last_sign_in_at` within two minutes of `created_at`, both server times) and not before the demo was kept.

It waits for the Terms dialog first, and the welcome dialog waits for it (`setDemoImportHold` in `flag.ts`), so the two never stack. After an import the demo's finished welcome comes over with the profile.

Only what the visitor made is copied: their items (with photos, list links, archived and favorite state, order), lists they created, groups they created (as owner, without the sample members), links between those lists and groups, and the profile settings they changed (bio, photo, features, start page, feed and email preferences, onboarding progress). A changed name pre-fills the sign-up form instead. Seeded rows are recorded when the demo starts (`DemoRecord.seeded`) and never copied. Claims, invites, shopping items for sample people and anything in Trash stay behind.

Rows keep their demo UUIDs, so a retry after a partial failure skips what is already there (`23505` counts as done). It uses the normal tables under the normal RLS: no backend changes.

## When you change the backend

The demo only knows what is reimplemented here, so a backend change may need a demo change too. In development builds an unknown table, RPC, filter operator or embed logs a `[demo]` warning.

- **New column**: nothing to do unless it needs a default or a trigger. Add those in `mutations.ts` (`withDefaults`, `updateRow`).
- **New table**: add its primary key to `schema.ts`, and its foreign keys to `RELATIONS` if it's embedded or should cascade.
- **New RPC**: add it to `rpc.ts`. Unknown ones return `null`.
- **New edge function**: add it to `functions.ts`. Unknown ones answer "Create an account to use this".
- **New RLS rule the UI depends on**: add it to `isVisible` in `postgrest.ts`.
- **New setting worth keeping on sign-up**: add the column to `PROFILE_FIELDS` in `importer.ts`.
- **Sample data**: edit `seed.ts`. Keep it to family and friends, with no brand names or product photos. Pictures go in `public/demo` (see its README).
