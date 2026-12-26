> **Use of AI:** Giftamizer is developed by me (a human), with assistance from AI, primarily Claude Code, to help me write, clean up, document, and review the code. That doesn't mean the app is generated on autopilot or "vibe coded". Nothing goes out until I've read it, tested it, and decided it belongs. AI is what lets one person keep up this pace, and I think it's important to disclose that.

---

<p align="center">
  <a href="https://giftamizer.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="artwork/logo/logo-white.png">
      <img src="artwork/logo/logo.png" alt="Giftamizer" width="360">
    </picture>
  </a>
</p>

<p align="center">
  Wishlists you can share with family and friends, so nobody ends up with two of the same gift.
</p>

<p align="center">
  <a href="https://giftamizer.com"><b>giftamizer.com</b></a>
  &nbsp;·&nbsp;
  <a href="https://play.google.com/store/apps/details?id=com.giftamizer.giftamizer">Google Play</a>
  &nbsp;·&nbsp;
  <a href="https://www.youtube.com/watch?v=1qkf98fRIek">Watch the video</a>
</p>

---

Giftamizer is a free gift registry for the people you actually buy presents for. You put the things you'd like on your list, share it with a group, and everyone else can mark what they're getting. You never see who claimed what on your own list, so the surprise is safe. It also runs your Secret Santa draw.

<p align="center">
  <a href="https://www.youtube.com/watch?v=1qkf98fRIek">
    <img src="promo/youtube-thumbnail.jpg" alt="Watch the Giftamizer video on YouTube" width="720">
  </a>
  <br>
  <sub>Click to watch on YouTube</sub>
</p>

## What you can do

**Build your wishlist**

- Paste a link from a store and the name, photos and price fill in for you
- Add sizes, colors, notes and extra photos so people get exactly the right one
- Drag items into the order you want them

**Organize with lists**

- Make separate lists for birthdays, Christmas or anything else
- Pick which groups can see each list
- Run lists for your kids or pets from your own account, no extra sign-ups

**Share with groups**

- Create a group for your family, your friends or your book club
- Invite people by name, email or a link

**Claim gifts without spoiling anything**

- Mark a gift as planned or purchased so nobody else buys it
- The person the gift is for never sees that it's been claimed
- Everything you claim lands on your own shopping list automatically

**Secret Santa**

- Pick a date, set exclusions (so partners don't draw each other) and draw names
- Kids on your account can join the draw too

**And the rest**

- A feed of what's changed in your groups, with filters
- Notifications, including push notifications in the apps
- Archive and trash for old items
- Light and dark themes, and snowfall in the winter if you want it
- Download all your data or delete your account from your account page

## Screenshots

<table>
  <tr>
    <td><img src="promo/google-play/screenshots/01-wishlist.png" alt="Your wishlist" width="200"></td>
    <td><img src="promo/google-play/screenshots/02-paste-a-link.png" alt="Paste a link to add a gift" width="200"></td>
    <td><img src="promo/google-play/screenshots/03-lists.png" alt="Lists" width="200"></td>
    <td><img src="promo/google-play/screenshots/04-groups.png" alt="Groups" width="200"></td>
  </tr>
  <tr>
    <td><img src="promo/google-play/screenshots/05-claim.png" alt="Claim a gift" width="200"></td>
    <td><img src="promo/google-play/screenshots/06-no-spoilers.png" alt="No spoilers" width="200"></td>
    <td><img src="promo/google-play/screenshots/07-shopping-list.png" alt="Shopping list" width="200"></td>
    <td><img src="promo/google-play/screenshots/08-secret-santa.png" alt="Secret Santa" width="200"></td>
  </tr>
</table>

## Getting it

- **On the web:** go to [giftamizer.com](https://giftamizer.com) and sign up. It works on phones too, and you can add it to your home screen.
- **Android:** [get it on Google Play](https://play.google.com/store/apps/details?id=com.giftamizer.giftamizer).
- **iPhone:** the App Store release is on its way. Until then the website works fine in Safari.

Your lists and groups are the same everywhere, so you can switch between the website and the app whenever you like.

---

## For developers

This repo is the frontend: the website and the iOS and Android apps, all from one codebase. The backend lives in [Giftamizer-Supabase](https://github.com/ExplodedCode/Giftamizer-Supabase) and is a self-hosted Supabase stack (Postgres, Auth, Storage, Realtime and Edge Functions behind Kong).

### Stack

|         |                                                                                                                                          |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| UI      | React 19, TypeScript, Vite                                                                                                               |
| Styling | Tailwind CSS 4, Radix UI primitives, lucide icons                                                                                        |
| Data    | Supabase JS client, TanStack Query (cached to storage for offline use)                                                                   |
| Editor  | Tiptap for rich-text item notes and emails                                                                                               |
| Mobile  | Capacitor 9: native sign-in with Apple and Google, push via Firebase Cloud Messaging, share-to-app, deep links, over-the-air web updates |
| Hosting | Static build served by nginx in Docker                                                                                                   |

### Running it locally

You need Docker and Node. Windows works natively, no WSL needed.

1. Start the backend from a checkout of [Giftamizer-Supabase](https://github.com/ExplodedCode/Giftamizer-Supabase):

    ```sh
    cp .env.example .env
    ./run.sh dev up        # or .\run.ps1 dev up on Windows
    ```

    That puts the API at http://localhost:8000. Sign-up and password emails are caught by Inbucket at http://localhost:9000. The backend README explains how to seed test data.

2. Start the frontend from this repo:

    ```sh
    cp .env.example .env
    npm install
    npm start
    ```

    Open http://localhost:3001.

The full walkthrough, including the dev-only Switch User panel for jumping between test accounts, is in [docs/local-setup.md](docs/local-setup.md).

### Scripts

| Command                                         | What it does                                                |
| ----------------------------------------------- | ----------------------------------------------------------- |
| `npm start`                                     | Dev server on port 3001, reachable from your LAN            |
| `npm run build`                                 | Type-check and build to `build/`                            |
| `npm run mobile:android` / `mobile:ios`         | Build, sync with Capacitor and open Android Studio or Xcode |
| `npm run mobile:android:dev` / `mobile:ios:dev` | Same, as a development build                                |
| `npm run ota:publish`                           | Build and publish an over-the-air update for the apps       |

Building, signing, push setup and store releases for the apps are covered in [docs/mobile.md](docs/mobile.md).

### Where things are

```
src/
  pages/        one file per screen (Items, Lists, Groups, Feed, ShoppingList, ...)
  components/   item cards, dialogs, Secret Santa, onboarding, and ui/ primitives
  lib/          platform checks, haptics, connectivity, the Supabase hooks
android/, ios/  Capacitor native projects (the iOS one includes a share extension)
promo/          the promo video, store screenshots and the scripts that make them
reporting/      a script that generates usage reports from the database
scripts/        build helpers and the OTA publisher
docs/           developer docs
```

### More docs

- [Local setup](docs/local-setup.md)
- [Mobile apps](docs/mobile.md)
- [Contributing](docs/contributing.md)
- [Security](docs/security.md)
- [Demo mode](docs/demo-mode.md)
- [Promo video and store assets](promo/README.md)

## License

Giftamizer is released under the [GNU GPL v3](LICENSE).
