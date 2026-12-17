# Deploy & Live Pushes

## Standing rule (user-authorized 2026-12-18)

Whenever the user asks for an update to this app, ship it live in the same
session: build → commit → `git push origin main` → verify the live bundle.
The user explicitly overrode the default "never push to main" git preference
for this workspace. Do not leave finished work on a feature branch.

## How it works

- Repo: `nl7777-netizen/Pantry`; the site deploys from `main`.
- `.github/workflows/deploy.yml`: on push to `main` → `npm ci` →
  `npm run build` (with `GITHUB_PAGES=true`, which sets the `/Pantry/` base
  path) → deploy to GitHub Pages.
- Live site: https://nl7777-netizen.github.io/Pantry/
- Deploys finish in roughly 30–90 seconds.

## Verify the new build is live

The bundle hash changes every build, so compare hashes and grep for a string
from the newest change:

```pwsh
$html = (Invoke-WebRequest -Uri 'https://nl7777-netizen.github.io/Pantry/' -UseBasicParsing).Content
$bundle = ([regex]::Match($html, 'src="([^"]+\.js)"')).Groups[1].Value
$js = (Invoke-WebRequest -Uri ("https://nl7777-netizen.github.io" + $bundle) -UseBasicParsing).Content
$js.Contains('<a string from the latest change>')
```

Poll every ~30s until the bundle name changes.

## Gotchas

- Browsers and the installed PWA cache the shell + bundle: users should
  hard-refresh (Ctrl+Shift+R); installed PWAs update on next open.
- The live bundle hash differs from a local `dist` build because CI sets
  `GITHUB_PAGES=true` (different base path), even for identical source.
- PowerShell reports git's stderr as errors (`exit code: 1` with
  RemoteException) — check the actual output text before assuming failure.
