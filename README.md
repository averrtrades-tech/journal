# Trading journal

- `index.html` is the journal app (single file, open it in a browser). It keeps its data in the browser's localStorage.
- `data/journal-backup-en.json` is the full journal in the app's backup format: 21 trades (Aug to Dec 2026) with notes translated to English, mistakes mapped to the app's mistake tags, and all screenshots embedded.

## Load the trades into the app

1. Open `index.html` in your browser.
2. Use **Restore backup** in the menu and pick `data/journal-backup-en.json`.
3. Confirm. This replaces what is in the browser with the contents of the file (the same coins and trades as your last export, with the trade notes in English).

## Mistake tags

The original mistakes (translated) are kept as a note on each trade, starting with "Mistakes noted". They map to the app's preset tags like this:

| Trade | Original mistakes (translated) | Tag(s) |
|---|---|---|
| ZEC short, 27/10 | Contrarian bias | No plan |
| BNB short, 04/11 | Revenge short; No sweep + MSB confirmation | FOMO, Early entry |
| ETH short, 17/11 | Impatience; LTF trendline makes no sense; Trade wasn't clear | FOMO, No plan |
| PUMP long, 21/11 | Impatience; Trading on the weekend; PUMP instead of BTC | Early entry, No plan |
| BTC short, 07/12 | Premature entry; Entry without thinking it through | Early entry, No plan |
