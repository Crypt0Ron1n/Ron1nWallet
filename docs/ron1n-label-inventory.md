# Ron1n Wallet — Current Label Inventory (Step 0, before the restyle)

Captured from the live source tree before any Step 1+ edits. Scope: the
Wallet "home" screen (`WalletScreen.tsx`) and the shared navigation chrome
around it.

## Brand wordmark / header

- `WalletScreen.tsx` header (`Ron1nScreenHeader`): title **"SHOGUN WALLET"**, subtitle **"RON1N SECURITY LAYER"**.
- Startup loading screen (`App.tsx`): **"RON1N SYNDICATE"** / "SECURE WALLET INITIALIZING" / "LOADING SECURE VAULT".
- Loading state inside `WalletScreen.tsx` itself: **"OPENING SHOGUN VAULT"**.
- Header right-side controls (current): a refresh icon button and a settings icon button (no network pill, no privacy toggle, no notification bell in the header today).

## Outer shell tabs (`Ron1nShellTabBar.tsx`) — NOT a bottom dock, renders above content

- **Syndicate** (icon: aperture)
- **Shogun** (icon: wallet) — this is the tab that contains the inner Wallet-home tabs below
- **Security** (icon: shield-checkmark)

## Inner bottom tab dock (`Ron1nTabBar.tsx`) — floating dock, 60px height, already matches the reference's visual pattern (active = neonPurple icon + white label + glow; inactive = muted, no glow)

Visible routes (a subset of all registered routes — see note below):
- **Wallet**
- **Send**
- **Activity**
- **Settings**

Registered but NOT shown in this bar (reachable only via in-screen buttons): **Assets**, **Security** (promoted to the outer shell instead), **AssetProtection**, **Disclosures**.

## Hero card (current `WalletScreen.tsx` content — no chart/sparkline today)

- Kicker label: **"TOTAL BALANCE"**
- Balance figure (USD, computed)
- Body copy (one of): "Turn off Privacy Mode to see your total balance.", "Syncing your balances…", "Across N assets — M not priced yet", "Across N assets, held locally — self-custody"
- Two metric tiles: **"ASSETS HELD"** (count) and **"PRIVACY MODE"** (ON/OFF)

No sparkline, no timeframe pills, no delta/percent-change badge exist on this screen today.

## Quick actions row (current — 5 slots, not 3)

1. **SEND** — "Review, then approve" (enabled, navigates to Send)
2. **RECEIVE** — "Share your address" (enabled, opens Receive modal)
3. **SECURITY** — "Checks & protection" (enabled, navigates to Security)
4. **SWAP** — "Coming soon" (disabled stub)
5. **CARD** — "Coming soon" (disabled stub)

## Privacy / mode row (currently its own section below quick actions, NOT in the header)

- **"PRIVACY MODE ON"** / **"LIVE SYNC AVAILABLE"** title, with a caption line
- Eye icon toggle button (privacy on/off) — this IS the privacy toggle; there is no separate header instance of it

## Asset list section

- Section title: **"YOUR CRYPTO"**, caption "Balances and addresses across every supported chain."
- **"SYNC"** / "SYNCING" button
- Each row (`Ron1nAssetCard`): asset name, symbol, shortened address, crypto balance + symbol, transaction count, status text (Funded / No balance / Not activated / Sync issue / Not synced), optional security label, **RECEIVE** badge, optional **ROTATE** badge. No live USD price, no % change, no mini sparkline on these rows today.
- Empty state: **"NO WALLET YET"** / "Set up or restore your Shogun wallet to see your balances and addresses here."

## Sync status card (conditional)

- **"SYNC STATUS"** label, "Last synced: …", **"ALL PROVIDERS OK"** badge, or a list of per-asset issue rows tagged **BALANCE**/**HISTORY**.

## Security strip (bottom of scroll)

- **"WHY SENDING FEELS SLOWER"** / explanatory body copy.

## Syndicate screen timeframes (separate screen, NOT currently on Home)

- Type supports `5m` / `15m` / `4h` / `24h`, but as of the most recent commit ("simplify Syndicate to 4h only"), the UI currently hardcodes and only exposes **4h** — 5m/15m/24h selector buttons were deliberately removed from the UI (the code comment explicitly says so). This is the ONLY place timeframe labels exist in the app at all today.

## Not found anywhere in the current app (checked by search, zero matches)

- A network selector / chain-switcher pill
- A notification bell or notification badge
- A segmented Assets/Vaults/Activity-style sub-tab control scoped to one screen
- Live USD price or % change rendered per-asset in a list row
