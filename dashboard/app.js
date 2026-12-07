// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and
// renders the ranked board, a filterable table, a per-protocol detail drawer with the model's own
// inputs and the protocol's farm plan, plus the live-token and comps views. No network: every byte
// it shows is in data.js. The page recomputes each row's implied value from the snapshot figures
// and checks the number board.json carries, so the page's code and the board's data are visibly
// the same arithmetic.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;

  var state = { q: '', category: 'all', chain: 'all', tvl: 0, sort: 'implied', dir: -1, tab: 'pre', selected: null };
  var $ = function (id) { return document.getElementById(id); };
  var rowsEl = $('rows'), liveEl = $('live-rows'), compEl = $('comp-rows');
  var dialog = $('detail'), detailBody = $('detail-body');

  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // The model in one function: comps multiple, then size, growth, breadth and maturity bends.
  function impliedOf(row, model) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var sizeMult = Math.min(model.size_cap, Math.max(model.size_floor, 1 - model.size_per_decade * Math.log10(row.tvl_usd / 1e8)));
    var extra = Math.min(model.chain_max_extra, Math.max(0, (row.chains || []).length - 1));
    var chainMult = 1 + extra * model.chain_step;
    var age = row.age_days === null || row.age_days === undefined ? null : row.age_days;
    var maturity = age === null ? model.unknown_age_maturity
      : model.maturity_floor + (1 - model.maturity_floor) * (Math.min(age, model.maturity_days) / model.maturity_days);
    return Math.max(1, Math.round(row.tvl_usd * row.comp_multiple * sizeMult * growthMult * chainMult * maturity));
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (r.tvl_usd < state.tvl) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort, dir = state.dir;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -dir;
      if (av > bv) return dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function renderBoard() {
    var list = sortedRows(filteredRows());
    // Bars are scaled to the board's top value, not the first row of the current sort:
    // sorting by name or age used to make every bar full-width (or overflow the track).
    var max = DATA.rows.length ? DATA.rows[0].implied_value_usd : 1;
    var html = list.map(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var gc = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var chains = (r.chains || []).slice(0, 2).join(', ') || 'an unnamed chain';
      var pct = Math.max(3, Math.round((r.implied_value_usd / max) * 100));
      return '<tr data-slug="' + esc(r.slug) + '"' + (state.selected === r.slug ? ' data-selected="true"' : '') + ' tabindex="0">' +
        '<td class="num">' + r.rank + '</td>' +
        '<td><div class="name"><b>' + esc(r.name) + '</b><span>' + esc(r.category || 'Other') + ' · ' + esc(chains) + '</span></div></td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num ' + gc + '">' + growth + '</td>' +
        '<td class="num">' + fmtAge(r.age_days) + '</td>' +
        '<td><div class="implied-cell"><span class="bar" aria-hidden="true"><i style="width:' + pct + '%"></i></span><span class="num">' + fmtUsd(r.implied_value_usd) + '</span></div></td>' +
        '<td><span class="pill">no token</span></td></tr>';
    }).join('');
    rowsEl.innerHTML = html;
    $('empty').hidden = list.length > 0;
    $('board-panel').querySelector('.table-wrap').style.display = list.length ? '' : 'none';
    $('count').textContent = list.length + ' of ' + DATA.board_size + ' pre-token rows shown';
  }

  function renderLive() {
    liveEl.innerHTML = DATA.live.map(function (r) {
      var chains = (r.chains || []).slice(0, 2).join(', ') || 'an unnamed chain';
      var gc = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      return '<tr><td><div class="name"><b>' + esc(r.name) + '</b><span>' + esc(r.category || 'Other') + ' · ' + esc(chains) + '</span></div></td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num ' + gc + '">' + fmtPct(r.change_7d) + '</td>' +
        '<td class="num">' + fmtUsd(r.mcap_usd) + '</td>' +
        '<td><span class="pill live">already trades</span></td></tr>';
    }).join('');
  }

  function renderComps() {
    var rows = DATA.comps.map(function (c) {
      return '<tr><td>' + esc(c.category) + '</td><td class="num">' + c.peers + '</td><td class="num">' + c.median_multiple.toFixed(2) + 'x</td><td>category median</td></tr>';
    }).join('');
    rows += '<tr><td>All categories (global fallback)</td><td class="num">' + DATA.global_peers + '</td><td class="num">' + DATA.global_median.toFixed(2) + 'x</td><td>global median — used when a category has under 3 live peers</td></tr>';
    compEl.innerHTML = rows;
  }

  function setTab(tab) {
    state.tab = tab;
    $('tab-pre').setAttribute('aria-pressed', tab === 'pre' ? 'true' : 'false');
    $('tab-live').setAttribute('aria-pressed', tab === 'live' ? 'true' : 'false');
    $('tab-comps').setAttribute('aria-pressed', tab === 'comps' ? 'true' : 'false');
    $('board-panel').hidden = tab !== 'pre';
    $('live-panel').hidden = tab !== 'live';
    $('comps-panel').hidden = tab !== 'comps';
    if (tab === 'live') renderLive();
    if (tab === 'comps') renderComps();
    if (tab === 'pre') renderBoard();
    writeHash();
  }

  function openDetail(slug) {
    var row = null;
    for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === slug) { row = DATA.rows[i]; break; }
    if (!row) return;
    state.selected = slug;
    writeHash();
    var recomputed = impliedOf(row, DATA.model);
    var ok = recomputed === row.implied_value_usd;
    var chains = (row.chains || []).join(', ') || 'an unnamed chain';
    var steps = (row.farm_steps || []).map(function (s) {
      var at = s.indexOf(' Cost: ');
      var action = at >= 0 ? s.slice(0, at) : s;
      var tail = at >= 0 ? s.slice(at + 1) : '';
      return '<li><b>' + esc(action) + '</b><span class="cost">' + esc(tail) + '</span></li>';
    }).join('');
    detailBody.innerHTML =
      '<div class="detail-head"><div><span class="rankline">RANK ' + row.rank + ' OF ' + DATA.board_size + ' · ' + esc(row.category || 'Other').toUpperCase() + '</span>' +
      '<h2 id="detail-title">' + esc(row.name) + '</h2>' +
      '<p class="sub">' + esc(chains) + ' · listed ' + (row.listed_at || 'date unknown') + ' · records no token</p></div>' +
      '<button type="button" class="close" id="detail-close">Close</button></div>' +
      '<section class="detail-section"><h3>Implied value</h3><div class="equation">' +
      '<div><span>TVL</span><b>' + fmtUsd(row.tvl_usd) + '</b></div>' +
      '<div><span>Comps multiple (' + (row.comp_fallback ? 'global fallback' : row.comp_peers + ' live peers') + ')</span><b>' + row.comp_multiple.toFixed(2) + 'x</b></div>' +
      '<div><span>Seven-day growth</span><b>' + fmtPct(row.change_7d) + '</b></div>' +
      '<div><span>Size multiplier</span><b>x' + row.size_multiplier.toFixed(2) + '</b></div>' +
      '<div><span>Growth multiplier</span><b>x' + row.growth_multiplier.toFixed(2) + '</b></div>' +
      '<div><span>Chain breadth multiplier</span><b>x' + row.chain_multiplier.toFixed(2) + '</b></div>' +
      '<div><span>Maturity multiplier</span><b>x' + row.maturity_multiplier.toFixed(2) + '</b></div>' +
      '<div class="total"><span>Implied value</span><b>' + fmtUsd(row.implied_value_usd) + '</b></div></div>' +
      '<p class="check' + (ok ? ' ok' : '') + '">Recomputed from the snapshot figures: ' + fmtUsd(recomputed) + (ok ? ' — matches board.json.' : ' — differs from the board; the data would be stale.') + '</p>' +
      '<p class="reason">' + esc(row.reasoning) + '</p></section>' +
      '<section class="detail-section"><h3>Farm plan</h3><ol class="steps">' + steps + '</ol></section>';
    $('detail-close').addEventListener('click', function () { dialog.close(); });
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
    renderBoard();
  }

  dialog.addEventListener('close', function () {
    if (state.selected) { state.selected = null; writeHash(); renderBoard(); }
  });

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tvl')) state.tvl = parseInt(params.get('tvl'), 10) || 0;
    if (params.get('sort')) state.sort = params.get('sort');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('p')) state.selected = params.get('p');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tvl) params.set('tvl', String(state.tvl));
    if (state.sort !== 'implied') params.set('sort', state.sort);
    if (state.tab !== 'pre') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function fillSelects() {
    var cats = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    $('category').innerHTML = '<option value="all">All categories</option>' + cats.map(function (c) {
      return '<option value="' + esc(c) + '"' + (c === state.category ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var chains = Array.from(new Set(DATA.rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    $('chain').innerHTML = '<option value="all">All chains</option>' + chains.map(function (c) {
      return '<option value="' + esc(c) + '"' + (c === state.chain ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
  }

  function renderStatic() {
    $('meta-date').textContent = 'Snapshot ' + DATA.as_of;
    $('meta-model').textContent = DATA.model_version + ' model';
    $('foot-date').textContent = DATA.as_of;
    $('foot-source').textContent = DATA.source;
    $('foot-model').textContent = DATA.model_version;
    var m = DATA.model;
    $('formula').textContent = 'implied = round( tvl_usd x comp(category median, winsorised ' + m.winsor_low + '–' + m.winsor_high + ') x size(1 − ' + m.size_per_decade + ' · log10(tvl / $100M), ' + m.size_floor + '–' + m.size_cap + ') x growth(1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x breadth(1 + ' + m.chain_step + ' per extra chain, max ' + m.chain_max_extra + ') x maturity(' + m.maturity_floor + ' → 1.00 over ' + m.maturity_days + ' days) )';
    var top = DATA.rows[0];
    $('stats').innerHTML =
      '<div><dt>Watchlist covered</dt><dd>' + DATA.watchlist_size + ' <small>/ ' + DATA.watchlist_size + '</small></dd></div>' +
      '<div><dt>Pre-token rows scored</dt><dd>' + DATA.board_size + '</dd></div>' +
      '<div><dt>Early rows below the floor</dt><dd>' + DATA.early_size + '</dd></div>' +
      '<div><dt>Top implied value</dt><dd>' + fmtUsd(top.implied_value_usd) + ' <small>' + esc(top.name) + '</small></dd></div>';
  }

  // Wire controls.
  $('q').addEventListener('input', function () { state.q = $('q').value; writeHash(); renderBoard(); });
  $('category').addEventListener('change', function () { state.category = $('category').value; writeHash(); renderBoard(); });
  $('chain').addEventListener('change', function () { state.chain = $('chain').value; writeHash(); renderBoard(); });
  $('tvl').addEventListener('change', function () { state.tvl = parseInt($('tvl').value, 10) || 0; writeHash(); renderBoard(); });
  $('sort').addEventListener('change', function () { state.sort = $('sort').value; writeHash(); renderBoard(); });
  $('tab-pre').addEventListener('click', function () { setTab('pre'); });
  $('tab-live').addEventListener('click', function () { setTab('live'); });
  $('tab-comps').addEventListener('click', function () { setTab('comps'); });
  $('clear-filters').addEventListener('click', function () {
    state.q = ''; state.category = 'all'; state.chain = 'all'; state.tvl = 0;
    $('q').value = ''; $('tvl').value = '0';
    fillSelects(); writeHash(); renderBoard();
  });
  rowsEl.addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-slug]');
    if (tr) openDetail(tr.getAttribute('data-slug'));
  });
  rowsEl.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-slug]')) { e.preventDefault(); openDetail(e.target.getAttribute('data-slug')); }
  });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && dialog.open) dialog.close(); });

  readHash();
  $('q').value = state.q;
  $('sort').value = state.sort;
  $('tvl').value = String(state.tvl);
  renderStatic();
  fillSelects();
  if (state.tab === 'live') setTab('live');
  else if (state.tab === 'comps') setTab('comps');
  else { setTab('pre'); }
  if (state.selected) openDetail(state.selected);
})();
