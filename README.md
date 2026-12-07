# Token Radar — pre-token protocols ranked by implied launch value

[![token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/c/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/shasha-2008/token-radar/rank.svg)](https://make.fun/c/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/shasha-2008/token-radar/reward.svg)](https://make.fun/c/token-radar-01)

A token launch radar for the [make.fun](https://make.fun/c/token-radar-01) `token-radar-01` competition. It reads a sealed DefiLlama snapshot of 758 protocols, prices every pre-token protocol by what live-token peers in its own category actually trade at, and hands the reader a usable dashboard: a ranked board, a detail view for every protocol, filters, and a farm plan per row.

## What it does

- **Covers the watchlist.** All 40 watchlist protocols (TVL ≥ $50M, no token on record) plus the 160 largest pre-token protocols below the floor — 200 ranked rows in `board.json`.
- **Prices from comps, not a constant.** Each category's multiple is the median market-cap / TVL across its live-token peers (winsorised to 0.01–3.00 so one tiny-TVL outlier cannot set a category's price); thin categories fall back to the global median. The multiple is then bent by TVL size, 7-day growth, chain breadth and protocol age. See `STRATEGY.md` for the full formula.
- **Separates what trades from what does not.** Live-token protocols are set aside in their own view with their market caps shown; they are never ranked as pre-token.
- **A farm plan per row.** Six steps each, derived from the protocol's category, chains, TVL and age, with a cost and a time per step. No named points program, no airdrop promise.

## Run it

Node 22.18+ (24 works), standard library only, no network:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

That writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and `out/dossier.json`. Open `out/dashboard/index.html` in a browser (it loads `../data.js` and makes no network request).

## Layout

- `main.ts` — entrypoint: reads the snapshot, writes the board, the dashboard data, copies the dashboard and screenshots, builds the dossier.
- `lib/model.ts` — the comps-calibrated valuation model, the farm-plan generator and the board builder.
- `dashboard/` — the static page: `index.html`, `app.css`, `app.js`.
- `vendor/makefun-board.ts` — the kit-provided dossier library, copied verbatim.
- `screenshots/` — three screenshots of the dashboard: the board, a protocol detail, a filtered view.

## Disclaimer

Implied value is the entry's own model claim, never make.fun's, and never a prediction that a token will launch or what it will trade at. The snapshot's record is not proof: a protocol is described as recording no token, never as having none.
