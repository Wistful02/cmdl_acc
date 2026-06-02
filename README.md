# CMDL Accounting

A personal accounting app built with Electron. It has a normal entry form and a command-line panel that updates the same ledger instantly.

## Run

```bash
npm install
npm run dev
```

This starts Vite and opens the Electron app on macOS. The renderer is also available at `http://127.0.0.1:5173/` for browser testing.

## Build

```bash
npm run build
npm run package:mac
```

`npm run package:mac` creates a local runnable app at:

```text
release/mac-arm64/CMDL Accounting.app
```

Open it with Finder or:

```bash
open "release/mac-arm64/CMDL Accounting.app"
```

For an unsigned DMG/ZIP, run:

```bash
npm run package:mac:dmg
```

For a signed distributable DMG, run `npm run package:mac:signed` from Terminal with signing permissions available. On newer macOS versions, `com.apple.provenance` metadata can prevent codesigning unless the terminal app has the needed privacy permissions.

## GitHub Release

Commit the source code to GitHub, but do not commit generated app files from `dist/` or `release/`. Those folders are ignored because they are build artifacts.

Create the downloadable Mac ZIP:

```bash
npm install
npm run release:mac:zip
```

This creates:

```text
release/CMDL Accounting-0.1.0-mac-arm64.zip
```

Publish it on GitHub:

1. Commit and push your code.
2. On GitHub, open the repo and go to **Releases**.
3. Click **Draft a new release**.
4. Create a tag such as `v0.1.0`.
5. Upload `release/CMDL Accounting-0.1.0-mac-arm64.zip`.
6. Publish the release.

Users can then download the ZIP, unzip it, and open `CMDL Accounting.app`. Because this first build is unsigned, macOS may require right-clicking the app and choosing **Open** the first time.

For future public releases, add an app icon, Apple Developer signing, notarization, and a GitHub Actions workflow that builds release artifacts automatically.

## Starter Commands

```text
add -45 coffee 6/2 food
spent 500 "rtx 5070" 6/1 aux
income 1200 paycheck today work
remove last
remove <entry-id>
update <entry-id> amount=-30 item="new name" cat=food date=2026-06-02 comment="optional"
search coffee
sortby amount desc
sortby date | grep food
help
clear
```

Data is saved automatically to Electron's app data directory. In a regular browser, the same UI falls back to `localStorage` for testing.
