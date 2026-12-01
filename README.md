# oDanilo.dev

Joguinhos e coisas do Dandan. Nx monorepo with a single Angular app (`apps/main`); each project is a page inside it.

| Route                   | Page                          |
| ----------------------- | ----------------------------- |
| `/`                     | Home (project grid)           |
| `/give-me-cute-animals` | give me cute animals          |

## Develop

Requires [Bun](https://bun.sh) (or run it via `npx bun`).

```sh
bun install
bun run start   # http://localhost:4200
bun run build   # output: dist/main/browser
bun run test    # unit tests (jest)
bun run e2e     # e2e tests (playwright)
```

## Adding a project

1. Create the page under `apps/main/src/app/pages/<project>/`.
2. Add it as a child of the project layout route in `apps/main/src/app/app.routes.ts` (gives it the header with the logo back to home).
3. Add a card to `projects` in `apps/main/src/app/pages/home/home.component.ts`.

Per-page extras: `FaviconService` (`apps/main/src/app/core`) swaps the favicon; give me cute animals also loads its own Google Tag Manager.

## Deploy (Vercel)

`vercel.json` holds the whole config: Bun install, `bun run build`, output `dist/main/browser`, and an SPA rewrite to `index.html`. Import the repo on Vercel with the repository root as the project root; no other settings needed.
