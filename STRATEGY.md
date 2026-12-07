# Strategy — how this entry beats the starter

The starter (`radar-1`) prices every protocol with one fixed multiple — 0.25× TVL — plus
growth and maturity bends. That treats a DEX, a lending market and an RWA issuer as the same
business, and it ignores the one honest price in the snapshot: what tokens of protocols like
this one already trade at. This entry (`radar-2-comps`) replaces the constant with comps.

## The model

```
implied = round( tvl × comp × size × growth × breadth × maturity )
```

### 1. Comps — the multiple comes from the market

For each category, take the protocols in that category whose token already trades and compute
the median of `mcap_usd / tvl_usd` across them. Peer multiples are winsorised to [0.01, 3.00]
before the median, because the raw data holds absurd values (a prediction market at 400×, a
token locker at 19×, a collateral manager at 12×) — one tiny-TVL outlier must not set a whole
category's price. A category with fewer than 3 live peers is too thin to price itself and falls
back to the global median over all live-token protocols (0.17× on this snapshot).

What the snapshot actually says, winsorised medians:

| Category | Live peers | Median multiple |
| --- | --- | --- |
| Basis Trading | 8 | 0.65× |
| Dexs | 11 | 0.34× |
| RWA | 9 | 0.28× |
| Lending | 15 | 0.13× |
| Yield | 13 | 0.12× |
| Yield Aggregator | 5 | 0.05× |
| Liquid Staking | 11 | 0.03× |
| Global fallback | 144 | 0.17× |

So a $500M DEX prices near $170M implied while a $500M liquid-staking protocol prices near
$17M — the market, not a constant, draws that line. Categories with no live peers at all on
this snapshot (Risk Curators, CeDeFi, Insurance, Stablecoin Wrapper, Collateral Markets) are
priced on the global median, and the dashboard says so on the row.

### 2. Size — big protocols earn less per TVL dollar

`size = clamp(1 − 0.06 × log10(tvl / $100M), 0.80, 1.20)`. A $100M protocol keeps its comp;
a $10B one pays 12% less per dollar; a $5M one gains about 8%. This is the same direction the
market shows (the largest live protocols sit at the lowest multiples) without letting size
dominate the ranking.

### 3. Growth — momentum, clamped

`growth = 1 + clamp(change_7d, −50, +100) / 100 × 0.6`. A protocol up 50% in a week earns
+30%; one down 50% loses 30%. The clamp keeps a single wild week from deciding the board.

### 4. Breadth — more chains, more reach

`breadth = 1 + 0.04 × min(chains − 1, 4)`, up to 1.16. A protocol live on five chains reaches
more users than one on a single chain, and the snapshot records the chains.

### 5. Maturity — a longer record with no token

`maturity = 0.70 + 0.30 × min(age_days, 1095) / 1095`; unknown listing date uses 0.85. A
protocol that has run for three years with no token has a longer record to price than one
listed last month.

## The farm plan

Six steps per row, generated from the protocol's own record — category, chains, TVL, age — never
from a hand-written list of names:

1. A fresh wallet that holds only the farming funds, seed phrase offline on paper.
2. The category's main action on its first chain (lend, add liquidity, deposit into a vault,
   bridge, restake, post collateral, buy cover, …) with capital sized by TVL ($50–$250).
3. A second, smaller position — on a second chain when the protocol runs on one, else in a
   different pool or vault — so the activity is not a single deposit.
4. One qualifying action a week, so the wallet shows steady use, not one burst.
5. A hold of 30–60 days (longer for younger protocols) so the activity spans snapshots.
6. Claim safety: check the protocol's own site, use only the link it publishes, never pay to
   claim, keep a farm log — and treat the yield as the return, because a token may never come.

No step names a points program and none promises an airdrop; the plan is what to do, what it
costs and how long it takes.

## The dashboard

Rebuilt from scratch: a dark navy radar-room theme with a gold accent (the starter is light
green), a hero with live stats, and filters the starter lacks — search, category, chain, a TVL
floor and five sort orders — plus three views (Pre-token board, Live token, Comps) where the
starter has two. Every detail drawer shows the full model breakdown, the one-sentence
reasoning, and the farm plan, and the page recomputes the row's implied value from the
snapshot figures and checks it against board.json. The Comps tab's global-fallback row shows
the true live-peer count (144 on this snapshot) from the model, and the board's value bars are
scaled to the board's top value so they stay comparable under any sort order.

## What changed vs the starter

- **Model:** fixed 0.25× constant → comps-calibrated category medians with winsorisation and a
  global fallback, plus a TVL-size bend and a chain-breadth bend.
- **Board rows:** each row now carries its comp (multiple, peer count, fallback flag), all five
  multipliers, and a one-sentence reasoning string, so the price is auditable row by row.
- **Farm plans:** rewritten — a second-chain/second-position step, weekly cadence, explicit
  claim safety, and no airdrop promise.
- **Dashboard:** new theme, new layout, chain + TVL filters, sort orders, a Comps view that
  publishes the calibration table, and a detail drawer that shows the full factor breakdown.
- **Kept the gate's shape:** 200 rows, whole watchlist covered, ranks 1–200, farm steps 3–12
  per row at 20–600 characters, three screenshots, dossier built by the vendored library.
