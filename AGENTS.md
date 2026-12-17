# Pantry App — workspace instructions

Offline-first React PWA (Vite + Tailwind + Dexie/IndexedDB), deployed to
GitHub Pages from `main` (`.github/workflows/deploy.yml`).
Live site: https://nl7777-netizen.github.io/Pantry/

## Standing rule — ship updates live (user-authorized 2026-12-18)

Whenever the user asks for an update or change to this app, ship it live in
the same session. Never leave finished work on a feature branch:

1. `npm run build` must pass.
2. Commit (Conventional Commits; one commit per logical change).
3. `git push origin main` — the user explicitly authorized pushing to `main`
   in this workspace, overriding the default "never push to main" git
   preference.
4. Verify the live bundle actually changed (recipe in
   `vault/Deploy & Live Pushes.md`).

## Memory

This workspace keeps an Obsidian-style vault in `vault/` — start at
`vault/Home.md` (deploy, architecture, verification, dated changelog).
At the end of any significant session, append a short entry to
`vault/Changelog.md` and commit it so the next session has continuity.
