/* Gaja Korea — live exchange, price board, Korean point cards
   Rates come from the fx-gap open feed (GitHub data branch first, Pages copy second,
   baked-in snapshot last). Everything else is computed in the browser. */
(function () {
  'use strict';

  /* ── rate sources ─────────────────────────────────────────── */
  var SOURCES = [
    'https://raw.githubusercontent.com/at6dole3-cmyk/fx-gap/data/data/rates.json',
    'https://at6dole3-cmyk.github.io/fx-gap/data/rates.json'
  ];
  var FALLBACK = {
    generated_at: '2026-12-12T09:38:15+09:00',
    generated_epoch: 1797035895,
    market: {
      USD: { price: 1324.97, prev: 1330.24, pct: -0.3962, unit: 1 },
      JPY: { price: 818.8, prev: 821.1, pct: -0.2801, unit: 100 },
      EUR: { price: 1428.1, prev: 1431.3, pct: -0.2236, unit: 1 }
    }
  };

  var CUR = {
    USD: { sym: '$', tag: '$', name: 'USD', per: 1, dp: 2 },
    JPY: { sym: '¥', tag: '¥', name: 'JPY', per: 1, dp: 0 },
    EUR: { sym: '€', tag: '€', name: 'EUR', per: 1, dp: 2 }
  };

  var state = {
    data: FALLBACK,
    live: false,
    pending: true,
    sourceLabel: 'last-known snapshot',
    cur: 'USD',
    amounts: { USD: 500, JPY: 50000, EUR: 500 },
    haveWow: false
  };

  /* Typical margins per currency (see the "How this is calculated" note). */
  var CHANNELS = [
    {
      id: 'airport', icon: '🏢', name: 'Incheon Airport bank',
      margins: { USD: 0.040, JPY: 0.050, EUR: 0.048 },
      fee: 0, feeLabel: '', note: 'Open 24 h · full counter spread'
    },
    {
      id: 'myeongdong', icon: '🏪', name: 'Myeongdong money changer',
      margins: { USD: 0.009, JPY: 0.012, EUR: 0.011 },
      fee: 0, feeLabel: '', note: 'Best cash rate · passport for large amounts'
    },
    {
      id: 'wowpass', icon: '💳', name: 'WOWPASS kiosk (cash)',
      margins: { USD: 0.005, JPY: 0.005, EUR: 0.005 },
      fee: 5000, feeLabel: 'first-card fee ₩5,000', haveFee: true,
      note: 'No top-up fee · doubles as a T-money card'
    },
    {
      id: 'wise', icon: '🌍', name: 'Wise / travel card ATM',
      margins: { USD: 0.006, JPY: 0.010, EUR: 0.007 },
      fee: 4000, feeLabel: 'ATM fee ~₩4,000', note: 'One large withdrawal beats several small ones'
    }
  ];

  /* ── helpers ──────────────────────────────────────────────── */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function nf(n, dp) {
    if (!isFinite(n)) return '–';
    return Number(n).toLocaleString('en-US', { minimumFractionDigits: dp || 0, maximumFractionDigits: dp || 0 });
  }
  function midOf(code) {
    var m = state.data.market[code];
    if (!m || !isFinite(m.price)) return null;
    return m.price / (m.unit || 1);
  }
  function won(n) { return '₩' + nf(Math.round(n), 0); }

  /** KRW → the display currency, e.g. $14.34 / ¥2,300 / €12 */
  function convert(krw) {
    var mid = midOf(state.cur);
    if (!mid) return '–';
    var v = krw / mid;
    var dp = CUR[state.cur].dp;
    if (v >= 1000) dp = 0;
    else if (v >= 100) dp = 0;
    return CUR[state.cur].sym + nf(v, dp);
  }
  function convertRange(from, to) {
    if (from === to) return convert(from);
    return convert(from) + ' – ' + convert(to);
  }

  function kstStamp(iso) {
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
        hour12: false, timeZone: 'Asia/Seoul'
      }).format(d).replace(',', '') + ' KST';
    } catch (e) { return ''; }
  }
  function ageHours(iso) {
    var t = new Date(iso).getTime();
    if (isNaN(t)) return Infinity;
    return (Date.now() - t) / 3600000;
  }

  /* ── rendering: hero strip ────────────────────────────────── */
  function renderHero() {
    ['USD', 'JPY', 'EUR'].forEach(function (code) {
      var m = state.data.market[code];
      var unit = (m && m.unit) || 1;
      var slot = $('[data-mid="' + code + '"]');
      if (slot && m) {
        slot.innerHTML = '₩' + nf(m.price, unit === 100 ? 1 : 2) +
          '<small>per ' + (unit === 100 ? '¥100' : CUR[code].sym + '1') + '</small>';
      }
      var ch = $('[data-chg="' + code + '"]');
      if (ch && m && isFinite(m.pct)) {
        var up = m.pct > 0;
        ch.textContent = (up ? '▲ ' : '▼ ') + Math.abs(m.pct).toFixed(2) + '%';
        ch.className = 'chg ' + (up ? 'up' : 'down');
      }
    });
  }

  function renderFreshness() {
    var dot = $('#freshDot'), txt = $('#freshText');
    var stamp = kstStamp(state.data.generated_at);
    var age = ageHours(state.data.generated_at);
    if (state.pending && !state.live) {
      dot.className = 'dot stale';
      txt.textContent = 'Checking today\u2019s rates\u2026' + (stamp ? ' showing ' + stamp + ' meanwhile' : '');
      return;
    }
    if (!state.live) {
      dot.className = 'dot off';
      txt.textContent = 'Live feed unreachable — showing last-known rates' + (stamp ? ' from ' + stamp : '');
      return;
    }
    if (age > 6) {
      dot.className = 'dot stale';
      txt.textContent = 'Last update ' + stamp + ' · markets may have moved';
    } else {
      dot.className = 'dot';
      txt.textContent = 'Rates updated ' + stamp + ' · mid-market';
    }
  }

  /* ── rendering: calculator ────────────────────────────────── */
  function renderChips() {
    var sets = { USD: [100, 500, 1000], JPY: [10000, 50000, 100000], EUR: [100, 500, 1000] };
    var box = $('#amountChips');
    box.innerHTML = '';
    sets[state.cur].forEach(function (v) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = CUR[state.cur].sym + nf(v, 0);
      b.setAttribute('aria-pressed', String(Number(state.amounts[state.cur]) === v));
      b.addEventListener('click', function () {
        state.amounts[state.cur] = v;
        $('#amount').value = v;
        renderChips();
        renderCalc();
      });
      box.appendChild(b);
    });
  }

  function renderCalc() {
    var cur = state.cur;
    var mid = midOf(cur);
    var amount = Number(state.amounts[cur]) || 0;
    $('#amountTag').textContent = CUR[cur].tag;
    if (document.activeElement !== $('#amount')) $('#amount').value = amount;
    $('#amount').setAttribute('aria-label', 'Amount in ' + cur + ' to exchange');

    var list = $('#optList');
    if (!mid || !amount) {
      list.innerHTML = '<div class="opt"><div class="opt-top">Enter an amount to compare</div><div class="opt-note">Pick a currency and type how much cash you are bringing.</div></div>';
      return;
    }

    var rows = CHANNELS.map(function (ch) {
      var margin = ch.margins[cur] != null ? ch.margins[cur] : 0.02;
      var gross = amount * mid * (1 - margin);
      var fee = ch.haveFee && state.haveWow ? 0 : ch.fee;
      var net = Math.max(0, gross - fee);
      return { ch: ch, net: net, fee: fee, effective: net / amount };
    });
    var best = Math.max.apply(null, rows.map(function (r) { return r.net; }));
    var worst = Math.min.apply(null, rows.map(function (r) { return r.net; }));

    list.innerHTML = '';
    rows.forEach(function (r) {
      var ch = r.ch;
      var isBest = r.net === best;
      var div = document.createElement('div');
      div.className = 'opt' + (isBest ? ' best' : '');

      var rateText = cur === 'JPY'
        ? 'effective ₩' + nf(r.effective * 100, 1) + ' per ¥100'
        : 'effective ₩' + nf(r.effective, 1) + ' per ' + CUR[cur].sym + '1';
      var diffText = isBest
        ? 'Best of the four — ' + won(r.net - worst) + ' more than the worst option'
        : '−' + won(best - r.net) + ' vs best (' + ((best - r.net) / best * 100).toFixed(1) + '% less)';

      div.innerHTML =
        '<div class="opt-top"><span class="ico">' + ch.icon + '</span>' + ch.name +
          (isBest ? '<span class="badge">Best</span>' : '') + '</div>' +
        '<div class="opt-get">' + won(r.net) + '<span>received</span></div>' +
        '<div class="opt-rate">' + rateText + '</div>' +
        '<div class="opt-diff">' + diffText + '</div>' +
        '<div class="opt-note">' + ch.note + (r.fee > 0 ? ' · incl. ' + ch.feeLabel : '') + '</div>';

      if (ch.haveFee) {
        var lab = document.createElement('label');
        lab.className = 'opt-toggle';
        lab.innerHTML = '<input type="checkbox"' + (state.haveWow ? ' checked' : '') + '> I already have the card';
        lab.querySelector('input').addEventListener('change', function (e) {
          state.haveWow = e.target.checked;
          renderCalc();
        });
        div.querySelector('.opt-top').appendChild(lab);
      }
      list.appendChild(div);
    });
  }

  /* ── rendering: converted prices everywhere ───────────────── */
  function renderConverted() {
    $$('[data-krw]').forEach(function (el) {
      el.textContent = convert(Number(el.getAttribute('data-krw')));
    });
    $$('[data-krw-from]').forEach(function (el) {
      var from = Number(el.getAttribute('data-krw-from'));
      var to = Number(el.getAttribute('data-krw-to') || from);
      el.textContent = convertRange(from, to);
    });
    var src = $('#rateSource');
    if (src) src.textContent = 'mid-market, ' + (state.live ? 'fx-gap feed' : 'last-known snapshot');
    $$('body [data-cur], .calc-tabs [data-calc-cur]').forEach(function (b) {
      b.setAttribute('aria-pressed', String((b.getAttribute('data-cur') || b.getAttribute('data-calc-cur')) === state.cur));
    });
  }

  /* ── currency switching ───────────────────────────────────── */
  function setCurrency(code) {
    if (!CUR[code] || state.cur === code) return;
    state.cur = code;
    renderConverted();
    renderChips();
    renderCalc();
    try { if (window.gtag) gtag('event', 'select_currency', { currency: code }); } catch (e) {}
  }
  $$('[data-cur]').forEach(function (b) {
    b.addEventListener('click', function () { setCurrency(b.getAttribute('data-cur')); });
  });
  $$('[data-calc-cur]').forEach(function (b) {
    b.addEventListener('click', function () { setCurrency(b.getAttribute('data-calc-cur')); });
  });

  /* amount input */
  var amountEl = $('#amount');
  if (amountEl) {
    amountEl.addEventListener('input', function () {
      var v = parseFloat(amountEl.value);
      state.amounts[state.cur] = isFinite(v) ? v : 0;
      renderChips();
      renderCalc();
    });
    amountEl.addEventListener('blur', function () {
      if (amountEl.value === '' || !isFinite(parseFloat(amountEl.value))) {
        amountEl.value = state.amounts[state.cur] || 0;
      }
    });
  }

  /* ── Korean point cards ───────────────────────────────────── */
  var modal = $('#cardModal');
  var lastFocus = null;
  function openCard(btn) {
    lastFocus = btn;
    $('#modalCat').textContent = btn.getAttribute('data-cat') || 'Korean';
    $('#modalKr').textContent = btn.getAttribute('data-kr');
    $('#modalRom').textContent = btn.getAttribute('data-rom');
    $('#modalEn').textContent = btn.getAttribute('data-en');
    $('#modalNote').textContent = btn.getAttribute('data-note') || '';
    var speak = $('#speakBtn');
    if (!('speechSynthesis' in window)) speak.style.display = 'none';
    else {
      speak.style.display = '';
      speak.onclick = function () {
        try {
          var u = new SpeechSynthesisUtterance(btn.getAttribute('data-kr'));
          u.lang = 'ko-KR'; u.rate = 0.85;
          speechSynthesis.cancel(); speechSynthesis.speak(u);
        } catch (e) {}
      };
    }
    modal.hidden = false;
    modal.classList.add('on');
    document.body.classList.add('locked');
    modal.querySelector('.modal-close').focus();
    try { if (window.gtag) gtag('event', 'open_point_card', { card: btn.getAttribute('data-kr') }); } catch (e) {}
  }
  function closeCard() {
    if (!modal) return;
    modal.classList.remove('on');
    modal.hidden = true;
    document.body.classList.remove('locked');
    if (lastFocus) lastFocus.focus();
  }
  $$('.pcard').forEach(function (b) { b.addEventListener('click', function () { openCard(b); }); });
  if (modal) {
    $$('[data-close]', modal).forEach(function (el) { el.addEventListener('click', closeCard); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) closeCard();
    });
  }

  /* ── loading rates ────────────────────────────────────────── */
  function valid(d) {
    return d && d.market && d.market.USD && isFinite((d.market.USD || {}).price);
  }

  function apply(data, live) {
    if (!valid(data)) return false;
    state.data = {
      generated_at: data.generated_at || FALLBACK.generated_at,
      market: {
        USD: norm(data, 'USD'),
        JPY: norm(data, 'JPY'),
        EUR: norm(data, 'EUR')
      }
    };
    state.live = !!live;
    renderHero();
    renderFreshness();
    renderConverted();
    renderCalc();
    return true;
  }
  function norm(d, code) {
    var m = d.market[code] || FALLBACK.market[code];
    return {
      price: Number(m.price) || FALLBACK.market[code].price,
      unit: Number(m.unit) || FALLBACK.market[code].unit,
      pct: isFinite(m.pct) ? Number(m.pct) : null
    };
  }

  function fetchJSON(url, ms) {
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var t = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 7000) : null;
    return fetch(url, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) { clearTimeout(t); return j; }, function (e) { clearTimeout(t); throw e; });
  }

  var retried = false;
  function firstValid(list) {
    return new Promise(function (resolve, reject) {
      var left = list.length;
      var errs = [];
      list.forEach(function (p) {
        p.then(resolve, function (e) { errs.push(e); if (--left === 0) reject(errs); });
      });
    });
  }

  function load() {
    state.pending = true;
    renderFreshness();
    var attempts = SOURCES.map(function (url) {
      return fetchJSON(url, 6000).then(function (data) {
        if (!valid(data)) throw new Error('bad payload');
        return { data: data, url: url };
      });
    });
    firstValid(attempts).then(function (hit) {
      var ok = apply(hit.data, true);
      state.pending = false;
      if (ok) {
        state.sourceLabel = hit.url;
        try { if (window.gtag) gtag('event', 'rates_loaded', { live: 1 }); } catch (e) {}
      } else {
        renderFreshness();
      }
    }).catch(function () {
      state.pending = false;
      renderFreshness();
      if (!retried) {
        retried = true;
        setTimeout(function () { load(); }, 5000);
      }
    });
  }

  /* first paint with the snapshot, then go live */
  renderHero();
  renderFreshness();
  renderConverted();
  renderChips();
  renderCalc();
  load();

  /* refresh every 5 minutes while the tab is visible */
  setInterval(function () {
    if (document.visibilityState === 'visible' && ageHours(state.data.generated_at) > 0.12) {
      load();
    }
  }, 300000);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && ageHours(state.data.generated_at) > 0.5) {
      load();
    }
  });
})();
