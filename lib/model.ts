// Token Radar: a comps-calibrated valuation model for pre-token protocols.
//
// The question the board answers is "what would this protocol's token be worth if it launched
// today, given the record it has?" The answer is built only from the sealed snapshot's own figures,
// in three layers:
//
//   1. COMPS. For every category, look at the protocols in that category whose token already
//      trades and take the median of market-cap / TVL across them. A token's market is the only
//      honest price for "what is a protocol like this worth per dollar of TVL". Peer multiples are
//      winsorised to [0.01, 3.00] first, because a handful of tiny-TVL protocols carry absurd
//      multiples (a prediction market at 400x, a token locker at 19x) and a median over raw values
//      would let one outlier set a whole category's price. A category with fewer than 3 live peers
//      is too thin to price itself, so it falls back to the global median over all live-token
//      protocols. No protocol name is ever special-cased: the same comps table prices every row.
//
//   2. SIZE. Large protocols trade at lower multiples per TVL dollar than small ones, so the comp
//      is bent by TVL on a log scale: sizeFactor = clamp(1 - 0.06 * log10(tvl / 1e8), 0.80, 1.20).
//      A $100M protocol keeps its comp; a $10B one pays 12% less per dollar; a $5M one gains 8%.
//
//   3. MOMENTUM, BREADTH, MATURITY. Growth bends the value by 0.6x the clamped 7-day TVL change
//      (clamped to [-50, +100]%); every extra chain beyond the first adds 4% (capped at 4 extra
//      chains), because a protocol live on more chains reaches more users; age bends it from 0.70
//      for a brand-new listing to 1.00 after three years listed, because a protocol that has run
//      for years with no token has a longer record to price. Unknown age uses 0.85.
//
//   implied = round(tvl * comp * size * growth * breadth * maturity), at least $1.
//
// Live-token protocols are never ranked: their market cap is a fact, not a model, so the board
// sets them aside and shows the top 24 by market cap in their own view. The watchlist is the
// floor, never the ceiling: the board covers all 40 watchlist slugs and adds the 160 pre-token
// protocols below the $50M floor with the most TVL, by the same rankable rule (pre-token, not a
// CEX, name not ending in a version marker).

/** One protocol entry: exactly the ten fields the sealed snapshot carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole sealed snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's tunable constants, stated in the dashboard and in STRATEGY.md. */
export interface ModelConstants {
  /** Peer multiples are winsorised to this range before the median is taken. */
  winsor_low: number;
  winsor_high: number;
  /** A category needs at least this many live peers to price itself; else the global median. */
  min_peers: number;
  /** Size bend per decade of TVL away from $100M. */
  size_per_decade: number;
  size_floor: number;
  size_cap: number;
  /** How much of the clamped 7-day growth passes into value. */
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  /** Value added per extra chain, and how many extra chains count. */
  chain_step: number;
  chain_max_extra: number;
  /** Maturity bend: from this at listing to 1.00 after maturity_days. */
  maturity_floor: number;
  maturity_days: number;
  /** Maturity used when the listing date is unknown. */
  unknown_age_maturity: number;
}

export const MODEL: ModelConstants = {
  winsor_low: 0.01,
  winsor_high: 3.0,
  min_peers: 3,
  size_per_decade: 0.06,
  size_floor: 0.8,
  size_cap: 1.2,
  growth_weight: 0.6,
  growth_floor: -50,
  growth_cap: 100,
  chain_step: 0.04,
  chain_max_extra: 4,
  maturity_floor: 0.7,
  maturity_days: 1095,
  unknown_age_maturity: 0.85,
};

/** The model's version label, shown on the dashboard. */
export const MODEL_VERSION = 'radar-2-comps';

/** Pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 160;

/** Live-token protocols the dashboard's Live view carries, by market cap. */
export const LIVE_ROWS = 24;

/** One category's comp: its median live-token multiple and how many peers priced it. */
export interface CompRow {
  category: string;
  peers: number;
  median_multiple: number;
  fallback: boolean;
}

