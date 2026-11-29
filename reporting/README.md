# Database report

`generate-report.mjs` reads the whole Giftamizer database and writes one HTML file, styled like the site, with:

- **Totals**: users, items, lists, separate lists and groups.
- **New in the last 30 days**: users, items and groups.
- **Connections**: an interactive graph of how people connect through their groups.
- **Network insights**: communities, the most-connected people, and the people who hold communities together.
- **Analytics**:
  - growth by month
  - active users and sign-up methods
  - gifting (claims, photos, links, stores)
  - leaderboards
  - feature adoption
  - invites and Secret Santa
  - data-health checks

## Run it

Needs Node 18 or newer and nothing else. There are no npm dependencies.

```powershell
node reporting/generate-report.mjs
```

It asks for two things:

| Prompt | Enter |
| --- | --- |
| `SUPABASE_URL` | The API gateway. Press Enter for `https://gift-api.trowbridge.tech`, or type `http://localhost:8000` for the local stack. |
| `SUPABASE_SERVICE_KEY` | `SERVICE_ROLE_KEY` from the backend's `.env`. What you type is masked. Anon keys are refused, because row-level security would hide most rows and the numbers would be wrong. |

The report is written to `reporting/output/giftamizer-report-YYYY-MM-DD-HHmm.html`, and the path is printed at the end. Open it in any browser. It works offline: a Content-Security-Policy blocks every network request from the page.

## What it reads

It only reads. Every table is read through the Supabase REST API (PostgREST), 1,000 rows at a time. Auth users come from the GoTrue admin API (`/auth/v1/admin/users`). The column lists are kept to what the report needs (see `tableSpecs()` in `generate-report.mjs`).

Never read:

- **Secret Santa drawings.** Only `secret_santa->>status`, `->>name` and `->>date` are selected.
- **Who claimed an item.** `items_status` is read as `item_id,status` only.
- **Email addresses on pending email invites.** `external_invites` is read as `group_id,created_at`.
- **Item descriptions.**

Shopping-list items, the private off-list gifts people track for others, are counted but never listed.

If an optional source can't be read (`item_images`, `external_invites`, `activity`, or Auth users), the report is still written. It lists the problem at the top and marks the sections that depend on it.

## Privacy

The report contains people's names and email addresses. `reporting/output/` is git-ignored. Keep the files private and delete them when you are done. The key is used only for the requests and is never saved or printed.

## Definitions

| Term | Meaning |
| --- | --- |
| Users | Rows in `profiles` (one per account) |
| Items | Wishlist items (`shopping_item IS NULL`), split into active, archived and in trash |
| Lists | Custom lists: not each user's Default list (`id = 'default'`, excluded by id because it can be renamed), and not separate lists |
| Separate lists | `child_list = true` ("Display separately in groups") |
| Groups | Rows in `groups`. Members are accepted memberships (`invite = false`); `invite = true` is a pending invite |
| New | Created in the last 30 days (`NEW_WINDOW_DAYS` in `generate-report.mjs`) |
| Last seen | The later of the last sign-in (Auth) and the person's latest activity-feed event |
| Community | People linked through shared groups (accepted memberships) |
| Bridge | A person whose removal would split their community into separate parts |

## Files

| File | Role |
| --- | --- |
| `generate-report.mjs` | Entry point: prompts, reads, builds, writes |
| `lib/prompt.mjs` | The URL prompt and the masked key prompt |
| `lib/supabase.mjs` | Paginated PostgREST reads, Auth admin users, key and URL checks |
| `lib/analytics.mjs` | Turns raw rows into the report model. Pure functions, no I/O |
| `lib/render.mjs` | Inlines CSS, JS, the Inter font, the logo and the data into one HTML file |
| `template/report.css` | The site's design tokens (copied from `src/index.css`) and component styles |
| `template/report.js` | Draws the page: tables, charts, theme toggle |
| `template/graph.js` | The force-directed connections graph |

## Troubleshooting

- **"rejected the key (HTTP 401/403)"**: the key belongs to another project, or it isn't the service role key.
- **The key prompt shows what you type**: Git Bash (mintty) can't hide input. Use PowerShell or Windows Terminal, or run `winpty node reporting/generate-report.mjs`.
- **"The Inter font was not found"**: run `npm install` in the repo root. Without it the report uses system fonts.
