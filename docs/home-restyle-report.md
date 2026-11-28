# Ron1n Wallet Home Restyle — Report

No commit or push was made. Working tree still has uncommitted changes for review.

## Files changed

- `src/theme/ron1nTheme.ts` — added `Ron1nGradients.sapphireRadialStops` (two color stops, no new colors).
- `src/components/Ron1nScreen.tsx` — swapped the shared page background from a linear-gradient approximation to a true radial gradient.
- `src/components/Ron1nRadialBackground.tsx` (new) — renders that radial gradient via `react-native-svg` (already a dependency; no new dependency added, since `expo-linear-gradient` has no radial mode).
- `src/screens/WalletScreen.tsx` — restyled/re-laid-out per Step 2 (see below). No navigation, service, or business-logic files touched.

No other screen or shared component used by other screens was modified — `Ron1nAssetCard`, `Ron1nTabBar`, `Ron1nShellTabBar`, `Ron1nScreenHeader`, and every service file are untouched.

## Tokens added

All seven tokens the brief asked for (`abyss`, `obsidian`, `sapphireSurface`, `sapphireSurfaceLight`, `sapphireModal`, `borderSky`, `borderSkyStrong`) already existed from an earlier restyle pass — nothing new needed there. The one addition this pass: `Ron1nGradients.sapphireRadialStops`, so the page background could become a true radial gradient (the existing `sapphireApp` token was a 3-stop linear gradient, not radial) without inventing new color values — it reuses the existing `obsidian`/`abyss` tokens as its two stops.

## Layout order as built (top to bottom)

1. Header — brand wordmark only ("SHOGUN WALLET" / "RON1N SECURITY LAYER"). The refresh and settings icon buttons that used to sit on the right are gone from here.
2. Hero card — unchanged kicker/balance/body copy, plus three additions: an address-copy pill (first held asset's address, using the same `expo-clipboard` call `ReceiveModal` already uses), a delta badge + sparkline sourced from Syndicate's existing 4h candle data for that same first asset (see "Sparkline" below), and the existing two metric tiles.
3. Controls row (new) — directly below the hero, above quick actions, holding the privacy-mode toggle (relocated from its old standalone banner, exact same `togglePrivacyMode` handler) and the refresh button (relocated from the header, exact same `loadWalletAssets` handler), plus a caption showing "PRIVACY MODE ON" / "LIVE SYNC AVAILABLE" / a last-updated time — the same three strings the old banner showed, just smaller and here instead.
4. Quick actions row — same 5 slots, same order, same labels, same behavior (Send/Receive/Security enabled, Swap/Card disabled stubs). Send's icon badge now fills with the shared `primaryButton` neonPurple gradient instead of a flat white tint, matching the "primary CTA = neonPurple" rule.
5. *(Segmented control: skipped — see below)*
6. Asset list — unchanged `Ron1nAssetCard` rows (not modified at all), under the same "YOUR CRYPTO" section header and SYNC button.
7. Sync status card and the "WHY SENDING FEELS SLOWER" strip — untouched, same position.
8. Bottom nav (`Ron1nTabBar`) — not modified. It already matched the brief's floating-dock spec (60px height, neonPurple+glow active state, muted inactive) from the earlier restyle pass.

## Reference elements skipped, and why

Per your answers to the three clarifying questions:

- **Segmented Assets/Vaults/Activity-style control** — skipped entirely. There's no sub-tab concept scoped to this screen (Assets/Activity are separate top-level tabs sibling to Wallet), and building one would mean restructuring navigation, which the brief also says to preserve exactly. Home goes straight from quick actions to the asset list, per your "balance and buttons in the center, live crypto data below that" description.
- **Live price / % change / mini-sparkline per asset row** — skipped. `Ron1nAssetCard` keeps exactly the fields it already had (name, symbol, address, crypto balance, tx count, status, RECEIVE/ROTATE badges). No price, change, or sparkline was added to it.
- **Network selector pill, notification bell** — skipped, like Card/Vaults/the theme switcher. Neither exists anywhere in the app today (confirmed by searching the whole `src/` tree), so nothing was faked.
- **Card, Vaults/staking, VIP card, MEV toggle, theme switcher, Market Pulse view** — skipped, as instructed. None of these were added.

## The one feature-adjacent addition, flagged explicitly

The hero sparkline + delta badge didn't exist on this screen before. Per your choice ("4h only, no new UI"), it now shows the **first held asset's** existing 4h candle data (same `SyndicateMarketService.loadCandles('4h')` call Syndicate itself uses, same trend/delta math as Syndicate's `trendFromCandles`) — labeled with that asset's symbol ("BTC · Past 4h", not "Portfolio"), since there's no portfolio-value-over-time series anywhere in the app and I didn't want to invent one or mislabel a single asset's trend as the whole portfolio's. If the balance above it and the chart below it refer to different things, that's worth a second look before this ships — flagging it here rather than burying it.

Also flagged in the earlier label-diff: the quick-action row has 5 slots (3 live + 2 disabled stubs), not 3, so it stayed a wrapping grid rather than becoming 4 even CSS-grid columns like the reference.

## Label diff result

Every label from `docs/ron1n-label-inventory.md` is still present verbatim in `WalletScreen.tsx`, confirmed by direct grep against the file: SHOGUN WALLET, RON1N SECURITY LAYER, TOTAL BALANCE, ASSETS HELD, PRIVACY MODE, PRIVACY MODE ON, LIVE SYNC AVAILABLE, SEND, RECEIVE, SECURITY, SWAP, CARD, YOUR CRYPTO, SYNC STATUS, NO WALLET YET, WHY SENDING FEELS SLOWER. No label text changed.

## Verification

- `npx tsc --noEmit` — clean, both before and after every edit.
- No test suite exists in this repo (`npx jest` found zero test files) — nothing to regress against; noting this rather than claiming a baseline that doesn't exist.
- `git diff --stat` — only `ron1nTheme.ts`, `Ron1nScreen.tsx`, the new `Ron1nRadialBackground.tsx`, and `WalletScreen.tsx` changed. No service/navigation/logic file touched.
- Grepped the three changed/added files for hardcoded hex or rgba outside the theme — zero matches; every color goes through a `Ron1nColors`/`Ron1nGlass`/`Ron1nGradients` token (including tint strings like `` `${Ron1nColors.neonGreen}26` ``, which compose an existing token, not a new raw color).
- No new npm dependency was added — the radial gradient uses `react-native-svg`, already in `package.json`.

## Device checklist (for you to run — I can't launch Expo/a simulator from here)

- [ ] Hero shows balance, address pill copies the right address, delta badge + sparkline render (or gracefully don't, if candle data is empty) for the first held asset
- [ ] Controls row sits directly under the hero and above quick actions
- [ ] Quick actions open the same screens/modals as before (Send screen, Receive modal, Security screen); Swap/Card stay disabled
- [ ] Assets list renders below quick actions with no segmented control; SYNC button still works
- [ ] Every bottom tab (Wallet/Send/Activity/Settings) still navigates
- [ ] Privacy toggle (now in the controls row) still masks the hero balance exactly as before
- [ ] Send, Receive, and Swap flows complete end to end (Swap stays a disabled stub, as before)
- [ ] Biometric gating still applies on Send
- [ ] No layout jump on load (radial background renders immediately, same as the old gradient)
