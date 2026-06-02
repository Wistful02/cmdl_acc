# CMDL Accounting v0.1.0

First working release of CMDL Accounting, a personal accounting app with both a normal UI and a command-line workflow.

## Highlights

- Create and manage multiple accounts.
- Add, edit, delete, search, and sort ledger entries.
- Add entries through a guided modal or the command-line panel.
- Use friendly commands such as `spent 18 "noodles" today food`, `income 1200 paycheck`, `remove last`, `search coffee`, and `sortby amount desc`.
- View balance, entry count, and spending totals by all/year/month/week/day.
- Import and export account data.
- Toggle dark mode from Settings.
- Collapse the accounts sidebar for a compact workspace.
- Includes a default app icon and a local Mac app packaging workflow.

## Mac Download

Download the `CMDL Accounting-0.1.0-mac-arm64.zip` release asset, unzip it, and open `CMDL Accounting.app`.

This release is unsigned. On macOS, you may need to right-click the app and choose **Open** the first time.

## Notes

- Data is saved locally in Electron's app data directory.
- The Mac artifact is built for Apple Silicon (`arm64`).
- Signed and notarized builds are planned for a later release.
