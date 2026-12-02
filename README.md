# PERIGEE

Open-world 3D space flight and combat game, built with Next.js 15, React 19 and Three.js. The game engine lives in `src/game/` and the screens and HUD are in `src/components/`.

You need [Bun](https://bun.sh) installed to run the project locally. The game calls no external APIs, so it needs no environment variables.

## Preview the game

**On your phone (hosted link, recommended):**

1. Go to [vercel.com/new](https://vercel.com/new) and sign in with GitHub.
2. Import the **Perigee** repository and click **Deploy**. Vercel detects Next.js and `bun.lock` on its own.
3. Open the link Vercel gives you. Every push to `main` updates it, and each branch or pull request gets its own preview link.

**On your computer (fastest for iterating):**

```bash
bun install
bun dev
```

Then open http://localhost:3000. Changes reload automatically.

To check the production build locally, run `bun run build` and then `bun start`.

## Tests

```bash
bun test src/game
```