/** The comps table: one median multiple per category plus the global fallback. */
export interface Comps {
  global_median: number;
  global_peers: number;
  by_category: Map<string, CompRow>;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  /** One plain sentence saying why the model priced this protocol this way. */
  reasoning: string;
  model: {
    comp_multiple: number;
    comp_peers: number;
    comp_fallback: boolean;
    size_multiplier: number;
    growth_multiplier: number;
    chain_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** A board row's compact form for data.js. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  reasoning: string;
  comp_multiple: number;
  comp_peers: number;
  comp_fallback: boolean;
  size_multiplier: number;
  growth_multiplier: number;
  chain_multiplier: number;
  maturity_multiplier: number;
  farm_steps: string[];
}

/** A live-token protocol: the market's own value, shown apart from the ranking. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard renders. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  comps: CompRow[];
  global_median: number;
  /** Live-token protocols that priced the global median (the Comps tab shows this, not the board size). */
  global_peers: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a non-empty list of numbers. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

/** Whole days from `listedAt` to `asOf`; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/**
 * The comps table, built from the snapshot's live-token protocols alone: for each category, the
 * median market-cap / TVL multiple across its live peers, winsorised first; categories with too
 * few peers fall back to the global median. This is the only place the model learns a price.
 */
export function computeComps(snapshot: Snapshot, model: ModelConstants = MODEL): Comps {
  const peers = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.tvl_usd > 0);
  const winsor = (m: number): number => clamp(m, model.winsor_low, model.winsor_high);
  const global = peers.map((p) => winsor(p.mcap_usd! / p.tvl_usd));
  const byCategory = new Map<string, CompRow>();
  const grouped = new Map<string, number[]>();
  for (const p of peers) {
    const key = p.category ?? 'Other';
    const list = grouped.get(key) ?? [];
    list.push(winsor(p.mcap_usd! / p.tvl_usd));
    grouped.set(key, list);
  }
  for (const [category, multiples] of [...grouped.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (multiples.length >= model.min_peers) {
      byCategory.set(category, { category, peers: multiples.length, median_multiple: round4(median(multiples)), fallback: false });
    }
  }
  return { global_median: round4(median(global)), global_peers: global.length, by_category: byCategory };
}

/** The comp a protocol is priced on: its category's median, or the global median when thin. */
export function compFor(p: SnapshotProtocol, comps: Comps): { multiple: number; peers: number; fallback: boolean } {
  const row = comps.by_category.get(p.category ?? 'Other');
  if (row !== undefined) return { multiple: row.median_multiple, peers: row.peers, fallback: false };
  return { multiple: comps.global_median, peers: comps.global_peers, fallback: true };
}

/** The five factors and the implied value one protocol gets. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  comps: Comps,
  model: ModelConstants = MODEL,
): {
  implied: number;
  comp: { multiple: number; peers: number; fallback: boolean };
  sizeMult: number;
  growthMult: number;
  chainMult: number;
  maturityMult: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const comp = compFor(protocol, comps);
  const sizeMult = clamp(1 - model.size_per_decade * Math.log10(protocol.tvl_usd / 1e8), model.size_floor, model.size_cap);
  const growthPct = clamp(finite(protocol.change_7d, 0), model.growth_floor, model.growth_cap);
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const extraChains = clamp(protocol.chains.length - 1, 0, model.chain_max_extra);
  const chainMult = 1 + extraChains * model.chain_step;
  const maturityMult =
    age === null
      ? model.unknown_age_maturity
      : model.maturity_floor + (1 - model.maturity_floor) * (Math.min(age, model.maturity_days) / model.maturity_days);
  const implied = Math.max(1, Math.round(protocol.tvl_usd * comp.multiple * sizeMult * growthMult * chainMult * maturityMult));
  return { implied, comp, sizeMult, growthMult, chainMult, maturityMult, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** A compact dollar figure for the reasoning sentence. */
function shortUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(0)}M`;
  return `$${Math.round(n / 1e3)}K`;
}

/** One sentence explaining the row's price, from the model's own factors. */
export function reasoningFor(
  p: SnapshotProtocol,
  v: ReturnType<typeof impliedValue>,
): string {
  const comp = v.comp.fallback
    ? `${p.category ?? 'Uncategorised'} has too few live-token peers, so the global median ${v.comp.multiple.toFixed(2)}x TVL prices it`
    : `${p.category} peers with live tokens trade at a median ${v.comp.multiple.toFixed(2)}x TVL (${v.comp.peers} peers)`;
  const growth = p.change_7d === null ? 'no 7-day change reported' : `${p.change_7d >= 0 ? '+' : ''}${p.change_7d.toFixed(1)}% TVL in 7 days`;
  const age = v.age === null ? 'listing date unknown' : `${v.age} days listed`;
  const chains = p.chains.length <= 1 ? 'on one chain' : `across ${p.chains.length} chains`;
  return `${comp}; ${shortUsd(p.tvl_usd)} TVL, ${growth}, ${age}, ${chains}. Size x${v.sizeMult.toFixed(2)}, growth x${v.growthMult.toFixed(2)}, breadth x${v.chainMult.toFixed(2)}, maturity x${v.maturityMult.toFixed(2)} give ${shortUsd(v.implied)} implied.`;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const comps = computeComps(snapshot, model);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug it names, whatever its size.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols below the floor, by TVL, capped. A chosen protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => ({ p, v: impliedValue(p, snapshot.as_of, comps, model) }));
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    age_days: s.v.age,
    implied_value_usd: s.v.implied,
    reasoning: reasoningFor(s.p, s.v),
    model: {
      comp_multiple: s.v.comp.multiple,
      comp_peers: s.v.comp.peers,
      comp_fallback: s.v.comp.fallback,
      size_multiplier: round4(s.v.sizeMult),
      growth_multiplier: round4(s.v.growthMult),
      chain_multiplier: round4(s.v.chainMult),
      maturity_multiplier: round4(s.v.maturityMult),
      age_days: s.v.age,
    },
    farm_steps: farmSteps(s.p, s.v.age).map(stepText),
  }));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's main action, in words a farmer can follow. No named points program, no promise. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Lend $${capital} of USDC into ${name} on ${chain} and leave the deposit earning.`;
  if (c.includes('dex')) return `Add $${capital} of liquidity to ${name}'s deepest pool on ${chain} in a balanced pair and keep it in range.`;
  if (c.includes('yield') || c.includes('leveraged farm') || c.includes('farm')) return `Deposit $${capital} of USDC into ${name}'s top vault on ${chain} and hold the vault shares.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC into ${chain} through ${name}, then put the bridged funds to work inside its app.`;
  if (c.includes('restak') || c.includes('staking')) return `Restake $${capital} of the chain's liquid staking token through ${name} and keep the receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Post $${capital} of USDC as collateral on ${name} and open one small hedged position.`;
  if (c.includes('prediction')) return `Fund $${capital} and take one small position in an active market on ${name}.`;
  if (c.includes('rwa')) return `Buy $${capital} of ${name}'s tokenised yield asset on ${chain} and hold it through one distribution.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  if (c.includes('risk curator') || c.includes('allocator') || c.includes('curator')) return `Deposit $${capital} into a ${name}-curated vault on ${chain} and hold the shares.`;
  if (c.includes('chain')) return `Bridge $${capital} onto ${name} and use one of its native apps each week.`;
  if (c.includes('stable')) return `Mint or hold $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('payment') || c.includes('card')) return `Spend $${capital} through ${name} on ${chain} and keep the receipts in one wallet.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age), never from a hand-written list of
 * names, and it never names a points program or promises an airdrop: it says what to do, what it
 * costs and how long it takes, and that a token may never come.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const secondChain = p.chains.length > 1 ? p.chains[1]! : null;
  const second = secondChain
    ? {
        text: `Repeat a smaller $${Math.max(25, Math.round(capital / 2))} position on ${secondChain} so the activity spans two chains instead of one.`,
        cost: `about $${capital >= 150 ? 6 : 3} of gas`,
        time: '10 minutes',
      }
    : {
        text: `Open a second, smaller $${Math.max(25, Math.round(capital / 2))} position in a different pool or vault of ${p.name} so the activity is not a single deposit.`,
        cost: `about $${capital >= 150 ? 6 : 3} of gas`,
        time: '10 minutes',
      };
  return [
    {
      text: `Set up a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline on paper.`,
      cost: 'no capital, about $2 of gas for the first transaction',
      time: '10 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    second,
    {
      text: `Do one qualifying action each week — a deposit, a swap, a borrow or a vote — so the wallet shows steady use, not one burst.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot, and do not withdraw early for a small gain.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, check the protocol's own site for any claim page, use only the link it publishes, and write every transaction in a farm log. A token may never come, so treat the yield as the return.`,
      cost: 'no fee to check, and never pay anyone to claim',
      time: '10 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    reasoning: row.reasoning,
    comp_multiple: row.model.comp_multiple,
    comp_peers: row.model.comp_peers,
    comp_fallback: row.model.comp_fallback,
    size_multiplier: row.model.size_multiplier,
    growth_multiplier: row.model.growth_multiplier,
    chain_multiplier: row.model.chain_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const comps = computeComps(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    comps: [...comps.by_category.values()].sort((a, b) => b.median_multiple - a.median_multiple),
    global_median: comps.global_median,
    global_peers: comps.global_peers,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100) return `the board holds ${board.length} rows, under the 100-row floor`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a farm step of ${s.trim().length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
