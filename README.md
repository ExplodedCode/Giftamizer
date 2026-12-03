# Giftamizer

Giftamizer is a site that allows users to create, share, and fulfill gift lists with friends and family. 

Check out the [developer documentation](./docs/index.md).

## Local development

This repo is the frontend only — `npm start` runs it at http://localhost:3001,
talking to the [Giftamizer-Supabase](https://github.com/ExplodedCode/Giftamizer-Supabase)
backend (Kong gateway) at http://localhost:8000 over CORS. See
[docs/local-setup.md](./docs/local-setup.md) for the full setup.

## Mobile apps

The same code also ships as iOS and Android apps, wrapped with Capacitor. They
add sign in with Apple and Google, links that open the app, sharing a link into
Giftamizer from other apps, push notifications, and web updates over the air
without a store release. See [docs/mobile.md](./docs/mobile.md) for building,
signing, push and releasing. The backend pieces they need (push and update
functions) are described in the Giftamizer-Supabase README.
