# Trading journal

- `index.html` is the journal app (single file, open it in a browser). It keeps its data in the browser's localStorage.
- `data/journal.json` is the full journal in the app's backup format: 21 trades (Aug to Dec 2026) with notes translated to English, mistakes mapped to the app's mistake tags, and all screenshots embedded.

## Open the journal

Live page (after GitHub Pages is turned on): https://averrtrades-tech.github.io/journal/

One-time setup: in the repo go to **Settings → Pages**, set **Source** to "Deploy from a branch", pick **main** and **/ (root)**, and save.

The page loads trades from `data/journal.json` every time it opens, again whenever you switch back to the tab, and every 2 minutes while open. When a new trade is committed to `main`, it shows up on its own, usually within a few minutes (GitHub Pages caches files for up to 10 minutes).

- Trades in the repo always win over the browser copy. Trades you add only in the browser stay in that browser until they are added to `data/journal.json`.
- Opening `index.html` straight from disk does not sync; use the live page, or **Restore backup** with `data/journal.json`.

## Mistake tags

The original mistakes (translated) are kept as a note on each trade, starting with "Mistakes noted". They map to the app's preset tags like this:

| Trade | Original mistakes (translated) | Tag(s) |
|---|---|---|
| ZEC short, 27/10 | Contrarian bias | No plan |
| BNB short, 04/11 | Revenge short; No sweep + MSB confirmation | FOMO, Early entry |
| ETH short, 17/11 | Impatience; LTF trendline makes no sense; Trade wasn't clear | FOMO, No plan |
| PUMP long, 21/11 | Impatience; Trading on the weekend; PUMP instead of BTC | Early entry, No plan |
| BTC short, 07/12 | Premature entry; Entry without thinking it through | Early entry, No plan |

## Backtest page
Menu → **Backtest** shows trades from the Bybit demo account (100k) with the same stats as the Dashboard, plus balance, return, max drawdown and profit factor. Trades come from `data/backtest.json`, which the alerts server updates every 5 minutes (read-only demo key, kept on the server). They are never mixed with real trades. Each trade has a `review` ({right, wrong, lesson}) that Claude fills in.

## Draw on screenshots
Open any picture (trade entry/exit, trade notes, Backtest, coin notes) and press **Draw**. Tools: pen, arrow, line, box, text, trade plan (entry/stop/target with the R), eraser, undo/redo; mouse wheel or two fingers zoom. Click a drawing to move, reshape, recolour, resize, edit or delete it. **Copy image** copies the picture with the drawing on it. Drawings are saved in the browser of that device (and in the exported backup), not in `data/journal.json`.

## Month video for X
Dashboard or Backtest → Calendar → **Share month** → **Video** makes a 15-second "<Month> in review" MP4 (1920×1080, no sound, R only) in the browser. Open trades are not counted. The drawing is in `lib/month-video.js`; `lib/video-export.js` (shared, any canvas) and `lib/mp4-muxer.js` (MIT) write the MP4 file. Needs Chrome, Edge or Safari.

## Install as an app
The journal can be installed so it opens in its own window with its own icon. It keeps syncing from `data/journal.json` like the web page.

- **PC (Chrome or Edge):** open the live page, click the install icon at the right end of the address bar (or menu ⋮ → "Cast, save and share" → "Install page as app" / Edge: ⋯ → Apps → "Install this site as an app"), then click **Install**.
- **iPhone (Safari):** open the live page, tap the **Share** button, scroll down and tap **Add to Home Screen**, then **Add**.

`sw.js` only keeps a copy of the page so the app opens without internet. It never caches anything in `data/`, so trades always load fresh. App updates arrive on their own the next time the app is opened.

## Goals app (Prelomnica 2027)
`goals/` is a separate installable app for 2027 goals, live at https://averrtrades-tech.github.io/journal/goals/. It holds no personal data: goals, notes, photos and videos are saved in the private repo `averrtrades-tech/prelomnica-data` through a fine-grained token that stays on each device. It reads trades from `data/journal.json` here to fill in monthly R. `goals/index.html` is built from separate source files and has the fonts embedded. The journal's `sw.js` ignores `/goals/`, which has its own service worker.
