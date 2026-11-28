# Reference → App Element Mapping (Step 0.3)

Comparing `docs/reference/style-reference.html` (Shogun Wallet mockup) against
the current app, before any Step 1+ edits.

## Elements with NO real counterpart — explicitly out of scope per the task's own DO-NOT-ADD list

| Reference element | App counterpart |
|---|---|
| Card / VIP card (sheet 4, "Shogun Sapphire VIP") | None — `WalletScreen`'s CARD quick action is a disabled "Coming soon" stub only |
| Vaults / staking (sub-tab 1, "Shogun Dynasty Staking", "Lido Liquid Restaking") | None |
| MEV Blocker Shield toggle | None |
| 3-option cyber theme switcher ("Command Center") | None |
| Market Pulse view (global cap / gas gwei tiles, market watchlist) | None |
| Notification bell + badge | None anywhere in the app |
| Network selector pill (Ethereum/Solana/Arbitrum/Base cycling) | None anywhere in the app |

These are confirmed absent by searching the whole `src/` tree, not just this
screen — skipping all of them per the task's explicit instruction.

## Elements with a real counterpart — straightforward to restyle in place

| Reference element | App counterpart |
|---|---|
| Header brand wordmark | `Ron1nScreenHeader` title/subtitle ("SHOGUN WALLET" / "RON1N SECURITY LAYER") |
| Hero balance figure | `WalletScreen`'s `heroBalance` text |
| Quick action row | `WalletScreen`'s 5-slot action row (Send/Receive/Security enabled, Swap/Card disabled) |
| Bottom floating nav dock | `Ron1nTabBar` — already a floating dock at 60px with the reference's exact active/inactive visual language (neonPurple+glow vs muted) |
| Bottom sheets (Send/Receive) | `SendScreen` (full screen, not a sheet) and `ReceiveModal` (already a modal) |
| Privacy toggle (eye icon) | `WalletScreen`'s mode-row eye button — exists, just not in the header |

## Elements the task assumes exist on Home but do NOT — needs your call before I touch layout

| Reference element | What the task says | What's actually true today |
|---|---|---|
| Hero sparkline + timeframe pills | "Sparkline with the existing data and the app's existing timeframes (5m, 15m, 4h, 24h)" | `WalletScreen` has no chart of any kind. A timeframe-aware candle/line chart exists only on the separate **Syndicate** screen (different top-level shell tab), and even there, the most recent commit deliberately removed 5m/15m/24h from the UI, leaving only 4h hardcoded. 5m/15m/24h are not currently reachable anywhere in the live UI. |
| Segmented Assets/Vaults/Activity-style sub-tab control | "Segmented control: the app's existing sub-tabs. Default selection is the first tab (Assets)" | No segmented control scoped to a single screen exists. `Assets` and `Activity` are full separate top-level tabs in `AppTabs` (sibling to Wallet), not sub-tabs of the Wallet screen. |
| Per-row live price + % change + mini sparkline in the asset list | "Use the existing live price data source" | `Ron1nAssetCard` (the asset list row component) shows address, crypto balance, transaction count, and status — it does not render a live USD price or % change at all. A live USD price *total* exists (the hero balance, via `PriceService`), but not per-row. |

The three rows above are where matching the reference literally would mean
either pulling a different screen's feature onto Home (sparkline/timeframes),
restructuring navigation (collapsing Assets/Activity into an in-page segmented
control), or adding new per-row data wiring (live price/change on asset rows)
— each of which risks crossing the task's own stop condition ("matching the
reference would change an existing label or add a feature: stop and report").
Flagging these now, before Step 1.
