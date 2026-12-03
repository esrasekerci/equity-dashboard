/* Daily Equity Research Dynamic Dashboard (Desktop + Mobile-First) */
(() => {
  const state = {
    index: null,
    date: null,
    summary: null,
    breaking: [],
    authorities: [],
    tickerCache: {},
    view: "overview",
    prevView: "overview",
    activeTicker: null,
    filter: "all",
    activeSector: null,
    sortKey: "notable_score",
    sortDir: -1,
    breakingCategory: "all",
    breakingTier: "all",
    breakingSearch: "",
    olderNewsCursor: 0,
    olderNewsLoading: false,
    highlightUntilMs: 0,
    highlightTimer: null,
    lastHiddenAt: 0,
    overviewPrefs: (() => {
      const defOrder = ["kpis", "watchlist", "news", "signals", "sectors", "movers", "flows", "earnings"];
      try {
        const raw = localStorage.getItem("eq_overview_prefs_v1");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") {
            const valid = new Set(defOrder);
            const ord = [];
            for (const id of Array.isArray(parsed.order) ? parsed.order : []) {
              const s = String(id || "");
              if (valid.has(s) && !ord.includes(s)) ord.push(s);
            }
            for (const d of defOrder) {
              if (!ord.includes(d)) ord.push(d);
            }
            const hid = [];
            for (const id of Array.isArray(parsed.hidden) ? parsed.hidden : []) {
              const s = String(id || "");
              if (valid.has(s) && !hid.includes(s)) hid.push(s);
            }
            if (hid.length >= defOrder.length) hid.pop();
            const nm = parsed.newsMode === "critical" ? "critical" : "latest";
            return { order: ord, hidden: hid, newsMode: nm };
          }
        }
      } catch {}
      return { order: [...defOrder], hidden: [], newsMode: "latest" };
    })(),
    stockPrefs: (() => {
      const defOrder = ["chart", "scenarios", "tearsheet", "wallstreet", "network", "intel"];
      try {
        const raw = localStorage.getItem("eq_stock_prefs_v1");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") {
            const valid = new Set(defOrder);
            const ord = [];
            for (const id of Array.isArray(parsed.order) ? parsed.order : []) {
              const s = String(id || "");
              if (valid.has(s) && !ord.includes(s)) ord.push(s);
            }
            for (const d of defOrder) {
              if (!ord.includes(d)) ord.push(d);
            }
            const hid = [];
            for (const id of Array.isArray(parsed.hidden) ? parsed.hidden : []) {
              const s = String(id || "");
              if (valid.has(s) && !hid.includes(s)) hid.push(s);
            }
            if (hid.length >= defOrder.length) hid.pop();
            return { order: ord, hidden: hid };
          }
        }
      } catch {}
      return { order: [...defOrder], hidden: [] };
    })(),
    authorityAgency: "all",
    networkCenter: "NVDA",
    networkFilter: "all",
    networkHistory: ["NVDA"],
    networkLastEdge: null,
    stockBubbleCenter: null,
    stockBubbleFilter: "all",
    stockBubbleHistory: [],
    stockBubbleLastEdge: null,
    deferredInstallPrompt: null,
    stockTab: "news",
    chartTab: "interactive",
    chartRange: "1D",
    chartInterval: "auto",
    chartFullscreen: false,
    chartOverlays: (() => {
      const def = { sma20: false, sma50: false, sma200: false, sr: false, weekends: false };
      try {
        const raw = localStorage.getItem("eq_chart_overlays_v1");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") return { ...def, ...parsed };
        }
      } catch {}
      return def;
    })(),
    userWatchlist: (() => {
      try {
        const raw = localStorage.getItem("eq_user_watchlist_v1");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            return parsed.map((x) => String(x || "").trim().toUpperCase()).filter(Boolean);
          }
        }
      } catch {}
      return [];
    })(),
    watchlistSort: "custom", // "custom" | "chg_desc" | "chg_asc" | "score_desc"
    recentTickers: (() => {
      try {
        const raw = localStorage.getItem("eq_recent_tickers_v1");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            return parsed.map((x) => String(x || "").trim().toUpperCase()).filter(Boolean).slice(0, 6);
          }
        }
      } catch {}
      return [];
    })(),
    priceAlerts: (() => {
      try {
        const raw = localStorage.getItem("eq_price_alerts_v1");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            return parsed.filter((a) => a && a.symbol && Number(a.target) > 0 && (a.dir === "above" || a.dir === "below")).slice(0, 50);
          }
        }
      } catch {}
      return [];
    })(),
    authUser: null,
    tvChart: null,
    tvCandles: null,
    tvVol: null,
    tvUpdateLegend: null,
    tvRenderBody: null,
    tvControls: null,
    tvIsIntraday: false,
    tvEffInterval: "1D",
    tvBarCount: 0,
    tvResizeObs: null,
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtNum = (v, d = 2) => (v == null || Number.isNaN(Number(v)) ? "—" : Number(v).toFixed(d));
  const fmtPct = (v, d = 2) => (v == null || Number.isNaN(Number(v)) ? "—" : `${Number(v) >= 0 ? "+" : ""}${Number(v).toFixed(d)}%`);
  const clsPct = (v) => (v == null ? "" : Number(v) > 0 ? "pos" : Number(v) < 0 ? "neg" : "");
  const secHtmlUrl = (url) => {
    if (!url) return "#";
    const m = String(url).match(/^(https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/)(\d{18})\/[^/]+\.xml$/i);
    if (m) {
      const acc = m[2];
      return `${m[1]}${acc}/${acc.slice(0, 10)}-${acc.slice(10, 12)}-${acc.slice(12)}-index.htm`;
    }
    return url;
  };
  const secFilingIndexUrl = (url) => {
    if (!url) return "#";
    const m = String(url).match(/^(https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/)(\d{18})\/[^/]+$/i);
    if (m) {
      const acc = m[2];
      return `${m[1]}${acc}/${acc.slice(0, 10)}-${acc.slice(10, 12)}-${acc.slice(12)}-index.htm`;
    }
    return secHtmlUrl(url);
  };
  const fmtCap = (v) => {
    if (v == null || Number.isNaN(Number(v))) return "—";
    const n = Number(v);
    if (Math.abs(n) >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
    if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
    if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
    return `$${n.toLocaleString()}`;
  };
  const SECTOR_LABELS = {
    semiconductors: "Semiconductors",
    neocloud_ai_infra: "Neocloud & AI Infra",
    datacenter_neocloud: "Neocloud & AI Infra",
    ai_cloud: "AI Cloud & Platforms",
    software: "Enterprise AI Software",
    hardware_infra: "AI Servers & Cooling",
    megacap_platforms: "Megacap Cloud & AI",
    power_utilities: "Power & Nuclear Utilities",
    clean_energy: "Clean & Nuclear Energy",
    energy: "Oil & Natural Gas",
    ev_energy: "EV & Autonomous",
    defense_industrial: "Defense & Industrials",
    financials: "Financials & Payments",
    healthcare: "Healthcare & MedTech",
    consumer: "Consumer & Retail",
    precious_metals: "Gold, Silver & Copper",
    macro_policy: "Macro & Trade Policy",
  };
  const fmtSector = (s) => {
    if (!s) return "Other";
    const key = String(s).toLowerCase();
    if (SECTOR_LABELS[key]) return SECTOR_LABELS[key];
    return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  };

  // Consistent, unambiguous pop-out definitions across all screens (exact live math on the "Formulas" tab)
  const GLOSSARY = {
    notable_score:
      "Notable Score (0–100)|Measures how unusually active a stock is right now based on live 1D price move vs ATR, relative volume surge, chart breakouts, extreme RSI, news, and SEC filings. Higher = greater market catalyst attention.",
    rsi14:
      "RSI-14 (Momentum)|0–100 momentum oscillator over 14 sessions. Below 30 = Oversold; Above 70 = Overbought; 30–70 = Neutral.",
    sma:
      "SMA 20 / 50 / 200 (Trend)|Simple moving averages over 20, 50, and 200 sessions. Green = price above trend line; Red = below.",
    rs_spy:
      "vs SPY (21d Relative Strength)|21-trading-day excess return over the S&P 500 (SPY). Positive = outperforming; Negative = lagging.",
    rs_sector:
      "vs Sector ETF (21d)|21-trading-day excess return over the stock's industry benchmark ETF.",
    sr_levels:
      "Support (S1–S3) & Resistance (R1–R3)|Support (S) is a price floor with historical demand; Resistance (R) is an overhead ceiling with historical supply. Percentages show live distance from current price.",
    sr_strength:
      "Level Strength (0–100)|Confluence score based on historical pivot touches, 252-trading-day (1-year) volume-at-price density, exponential recency decay, and daily/weekly alignment.",
    scenarios:
      "20-Day Scenarios (Bull / Base / Bear %)|Rule-based 20-trading-day probability split combining trend (30%), momentum (30%), relative strength (25%), and chart patterns (15%). Not investment advice.",
    tech_score:
      "Technical Score (-1.00 to +1.00)|Directional composite score from -1.00 (strongly bearish) to +1.00 (strongly bullish).",
    breadth:
      "Market Breadth (Advancers / Decliners)|Live count of the 100 watchlist equities & benchmarks trading positive (↑) vs negative (↓) in the current session, plus equal-weighted average 1D return.",
    vix:
      "VIX Volatility Index|Live CBOE 30-day S&P 500 implied volatility gauge. Below 15 = calm; 20–25 = elevated caution; Above 30 = market stress.",
    dgs10:
      "US 10-Year Treasury Yield|Live benchmark 10-year US government bond yield. Rising yields tighten financial conditions and discount rates.",
    fomc:
      "Next FOMC Decision|Countdown to the Federal Reserve's next scheduled interest-rate decision.",
    vol_ratio:
      "Volume vs 20d Average (RVOL)|Session trading volume divided by the stock's 20-day average volume. 1.35x+ indicates elevated institutional participation.",
    updown_vol:
      "Up/Down Volume Ratio (20d)|Total volume on advancing days divided by volume on declining days over 20 sessions. ≥1.20 = Accumulation; ≤0.80 = Distribution.",
    short_float:
      "Short Interest (% of Float)|Percentage of tradable float currently sold short. ≥10% indicates crowded bearish positioning; ≥20% indicates high squeeze convexity.",
    pe:
      "P/E Ratio (Trailing / Forward)|Current share price divided by trailing 12-month EPS (TTM) vs consensus next-12-month EPS (Forward).",
    fcf:
      "Free Cash Flow (TTM)|Trailing 12-month operating cash flow minus capital expenditures across plants, infrastructure, and equipment.",
    target_upside:
      "Analyst Target Implied|Live percentage spread ((Avg Target − Live Price) ÷ Live Price × 100) from LSEG/Refinitiv I/B/E/S sell-side consensus, updated live on every quote tick.",
    ws_consensus:
      "Wall Street Consensus & Institutional Actions|Sell-side 12-month price targets & 1–5 rating scale from LSEG/Refinitiv I/B/E/S. Implied upside updates live with price. Firm actions are filtered to Tier-1 global banks & major institutional research desks (JP Morgan, Goldman Sachs, Morgan Stanley, BofA, Citi, UBS, Barclays, etc.). See Formulas tab for the full bank list.",
    earnings_track:
      "Earnings Track Record & Consensus|Reported EPS vs consensus estimate (Surprise % = (Actual − Est) ÷ |Est| × 100). Each quarter links directly to its matched SEC 10-Q/10-K/8-K filing on sec.gov.",
    form4:
      "SEC Form 4 (Insider Trades)|Mandatory SEC filing within 2 business days when a corporate officer, director, or 10% owner buys or sells shares.",
    whale_13d:
      "SEC Schedule 13D / 13G|Mandatory SEC disclosure when an activist (13D) or institutional investor (13G) crosses 5% ownership.",
    gk_vol:
      "Garman-Klass Realized Volatility (20d / 60d)|OHLC range-based annualized volatility estimator (Garman & Klass, 1980) — 7.4x more statistically efficient than close-to-close standard deviation.",
    capm_beta:
      "CAPM Market Beta & Jensen's Alpha (60d)|OLS regression of simple daily returns against SPY over 60 sessions (Rf = 4.2% T-Bill). Beta measures systematic sensitivity; Alpha is annualized risk-adjusted excess return.",
    sharpe_sortino:
      "Sharpe & Sortino Ratio (1Y)|Annualized excess return (Rf = 4.2%) divided by total volatility (Sharpe) or Sortino & van der Meer (1991) full-sample Target Downside Deviation (Sortino).",
    var_cvar:
      "Max Drawdown (1Y) & 1D CVaR (95%)|Peak-to-trough 1-year drawdown and 95% Expected Shortfall (average 1-day loss across the worst 5% of sessions).",
  };
  const tipAttr = (key) => (GLOSSARY[key] ? `data-tip="${esc(GLOSSARY[key])}"` : "");

  // Simple Binance-style per-stock tooltips (tap "Formulas" tab for full math & live step-by-step equations)
  function notableScoreTipAttr(r) {
    const bd = r?.notable_bd || r?.notable?.breakdown;
    const rawTot = bd?.total ?? r?.notable_score ?? r?.notable?.score ?? 0;
    const cappedTot = Math.min(100, Math.max(0, Number(rawTot || 0)));
    if (!bd || !bd.terms) return tipAttr("notable_score");
    const tm = bd.terms;
    const parts = [];
    if (tm.vol_z > 0) parts.push(`Price move (${bd.z_atr}x daily range: +${tm.vol_z})`);
    if (tm.rvol > 0) parts.push(`Volume surge (${bd.rvol_20d}x avg: +${tm.rvol})`);
    if (tm.pattern > 0) parts.push(`Chart breakout/pattern (+${tm.pattern})`);
    if (tm.rsi_extreme > 0) parts.push(`Extreme RSI (+${tm.rsi_extreme})`);
    if (tm.news > 0) parts.push(`News activity (+${tm.news})`);
    if (tm.sec > 0) parts.push(`SEC filing (+${tm.sec})`);
    if ((tm.insider || 0) + (tm.earnings || 0) > 0) parts.push(`Insider/Earnings (+${(tm.insider || 0) + (tm.earnings || 0)})`);
    const summary = parts.length ? `Driven today by: ${parts.join(" · ")}.` : "Normal daily activity today.";
    const text = `Notable Score: ${fmtNum(cappedTot, 1)} / 100|Measures how unusually active ${r.symbol} is today. ${summary}`;
    return `data-tip="${esc(text)}"`;
  }

  function levelStrengthTipAttr(x) {
    const distPart = x.distance_pct != null ? ` (${fmtPct(x.distance_pct, 1)} from current price)` : "";
    const text =
      `${x.label} ($${fmtNum(x.price)})${distPart} — Strength ${fmtNum(x.strength, 0)}/100|` +
      `Reliability score based on ${x.touches ?? 0} historical price bounces at this zone, trading volume concentration, and how recently it was tested (${x.last_touch || "recent"}).`;
    return `data-tip="${esc(text)}"`;
  }

  function techScenarioTipAttr(score, comps, sc) {
    const parts = [];
    if (comps?.ma_trend?.vote != null) parts.push(`Trend ${fmtNum(comps.ma_trend.vote, 2)}`);
    if (comps?.momentum?.vote != null) parts.push(`Momentum ${fmtNum(comps.momentum.vote, 2)}`);
    if (comps?.relative_strength?.vote != null) parts.push(`Rel Strength ${fmtNum(comps.relative_strength.vote, 2)}`);
    if (comps?.patterns?.vote != null) parts.push(`Patterns ${fmtNum(comps.patterns.vote, 2)}`);
    const detail = parts.length ? ` (${parts.join(" · ")})` : "";
    const text =
      `20-Day Scenario Split (Bull ${sc?.bullish ?? 0}% · Base ${sc?.base ?? 0}% · Bear ${sc?.bearish ?? 0}%)|` +
      `Rule-based outlook combining trend lines (30%), momentum (30%), relative strength vs market (25%), and chart patterns (15%). Technical score: ${fmtNum(score, 2)}${detail}.`;
    return `data-tip="${esc(text)}"`;
  }

  async function fetchJson(url) {
    // Cache-bust every data request so iOS/Android PWAs, GitHub Pages CDN (max-age=600) and the service worker never serve yesterday's files
    const bust = url.startsWith("data/") && !/[?&]t=/.test(url) ? `${url.includes("?") ? "&" : "?"}t=${Date.now()}` : "";
    const res = await fetch(url + bust, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
    return res.json();
  }

  // If a newer daily report is published while the app stays open (or resumes from background), switch to it automatically
  let lastFreshCheck = 0;
  async function checkForNewerReport(force = false) {
    if (!state.index || state.reportCheckBusy) return;
    if (!force && Date.now() - lastFreshCheck < 120000) return;
    lastFreshCheck = Date.now();
    state.reportCheckBusy = true;
    try {
      const idx = await fetchJson("data/index.json");
      if (idx && idx.latest && idx.latest !== state.date) {
        state.index = idx;
        const dates = idx.dates || [];
        $("dateSelect").innerHTML = dates.map((d) => `<option value="${esc(d.date)}">${esc(d.date)}</option>`).join("");
        state.tickerCache = {};
        const sy = window.scrollY;
        await loadDate(idx.latest, state.view === "stock" ? state.activeTicker : null);
        await loadBreaking();
        await loadAuthorities();
        if (state.view !== "stock") window.scrollTo({ top: sy, behavior: "instant" });
      }
    } catch {} finally {
      state.reportCheckBusy = false;
    }
  }

  function currentHistoryState() {
    return {
      view: state.view,
      ticker: state.view === "stock" ? state.activeTicker : null,
      date: state.date,
    };
  }

  function syncUrl(push = true) {
    const params = new URLSearchParams();
    if (state.view === "stock" && state.activeTicker) params.set("ticker", state.activeTicker);
    else if (state.view !== "overview") params.set("view", state.view);
    const qs = params.toString();
    const nextUrl = qs ? `${location.pathname}?${qs}` : location.pathname;
    const curUrl = `${location.pathname}${location.search}`;
    const hState = currentHistoryState();
    try {
      if (push && !state.isPopping && nextUrl !== curUrl) {
        history.pushState(hState, "", nextUrl);
      } else {
        history.replaceState(hState, "", nextUrl);
      }
    } catch {}
  }

  function setView(view, opts = {}) {
    const fromHistory = Boolean(opts.fromHistory);
    const replace = Boolean(opts.replace);
    const skipScrollTop = Boolean(opts.skipScrollTop);
    const wasView = state.view;
    if (state.view && state.view !== view && state.view !== "stock") {
      state.prevView = state.view;
    }
    if (view !== "stock") {
      if (state.chartFullscreen) setChartFullscreen(false);
      destroyInteractiveChart();
    }
    state.view = view;
    $("appTopbar")?.classList.remove("is-hidden");
    if (view === "overview" && state.summary) {
      applyOverviewLayout();
      renderOverviewNews();
    } else if (view === "breaking" && !opts.preserveHighlight) {
      renderBreaking();
    }
    for (const v of ["overview", "screener", "network", "smartmoney", "breaking", "authorities", "macro", "formulas", "stock"]) {
      $(`view-${v}`)?.classList.toggle("hidden", v !== view);
    }
    const navBar = $("mainNav");
    document.querySelectorAll("#mainNav .nav-tab").forEach((btn) => {
      const isAct = btn.dataset.view === view;
      btn.classList.toggle("active", isAct);
      if (isAct && navBar && navBar.scrollWidth > navBar.clientWidth) {
        const targetLeft = btn.offsetLeft - (navBar.clientWidth - btn.offsetWidth) / 2;
        try { navBar.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" }); } catch {}
      }
    });
    const moreViews = new Set(["smartmoney", "authorities", "macro", "formulas"]);
    document.querySelectorAll("#mobileBottomNav .mnav-btn").forEach((btn) => {
      if (btn.dataset.moreTrigger) {
        btn.classList.toggle("active", moreViews.has(view));
      } else {
        btn.classList.toggle("active", btn.dataset.view === view);
      }
    });
    document.querySelectorAll("#mobileMoreSheet .more-sheet-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === view);
    });
    $("mobileMoreSheet")?.classList.add("hidden");
    const mBack = $("mobileStockBackBtn");
    if (mBack) {
      mBack.classList.toggle("hidden", view !== "stock");
    }
    document.body.classList.toggle("is-stock-view", view === "stock");
    const stockTab = $("stockNavTab");
    if (stockTab && state.activeTicker) {
      stockTab.classList.remove("hidden");
      stockTab.innerHTML = `<span>${esc(state.activeTicker)}</span>`;
      if ($("backToOverview")) {
        $("backToOverview").textContent = "← Back";
      }
    }
    if (!fromHistory) {
      syncUrl(!replace);
    }
    if (!skipScrollTop) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function closeStockTab() {
    if (state.chartFullscreen) setChartFullscreen(false);
    destroyInteractiveChart();
    state.activeTicker = null;
    const stockTab = $("stockNavTab");
    if (stockTab) {
      stockTab.classList.add("hidden");
      stockTab.innerHTML = "Stock";
    }
    const target = state.prevView && state.prevView !== "stock" ? state.prevView : "overview";
    setView(target);
  }

  // ---- THEME (Dark-Only Minimalist Obsidian) ----
  function initTheme() {
    document.documentElement.dataset.theme = "dark";
    try { localStorage.removeItem("eqr_theme"); } catch {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", "#050608");
  }

  // ---- LOAD DATA & OVERVIEW LAYOUT PERSONALIZATION ----
  const OVERVIEW_SECTION_SPECS = [
    { id: "kpis", title: "Market Pulse", sub: "SPY, Breadth, 10Y Yield, VIX & FOMC" },
    { id: "watchlist", title: "Watchlist", sub: "Favorite stocks & 20D trend" },
    { id: "news", title: "Market News", sub: "Latest 4 headlines" },
    { id: "signals", title: "Market Signals", sub: "Breakouts, RSI extremes & Form 4 buys" },
    { id: "sectors", title: "Sector Heatmap", sub: "14 sectors & benchmark ETFs" },
    { id: "movers", title: "Top Notable Movers", sub: "Highest-activity stocks today" },
    { id: "flows", title: "Institutional Flows", sub: "Volume surges, Form 4 buys & short float" },
    { id: "earnings", title: "Earnings Calendar", sub: "Upcoming & recently reported" },
  ];
  const DEFAULT_OVERVIEW_ORDER = OVERVIEW_SECTION_SPECS.map((s) => s.id);

  function sanitizeOverviewPrefs(raw) {
    const valid = new Set(DEFAULT_OVERVIEW_ORDER);
    const order = [];
    for (const id of Array.isArray(raw?.order) ? raw.order : []) {
      const k = String(id || "").trim();
      if (valid.has(k) && !order.includes(k)) order.push(k);
    }
    for (const d of DEFAULT_OVERVIEW_ORDER) {
      if (!order.includes(d)) order.push(d);
    }
    const hidden = [];
    for (const id of Array.isArray(raw?.hidden) ? raw.hidden : []) {
      const k = String(id || "").trim();
      if (valid.has(k) && !hidden.includes(k)) hidden.push(k);
    }
    if (hidden.length >= DEFAULT_OVERVIEW_ORDER.length) {
      hidden.pop();
    }
    const newsMode = raw?.newsMode === "critical" ? "critical" : "latest";
    return { order, hidden, newsMode };
  }

  function applyOverviewLayout() {
    const root = $("view-overview");
    if (!root) return;
    const prefs = sanitizeOverviewPrefs(state.overviewPrefs);
    state.overviewPrefs = prefs;
    const hiddenSet = new Set(prefs.hidden);
    const byId = new Map();
    root.querySelectorAll(".ov-module[data-ov-section]").forEach((el) => {
      byId.set(el.dataset.ovSection, el);
    });
    let firstVisibleMarked = false;
    for (const id of prefs.order) {
      const el = byId.get(id);
      if (!el) continue;
      root.appendChild(el);
      const isHidden = hiddenSet.has(id);
      el.classList.toggle("hidden", isHidden);
      el.classList.toggle("is-first-ov-module", !isHidden && !firstVisibleMarked);
      if (!isHidden) firstVisibleMarked = true;
    }
  }

  function setOverviewPrefs(nextPrefs, opts = {}) {
    const clean = sanitizeOverviewPrefs(nextPrefs);
    state.overviewPrefs = clean;
    try {
      localStorage.setItem("eq_overview_prefs_v1", JSON.stringify(clean));
    } catch {}
    applyOverviewLayout();
    renderOverviewNews();
    if (!opts.fromCloud) {
      window.EQAuth?.syncOverviewPrefs?.(clean);
    }
    return clean;
  }

  // ---- STOCK PAGE LAYOUT PERSONALIZATION ----
  const STOCK_SECTION_SPECS = [
    { id: "chart", title: "Interactive Chart", sub: "Candlesticks, MAs, S/R & return strip" },
    { id: "scenarios", title: "20-Day Scenario Matrix", sub: "Bull / Base / Bear probabilities & targets" },
    { id: "tearsheet", title: "S/R Ladder & Key Metrics", sub: "Support/Resistance, fundamentals & quant risk" },
    { id: "wallstreet", title: "Wall Street & Earnings", sub: "Price target corridor, ratings & EPS beats" },
    { id: "network", title: "Ecosystem Network", sub: "Suppliers, customers, partners & 60d beta" },
    { id: "intel", title: "News, Filings & Peers", sub: "News, institutions, insiders, SEC & peers" },
  ];
  const DEFAULT_STOCK_ORDER = STOCK_SECTION_SPECS.map((s) => s.id);

  function sanitizeStockPrefs(raw) {
    const valid = new Set(DEFAULT_STOCK_ORDER);
    const order = [];
    for (const id of Array.isArray(raw?.order) ? raw.order : []) {
      const k = String(id || "").trim();
      if (valid.has(k) && !order.includes(k)) order.push(k);
    }
    for (const d of DEFAULT_STOCK_ORDER) {
      if (!order.includes(d)) order.push(d);
    }
    const hidden = [];
    for (const id of Array.isArray(raw?.hidden) ? raw.hidden : []) {
      const k = String(id || "").trim();
      if (valid.has(k) && !hidden.includes(k)) hidden.push(k);
    }
    if (hidden.length >= DEFAULT_STOCK_ORDER.length) {
      hidden.pop();
    }
    return { order, hidden };
  }

  function applyStockLayout() {
    const root = $("stockModulesRoot");
    if (!root) return;
    const prefs = sanitizeStockPrefs(state.stockPrefs);
    state.stockPrefs = prefs;
    const hiddenSet = new Set(prefs.hidden);
    const byId = new Map();
    root.querySelectorAll(".stk-module[data-stk-section]").forEach((el) => {
      byId.set(el.dataset.stkSection, el);
    });
    const chartEl = byId.get("chart");
    const snapEl = $("stkSnapshotCard");
    const wasChartHidden = chartEl ? chartEl.classList.contains("hidden") : false;
    let firstVisibleMarked = false;
    for (const id of prefs.order) {
      const el = byId.get(id);
      if (!el) continue;
      root.appendChild(el);
      const isHidden = hiddenSet.has(id);
      el.classList.toggle("hidden", isHidden);
      el.classList.toggle("is-first-stk-module", !isHidden && !firstVisibleMarked);
      if (!isHidden) firstVisibleMarked = true;
    }
    if (snapEl) {
      if (chartEl && !chartEl.classList.contains("hidden")) {
        chartEl.insertAdjacentElement("afterend", snapEl);
      } else {
        root.prepend(snapEl);
      }
    }
    if (wasChartHidden && chartEl && !chartEl.classList.contains("hidden") && state.tvRenderBody) {
      requestAnimationFrame(() => state.tvRenderBody?.());
    }
  }

  function setStockPrefs(nextPrefs, opts = {}) {
    const clean = sanitizeStockPrefs(nextPrefs);
    state.stockPrefs = clean;
    try {
      localStorage.setItem("eq_stock_prefs_v1", JSON.stringify(clean));
    } catch {}
    applyStockLayout();
    if (!opts.fromCloud) {
      window.EQAuth?.syncStockPrefs?.(clean);
    }
    return clean;
  }

  function syncOverviewBreakingBanner() {
    renderOverviewNews();
  }

  async function loadBreaking() {
    try {
      const b = await fetchJson("data/breaking_news.json");
      state.breaking = Array.isArray(b.items) ? b.items : [];
    } catch {
      state.breaking = [];
    }
    syncNewsBadgeCounts();
    renderOverviewNews();
    if (state.view === "breaking" && Date.now() >= (state.highlightUntilMs || 0)) renderBreaking();
    if (state.view === "stock" && state.refreshActiveStockNews) state.refreshActiveStockNews();
  }

  async function loadAuthorities() {
    try {
      const a = await fetchJson("data/authorities.json");
      state.authorities = Array.isArray(a.items) ? a.items : [];

    } catch {
      state.authorities = [];
    }
    renderAuthorities();
  }

  function renderAuthorities() {
    const fallback = (state.summary?.feeds?.regulatory || []).map((x) => ({
      agency: x.extra?.agency || x.source || "Federal Register",
      title: x.title,
      url: x.url,
      published: x.published,
      source: x.source,
      summary: x.summary,
      categories: x.categories || [],
    }));
    const rawItems = state.authorities.length ? state.authorities : fallback;
    const items = [...rawItems].sort(
      (a, b) => parseNewsTimestampMs(b.published) - parseNewsTimestampMs(a.published)
    );

    const bar = $("authorityAgencyBar");
    const el = $("authoritiesList");
    if (!items.length) {
      bar.innerHTML = "";
      el.innerHTML = `<div class="panel muted">No official authority declarations loaded yet.</div>`;
      return;
    }

    const counts = {};
    for (const it of items) {
      const ag = it.agency || "Official";
      counts[ag] = (counts[ag] || 0) + 1;
    }
    const agencies = ["all", ...Object.keys(counts).sort((a, b) => counts[b] - counts[a])];
    if (!agencies.includes(state.authorityAgency)) state.authorityAgency = "all";

    bar.innerHTML = agencies.map((ag) => {
      const label = ag === "all" ? "All" : ag;
      return `<button class="chip ${state.authorityAgency === ag ? "active" : ""}" data-ag="${esc(ag)}">${esc(label)}</button>`;
    }).join("");
    bar.querySelectorAll("button").forEach((b) => {
      b.onclick = () => { state.authorityAgency = b.dataset.ag; renderAuthorities(); };
    });

    const filtered = state.authorityAgency === "all" ? items : items.filter((x) => (x.agency || "Official") === state.authorityAgency);
    el.innerHTML = filtered.map((it) => `
      <div class="feed-item">
        <div class="feed-meta">
          <span class="tag amber">${esc(it.agency || it.source || "Official")}</span>
          ${(it.categories || []).slice(0, 2).map((c) => `<span class="tag">${esc(String(c).replace(/_/g, " "))}</span>`).join("")}
          <span>${esc((it.published || "").slice(0, 10))}</span>
        </div>
        <a class="feed-title" href="${esc(it.url || "#")}" target="_blank" rel="noopener">${esc(it.title)}</a>
        ${it.summary ? `<div class="muted" style="margin-top:4px">${esc(it.summary.slice(0, 220))}${it.summary.length > 220 ? "…" : ""}</div>` : ""}
      </div>
    `).join("");
  }

  function closeInfoModal() {
    state.openSectorModalKey = null;
    $("infoModal")?.classList.add("hidden");
  }

  // ---- REAL-TIME PRICE ALERTS (TradingView / Yahoo Finance / Webull Target Watch) ----
  function savePriceAlerts() {
    try {
      localStorage.setItem("eq_price_alerts_v1", JSON.stringify(state.priceAlerts));
    } catch {}
  }

  function getActiveAlertsForSymbol(sym) {
    const s = String(sym || "").toUpperCase();
    return (state.priceAlerts || []).filter((a) => a.symbol === s && !a.triggeredAt);
  }

  function refreshStockAlertButton(sym) {
    const btn = $("stkAlertBtn");
    if (!btn || state.activeTicker !== sym) return;
    const cnt = getActiveAlertsForSymbol(sym).length;
    btn.classList.toggle("is-on", cnt > 0);
    let badge = btn.querySelector(".stk-icon-badge");
    if (cnt > 0) {
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "stk-icon-badge";
        btn.appendChild(badge);
      }
      badge.textContent = String(cnt);
    } else if (badge) {
      badge.remove();
    }
  }

  function evaluatePriceAlerts(bySymLive) {
    if (!state.priceAlerts?.length || !bySymLive) return;
    let mutated = false;
    for (const al of state.priceAlerts) {
      if (al.triggeredAt) continue;
      const row = bySymLive[al.symbol];
      if (!row) continue;
      const liveP = Number(row.ext_price && row.ext_price > 0 ? row.ext_price : row.close);
      if (!Number.isFinite(liveP) || liveP <= 0) continue;
      const hit = (al.dir === "above" && liveP >= al.target) || (al.dir === "below" && liveP <= al.target);
      if (hit) {
        al.triggeredAt = new Date().toISOString();
        al.triggeredPrice = liveP;
        mutated = true;
        const msg = `Price Alert: ${al.symbol} crossed ${al.dir} $${fmtNum(al.target)} (now $${fmtNum(liveP)})`;
        showAppToast(msg);
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          try { new Notification(`${al.symbol} Price Alert`, { body: msg }); } catch {}
        }
        refreshStockAlertButton(al.symbol);
      }
    }
    if (mutated) savePriceAlerts();
  }

  function openPriceAlertModal(sym) {
    const s = String(sym || "").toUpperCase();
    const modal = $("infoModal");
    const box = $("infoModalBody");
    if (!modal || !box || !s) return;
    state.openSectorModalKey = null;

    const liveRow = (state.summary?.tickers || []).find((x) => x.symbol === s) || {};
    const cached = state.tickerCache[`${state.date}:${s}`] || {};
    const curP = Number(liveRow.close || cached?.technical?.facts?.last_close || 0);
    const s1P = Number(liveRow.s1?.price || cached?.technical?.computed?.levels?.support?.[0]?.price || 0);
    const r1P = Number(liveRow.r1?.price || cached?.technical?.computed?.levels?.resistance?.[0]?.price || 0);

    const renderBody = () => {
      const symAlerts = (state.priceAlerts || []).filter((a) => a.symbol === s);
      const presets = [];
      if (r1P > curP && curP > 0) presets.push({ label: `R1 $${fmtNum(r1P)}`, dir: "above", target: Number(r1P.toFixed(2)) });
      if (s1P > 0 && s1P < curP) presets.push({ label: `S1 $${fmtNum(s1P)}`, dir: "below", target: Number(s1P.toFixed(2)) });
      if (curP > 0) {
        presets.push({ label: `+5% ($${fmtNum(curP * 1.05)})`, dir: "above", target: Number((curP * 1.05).toFixed(2)) });
        presets.push({ label: `-5% ($${fmtNum(curP * 0.95)})`, dir: "below", target: Number((curP * 0.95).toFixed(2)) });
      }
      box.innerHTML = `
        <div class="modal-card-hdr">
          <div>
            <div class="modal-eyebrow">Real-Time Target Watch</div>
            <h2 style="font-size:18px;margin:0">${esc(s)} Price Alerts</h2>
            <div class="muted" style="margin-top:2px">Current: <strong>$${fmtNum(curP)}</strong> · Evaluated live every 5s</div>
          </div>
          <button type="button" class="modal-close-inline" id="closeInfoModalBtn" aria-label="Close">✕</button>
        </div>

        ${presets.length ? `
          <div class="pa-presets-row">
            ${presets.map((p, idx) => `<button type="button" class="pa-preset-chip" data-pa-preset="${idx}">${esc(p.label)}</button>`).join("")}
          </div>
        ` : ""}

        <form id="priceAlertForm" class="pa-form">
          <div class="pa-dir-group" role="group" aria-label="Alert direction">
            <button type="button" class="pa-dir-btn active" data-pa-dir="above">Above ↑</button>
            <button type="button" class="pa-dir-btn" data-pa-dir="below">Below ↓</button>
          </div>
          <div class="pa-input-row">
            <input type="number" step="0.01" min="0.01" id="paTargetInput" class="auth-input" placeholder="Target price ($)" value="${curP > 0 ? (curP * 1.03).toFixed(2) : ""}" required />
            <button type="submit" class="btn-primary-accent pa-add-btn">Set Alert</button>
          </div>
        </form>

        <div class="pa-list">
          ${symAlerts.length ? symAlerts.map((a) => `
            <div class="pa-row ${a.triggeredAt ? "is-triggered" : ""}">
              <div class="pa-row-l">
                <span class="tag ${a.dir === "above" ? "bull" : "bear"}">${a.dir === "above" ? "Above ↑" : "Below ↓"}</span>
                <strong>$${fmtNum(a.target)}</strong>
                ${a.triggeredAt ? `<span class="tag amber">Triggered</span>` : `<span class="muted">${curP > 0 ? fmtPct(((a.target - curP) / curP) * 100, 1) : ""}</span>`}
              </div>
              <button type="button" class="pa-del-btn" data-pa-del="${esc(a.id)}" aria-label="Delete alert">✕</button>
            </div>
          `).join("") : `<div class="muted" style="padding:10px 2px;font-size:12.5px">No alerts set for ${esc(s)} yet.</div>`}
        </div>
      `;

      let selDir = "above";
      box.querySelector("#closeInfoModalBtn").onclick = closeInfoModal;
      box.querySelectorAll("[data-pa-dir]").forEach((b) => {
        b.onclick = () => {
          selDir = b.dataset.paDir;
          box.querySelectorAll("[data-pa-dir]").forEach((x) => x.classList.toggle("active", x === b));
        };
      });
      const addAlert = (dir, target) => {
        const tVal = Number(Number(target).toFixed(2));
        if (!Number.isFinite(tVal) || tVal <= 0) return;
        if (typeof Notification !== "undefined" && Notification.permission === "default") {
          Notification.requestPermission().catch(() => {});
        }
        state.priceAlerts.unshift({
          id: `pa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          symbol: s,
          dir,
          target: tVal,
          createdAt: new Date().toISOString(),
          triggeredAt: null,
        });
        state.priceAlerts = state.priceAlerts.slice(0, 50);
        savePriceAlerts();
        refreshStockAlertButton(s);
        showAppToast(`Alert set: ${s} ${dir} $${fmtNum(tVal)}`);
        renderBody();
      };
      box.querySelectorAll("[data-pa-preset]").forEach((btn) => {
        btn.onclick = () => {
          const p = presets[Number(btn.dataset.paPreset)];
          if (p) addAlert(p.dir, p.target);
        };
      });
      box.querySelector("#priceAlertForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const valNum = Number($("paTargetInput")?.value);
        if (valNum > 0) addAlert(selDir, valNum);
      });
      box.querySelectorAll("[data-pa-del]").forEach((btn) => {
        btn.onclick = () => {
          state.priceAlerts = state.priceAlerts.filter((a) => a.id !== btn.dataset.paDel);
          savePriceAlerts();
          refreshStockAlertButton(s);
          renderBody();
        };
      });
    };

    renderBody();
    modal.classList.remove("hidden");
  }

  function openSectorModal(sector) {
    if (!sector || !state.summary) return;
    const modal = $("infoModal");
    const box = $("infoModalBody");
    if (!modal || !box) return;
    state.openSectorModalKey = sector;

    const allTickers = state.summary.tickers || [];
    const hmSec = (state.summary.heatmap?.sectors || []).find((x) => x.sector === sector) || {};
    const members = allTickers
      .filter((r) => r.sector === sector)
      .sort((a, b) => (b.notable_score || 0) - (a.notable_score || 0));

    const secCounts = {};
    for (const t of allTickers) secCounts[t.sector] = (secCounts[t.sector] || 0) + 1;
    const allSecs = Object.keys(secCounts).sort((a, b) => secCounts[b] - secCounts[a]);

    box.innerHTML = `
      <div class="modal-card-hdr">
        <div>
          <div class="modal-eyebrow">Sector Intelligence Explorer</div>
          <h2 style="font-size:19px;text-transform:capitalize">${esc(fmtSector(sector))}</h2>
          <div class="muted" style="margin-top:2px" id="sectorModalSub">
            Benchmark ETF: <strong>${esc(hmSec.etf || members[0]?.sector_etf || "—")}</strong>
            (${fmtPct(hmSec.etf_ret_1d, 2)} 1D) · Equal-Weighted Avg 1D:
            <strong class="${clsPct(hmSec.avg_ret_1d)}">${fmtPct(hmSec.avg_ret_1d, 2)}</strong>
          </div>
        </div>
        <button type="button" class="modal-close-inline" id="closeInfoModalBtn" aria-label="Close">✕</button>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">
        <div class="control-group">
          <label for="modalSectorSelect" class="muted">Switch Sector</label>
          <select id="modalSectorSelect" class="select-control compact">
            ${allSecs.map((sec) => `<option value="${esc(sec)}" ${sec === sector ? "selected" : ""}>${esc(fmtSector(sec))}</option>`).join("")}
          </select>
        </div>
        <button class="btn-secondary compact-hdr-btn" id="filterScreenerBySecBtn">Open in Screener →</button>
      </div>

      <div class="rel-cards-grid" style="max-height:60vh;overflow-y:auto;padding-right:2px" id="sectorModalCards">
        ${members.map((r) => `
          <div class="rel-conn-card" data-sec-open="${esc(r.symbol)}" style="cursor:pointer">
            <div class="rcc-top">
              <div>
                <div class="rcc-sym">
                  <strong class="touch-name-link">${esc(r.symbol)} · ${esc(r.name)} ↗</strong>${r.is_core ? ' <span class="core-star">★</span>' : ""}
                  <span class="tag modal-mcap">${fmtCap(r.market_cap)}</span>
                </div>
              </div>
              <div style="text-align:right" class="modal-price-col">
                <div style="font-weight:800;font-size:15px">$${fmtNum(r.close)}</div>
                <span class="price-pill ${clsPct(r.change_1d_pct)}" style="font-size:12px">${fmtPct(r.change_1d_pct)}</span>
                ${renderExtMiniHtml(r)}
              </div>
            </div>
            <div class="rcc-stats">
              <span>21d vs SPY: <strong class="${clsPct(r.rs_spy_21d)}">${fmtPct(r.rs_spy_21d, 1)}</strong></span>
              <span>RSI-14: <strong class="${r.rsi14 < 30 ? "neg" : r.rsi14 > 70 ? "pos" : ""}">${fmtNum(r.rsi14, 1)}</strong></span>
              <span class="modal-score-tip" ${notableScoreTipAttr(r)}>Score: <strong class="modal-score-val">${fmtNum(r.notable_score, 1)}</strong> <span class="tip-badge">?</span></span>
            </div>
          </div>
        `).join("")}
      </div>
    `;

    modal.classList.remove("hidden");
    box.querySelector("#closeInfoModalBtn").onclick = closeInfoModal;
    const msel = box.querySelector("#modalSectorSelect");
    if (msel) msel.onchange = () => openSectorModal(msel.value);
    const fsBtn = box.querySelector("#filterScreenerBySecBtn");
    if (fsBtn) {
      fsBtn.onclick = () => {
        closeInfoModal();
        state.activeSector = sector;
        renderScreener();
        setView("screener");
      };
    }
    box.querySelectorAll("[data-sec-open]").forEach((b) => {
      b.onclick = () => { closeInfoModal(); openStock(b.dataset.secOpen); };
    });
  }

  function openMathGuideModal() {
    const modal = $("infoModal");
    const box = $("infoModalBody");
    if (!modal || !box) return;
    box.innerHTML = `
      <div class="modal-card-hdr">
        <div>
          <div class="modal-eyebrow">Quantitative Equity Research Methodology</div>
          <h2 style="font-size:19px">Mathematical Formulations &amp; Score Architecture</h2>
          <div class="muted">Every score on the dashboard uses deterministic, peer-reviewed quantitative finance equations (zero black-box AI). Hover or tap any score badge on any stock for its live plugged-in numbers.</div>
        </div>
        <button type="button" class="modal-close-inline" id="closeInfoModalBtn" aria-label="Close">✕</button>
      </div>

      <div class="math-guide-list">
        <div class="math-box">
          <div class="math-title">1. Multi-Factor Technical Composite (S<sub>tech</sub> ∈ [-1, +1]) &amp; Logistic Scenario Probabilities</div>
          <div class="math-eq">
            S<sub>tech</sub> = 0.30 · V<sub>MA</sub> + 0.30 · V<sub>Mom</sub> + 0.25 · V<sub>RS</sub> + 0.15 · V<sub>Pat</sub>
          </div>
          <div class="math-sub">
            • <strong>Moving-Average Regime Factor (V<sub>MA</sub>, weight 30%)</strong>:
              <code>V_MA = 0.4·sgn(C - SMA_200) + 0.3·sgn(C - SMA_50) + 0.3·sgn(SMA_50 - SMA_200)</code> (Weinstein stage trend structure).<br/>
            • <strong>Momentum Factor (V<sub>Mom</sub>, weight 30%)</strong>:
              <code>V_Mom = (1/3)·[sgn(MACD_12,26) + sgn(Hist_9) + clip((RSI_14 - 50)/25, -1, 1)]</code> (Appel MACD + Wilder RSI-14).<br/>
            • <strong>Cross-Sectional Relative Strength Factor (V<sub>RS</sub>, weight 25%)</strong>:
              <code>V_RS = 0.5·[tanh(α_63d,SPY / 0.15) + tanh(α_63d,Sector / 0.15)]</code> (3-month excess return vs S&amp;P 500 &amp; Sector ETF).<br/>
            • <strong>Structural Pattern Factor (V<sub>Pat</sub>, weight 15%)</strong>:
              Volume-confirmed pivot breakout/breakdown (<code>±1.0</code> if RVOL ≥ 1.3x, <code>±0.5</code> otherwise) &amp; regression channel slope.<br/>
            • <strong>Logistic Sigmoid Scenario Partition (P<sub>bull</sub> + P<sub>base</sub> + P<sub>bear</sub> = 100%)</strong>:<br/>
              <code>P_base = clip(0.45 - 0.20·|S_tech| + 0.10·I_range, 0.20, 0.55)</code><br/>
              <code>P_bull = (1 - P_base) / (1 + e^{-3 · S_tech})</code>, &nbsp; <code>P_bear = 1 - P_base - P_bull</code>
          </div>
        </div>

        <div class="math-box">
          <div class="math-title">2. Fractal Pivot &amp; Volume-at-Price (VAP) S/R Confluence Strength (0–100)</div>
          <div class="math-eq">
            Strength(L) = 100 × [ 0.35·(1 - e<sup>-N<sub>w</sub>/3</sup>) + 0.30·VAP(L ± 0.5·ATR<sub>14</sub>) + 0.20·(0.5<sup>Δt/60</sup>) + 0.10·I<sub>MTF</sub> + 0.05·C<sub>round</sub> ]
          </div>
          <div class="math-sub">
            • <strong>Poisson Touch Saturation (35%)</strong>: <code>C_touch = 1 - exp(-N_w / 3)</code> where daily fractal swing pivots weight <code>1.0</code> and weekly fractal pivots weight <code>1.5</code>.<br/>
            • <strong>Volume-Profile Density (30%)</strong>: Normalized 180-day Volume-at-Price (VAP) mass within <code>±0.5·ATR_14</code> divided by the densest price bin (Point of Control).<br/>
            • <strong>Exponential Time-Decay Recency (20%)</strong>: <code>C_recency = 0.5^(Δt / 60 days)</code> (60-trading-day half-life).<br/>
            • <strong>Multi-Timeframe Alignment (10%)</strong>: <code>I_MTF = 1.0</code> if both Daily and Weekly fractal pivots cluster within <code>0.6·ATR_14</code>.<br/>
            • <strong>Psychological Round Number (5%)</strong>: <code>1.0</code> at major powers of 10 (<code>$100, $200, $1000</code>), <code>0.5</code> at half-steps (<code>$50, $150</code>).
          </div>
        </div>

        <div class="math-box">
          <div class="math-title">3. Daily Notable / Catalyst Attention Score (0–100)</div>
          <div class="math-eq">
            S<sub>notable</sub> = 12·min(|r<sub>1d</sub>|/ATR%, 3)·I<sub>z≥1</sub> + 8·(min(RVOL<sub>20</sub>,3)-1)·I<sub>RVOL&gt;1.3</sub> + S<sub>struct</sub> + 6·I<sub>RSI∉[25,75]</sub> + (0.25·I<sub>max</sub> + 1.5·N<sub>24h</sub>) + 8·I<sub>SEC</sub> + 4·I<sub>Form4</sub> + 10·I<sub>Earn≤7d</sub>
          </div>
          <div class="math-sub">
            • <strong>Wilder ATR-Normalized Volatility Z-Score</strong>: <code>z_ATR = |r_1d| / (ATR_14 / Close)</code> measures daily return in units of the stock's own true range (up to 36 pts at 3σ).<br/>
            • <strong>Abnormal Relative Volume (RVOL<sub>20</sub>)</strong>: <code>V_t / SMA_20(V)</code> adds up to 16 pts when volume exceeds 1.3x the 20-day mean.<br/>
            • <strong>Catalysts</strong>: Structural breakouts (+10–15 pts), RSI tail extremes (+6 pts), verified news importance &amp; velocity (up to 32.5 pts), material SEC 8-K/10-Q/10-K (+8 pts), Form 4 open-market insider flow ≥ $1M (+4 pts), and earnings within 7 days (+10 pts).
          </div>
        </div>

        <div class="math-box">
          <div class="math-title">4. Supply-Chain &amp; Ecosystem Network Quantitative Metrics (60d Pearson r &amp; Sensitivity β)</div>
          <div class="math-eq">
            r<sub>60d</sub>(A,B) = Cov<sub>60d</sub>(r<sub>A</sub>, r<sub>B</sub>) / (σ<sub>A</sub> · σ<sub>B</sub>), &nbsp;&nbsp; β<sub>B|A</sub> = Cov<sub>60d</sub>(r<sub>B</sub>, r<sub>A</sub>) / Var<sub>60d</sub>(r<sub>A</sub>)
          </div>
          <div class="math-sub">
            Every supply-chain, customer, and partner edge combines <strong>Fundamental Financial Scale</strong> (annual COGS/CapEx flow $, % of revenue, or MW/GW contracted power capacity) with <strong>Empirical 60-Trading-Day Return Correlation (r<sub>60d</sub>)</strong> and <strong>Co-Movement Sensitivity (β<sub>B|A</sub>)</strong> computed from daily closing prices.
          </div>
        </div>
      </div>
    `;
    modal.classList.remove("hidden");
    box.querySelector("#closeInfoModalBtn").onclick = closeInfoModal;
  }

  function openAppInstallModal() {
    if (state.deferredInstallPrompt) {
      state.deferredInstallPrompt.prompt();
      state.deferredInstallPrompt.userChoice.finally(() => { state.deferredInstallPrompt = null; });
      return;
    }
    const modal = $("infoModal");
    const box = $("infoModalBody");
    if (!modal || !box) return;
    const appUrl = "https://esrasekerci.github.io/equity-dashboard/";
    box.innerHTML = `
      <div class="modal-card-hdr">
        <div>
          <div class="modal-eyebrow">Progressive Web App (PWA) &amp; Live URL</div>
          <h2 style="font-size:19px">Where to Access &amp; Install the Equity Research App</h2>
          <div class="muted">Works as a standalone full-screen application on iPhone, iPad, Android, macOS, and Windows.</div>
        </div>
        <button type="button" class="modal-close-inline" id="closeInfoModalBtn" aria-label="Close">✕</button>
      </div>

      <div class="math-guide-list">
        <div class="math-box">
          <div class="math-title">Live Web App URL</div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px">
            <code style="padding:7px 10px;background:var(--bg-card);border:1px solid var(--border);border-radius:8px;font-size:13px;color:var(--accent-2);flex:1">${esc(appUrl)}</code>
            <button class="btn-secondary" id="copyAppUrlBtn">Copy Link</button>
          </div>
        </div>
        <div class="math-box">
          <div class="math-title">Install on iPhone / iPad (iOS Safari)</div>
          <div class="math-sub">1. Open <strong>${esc(appUrl)}</strong> in Safari.<br/>2. Tap the <strong>Share</strong> icon on the bottom bar.<br/>3. Tap <strong>Add to Home Screen</strong> to launch full-screen as a standalone app.</div>
        </div>
        <div class="math-box">
          <div class="math-title">Install on Android (Chrome) &amp; Desktop</div>
          <div class="math-sub">1. Tap the browser menu (<strong>⋮</strong>) on Android or the install icon in the desktop address bar.<br/>2. Select <strong>Install App / Add to Home Screen</strong>.</div>
        </div>
      </div>
    `;
    modal.classList.remove("hidden");
    box.querySelector("#closeInfoModalBtn").onclick = closeInfoModal;
    const copyBtn = box.querySelector("#copyAppUrlBtn");
    if (copyBtn) {
      copyBtn.onclick = () => {
        navigator.clipboard?.writeText(appUrl);
        copyBtn.textContent = "✓ Copied!";
      };
    }
  }

  function wireSectorLinks(root = document) {
    root.querySelectorAll(".sector-link[data-sector]").forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        openSectorModal(el.dataset.sector);
      };
    });
  }

  async function loadDate(dateStr, openTicker = null) {
    $("loadingState").classList.remove("hidden");
    $("errorState").classList.add("hidden");
    try {
      state.date = dateStr;
      state.summary = await fetchJson(`data/${dateStr}/summary.json`);
      const nowEtIso = (() => {
        try {
          return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
        } catch {
          return new Date().toISOString().slice(0, 10);
        }
      })();
      const etMidnightMs = (iso) => {
        const [y, m, d] = String(iso || "").slice(0, 10).split("-").map(Number);
        return y && m && d ? Date.UTC(y, m - 1, d) : NaN;
      };
      const todayEtMs = etMidnightMs(nowEtIso);
      const recomputedSoon = [];
      for (const row of (state.summary.tickers || [])) {
        if (row.notable_score != null) {
          row.notable_score = Math.min(100, Math.max(0, Number(row.notable_score)));
        }
        if (row.notable_bd && row.notable_bd.total != null) {
          row.notable_bd.total = Math.min(100, Math.max(0, Number(row.notable_bd.total)));
        }
        const cik10 = row.cik ? String(row.cik).padStart(10, "0") : null;
        const secHub = cik10
          ? `https://www.sec.gov/edgar/browse/?CIK=${cik10}`
          : `https://www.sec.gov/edgar/search/#/q=${encodeURIComponent(row.symbol)}`;

        if (Number.isFinite(todayEtMs)) {
          // If an upcoming date has passed in real US Eastern time before next daily build, roll it into last_earnings_date
          if (row.next_earnings_date && row.next_earnings_date < nowEtIso) {
            if (!row.last_earnings_date || row.next_earnings_date > row.last_earnings_date) {
              row.last_earnings_date = row.next_earnings_date;
              row.last_earnings_url = secHub;
              row.last_earnings_source = "SEC Filings";
            }
            row.next_earnings_date = null;
            row.next_earnings_days = null;
          }
          if (row.next_earnings_date) {
            const nm = etMidnightMs(row.next_earnings_date);
            row.next_earnings_days = Number.isFinite(nm) ? Math.round((nm - todayEtMs) / 86400000) : null;
            if (!row.next_earnings_url) row.next_earnings_url = secHub;
            if (!row.next_earnings_source) row.next_earnings_source = "SEC Filings";
          }
          if (row.last_earnings_date) {
            const lm = etMidnightMs(row.last_earnings_date);
            row.last_earnings_days = Number.isFinite(lm) ? Math.round((lm - todayEtMs) / 86400000) : null;
            if (!row.last_earnings_url) row.last_earnings_url = secHub;
            if (!row.last_earnings_source) row.last_earnings_source = "SEC Filings";
          }
          // Primary Screener / Watchlist display slot
          if (row.last_earnings_days != null && row.last_earnings_days >= -5 && row.last_earnings_days <= 0 && (row.next_earnings_days == null || row.next_earnings_days > 5)) {
            row.earnings_date = row.last_earnings_date;
            row.earnings_days = row.last_earnings_days;
            row.earnings_url = row.last_earnings_url;
            row.earnings_source = row.last_earnings_source;
          } else if (row.next_earnings_date && row.next_earnings_days != null) {
            row.earnings_date = row.next_earnings_date;
            row.earnings_days = row.next_earnings_days;
            row.earnings_url = row.next_earnings_url;
            row.earnings_source = row.next_earnings_source;
          } else if (row.last_earnings_date && row.last_earnings_days != null) {
            row.earnings_date = row.last_earnings_date;
            row.earnings_days = row.last_earnings_days;
            row.earnings_url = row.last_earnings_url;
            row.earnings_source = row.last_earnings_source;
          } else if (row.earnings_date) {
            const em = etMidnightMs(row.earnings_date);
            if (Number.isFinite(em)) row.earnings_days = Math.round((em - todayEtMs) / 86400000);
          }

          if (row.next_earnings_days != null && row.next_earnings_days >= 0 && row.next_earnings_days <= 10) {
            recomputedSoon.push({
              symbol: row.symbol,
              name: row.name,
              date: row.next_earnings_date,
              days: row.next_earnings_days,
              url: row.next_earnings_url || secHub,
              source: row.next_earnings_source || "SEC Filings",
            });
          } else if (row.last_earnings_days != null && row.last_earnings_days >= -10 && row.last_earnings_days < 0) {
            recomputedSoon.push({
              symbol: row.symbol,
              name: row.name,
              date: row.last_earnings_date,
              days: row.last_earnings_days,
              url: row.last_earnings_url || secHub,
              source: row.last_earnings_source || "SEC Filings",
            });
          }
        }
      }
      if (recomputedSoon.length > 0 || (state.summary.tickers || []).some((t) => t.next_earnings_date || t.last_earnings_date)) {
        recomputedSoon.sort((a, b) => {
          const aUp = a.days >= 0 ? 0 : 1;
          const bUp = b.days >= 0 ? 0 : 1;
          if (aUp !== bUp) return aUp - bUp;
          return a.days >= 0 ? (a.days - b.days) : (b.days - a.days);
        });
        state.summary.alerts = state.summary.alerts || {};
        state.summary.alerts.earnings_soon = recomputedSoon;
      }
      const fomcObj = state.summary.macro?.fomc;
      const fomcPulse = state.summary.alerts?.macro_pulse?.fomc;
      if (fomcObj?.next_meeting?.[1] && Number.isFinite(todayEtMs)) {
        const fm = etMidnightMs(fomcObj.next_meeting[1]);
        if (Number.isFinite(fm)) {
          const dLeft = Math.max(0, Math.round((fm - todayEtMs) / 86400000));
          fomcObj.days_to_decision = dLeft;
          if (fomcPulse) fomcPulse.days_to_decision = dLeft;
        }
      }
      $("dateSelect").value = dateStr;
      $("navTickerCount").textContent = String(state.summary.n_tickers || 0);
      if ($("viewAllScreenerBtn")) $("viewAllScreenerBtn").textContent = `View all ${state.summary.n_tickers || 0} →`;
      renderOverview();
      renderScreener();
      renderNetworkView();
      renderSmartMoney();
      renderAuthorities();
      renderMacro();
      renderFormulasView();
      $("loadingState").classList.add("hidden");
      if (openTicker) {
        await openStock(openTicker.toUpperCase(), { replace: true });
      } else if (state.view === "stock" && state.activeTicker) {
        await openStock(state.activeTicker, { replace: true });
      } else {
        setView(state.view, { replace: true });
      }
    } catch (err) {
      $("loadingState").classList.add("hidden");
      $("errorState").textContent = `Could not load report for ${dateStr}: ${err.message}`;
      $("errorState").classList.remove("hidden");
    }
  }

  // ---- OVERVIEW ----
  function renderOverview() {
    const s = state.summary;
    const hm = s.heatmap || {};
    const br = s.breadth || {};
    const mp = (s.alerts && s.alerts.macro_pulse) || {};

    // Pinned Top Banner when any stock reports Earnings TODAY (US Eastern calendar date)
    const todayEarnEl = $("todayEarningsBanner");
    if (todayEarnEl) {
      const earnToday = (s.tickers || []).filter(
        (t) => t.next_earnings_days === 0 || t.last_earnings_days === 0 || (!t.next_earnings_date && !t.last_earnings_date && t.earnings_days === 0)
      );
      if (earnToday.length > 0) {
        todayEarnEl.innerHTML = `
          <div class="te-head">
            <span class="te-tag">Earnings Today</span>
          </div>
          <div class="te-pills">
            ${earnToday.map((t) => {
              const eUrl = (t.last_earnings_days === 0 ? t.last_earnings_url : t.next_earnings_url) || t.earnings_url || `https://www.sec.gov/edgar/search/#/q=${encodeURIComponent(t.symbol)}`;
              const eSrc = (t.last_earnings_days === 0 ? t.last_earnings_source : t.next_earnings_source) || t.earnings_source || "SEC Filings";
              return `<a class="ticker-pill te-pill" href="${esc(secHtmlUrl(eUrl))}" target="_blank" rel="noopener" style="text-decoration:none;color:inherit"><strong>${esc(t.symbol)}</strong><span class="muted">${esc(t.name)}</span><span class="warn">${esc(eSrc)} ↗</span></a>`;
            }).join("")}
          </div>
        `;
        todayEarnEl.classList.remove("hidden");
      } else {
        todayEarnEl.classList.add("hidden");
      }
    }

    applyOverviewLayout();
    renderOverviewWatchlist();
    renderOverviewNews();
    syncNewsBadgeCounts();

    // KPI Strip
    const adv = br.advancers ?? 0;
    const dec = br.decliners ?? 0;
    const tot = Math.max(1, adv + dec);
    const advPct = Math.round((adv / tot) * 100);
    const fomcDays = mp.fomc && mp.fomc.days_to_decision != null ? `${mp.fomc.days_to_decision}d` : "—";
    const fomcNext = mp.fomc && mp.fomc.next_meeting ? mp.fomc.next_meeting[1] : "";

    const sessRaw = usMarketSessionLabel();
    const sessNice = sessRaw === "MARKET OPEN" ? "Open" : sessRaw === "PRE-MARKET" ? "Pre-Mkt" : sessRaw === "AFTER-HOURS" ? "After-Hrs" : "Closed";
    const sessCls = sessRaw === "MARKET OPEN" ? "is-open" : (sessRaw === "PRE-MARKET" || sessRaw === "AFTER-HOURS") ? "is-ext" : "";

    const kpis = [
      {
        label: "SPY (1D)",
        val: fmtPct(hm.spy_ret_1d),
        cls: clsPct(hm.spy_ret_1d),
        sub: `21D: ${fmtPct(hm.spy_ret_21d)}`,
        badge: `<span class="kpi-sess-pill ${sessCls}" id="ovMarketSessionPill">${esc(sessNice)}</span>`,
      },
      {
        label: "Breadth",
        tip: "breadth",
        val: `${adv}↑ / ${dec}↓`,
        cls: clsPct(br.avg_ret_1d),
        sub: `Avg 1D: ${fmtPct(br.avg_ret_1d)}`,
        extra: `<div class="breadth-bar"><div class="breadth-up" style="width:${advPct}%"></div><div class="breadth-dn" style="width:${100 - advPct}%"></div></div>`,
      },
      { label: "US 10Y", tip: "dgs10", val: mp.dgs10 ? `${fmtNum(mp.dgs10.latest, 2)}%` : "—", cls: "", sub: mp.dgs10 && mp.dgs10.change_1d != null ? `1D: ${fmtSignedDelta(mp.dgs10.change_1d)}pp` : (mp.dgs10 ? `1W: ${fmtNum(mp.dgs10.change_1w, 2)}pp` : "Live") },
      { label: "VIX", tip: "vix", val: mp.vix ? fmtNum(mp.vix.latest, 2) : "—", cls: mp.vix && mp.vix.latest >= 20 ? "warn" : "", sub: mp.vix && mp.vix.change_pct != null ? `1D: ${fmtPct(mp.vix.change_pct, 1)}` : (mp.vix ? `1W: ${fmtNum(mp.vix.change_1w, 1)}` : "Live") },
      { label: "WTI Oil", val: mp.wti ? `$${fmtNum(mp.wti.latest, 2)}` : "—", cls: "", sub: mp.wti && mp.wti.change_pct != null ? `1D: ${fmtPct(mp.wti.change_pct, 1)}` : (mp.wti ? `1M: ${fmtNum(mp.wti.change_1m, 1)}` : "Live") },
      { label: "Next FOMC", tip: "fomc", val: fomcDays, cls: "", sub: fomcNext ? fomcNext : "Fed calendar" },
    ];
    $("kpiStrip").innerHTML = kpis.map((k) => `
      <div class="kpi-card">
        <div class="kpi-label-row">
          <div class="kpi-label" ${k.tip ? tipAttr(k.tip) : ""}>${esc(k.label)}${k.tip ? '<span class="tip-badge">?</span>' : ""}</div>
          ${k.badge || ""}
        </div>
        <div class="kpi-val ${k.cls}">${esc(k.val)}</div>
        <div class="kpi-sub">${esc(k.sub)}</div>
        ${k.extra || ""}
      </div>
    `).join("");

    // Alerts Radar
    const al = s.alerts || {};
    const patternsAll = [
      ...(al.breakouts || []).map((x) => ({ ...x, dir: "bull" })),
      ...(al.breakdowns || []).map((x) => ({ ...x, dir: "bear" })),
    ];
    const INITIAL_SHOW = 6;
    const alertsHtml = [
      {
        title: "Patterns & Breakouts",
        count: patternsAll.length,
        items: patternsAll.map((p, idx) => `<span class="ticker-pill${idx >= INITIAL_SHOW ? " alert-extra-pill hidden" : ""}" data-sym="${esc(p.symbol)}"><strong>${esc(p.symbol)}</strong><span class="${p.dir === "bull" ? "pos" : "neg"}">${esc(p.kind)}</span></span>`),
        empty: "No active pattern signals",
      },
      {
        title: "Earnings Window (±10d)",
        count: (al.earnings_soon || []).length,
        items: (al.earnings_soon || []).map((e, idx) => {
          const row = (s.tickers || []).find((t) => t.symbol === e.symbol) || {};
          const rawUrl = e.url || (e.days <= 0 ? row.last_earnings_url : row.next_earnings_url) || row.earnings_url || `https://www.sec.gov/edgar/search/#/q=${encodeURIComponent(e.symbol)}`;
          const eUrl = secHtmlUrl(rawUrl);
          const dayLbl = e.days === 0 ? "TODAY" : e.days === 1 ? "Tomorrow" : e.days > 1 ? `in ${e.days}d` : `${Math.abs(e.days)}d ago`;
          return `<a class="ticker-pill${idx >= INITIAL_SHOW ? " alert-extra-pill hidden" : ""}" href="${esc(eUrl)}" target="_blank" rel="noopener" title="${esc(e.date || "")} · ${esc(e.source || "SEC")}" style="text-decoration:none;color:inherit"><strong>${esc(e.symbol)}</strong><span class="warn">${esc(dayLbl)} ↗</span></a>`;
        }),
        empty: "No watchlist earnings within ±10d",
      },
      {
        title: "Extreme RSI (<30 / >70)",
        count: (al.oversold || []).length + (al.overbought || []).length,
        items: [
          ...(al.oversold || []).map((x) => ({ symbol: x.symbol, rsi14: x.rsi14, cls: "neg" })),
          ...(al.overbought || []).map((x) => ({ symbol: x.symbol, rsi14: x.rsi14, cls: "pos" })),
        ].map((x, idx) => `<span class="ticker-pill${idx >= INITIAL_SHOW ? " alert-extra-pill hidden" : ""}" data-sym="${esc(x.symbol)}"><strong>${esc(x.symbol)}</strong><span class="${x.cls}">${x.rsi14}</span></span>`),
        empty: "All tickers neutral (30–70)",
      },
      {
        title: "Form 4 Insider Buys",
        count: (al.insider_buys || []).length,
        items: (al.insider_buys || []).map((x, idx) => `<span class="ticker-pill${idx >= INITIAL_SHOW ? " alert-extra-pill hidden" : ""}" data-sym="${esc(x.symbol)}"><strong>${esc(x.symbol)}</strong><span class="pos">${x.buys} buy${x.buys > 1 ? "s" : ""}</span></span>`),
        empty: "No open-market Form 4 buys",
      },
    ];
    $("alertsSection").innerHTML = alertsHtml.map((c) => {
      const extra = Math.max(0, c.items.length - INITIAL_SHOW);
      return `
      <div class="alert-card${extra > 0 ? " has-more" : ""}" data-expanded="false">
        <div class="alert-title"><span>${esc(c.title)}</span><span class="alert-count">${c.count}</span></div>
        <div class="alert-pills">${c.items.length ? c.items.join("") : `<span class="muted">${c.empty}</span>`}</div>
      </div>
    `;
    }).join("");
    const toggleAlertCard = (card) => {
      if (!card || !card.classList.contains("has-more")) return;
      const nextExpanded = card.dataset.expanded !== "true";
      card.dataset.expanded = String(nextExpanded);
      card.querySelectorAll(".alert-extra-pill").forEach((p) => {
        p.classList.toggle("hidden", !nextExpanded);
        p.style.display = nextExpanded ? "inline-flex" : "none";
      });
    };
    $("alertsSection").onclick = (ev) => {
      if (ev.target.closest("a.ticker-pill")) return;
      const pill = ev.target.closest(".ticker-pill[data-sym]");
      if (pill) {
        openStock(pill.dataset.sym);
        return;
      }
      const card = ev.target.closest(".alert-card.has-more");
      if (card) {
        toggleAlertCard(card);
      }
    };

    // Earnings Calendar (Separate verified Upcoming & Recently Reported tracks across all 100 equities)
    const ecGrid = $("earningsCalendarGrid");
    if (ecGrid) {
      const allT = s.tickers || [];
      const upcoming = allT
        .map((t) => ({
          symbol: t.symbol,
          name: t.name,
          date: t.next_earnings_date ?? (t.earnings_days != null && t.earnings_days >= 0 ? t.earnings_date : null),
          days: t.next_earnings_days ?? (t.earnings_days != null && t.earnings_days >= 0 ? t.earnings_days : null),
          url: t.next_earnings_url || t.earnings_url,
          source: t.next_earnings_source || "SEC Filings",
        }))
        .filter((x) => x.date && x.days != null && x.days >= 0)
        .sort((a, b) => a.days - b.days || a.symbol.localeCompare(b.symbol));

      const recent = allT
        .map((t) => ({
          symbol: t.symbol,
          name: t.name,
          date: t.last_earnings_date ?? (t.earnings_days != null && t.earnings_days < 0 ? t.earnings_date : null),
          days: t.last_earnings_days ?? (t.earnings_days != null && t.earnings_days < 0 ? t.earnings_days : null),
          url: t.last_earnings_url || t.earnings_url,
          source: t.last_earnings_source || t.earnings_source || "SEC Filing",
        }))
        .filter((x) => x.date && x.days != null && x.days <= 0 && x.days >= -14)
        .sort((a, b) => b.days - a.days || a.symbol.localeCompare(b.symbol));

      const EARN_SHOW = 6;
      const renderEarnRow = (item, idx) => {
        const d = item.days;
        const badgeTxt = d === 0 ? "TODAY" : d === 1 ? "Tomorrow" : d > 1 ? `in ${d}d` : `${Math.abs(d)}d ago`;
        const badgeCls = d >= 0 && d <= 7 ? "amber" : "";
        const officialUrl = secHtmlUrl(item.url || `https://www.sec.gov/edgar/search/#/q=${encodeURIComponent(item.symbol)}`);
        const srcLabel = item.source || "SEC Filings";
        const extraCls = idx >= EARN_SHOW ? " earn-extra-row hidden" : "";
        return `
          <a class="level-row earn-row${extraCls}" href="${esc(officialUrl)}" target="_blank" rel="noopener" style="text-decoration:none;color:inherit">
            <div class="earn-row-main">
              <div class="earn-row-left">
                <strong>${esc(item.symbol)}</strong>
                <span class="muted earn-row-name">${esc(item.name)}</span>
              </div>
              <span class="earn-row-src">${esc(srcLabel)} ↗</span>
            </div>
            <div class="earn-row-right">
              <span class="tag ${badgeCls}">${esc(badgeTxt)}</span>
              <span class="earn-row-date">${esc(item.date)}</span>
            </div>
          </a>`;
      };

      ecGrid.innerHTML = `
        <div class="panel earn-panel${upcoming.length > EARN_SHOW ? " has-more" : ""}" data-expanded="false">
          <div class="alert-title" style="margin-bottom:10px"><span>Upcoming Quarterly Earnings</span><span class="alert-count">${upcoming.length}</span></div>
          <div class="level-list">
            ${upcoming.length ? upcoming.map(renderEarnRow).join("") : `<div class="muted">No upcoming earnings dates scheduled yet.</div>`}
          </div>
        </div>
        <div class="panel earn-panel${recent.length > EARN_SHOW ? " has-more" : ""}" data-expanded="false">
          <div class="alert-title" style="margin-bottom:10px"><span>Recently Reported (Last 14 Days)</span><span class="alert-count">${recent.length}</span></div>
          <div class="level-list">
            ${recent.length ? recent.map(renderEarnRow).join("") : `<div class="muted">No earnings reported in the last 14 days.</div>`}
          </div>
        </div>
      `;
      ecGrid.onclick = (ev) => {
        if (ev.target.closest("a.level-row")) return;
        const panel = ev.target.closest(".earn-panel.has-more");
        if (!panel) return;
        const nextExpanded = panel.dataset.expanded !== "true";
        panel.dataset.expanded = String(nextExpanded);
        panel.querySelectorAll(".earn-extra-row").forEach((r) => {
          r.classList.toggle("hidden", !nextExpanded);
          r.style.display = nextExpanded ? "" : "none";
        });
      };
    }

    // Sector Heatmap (clicking any sector opens the clean Sector Explorer modal)
    const sectors = hm.sectors || [];
    $("sectorHeatmap").innerHTML = sectors.map((sec) => {
      const r = sec.avg_ret_1d != null ? sec.avg_ret_1d : sec.etf_ret_1d;
      const intensity = Math.min(0.28, Math.max(0.08, Math.abs(r || 0) / 28));
      const bg = r > 0 ? `rgba(34, 197, 94, ${intensity})` : r < 0 ? `rgba(244, 63, 94, ${intensity})` : "var(--bg-card)";
      return `
        <div class="heat-tile" data-sector="${esc(sec.sector)}" style="background:${bg}">
          <div class="heat-top">
            <span class="heat-name">${esc(fmtSector(sec.sector))}</span>
            <span class="heat-etf">${esc(sec.etf)}</span>
          </div>
          <div class="heat-ret ${clsPct(r)}">${fmtPct(r)}</div>
          <div class="muted">ETF ${fmtPct(sec.etf_ret_1d, 1)}</div>
        </div>
      `;
    }).join("");
    $("sectorHeatmap").querySelectorAll(".heat-tile").forEach((el) => {
      el.onclick = () => openSectorModal(el.dataset.sector);
    });

    // Notable Movers (dynamically ranked & generated from live synchronized ticker state)
    renderOverviewWatchlist();
    renderNotableMoversGrid();
    renderOverviewFlows();
  }

  function renderOverviewFlows() {
    const box = $("overviewFlowsGrid");
    const s = state.summary;
    if (!box || !s) return;
    const sm = s.smart_money || {};
    const bySym = Object.fromEntries((s.tickers || []).map((t) => [t.symbol, t]));

    // 1. Top Session Volume Surges (Accumulation / Distribution >= 1.35x RVOL)
    const vf = [...(sm.volume_flow || [])].slice(0, 4);
    const vfHtml = vf.length
      ? vf.map((x) => {
          const lr = bySym[x.symbol] || x;
          const chg = lr.change_1d_pct ?? x.change_1d_pct ?? 0;
          const rvol = lr.vol_ratio_20d ?? x.vol_ratio_20d ?? 0;
          const isAcc = chg >= 0;
          const turn = lr.dollar_volume_usd || x.dollar_volume_usd || 0;
          return `
            <div class="ov-flow-row" data-sym="${esc(x.symbol)}">
              <div class="ov-flow-l">
                <strong>${esc(x.symbol)}</strong>
                <span class="tag ${isAcc ? "bull" : "bear"}">${isAcc ? "Accumulation" : "Distribution"}</span>
                ${turn > 0 ? `<span class="muted">${fmtCap(turn)}</span>` : ""}
              </div>
              <div class="ov-flow-r">
                <span class="ov-flow-metric">${fmtNum(rvol, 2)}x vol</span>
                <span class="${clsPct(chg)}"><strong>${fmtPct(chg, 1)}</strong></span>
              </div>
            </div>
          `;
        }).join("")
      : `<div class="muted" style="font-size:12px">No session volume surges (&ge;1.35x) detected yet.</div>`;

    // 2. Top Open-Market Form 4 Insider Buys & 13D/13G Whale Filings
    const insBuys = [...(sm.insider_buys || [])];
    const whales = [...(sm.whale_filings || [])];
    const combinedFilings = [
      ...insBuys.slice(0, 3).map((b) => ({
        symbol: b.symbol,
        badge: b.value_usd ? `Buy ${fmtCap(b.value_usd)}` : "Form 4 Buy",
        badgeCls: "bull",
        sub: (b.published || "").slice(0, 10),
        url: secHtmlUrl(b.url || ""),
        title: b.title || "",
      })),
      ...whales.slice(0, 2).map((w) => ({
        symbol: w.symbol,
        badge: w.form || "13D/13G",
        badgeCls: "amber",
        sub: (w.published || "").slice(0, 10),
        url: secHtmlUrl(w.url || ""),
        title: w.title || "",
      })),
    ].slice(0, 4);

    const insHtml = combinedFilings.length
      ? combinedFilings.map((item) => {
          const lr = bySym[item.symbol] || {};
          const chg = lr.change_1d_pct;
          return `
            <div class="ov-flow-row" data-sym="${esc(item.symbol)}">
              <div class="ov-flow-l">
                <strong>${esc(item.symbol)}</strong>
                <span class="tag ${item.badgeCls}">${esc(item.badge)}</span>
                <span class="muted">${esc(item.sub)}</span>
              </div>
              <div class="ov-flow-r">
                ${chg != null ? `<span class="${clsPct(chg)}"><strong>${fmtPct(chg, 1)}</strong></span>` : ""}
                ${item.url ? `<a class="ov-flow-sec-link" href="${esc(item.url)}" target="_blank" rel="noopener" title="${esc(item.title)}" onclick="event.stopPropagation()">SEC ↗</a>` : ""}
              </div>
            </div>
          `;
        }).join("")
      : `<div class="muted" style="font-size:12px">No recent open-market Form 4 buys or 13D/13G filings.</div>`;

    // 3. Crowded Short Float & Squeeze Radar
    const si = [...(sm.short_interest || [])].slice(0, 4);
    const siHtml = si.length
      ? si.map((x) => {
          const lr = bySym[x.symbol] || x;
          const chg = lr.change_1d_pct ?? x.change_1d_pct ?? 0;
          const sf = Number(x.short_pct_float || 0);
          const isSqueeze = sf >= 10 && Number(chg) >= 2.0;
          return `
            <div class="ov-flow-row" data-sym="${esc(x.symbol)}">
              <div class="ov-flow-l">
                <strong>${esc(x.symbol)}</strong>
                <span class="tag ${isSqueeze ? "bull" : (sf >= 15 ? "bear" : "amber")}">${isSqueeze ? "Squeeze" : `${fmtNum(sf, 1)}% float`}</span>
                ${isSqueeze ? `<span class="muted">${fmtNum(sf, 1)}% short</span>` : `<span class="muted">${esc((lr.name || "").split(/\s+/)[0] || "")}</span>`}
              </div>
              <div class="ov-flow-r">
                <span class="${clsPct(chg)}"><strong>${fmtPct(chg, 1)}</strong></span>
              </div>
            </div>
          `;
        }).join("")
      : `<div class="muted" style="font-size:12px">Short interest data unavailable.</div>`;

    box.innerHTML = `
      <div class="panel ov-flow-card">
        <div class="alert-title" ${tipAttr("vol_ratio")}><span>Volume Accumulation &amp; Distribution</span><span class="alert-count">${(sm.volume_flow || []).length}</span></div>
        <div class="ov-flow-list">${vfHtml}</div>
      </div>
      <div class="panel ov-flow-card">
        <div class="alert-title" ${tipAttr("form4")}><span>Insider Form 4 Buys &amp; 13D/G Whales</span><span class="alert-count">${(sm.insider_buys || []).length + (sm.whale_filings || []).length}</span></div>
        <div class="ov-flow-list">${insHtml}</div>
      </div>
      <div class="panel ov-flow-card">
        <div class="alert-title" ${tipAttr("short_float")}><span>Highest Short Float &amp; Squeeze Radar</span><span class="alert-count">${(sm.short_interest || []).length}</span></div>
        <div class="ov-flow-list">${siHtml}</div>
      </div>
    `;

    box.querySelectorAll(".ov-flow-row[data-sym]").forEach((row) => {
      row.onclick = () => openStock(row.dataset.sym);
    });
  }

  function buildLiveNotableBullets(row, staticWhyMap) {
    const bullets = [];
    const bd = row.notable_bd || {};
    const chg = Number(row.change_1d_pct || 0);
    if (Math.abs(chg) >= 1.2 && bd.z_atr != null && bd.z_atr > 0) {
      bullets.push(`${fmtPct(chg, 1)} 1D move (${fmtNum(bd.z_atr, 1)}x normal daily range)`);
    } else if (Math.abs(chg) >= 1.5) {
      bullets.push(`${fmtPct(chg, 1)} session move ($${fmtNum(row.close)})`);
    }
    const rvol = Number(row.vol_ratio_20d || bd.rvol_20d || 0);
    if (rvol >= 1.3) {
      bullets.push(`Volume ${fmtNum(rvol, 2)}x 20-day average`);
    }
    const rawWhy = staticWhyMap[row.symbol] || row.notable_why || [];
    for (const w of rawWhy) {
      if (/move\s*=\s*[\d.]+x/i.test(w) || /^volume\s+[\d.]+x/i.test(w)) continue;
      bullets.push(w);
      if (bullets.length >= 2) break;
    }
    if (bullets.length < 2 && row.rsi14 != null && (row.rsi14 <= 30 || row.rsi14 >= 70)) {
      bullets.push(`RSI-14 ${row.rsi14 <= 30 ? "oversold" : "overbought"} at ${fmtNum(row.rsi14, 1)}`);
    }
    if (bullets.length < 2 && row.earnings_days != null && Math.abs(row.earnings_days) <= 7) {
      bullets.push(`Earnings ${row.earnings_days === 0 ? "today" : row.earnings_days > 0 ? `in ${row.earnings_days}d` : `${Math.abs(row.earnings_days)}d ago`}`);
    }
    return bullets.slice(0, 2);
  }

  function renderNotableMoversGrid() {
    const box = $("notableGrid");
    const s = state.summary;
    if (!box || !s) return;
    const staticWhyMap = Object.fromEntries((s.notable || []).map((n) => [n.symbol, n.why || []]));
    const topRows = [...(s.tickers || [])]
      .sort((a, b) => (b.notable_score || 0) - (a.notable_score || 0))
      .slice(0, 6);
    box.innerHTML = topRows.map((row) => {
      const scoreVal = Math.min(100, Math.max(0, Number(row.notable_score || 0)));
      const bullets = buildLiveNotableBullets(row, staticWhyMap);
      return `
        <div class="notable-card" data-sym="${esc(row.symbol)}">
          <div class="notable-top">
            <div>
              <div class="notable-sym">${esc(row.symbol)}${row.is_core ? ' <span class="core-star">★</span>' : ""} <span class="tag sector-link" data-sector="${esc(row.sector)}">${esc(fmtSector(row.sector))}</span></div>
              <div class="notable-name">${esc(row.name || "")}</div>
            </div>
            <div style="text-align:right">
              <div class="price-pill ${clsPct(row.change_1d_pct)}">$${fmtNum(row.close)} · ${fmtPct(row.change_1d_pct, 1)}</div>
              ${renderExtMiniHtml(row)}
              <div style="margin-top:4px"><span class="score-badge" ${notableScoreTipAttr(row)}>Score ${fmtNum(scoreVal, 0)} <span class="tip-badge">?</span></span></div>
            </div>
          </div>
          ${bullets.length ? `<ul class="notable-why">${bullets.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
        </div>
      `;
    }).join("");
    box.querySelectorAll(".notable-card").forEach((el) => {
      el.onclick = () => openStock(el.dataset.sym);
    });
    wireSectorLinks(box);
  }

  // ---- SCREENER (Desktop Table + Mobile Cards) ----
  let _toastTimer = null;
  function showAppToast(msg) {
    const el = $("appToast");
    if (!el || !msg) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    if (_toastTimer) clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => {
      el.classList.add("hidden");
    }, 2400);
  }

  function isUserStarred(sym) {
    if (!sym) return false;
    return state.userWatchlist.includes(String(sym).toUpperCase());
  }

  function syncWatchlistBadges() {
    const cnt = state.userWatchlist.length;
    const chipCnt = $("savedChipCount");
    if (chipCnt) {
      chipCnt.textContent = cnt > 0 ? `(${cnt})` : "";
    }
    const manageBtn = $("wlManageBtn");
    if (manageBtn) {
      manageBtn.textContent = cnt > 0 ? "Edit" : "+ Add";
    }
  }

  let _wlHydrateBusy = false;
  async function hydrateWatchlistSparklines() {
    if (_wlHydrateBusy || !state.date || !state.userWatchlist.length) return;
    const missing = state.userWatchlist.filter((sym) => !state.tickerCache[`${state.date}:${sym}`]);
    if (!missing.length) return;
    _wlHydrateBusy = true;
    let added = 0;
    try {
      await Promise.all(
        missing.slice(0, 16).map(async (sym) => {
          try {
            const b = await fetchJson(`data/${state.date}/tickers/${sym}.json`);
            if (b) {
              state.tickerCache[`${state.date}:${sym}`] = b;
              added++;
            }
          } catch {}
        })
      );
    } finally {
      _wlHydrateBusy = false;
    }
    if (added > 0 && state.view === "overview") {
      renderOverviewWatchlist();
    }
  }

  function buildWatchlistSparklineSvg(sym, row) {
    const isUp = Number(row?.change_1d_pct ?? 0) >= 0;
    const stroke = isUp ? "#22c55e" : "#f43f5e";
    const gradId = `wlg-${sym.replace(/[^A-Z0-9]/gi, "")}`;
    const cached = state.date ? state.tickerCache[`${state.date}:${sym}`] : null;
    const rawSeries = cached?.technical?.series;
    let pts = [];
    if (Array.isArray(rawSeries) && rawSeries.length >= 4) {
      pts = rawSeries.slice(-20).map((b) => Number(b.c ?? b.close)).filter((v) => Number.isFinite(v) && v > 0);
      if (row?.close > 0) pts[pts.length - 1] = Number(row.close);
    } else if (row?.close > 0) {
      const c = Number(row.close);
      const p = Number(row.change_1d_pct || 0);
      const prev = Math.abs(100 + p) > 1e-6 ? c / (1 + p / 100) : c;
      pts = [prev, (prev + c) * 0.5, c];
    }
    if (pts.length < 2) return "";
    const minV = Math.min(...pts);
    const maxV = Math.max(...pts);
    const span = Math.max(1e-6, maxV - minV);
    const W = 76;
    const H = 26;
    const coords = pts.map((v, i) => {
      const x = (i / (pts.length - 1)) * W;
      const y = H - 3 - ((v - minV) / span) * (H - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const linePts = coords.join(" ");
    const areaPts = `0,${H} ${linePts} ${W},${H}`;
    return `
      <svg class="wl-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${stroke}" stop-opacity="0.24"/>
            <stop offset="100%" stop-color="${stroke}" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <polygon points="${areaPts}" fill="url(#${gradId})"/>
        <polyline points="${linePts}" fill="none" stroke="${stroke}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;
  }

  function renderOverviewWatchlist() {
    const grid = $("overviewWatchlistGrid");
    const subEl = $("wlCohortSub");
    const s = state.summary;
    if (!grid || !s) return;

    syncWatchlistBadges();
    const bySym = Object.fromEntries((s.tickers || []).map((t) => [t.symbol, t]));
    const items = state.userWatchlist.map((sym) => bySym[sym]).filter(Boolean);

    if (!items.length) {
      if (subEl) subEl.textContent = "";
      const starters = ["NVDA", "AAPL", "MSFT", "TSLA", "AMZN", "GOOGL"].filter((sym) => bySym[sym]);
      grid.innerHTML = `
        <div class="wl-empty-card">
          <span class="wl-empty-txt">Add favorite stocks to track live prices &amp; 20D trend.</span>
          <div class="wl-quick-picks">
            ${starters.map((sym) => `<button type="button" class="wl-pick-pill" data-wl-add="${esc(sym)}">+ ${esc(sym)}</button>`).join("")}
          </div>
        </div>
      `;
      grid.querySelectorAll("[data-wl-add]").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          toggleUserWatchlist(btn.dataset.wlAdd);
        };
      });
      return;
    }

    hydrateWatchlistSparklines();

    const WL_SORT_MODES = [
      ["custom", "Custom ⇅"],
      ["chg_desc", "1D % ↓"],
      ["chg_asc", "1D % ↑"],
      ["score_desc", "Score ↓"],
    ];
    const curSortMode = WL_SORT_MODES.find(([k]) => k === state.watchlistSort)?.[0] || "custom";
    const curSortLabel = WL_SORT_MODES.find(([k]) => k === curSortMode)?.[1] || "Custom ⇅";

    const sortedItems = [...items];
    if (curSortMode === "chg_desc") {
      sortedItems.sort((a, b) => Number(b.change_1d_pct ?? -999) - Number(a.change_1d_pct ?? -999));
    } else if (curSortMode === "chg_asc") {
      sortedItems.sort((a, b) => Number(a.change_1d_pct ?? 999) - Number(b.change_1d_pct ?? 999));
    } else if (curSortMode === "score_desc") {
      sortedItems.sort((a, b) => Number(b.notable_score ?? 0) - Number(a.notable_score ?? 0));
    }

    if (subEl) {
      const upN = items.filter((r) => (r.change_1d_pct ?? 0) > 0).length;
      const dnN = items.filter((r) => (r.change_1d_pct ?? 0) < 0).length;
      const rets = items.map((r) => Number(r.change_1d_pct)).filter((v) => Number.isFinite(v));
      const avg = rets.length ? rets.reduce((a, b) => a + b, 0) / rets.length : null;
      const sortBtnHtml = items.length >= 2
        ? ` <button type="button" class="wl-sort-pill" id="wlSortCycleBtn" title="Cycle watchlist order">${esc(curSortLabel)}</button>`
        : "";
      subEl.innerHTML = `${items.length} · <span class="pos">${upN}↑</span> <span class="neg">${dnN}↓</span>${avg != null ? ` · Avg <strong class="${clsPct(avg)}">${fmtPct(avg, 2)}</strong>` : ""}${sortBtnHtml}`;
      const sortBtn = $("wlSortCycleBtn");
      if (sortBtn) {
        sortBtn.onclick = (e) => {
          e.stopPropagation();
          const idx = WL_SORT_MODES.findIndex(([k]) => k === curSortMode);
          state.watchlistSort = WL_SORT_MODES[(idx + 1) % WL_SORT_MODES.length][0];
          renderOverviewWatchlist();
        };
      }
    }

    grid.innerHTML = sortedItems.map((r) => {
      let microTag = "";
      if (r.earnings_days != null && r.earnings_days >= 0 && r.earnings_days <= 7) {
        microTag = `<span class="wl-micro-tag warn">Earn ${r.earnings_days === 0 ? "today" : `${r.earnings_days}d`}</span>`;
      } else if (r.rsi14 != null && (r.rsi14 < 30 || r.rsi14 > 70)) {
        microTag = `<span class="wl-micro-tag">RSI ${fmtNum(r.rsi14, 0)}</span>`;
      }
      const hasExt = r.ext_price != null && r.ext_label;
      const extTag = r.ext_label === "Pre-Market" ? "PM" : "AH";
      const subHtml = hasExt
        ? `<span>${extTag} $${fmtNum(r.ext_price)}</span> <span class="${clsPct(r.ext_change_pct)}">${fmtPct(r.ext_change_pct, 2)}</span>`
        : esc(r.name || "");

      return `
        <div class="wl-card" data-wl-sym="${esc(r.symbol)}" role="button" tabindex="0">
          <div class="wl-left">
            <div class="wl-sym-row">
              <span class="wl-sym">${esc(r.symbol)}</span>
              ${microTag}
            </div>
            <div class="wl-sub">${subHtml}</div>
          </div>
          <div class="wl-mid">${buildWatchlistSparklineSvg(r.symbol, r)}</div>
          <div class="wl-right">
            <div class="wl-price">$${fmtNum(r.close)}</div>
            <span class="wl-pct-pill ${clsPct(r.change_1d_pct)}">${fmtPct(r.change_1d_pct, 2)}</span>
          </div>
        </div>
      `;
    }).join("");

    grid.querySelectorAll(".wl-card[data-wl-sym]").forEach((card) => {
      card.onclick = () => openStock(card.dataset.wlSym);
      card.onkeydown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openStock(card.dataset.wlSym);
        }
      };
    });
  }

  function refreshWatchStarButtonsInDom(sym) {
    const upper = String(sym || "").toUpperCase();
    const on = isUserStarred(upper);
    document.querySelectorAll(`[data-watch-sym="${upper}"]`).forEach((btn) => {
      btn.classList.toggle("is-on", on);
      if (btn.classList.contains("watch-hero-btn")) {
        btn.innerHTML = `${on ? "★" : "☆"} <span>Watchlist</span>`;
      } else {
        btn.textContent = on ? "★" : "☆";
      }
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function toggleUserWatchlist(sym) {
    const upper = String(sym || "").trim().toUpperCase();
    if (!upper) return;
    const idx = state.userWatchlist.indexOf(upper);
    let added = false;
    if (idx >= 0) {
      state.userWatchlist.splice(idx, 1);
    } else {
      state.userWatchlist.unshift(upper);
      added = true;
    }
    try {
      localStorage.setItem("eq_user_watchlist_v1", JSON.stringify(state.userWatchlist));
    } catch {}
    syncWatchlistBadges();
    refreshWatchStarButtonsInDom(upper);
    renderOverviewWatchlist();
    if (state.view === "screener" && state.filter === "saved") {
      renderScreener();
    } else if (state.view === "breaking" && state.breakingTier === "watchlist") {
      renderBreaking();
    }
    window.EQAuth?.syncWatchlist?.(state.userWatchlist);
    showAppToast(added ? `Added ${upper} to Watchlist` : `Removed ${upper} from Watchlist`);
  }

  function wireWatchStarButtons(root) {
    if (!root) return;
    root.querySelectorAll("[data-watch-sym]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        e.preventDefault();
        toggleUserWatchlist(btn.dataset.watchSym);
      };
    });
  }

  window.EQAppBridge = {
    getWatchlist: () => [...state.userWatchlist],
    getChartOverlays: () => ({ ...state.chartOverlays }),
    getOverviewSpec: () => OVERVIEW_SECTION_SPECS.map((s) => ({ ...s })),
    getOverviewPrefs: () => ({
      order: [...state.overviewPrefs.order],
      hidden: [...state.overviewPrefs.hidden],
      newsMode: state.overviewPrefs.newsMode === "critical" ? "critical" : "latest",
    }),
    setOverviewPrefs: (prefs, opts = {}) => setOverviewPrefs(prefs, opts),
    getStockSpec: () => STOCK_SECTION_SPECS.map((s) => ({ ...s })),
    getStockPrefs: () => ({
      order: [...state.stockPrefs.order],
      hidden: [...state.stockPrefs.hidden],
    }),
    setStockPrefs: (prefs, opts = {}) => setStockPrefs(prefs, opts),
    applyCloudState: ({ user, watchlist, chartOverlays, overviewPrefs, stockPrefs } = {}) => {
      if (user !== undefined) state.authUser = user;
      if (Array.isArray(watchlist)) {
        state.userWatchlist = watchlist.map((x) => String(x || "").toUpperCase()).filter(Boolean);
        try { localStorage.setItem("eq_user_watchlist_v1", JSON.stringify(state.userWatchlist)); } catch {}
        syncWatchlistBadges();
        renderOverviewWatchlist();
        if (state.view === "screener") renderScreener();
        if (state.view === "breaking" && state.breakingTier === "watchlist") renderBreaking();
        if (state.view === "stock" && state.activeTicker) refreshWatchStarButtonsInDom(state.activeTicker);
      }
      if (chartOverlays && typeof chartOverlays === "object") {
        state.chartOverlays = { ...state.chartOverlays, ...chartOverlays };
        try { localStorage.setItem("eq_chart_overlays_v1", JSON.stringify(state.chartOverlays)); } catch {}
        if (state.view === "stock" && state.activeTicker && state.tvRenderBody) {
          state.tvRenderBody();
        }
      }
      if (overviewPrefs && typeof overviewPrefs === "object") {
        setOverviewPrefs(overviewPrefs, { fromCloud: true });
      }
      if (stockPrefs && typeof stockPrefs === "object") {
        setStockPrefs(stockPrefs, { fromCloud: true });
      }
    },
    openSavedWatchlist: () => {
      state.filter = "saved";
      state.activeSector = null;
      document.querySelectorAll("#filterBar .chip[data-filter]").forEach((c) => {
        c.classList.toggle("active", c.dataset.filter === "saved");
      });
      setView("screener");
      renderScreener();
    },
    openStock: (sym) => openStock(sym),
    toggleWatchlist: (sym) => toggleUserWatchlist(sym),
    showToast: (msg) => showAppToast(msg),
  };

  function getFilteredRows() {
    const s = state.summary;
    if (!s) return [];
    let rows = [...(s.tickers || [])];

    if (state.activeSector) {
      rows = rows.filter((r) => r.sector === state.activeSector);
      $("clearSectorChip")?.classList.remove("hidden");
      if ($("activeSectorLabel")) $("activeSectorLabel").textContent = fmtSector(state.activeSector);
    } else {
      $("clearSectorChip")?.classList.add("hidden");
    }

    if (state.filter === "saved") rows = rows.filter((r) => isUserStarred(r.symbol));
    else if (state.filter === "core") rows = rows.filter((r) => r.is_core);
    else if (state.filter === "signals") rows = rows.filter((r) => (r.patterns || []).length > 0);
    else if (state.filter === "earnings") {
      rows = rows.filter(
        (r) =>
          (r.next_earnings_days != null && r.next_earnings_days >= 0 && r.next_earnings_days <= 10) ||
          (r.last_earnings_days != null && r.last_earnings_days >= -10 && r.last_earnings_days <= 0) ||
          (r.earnings_days != null && Math.abs(r.earnings_days) <= 10)
      );
    }
    else if (state.filter === "oversold") rows = rows.filter((r) => r.rsi14 != null && r.rsi14 < 30);
    else if (state.filter === "overbought") rows = rows.filter((r) => r.rsi14 != null && r.rsi14 > 70);
    else if (state.filter === "bullish") rows = rows.filter((r) => (r.scenarios?.bullish || 0) >= (r.scenarios?.bearish || 0) + 10);
    else if (state.filter === "bearish") rows = rows.filter((r) => (r.scenarios?.bearish || 0) >= (r.scenarios?.bullish || 0) + 10);

    const k = state.sortKey;
    const dir = state.sortDir;
    rows.sort((a, b) => {
      let va = k === "s1_dist" ? (a.s1?.distance_pct ?? -999) : a[k];
      let vb = k === "s1_dist" ? (b.s1?.distance_pct ?? -999) : b[k];
      if (va == null) va = dir > 0 ? 1e18 : -1e18;
      if (vb == null) vb = dir > 0 ? 1e18 : -1e18;
      if (typeof va === "string") return va.localeCompare(String(vb)) * dir;
      return (va - vb) * dir;
    });
    return rows;
  }

  function renderScreener() {
    const s = state.summary;
    if (!s) return;

    // Populate clean Sector <select> dropdown menu
    const ssel = $("sectorSelect");
    if (ssel) {
      const counts = {};
      for (const t of s.tickers || []) counts[t.sector] = (counts[t.sector] || 0) + 1;
      const secs = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
      ssel.innerHTML = [
        `<option value="">All Sectors</option>`,
        ...secs.map((sec) => `<option value="${esc(sec)}" ${state.activeSector === sec ? "selected" : ""}>${esc(fmtSector(sec))}</option>`),
      ].join("");
    }

    const rows = getFilteredRows();
    if ($("screenerCount")) $("screenerCount").textContent = `${rows.length} stocks`;
    if ($("screenerCohortMeta")) {
      const upCnt = rows.filter((r) => (r.change_1d_pct ?? 0) > 0).length;
      const dnCnt = rows.filter((r) => (r.change_1d_pct ?? 0) < 0).length;
      const rets = rows.map((r) => r.change_1d_pct).filter((v) => v != null && Number.isFinite(Number(v)));
      const avgRet = rets.length ? rets.reduce((a, b) => a + b, 0) / rets.length : null;
      $("screenerCohortMeta").innerHTML = rows.length
        ? `<span class="pos">${upCnt}↑</span> <span class="neg">${dnCnt}↓</span>${avgRet != null ? ` · Avg <strong class="${clsPct(avgRet)}">${fmtPct(avgRet, 2)}</strong>` : ""}`
        : "No matches";
    }

    document.querySelectorAll("#screenerTable th[data-sort]").forEach((th) => {
      th.classList.toggle("sorted", th.dataset.sort === state.sortKey);
    });

    // Desktop table rows
    const renderExtMini = (r) => {
      if (r.ext_price == null || !r.ext_label) return "";
      const tag = r.ext_label === "Pre-Market" ? "PM" : "AH";
      return `<div class="ext-mini-line"><span class="muted">${tag} $${fmtNum(r.ext_price)}</span> <span class="${clsPct(r.ext_change_pct)}">${fmtPct(r.ext_change_pct, 2)}</span></div>`;
    };
    $("screenerBody").innerHTML = rows.map((r) => {
      const sma = [[20, r.above_sma20], [50, r.above_sma50], [200, r.above_sma200]]
        .map(([p, up]) => `<span class="sma-dot ${up ? "up" : "dn"}">${p}</span>`).join("");
      const sc = r.scenarios || { bullish: 0, base: 0, bearish: 0 };
      const s1Txt = r.s1 ? `S ${fmtPct(r.s1.distance_pct, 1)}` : "—";
      const r1Txt = r.r1 ? `R ${fmtPct(r.r1.distance_pct, 1)}` : "—";
      const earnTxt = r.earnings_days == null ? "—" : r.earnings_days >= 0 ? `in ${r.earnings_days}d` : `${Math.abs(r.earnings_days)}d ago`;

      return `
        <tr data-sym="${esc(r.symbol)}">
          <td>
            <strong>${esc(r.symbol)}</strong>
            <div class="muted">${esc(r.name)}</div>
          </td>
          <td><span class="tag sector-link" data-sector="${esc(r.sector)}">${esc(fmtSector(r.sector))}</span></td>
          <td class="num"><strong>$${fmtNum(r.close)}</strong>${renderExtMini(r)}</td>
          <td class="num ${clsPct(r.change_1d_pct)}"><strong>${fmtPct(r.change_1d_pct)}</strong></td>
          <td class="num"><span class="score-badge" ${notableScoreTipAttr(r)}>${fmtNum(r.notable_score, 1)}</span></td>
          <td class="num ${r.rsi14 < 30 ? "neg" : r.rsi14 > 70 ? "pos" : ""}">${fmtNum(r.rsi14, 1)}</td>
          <td><div class="sma-dots">${sma}</div></td>
          <td class="num ${clsPct(r.rs_spy_21d)}">${fmtPct(r.rs_spy_21d, 1)}</td>
          <td class="num"><span class="muted">${s1Txt} / ${r1Txt}</span></td>
          <td ${techScenarioTipAttr(r.tech_score, r.tech_components, sc)}>
            <div class="prob-bar">
              <div class="prob-bull" style="width:${sc.bullish}%"></div>
              <div class="prob-base" style="width:${sc.base}%"></div>
              <div class="prob-bear" style="width:${sc.bearish}%"></div>
            </div>
            <div class="prob-labels">${sc.bullish}/${sc.base}/${sc.bearish}%</div>
          </td>
          <td class="num"><span class="${r.earnings_days != null && Math.abs(r.earnings_days) <= 7 ? "warn" : "muted"}">${earnTxt}</span></td>
        </tr>
      `;
    }).join("");
    if (!rows.length && state.filter === "saved") {
      $("screenerBody").innerHTML = `<tr><td colspan="11" style="text-align:center;padding:24px" class="muted">Your Watchlist is empty. Use Search or open any stock to add favorites.</td></tr>`;
    }
    $("screenerBody").querySelectorAll("tr[data-sym]").forEach((tr) => {
      tr.onclick = () => openStock(tr.dataset.sym);
    });
    wireSectorLinks($("screenerBody"));

    // Mobile cards
    $("screenerCards").innerHTML = rows.length ? rows.map((r) => {
      const sma = [[20, r.above_sma20], [50, r.above_sma50], [200, r.above_sma200]]
        .map(([p, up]) => `<span class="sma-dot ${up ? "up" : "dn"}">${p}</span>`).join("");
      const sc = r.scenarios || { bullish: 0, base: 0, bearish: 0 };
      const earnChip = r.earnings_days != null && Math.abs(r.earnings_days) <= 10
        ? `<span class="tag amber">Earn ${r.earnings_days >= 0 ? `in ${r.earnings_days}d` : `${Math.abs(r.earnings_days)}d ago`}</span>` : "";
      const s1r1 = `${r.s1 ? `S1 ${fmtPct(r.s1.distance_pct, 1)}` : ""} ${r.r1 ? `· R1 ${fmtPct(r.r1.distance_pct, 1)}` : ""}`.trim();

      return `
        <div class="stock-card scr-card-pro" data-sym="${esc(r.symbol)}">
          <div class="scr-top">
            <div style="min-width:0">
              <div class="scr-sym-line">
                <span class="scr-sym">${esc(r.symbol)}</span>
                <span class="scr-name">${esc(r.name)}</span>
              </div>
              <div class="scr-sub-line">
                <span class="scr-sector sector-link" data-sector="${esc(r.sector)}">${esc(fmtSector(r.sector))}</span>
                ${earnChip ? `<span>·</span>${earnChip}` : (s1r1 ? `<span class="muted">· ${esc(s1r1)}</span>` : "")}
              </div>
            </div>
            <div class="scr-price-col">
              <div class="scr-price">$${fmtNum(r.close)}</div>
              <span class="price-pill ${clsPct(r.change_1d_pct)}" style="font-size:11.5px;padding:2px 6px">${fmtPct(r.change_1d_pct)}</span>
              ${renderExtMini(r)}
            </div>
          </div>

          <div class="scr-metrics-row">
            <div class="scr-m"><span class="scr-mk" ${notableScoreTipAttr(r)}>Score</span><span class="scr-mv">${fmtNum(r.notable_score, 0)}</span></div>
            <div class="scr-m"><span class="scr-mk" ${tipAttr("rsi14")}>RSI</span><span class="scr-mv ${r.rsi14 < 30 ? "neg" : r.rsi14 > 70 ? "pos" : ""}">${fmtNum(r.rsi14, 1)}</span></div>
            <div class="scr-m"><span class="scr-mk" ${tipAttr("rs_spy")}>vs SPY</span><span class="scr-mv ${clsPct(r.rs_spy_21d)}">${fmtPct(r.rs_spy_21d, 1)}</span></div>
            <div class="scr-m"><span class="scr-mk" ${tipAttr("sma")}>SMA</span><span class="scr-mv"><div class="sma-dots">${sma}</div></span></div>
          </div>

          <div class="scr-prob-edge" ${techScenarioTipAttr(r.tech_score, r.tech_components, sc)} title="Bull ${sc.bullish}% · Base ${sc.base}% · Bear ${sc.bearish}%">
            <div class="prob-bull" style="width:${sc.bullish}%"></div>
            <div class="prob-base" style="width:${sc.base}%"></div>
            <div class="prob-bear" style="width:${sc.bearish}%"></div>
          </div>
        </div>
      `;
    }).join("") : `<div class="panel muted">${state.filter === "saved" ? "Your Watchlist is empty. Use Search or open any stock to add favorites." : "No stocks match the active filter."}</div>`;

    $("screenerCards").querySelectorAll(".stock-card").forEach((card) => {
      card.onclick = () => openStock(card.dataset.sym);
    });
    wireSectorLinks($("screenerCards"));
  }

  // ---- DYNAMIC SUPPLY-CHAIN & VALUE-CHAIN BUBBLE NETWORK (Zoom/Pan + Instant Detail Inspector) ----
  const REL_COLORS = {
    supplier: { stroke: "#22c55e", badge: "bull", label: "Upstream Supplier", short: "Supplier", flow: "in" },
    customer: { stroke: "#3b82f6", badge: "amber", label: "Downstream Customer", short: "Customer", flow: "out" },
    partner: { stroke: "#a855f7", badge: "", label: "Infra / Ecosystem Partner", short: "Partner", flow: "bi" },
    competitor: { stroke: "#f43f5e", badge: "bear", label: "Direct Competitor", short: "Competitor", flow: "none" },
    co_mention: { stroke: "#f59e0b", badge: "amber", label: "News Co-Mention", short: "Co-Mention", flow: "none" },
    peer: { stroke: "#64748b", badge: "", label: "Sector Peer", short: "Peer", flow: "none" },
  };

  function capRadius(mcap) {
    if (!mcap || mcap <= 0) return 29;
    const logB = Math.log10(Math.max(1, mcap / 1e9)); // 0 for $1B, 3.5 for $3.1T
    return Math.round(Math.max(27, Math.min(44, 27 + logB * 4.8)));
  }

  function computeCollisionFreeLayout(items) {
    // Group clockwise by role so Partners sit Top, Customers Right, Competitors Bottom, Suppliers Left,
    // then run 45 iterations of 2D circle-repulsion relaxation so zero bubbles or labels ever overlap.
    const roleOrder = { partner: 0, customer: 1, competitor: 2, co_mention: 3, peer: 4, supplier: 5 };
    const sorted = [...items].sort((a, b) => (roleOrder[a.type] ?? 4) - (roleOrder[b.type] ?? 4));
    const total = Math.max(1, sorted.length);
    const nodes = sorted.map((item, idx) => {
      const r = capRadius(item.market_cap);
      const ring = total <= 7 ? 175 : (idx % 2 === 0 ? 158 : 232);
      const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
      return {
        ...item,
        x: Math.cos(angle) * ring * 1.12,
        y: Math.sin(angle) * ring,
        r,
      };
    });

    const centerR = 54;
    for (let iter = 0; iter < 45; iter++) {
      // 1. Keep minimum distance from center hub (0, 0)
      for (const n of nodes) {
        const dist = Math.hypot(n.x, n.y) || 1;
        const minC = centerR + n.r + 58;
        if (dist < minC) {
          const push = (minC - dist) * 0.65;
          n.x += (n.x / dist) * push;
          n.y += (n.y / dist) * push;
        }
      }
      // 2. Pairwise bubble-to-bubble repulsion (guarantees >= 30px air gap between every pair of bubbles)
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i];
          const b = nodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.1;
          const minD = a.r + b.r + 30;
          if (dist < minD) {
            const push = ((minD - dist) / 2) * 0.65;
            const ux = dx / dist;
            const uy = dy / dist;
            a.x -= ux * push;
            a.y -= uy * push;
            b.x += ux * push;
            b.y += uy * push;
          }
        }
      }
    }

    return nodes.map((n) => ({ ...n, x: Math.round(n.x), y: Math.round(n.y) }));
  }

  function renderBubbleNetwork(container, centerSym, filterKey, onRecenter, opts = {}) {
    if (!container || !state.summary) return;
    const net = state.summary.network || {};
    const linksMap = net.links_by_symbol || {};
    const allTickers = [...(state.summary.tickers || [])].sort((a, b) => (b.market_cap || 0) - (a.market_cap || 0));
    const bySym = Object.fromEntries(allTickers.map((t) => [t.symbol, t]));
    const center = bySym[centerSym] || allTickers[0];
    if (!center) return;

    const historyArr = opts.history || [center.symbol];
    const lastEdge = opts.lastEdge || null;

    const allLinks = linksMap[center.symbol] || [];
    const nonPeer = allLinks.filter((x) => x.type !== "peer");
    let shown = filterKey === "all"
      ? (nonPeer.length >= 4 ? [...nonPeer, ...allLinks.filter((x) => x.type === "peer").slice(0, 3)] : allLinks)
      : allLinks.filter((x) => x.type === filterKey);
    shown = shown.slice(0, 14);

    const counts = { all: allLinks.length };
    for (const l of allLinks) counts[l.type] = (counts[l.type] || 0) + 1;
    const filterTabs = [
      ["all", "All Value-Chain"],
      ["supplier", "◄ Suppliers"],
      ["customer", "Customers ►"],
      ["partner", "▲ Partners"],
      ["competitor", "▼ Competitors"],
      ["co_mention", "News Co-Mentions"],
      ["peer", "Sector Peers"],
    ].filter(([k]) => k === "all" || counts[k] > 0);

    const nodesPos = computeCollisionFreeLayout(shown);
    let selectedIdx = 0;
    if (lastEdge) {
      const found = nodesPos.findIndex((x) => x.symbol === lastEdge.from);
      if (found !== -1) selectedIdx = found;
    }

    // Padded world bounding box around (0, 0) + all orbiting bubbles so 100% of nodes & labels fit inside iOS & Android screens
    let minX = -104, maxX = 104, minY = -104, maxY = 104;
    for (const n of nodesPos) {
      minX = Math.min(minX, n.x - n.r - 44);
      maxX = Math.max(maxX, n.x + n.r + 44);
      minY = Math.min(minY, n.y - n.r - 42);
      maxY = Math.max(maxY, n.y + n.r + 42);
    }
    const baseW = Math.max(420, maxX - minX);
    const baseH = Math.max(400, maxY - minY);
    const baseCX = (minX + maxX) / 2;
    const baseCY = (minY + maxY) / 2;

    // Subtle inter-neighbor cross-links
    const posBySym = Object.fromEntries(nodesPos.map((n) => [n.symbol, n]));
    const crossEdgesSvg = [];
    const seenCross = new Set();
    for (const n of nodesPos) {
      for (const l of (linksMap[n.symbol] || [])) {
        if (l.type === "peer" || !posBySym[l.symbol]) continue;
        const pairKey = [n.symbol, l.symbol].sort().join(":");
        if (seenCross.has(pairKey)) continue;
        seenCross.add(pairKey);
        const m = posBySym[l.symbol];
        crossEdgesSvg.push(
          `<path d="M ${n.x} ${n.y} Q 0 0 ${m.x} ${m.y}" fill="none" stroke="rgba(148,163,184,0.14)" stroke-width="1.1" stroke-dasharray="3 4" />`
        );
      }
    }

    // Primary edges with compact non-overlapping midpoint badges + animated directional flow particles
    const edgesSvg = nodesPos.map((n, i) => {
      const rc = REL_COLORS[n.type] || REL_COLORS.peer;
      const mx = Math.round(n.x * 0.52);
      const my = Math.round(n.y * 0.52);
      const rawScale = n.scale || rc.short;
      const shortScale = rawScale.split("·")[0].trim();
      const pillTxt = shortScale.length > 14 ? shortScale.slice(0, 13) + "…" : shortScale;
      const pillW = Math.max(48, Math.min(104, pillTxt.length * 5.8 + 12));
      const dPath = rc.flow === "in" ? `M ${n.x} ${n.y} L 0 0` : `M 0 0 L ${n.x} ${n.y}`;
      const showParticle = rc.flow === "in" || rc.flow === "out" || rc.flow === "bi";

      return `
        <g class="bubble-edge" data-idx="${i}">
          <path class="edge-line" d="${dPath}" fill="none" stroke="${rc.stroke}" stroke-width="${n.type === "peer" ? 1.5 : 2.6}" stroke-opacity="0.65" ${n.type === "peer" || n.type === "competitor" ? 'stroke-dasharray="5 4"' : ""} />
          ${showParticle ? `
            <circle r="3.4" fill="${rc.stroke}">
              <animateMotion dur="${2.2 + (i % 4) * 0.4}s" repeatCount="indefinite" path="${dPath}" />
            </circle>` : ""}
          <g class="edge-badge" data-idx="${i}" style="cursor:pointer">
            <rect x="${mx - pillW / 2}" y="${my - 8}" width="${pillW}" height="16" rx="6" fill="var(--bg-elev)" stroke="${rc.stroke}" stroke-width="1.2" stroke-opacity="0.85" />
            <text x="${mx}" y="${my + 3}" text-anchor="middle" fill="var(--text)" font-size="8.8" font-weight="800">${esc(pillTxt)}</text>
          </g>
        </g>`;
    }).join("");

    // Orbiting bubbles (sized by Market Cap, printing Symbol + Market Cap + 1D % cleanly inside)
    const nodesSvg = nodesPos.map((n, i) => {
      const rc = REL_COLORS[n.type] || REL_COLORS.peer;
      const chg = n.change_1d_pct;
      const fill = chg > 0 ? "rgba(34, 197, 94, 0.25)" : chg < 0 ? "rgba(244, 63, 94, 0.25)" : "rgba(59, 130, 246, 0.22)";
      const capTxt = fmtCap(n.market_cap);
      return `
        <g class="bubble-node orbit-bubble" data-idx="${i}" data-sym="${esc(n.symbol)}">
          <circle class="sel-ring" cx="${n.x}" cy="${n.y}" r="${n.r + 6}" fill="none" stroke="var(--accent-2)" stroke-width="2.5" stroke-dasharray="4 3" opacity="0" />
          <circle cx="${n.x}" cy="${n.y}" r="${n.r + 3}" fill="none" stroke="${rc.stroke}" stroke-width="1.4" stroke-opacity="0.38" />
          <circle cx="${n.x}" cy="${n.y}" r="${n.r}" fill="var(--bg-card)" stroke="${rc.stroke}" stroke-width="2.6" />
          <circle cx="${n.x}" cy="${n.y}" r="${n.r}" fill="${fill}" />
          <text x="${n.x}" y="${n.y - 7}" text-anchor="middle" fill="var(--text)" font-size="12" font-weight="900">${esc(n.symbol)}</text>
          <text x="${n.x}" y="${n.y + 4}" text-anchor="middle" fill="var(--text-soft)" font-size="9" font-weight="700">${esc(capTxt)}</text>
          <text x="${n.x}" y="${n.y + 15}" text-anchor="middle" fill="${chg >= 0 ? "var(--green)" : "var(--red)"}" font-size="9.5" font-weight="800">${fmtPct(chg, 1)}</text>
        </g>`;
    }).join("");

    const cChg = center.change_1d_pct;
    const centerSvg = `
      <g class="bubble-node center-bubble" data-sym="${esc(center.symbol)}">
        <circle cx="0" cy="0" r="56" fill="rgba(59, 130, 246, 0.18)" stroke="var(--accent)" stroke-width="1.8" stroke-dasharray="5 3" />
        <circle cx="0" cy="0" r="48" fill="var(--bg-elev)" stroke="var(--accent)" stroke-width="3.2" />
        <text x="0" y="-13" text-anchor="middle" fill="var(--text)" font-size="15.5" font-weight="900">${esc(center.symbol)}</text>
        <text x="0" y="1" text-anchor="middle" fill="var(--accent-2)" font-size="9.8" font-weight="800">${esc(fmtCap(center.market_cap))}</text>
        <text x="0" y="13" text-anchor="middle" fill="var(--text-soft)" font-size="10" font-weight="700">$${fmtNum(center.close)}</text>
        <text x="0" y="25" text-anchor="middle" fill="${cChg >= 0 ? "var(--green)" : "var(--red)"}" font-size="10.2" font-weight="800">${fmtPct(cChg, 1)}</text>
      </g>`;

    container.innerHTML = `
      <div class="bubble-card" id="bubbleCardRoot">
        <div class="bubble-header">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <strong class="touch-name-link" data-open-stock="${esc(center.symbol)}" style="font-size:16.5px">${esc(center.symbol)} · ${esc(center.name)} (${fmtCap(center.market_cap)}) ↗</strong>
            <span class="tag sector-link" data-sector="${esc(center.sector)}">${esc(fmtSector(center.sector))}</span>
          </div>
          <div class="screener-controls">
            <div class="control-group">
              <label class="muted">Hub</label>
              <select class="select-control compact" id="bubbleHubSelect">
                ${allTickers.map((t) => `<option value="${esc(t.symbol)}" ${t.symbol === center.symbol ? "selected" : ""}>${esc(t.symbol)} (${fmtCap(t.market_cap)})</option>`).join("")}
              </select>
            </div>
          </div>
        </div>

        <div class="bubble-legend" id="bubbleLegendFilter">
          <button type="button" class="legend-chip ${filterKey === "all" ? "active" : ""}" data-rel-filter="all">All</button>
          ${[
            ["supplier", "Supplier", "#22c55e"],
            ["partner", "Partner", "#a855f7"],
            ["customer", "Customer", "#3b82f6"],
            ["competitor", "Competitor", "#f43f5e"],
            ["co_mention", "Co-Mention", "#f59e0b"],
            ["peer", "Peer", "#64748b"],
          ].filter(([k]) => counts[k] > 0).map(([k, lbl, col]) => `
            <button type="button" class="legend-chip ${filterKey === k ? "active" : ""}" data-rel-filter="${k}">
              <i class="legend-dot" style="background:${col}"></i>${lbl}
            </button>`).join("")}
        </div>

        <div class="bubble-stage" id="bubbleStage">
          <svg class="bubble-svg" id="bubbleSvg" viewBox="${baseCX - baseW / 2} ${baseCY - baseH / 2} ${baseW} ${baseH}" preserveAspectRatio="xMidYMid meet">
            ${crossEdgesSvg.join("")}
            ${edgesSvg}
            ${nodesSvg}
            ${centerSvg}
          </svg>
        </div>

        <div class="bubble-inspector" id="bubbleInspectorCard"></div>
      </div>
    `;

    wireSectorLinks(container);
    container.querySelectorAll("[data-open-stock]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        if (state.networkFullscreen) {
          state.networkFullscreen = false;
          document.body.classList.remove("no-scroll");
        }
        openStock(btn.dataset.openStock);
      };
    });

    const toggleFullBtn = container.querySelector("#toggleFullNetBtn");
    if (toggleFullBtn) {
      toggleFullBtn.onclick = (e) => {
        e.stopPropagation();
        state.networkFullscreen = !state.networkFullscreen;
        document.body.classList.toggle("no-scroll", state.networkFullscreen);
        if (opts.embeddedInStock && state.networkFullscreen) {
          state.networkCenter = center.symbol;
          state.networkFilter = filterKey;
          setView("network");
          renderNetworkView();
        } else {
          onRecenter(center.symbol, filterKey, null);
        }
      };
    }

    const closeNetBtn = container.querySelector("#closeNetViewBtn");
    if (closeNetBtn) {
      closeNetBtn.onclick = (e) => {
        e.stopPropagation();
        state.networkFullscreen = false;
        document.body.classList.remove("no-scroll");
        const target = state.prevView && state.prevView !== "network" ? state.prevView : "overview";
        setView(target);
      };
    }

    const hubSel = container.querySelector("#bubbleHubSelect");
    if (hubSel) {
      hubSel.onchange = () => onRecenter(hubSel.value, "all", null);
    }
    container.querySelectorAll("#bubbleLegendFilter [data-rel-filter]").forEach((btn) => {
      btn.onclick = () => {
        const nextFilter = btn.dataset.relFilter === filterKey ? "all" : btn.dataset.relFilter;
        onRecenter(center.symbol, nextFilter, null);
      };
    });
    container.querySelectorAll("[data-hop-sym]").forEach((b) => {
      b.onclick = () => onRecenter(b.dataset.hopSym, "all", null);
    });

    const recenterOnItem = (item) => {
      if (!item) return;
      onRecenter(item.symbol, "all", {
        from: center.symbol,
        to: item.symbol,
        type: item.type,
        scale: item.scale,
        note: item.note,
        corr_60d: item.corr_60d,
        beta_60d: item.beta_60d,
      });
    };

    // Interactive SVG Zoom & Pan Engine (fits 100% cleanly on iOS & Android; pinch-zoom, double-tap reset & drag)
    const stage = container.querySelector("#bubbleStage");
    const svg = container.querySelector("#bubbleSvg");
    const defaultZoom = () => (window.innerWidth <= 640 ? 0.96 : 1.0);
    const viewState = { zoom: defaultZoom(), panX: 0, panY: 0 };

    const updateViewBox = () => {
      if (!svg || !stage) return;
      const rect = stage.getBoundingClientRect();
      const stageAR = rect.width > 50 && rect.height > 50 ? rect.width / rect.height : 1.15;
      let fitW = baseW;
      let fitH = baseH;
      if (fitW / fitH > stageAR) {
        fitH = fitW / stageAR;
      } else {
        fitW = fitH * stageAR;
      }
      const maxPanX = fitW * 0.55;
      const maxPanY = fitH * 0.55;
      viewState.panX = Math.max(-maxPanX, Math.min(maxPanX, viewState.panX));
      viewState.panY = Math.max(-maxPanY, Math.min(maxPanY, viewState.panY));
      const vw = fitW / viewState.zoom;
      const vh = fitH / viewState.zoom;
      const vx = baseCX - vw / 2 + viewState.panX;
      const vy = baseCY - vh / 2 + viewState.panY;
      svg.setAttribute("viewBox", `${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`);
      const isZoomed = viewState.zoom > 1.05;
      stage.classList.toggle("is-zoomed", isZoomed);
      stage.style.touchAction = isZoomed ? "none" : "pan-y";
      return { fitW, fitH, vw, vh, vx, vy, rect };
    };

    const MIN_Z = 0.65;
    const MAX_Z = 3.5;
    let animFrame = null;
    const cancelAnim = () => { if (animFrame) { cancelAnimationFrame(animFrame); animFrame = null; } };

    const animateTo = (targetZoom, targetPanX, targetPanY, ms = 180) => {
      cancelAnim();
      const tz = Math.max(MIN_Z, Math.min(MAX_Z, targetZoom));
      const sz = viewState.zoom, sx = viewState.panX, sy = viewState.panY;
      const t0 = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - t0) / ms);
        const ease = 1 - Math.pow(1 - p, 3);
        viewState.zoom = sz + (tz - sz) * ease;
        viewState.panX = sx + (targetPanX - sx) * ease;
        viewState.panY = sy + (targetPanY - sy) * ease;
        updateViewBox();
        if (p < 1) animFrame = requestAnimationFrame(step);
        else animFrame = null;
      };
      animFrame = requestAnimationFrame(step);
    };

    // Focal-point zoom: keeps the SVG point under (clientX, clientY) anchored
    const zoomAt = (clientX, clientY, targetZoom, animate = false) => {
      const box = updateViewBox();
      if (!box || box.rect.width < 20) return;
      const newZ = Math.max(MIN_Z, Math.min(MAX_Z, targetZoom));
      const relX = (clientX - box.rect.left) / box.rect.width;
      const relY = (clientY - box.rect.top) / box.rect.height;
      const worldX = box.vx + relX * box.vw;
      const worldY = box.vy + relY * box.vh;
      const newVW = box.fitW / newZ;
      const newVH = box.fitH / newZ;
      const nextPanX = (worldX - relX * newVW) - (baseCX - newVW / 2);
      const nextPanY = (worldY - relY * newVH) - (baseCY - newVH / 2);
      if (animate) {
        animateTo(newZ, nextPanX, nextPanY);
      } else {
        cancelAnim();
        viewState.zoom = newZ;
        viewState.panX = nextPanX;
        viewState.panY = nextPanY;
        updateViewBox();
      }
    };

    updateViewBox();
    requestAnimationFrame(updateViewBox);

    // Smooth focal wheel/trackpad zoom, pointer-capture pan, double-click zoom, & 2-finger pinch+pan
    let isDragging = false;
    let activePointerId = null;
    let dragMoved = 0;
    let startX = 0, startY = 0, startPanX = 0, startPanY = 0;
    let pinchState = null;

    stage.style.cursor = "grab";

    stage.addEventListener("wheel", (e) => {
      // Allow normal page vertical scrolling unless pinching (ctrlKey) or already zoomed in
      if (!e.ctrlKey && !e.metaKey && viewState.zoom <= 1.05) return;
      e.preventDefault();
      const sens = e.ctrlKey ? 0.011 : 0.0024;
      const clampedDelta = Math.max(-140, Math.min(140, e.deltaY));
      const factor = Math.exp(-clampedDelta * sens);
      zoomAt(e.clientX, e.clientY, viewState.zoom * factor, false);
    }, { passive: false });

    stage.addEventListener("dblclick", (e) => {
      if (e.target.closest(".bubble-zoom-bar, .orbit-bubble, .center-bubble, .edge-badge")) return;
      e.preventDefault();
      if (viewState.zoom >= 1.9) {
        animateTo(defaultZoom(), 0, 0, 220);
      } else {
        zoomAt(e.clientX, e.clientY, viewState.zoom * 1.65, true);
      }
    });

    stage.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".bubble-zoom-bar")) return;
      // On touchscreens at default zoom, let 1-finger swipe scroll the page cleanly instead of dragging the graph
      if (e.pointerType === "touch" && (pinchState || viewState.zoom <= 1.18)) return;
      cancelAnim();
      isDragging = true;
      activePointerId = e.pointerId;
      dragMoved = 0;
      startX = e.clientX;
      startY = e.clientY;
      startPanX = viewState.panX;
      startPanY = viewState.panY;
      stage.style.cursor = "grabbing";
      try { stage.setPointerCapture(e.pointerId); } catch {}
    });
    stage.addEventListener("pointermove", (e) => {
      if (!isDragging || e.pointerId !== activePointerId || pinchState) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      dragMoved = Math.max(dragMoved, Math.hypot(dx, dy));
      if (dragMoved > 3) {
        const box = updateViewBox();
        if (!box) return;
        const scaleX = box.vw / Math.max(120, box.rect.width);
        const scaleY = box.vh / Math.max(120, box.rect.height);
        viewState.panX = startPanX - dx * scaleX;
        viewState.panY = startPanY - dy * scaleY;
        updateViewBox();
      }
    });
    const endDrag = (e) => {
      if (e.pointerId !== activePointerId) return;
      isDragging = false;
      activePointerId = null;
      stage.style.cursor = "grab";
      try { stage.releasePointerCapture(e.pointerId); } catch {}
    };
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);

    stage.addEventListener("touchstart", (e) => {
      if (e.touches.length === 2) {
        cancelAnim();
        isDragging = false;
        const t0 = e.touches[0], t1 = e.touches[1];
        const midX = (t0.clientX + t1.clientX) / 2;
        const midY = (t0.clientY + t1.clientY) / 2;
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        const box = updateViewBox();
        if (!box || dist < 10) return;
        const relX = (midX - box.rect.left) / box.rect.width;
        const relY = (midY - box.rect.top) / box.rect.height;
        pinchState = {
          startDist: dist,
          startZoom: viewState.zoom,
          worldX: box.vx + relX * box.vw,
          worldY: box.vy + relY * box.vh,
          fitW: box.fitW,
          fitH: box.fitH,
          rect: box.rect,
        };
      }
    }, { passive: true });
    stage.addEventListener("touchmove", (e) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
        if (e.touches.length === 2 && pinchState) {
          const t0 = e.touches[0], t1 = e.touches[1];
          const midX = (t0.clientX + t1.clientX) / 2;
          const midY = (t0.clientY + t1.clientY) / 2;
          const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
          const newZ = Math.max(MIN_Z, Math.min(MAX_Z, pinchState.startZoom * (dist / pinchState.startDist)));
          const relX = (midX - pinchState.rect.left) / pinchState.rect.width;
          const relY = (midY - pinchState.rect.top) / pinchState.rect.height;
          const newVW = pinchState.fitW / newZ;
          const newVH = pinchState.fitH / newZ;
          viewState.zoom = newZ;
          viewState.panX = (pinchState.worldX - relX * newVW) - (baseCX - newVW / 2);
          viewState.panY = (pinchState.worldY - relY * newVH) - (baseCY - newVH / 2);
          updateViewBox();
        }
      }
    }, { passive: false });
    stage.addEventListener("touchend", (e) => {
      if (e.touches.length < 2) pinchState = null;
    }, { passive: true });

    // Selected Bubble & Relationship Inspector Drawer (touch names directly to navigate — zero duplicate buttons)
    const inspector = container.querySelector("#bubbleInspectorCard");
    const inspectItem = (idx, panToNode = false) => {
      if (idx < 0 || idx >= nodesPos.length) return;
      selectedIdx = idx;
      const item = nodesPos[idx];
      const pRow = bySym[item.symbol] || {};
      const rc = REL_COLORS[item.type] || REL_COLORS.peer;
      const spread = (item.change_1d_pct ?? 0) - (center.change_1d_pct ?? 0);
      const corrVal = item.corr_60d;
      const betaVal = item.beta_60d;
      const corrStr = corrVal != null ? `r = ${corrVal >= 0 ? "+" : ""}${corrVal.toFixed(2)}` : "—";
      const betaStr = betaVal != null ? `β = ${betaVal.toFixed(2)}x` : "—";
      const corrDesc = corrVal == null
        ? "Insufficient overlap"
        : Math.abs(corrVal) >= 0.55
          ? (corrVal > 0 ? "Strong positive co-movement" : "Strong inverse co-movement")
          : Math.abs(corrVal) >= 0.25
            ? (corrVal > 0 ? "Moderate positive co-movement" : "Moderate inverse co-movement")
            : "Low daily correlation (idiosyncratic)";
      const flowDesc = item.type === "supplier"
        ? `Upstream Supplier → ${center.symbol} (Inputs/COGS/Fab/Power flowing into ${center.symbol})`
        : item.type === "customer"
          ? `${center.symbol} → Downstream Customer (CapEx/Revenue flowing from ${item.symbol} to ${center.symbol})`
          : item.type === "partner"
            ? `Joint Infrastructure & Ecosystem Partner with ${center.symbol}`
            : item.type === "competitor"
              ? `Direct Market & Architecture Competitor to ${center.symbol}`
              : `Sector & Ecosystem Connection with ${center.symbol}`;
      const sc = pRow.scenarios || { bullish: 0, base: 0, bearish: 0 };
      const rsiZone = pRow.rsi14 < 30 ? "Oversold (<30)" : pRow.rsi14 > 70 ? "Overbought (>70)" : "Neutral";
      const s1r1Txt = `${pRow.s1 ? `S1 $${fmtNum(pRow.s1.price)} (${fmtPct(pRow.s1.distance_pct, 1)})` : "—"} · ${pRow.r1 ? `R1 $${fmtNum(pRow.r1.price)} (${fmtPct(pRow.r1.distance_pct, 1)})` : "—"}`;

      // Highlight selected bubble, edge, quick-pill, and card
      container.querySelectorAll(".orbit-bubble").forEach((el) => {
        const match = Number(el.dataset.idx) === idx;
        el.classList.toggle("selected", match);
        const ring = el.querySelector(".sel-ring");
        if (ring) ring.setAttribute("opacity", match ? "1" : "0");
      });
      container.querySelectorAll(".bubble-edge").forEach((el) => {
        const match = Number(el.dataset.idx) === idx;
        const line = el.querySelector(".edge-line");
        if (line) {
          line.setAttribute("stroke-opacity", match ? "1" : "0.32");
          line.setAttribute("stroke-width", match ? "3.6" : "1.8");
        }
      });
      container.querySelectorAll("#bubbleQuickSelectBar button").forEach((b) => {
        b.classList.toggle("active", Number(b.dataset.qsel) === idx);
      });
      container.querySelectorAll(".rel-conn-card").forEach((c) => {
        c.classList.toggle("active", Number(c.dataset.cardIdx) === idx);
      });

      if (panToNode && viewState.zoom > 1.25) {
        viewState.panX = item.x * 0.45;
        viewState.panY = item.y * 0.45;
        updateViewBox();
      }

      const isHttpUrl = (u) => typeof u === "string" && /^https?:\/\//i.test(u.trim());
      const arts = (Array.isArray(item.articles) ? item.articles : []).filter((a) => a && isHttpUrl(a.url));
      const fallbackNewsUrl = item.type === "co_mention"
        ? `https://news.google.com/search?q=${encodeURIComponent(`${center.symbol} ${item.symbol} stock`)}`
        : null;
      const topUrl = (arts[0] && arts[0].url) || (isHttpUrl(item.source) ? item.source.trim() : null) || fallbackNewsUrl;
      const shownCount = arts.length;
      const totalMentions = Math.max(Number(item.mentions || 0), shownCount);
      const insScaleLabel = item.type === "co_mention" && totalMentions
        ? `${totalMentions} News Co-Mention${totalMentions === 1 ? "" : "s"}`
        : (item.scale || rc.label);
      const insScaleHtml = topUrl && item.type === "co_mention"
        ? `<a class="news-edge-link" href="${esc(shownCount > 1 ? fallbackNewsUrl : topUrl)}" target="_blank" rel="noopener">${esc(insScaleLabel)} ↗</a>`
        : `<span style="color:var(--accent-2)">${esc(insScaleLabel)}</span>`;
      const moreNewsLink = item.type === "co_mention" && fallbackNewsUrl && totalMentions > shownCount
        ? `<a class="rel-article-link" href="${esc(fallbackNewsUrl)}" target="_blank" rel="noopener">Browse all ${esc(center.symbol)} &amp; ${esc(item.symbol)} co-mentioned news <span class="muted">(Google News ↗)</span></a>`
        : "";
      const insArticlesHtml = arts.length
        ? `<div class="rel-articles-wrap" style="margin-top:8px">${arts.map((a) => `
            <a class="rel-article-link" href="${esc(a.url)}" target="_blank" rel="noopener">
              ${esc(a.title)} <span class="muted">(${esc(a.source || "News")}${a.published ? ` · ${esc(a.published)}` : ""}) ↗</span>
            </a>`).join("")}${moreNewsLink}</div>`
        : (topUrl && item.type === "co_mention"
            ? `<div class="rel-articles-wrap" style="margin-top:8px"><a class="rel-article-link" href="${esc(topUrl)}" target="_blank" rel="noopener">${esc(item.note || `Co-mentioned news: ${center.symbol} & ${item.symbol}`)} <span class="muted">(Open News ↗)</span></a></div>`
            : "");

      if (inspector) {
        inspector.innerHTML = `
          <div class="inspector-head">
            <div>
              <div class="inspector-title">
                <strong class="touch-name-link" data-open-stock="${esc(center.symbol)}">${esc(center.symbol)} ↗</strong>
                <span class="muted">↔</span>
                <strong class="touch-name-link" data-open-stock="${esc(item.symbol)}">${esc(item.symbol)} · ${esc(item.name)} ↗</strong>
                <span class="tag ${rc.badge}">${esc(rc.label)}</span>
                <span class="tag sector-link" data-sector="${esc(item.sector)}">${esc(fmtSector(item.sector))}</span>
              </div>
              <div class="muted" style="margin-top:3px">${esc(flowDesc)}</div>
            </div>
          </div>

          <div class="inspector-metrics">
            <div class="ins-metric">
              <div class="ins-k">Economic &amp; Contract Scale</div>
              <div class="ins-v">${insScaleHtml}</div>
              <div class="muted" style="font-size:11px;margin-top:2px">${esc(rc.label)}</div>
            </div>
            <div class="ins-metric">
              <div class="ins-k">60-Day Return Correlation &amp; Beta</div>
              <div class="ins-v">${esc(corrStr)} · ${esc(betaStr)}</div>
              <div class="muted" style="font-size:11px;margin-top:2px">${esc(corrDesc)}</div>
            </div>
            <div class="ins-metric">
              <div class="ins-k">${esc(item.symbol)} Price, Cap &amp; 1D Spread</div>
              <div class="ins-v">$${fmtNum(item.close)} <span class="${clsPct(item.change_1d_pct)}">(${fmtPct(item.change_1d_pct, 1)})</span> · ${fmtCap(item.market_cap)}</div>
              <div class="muted" style="font-size:11px;margin-top:2px">1D Spread vs ${esc(center.symbol)}: <strong class="${clsPct(spread)}">${spread >= 0 ? "+" : ""}${spread.toFixed(2)}%</strong></div>
            </div>
            <div class="ins-metric">
              <div class="ins-k">${esc(item.symbol)} Live Quant Profile</div>
              <div class="ins-v">Score ${fmtNum(pRow.notable_score, 0)}/100 · RSI ${fmtNum(pRow.rsi14, 1)} (${rsiZone})</div>
              <div class="muted" style="font-size:11px;margin-top:2px">21d vs SPY: <strong class="${clsPct(pRow.rs_spy_21d)}">${fmtPct(pRow.rs_spy_21d, 1)}</strong> · Bull ${sc.bullish}% / Base ${sc.base}% / Bear ${sc.bearish}%</div>
            </div>
          </div>

          <div class="inspector-note">
            ${item.type !== "co_mention" ? `<strong>Supply-Chain &amp; Fundamental Mechanism:</strong> ${esc(item.note || "Connected in the watchlist ecosystem.")}<br/>` : ""}
            <span class="muted" style="display:inline-block;margin-top:2px"><strong>${esc(item.symbol)} Key Levels:</strong> ${esc(s1r1Txt)} · <strong>20d Vol Ratio:</strong> ${fmtNum(pRow.vol_ratio_20d, 2)}x avg</span>
            ${insArticlesHtml}
          </div>
        `;
        wireSectorLinks(inspector);
        inspector.querySelectorAll("[data-open-stock]").forEach((el) => {
          el.onclick = (e) => {
            e.stopPropagation();
            openStock(el.dataset.openStock);
          };
        });
      }
    };

    if (nodesPos.length > 0) {
      inspectItem(selectedIdx, false);
    } else if (inspector) {
      inspector.innerHTML = `<div class="muted">No connections match the selected filter.</div>`;
    }

    // Live-sync hook so 5-second price ticks update Bubble Network hub header & open Inspector drawer without resetting zoom/pan
    container._refreshBubbleLive = (liveMap) => {
      if (!liveMap) return;
      const cLive = liveMap[center.symbol];
      if (cLive) {
        center.close = cLive.close;
        center.change_1d_pct = cLive.change_1d_pct;
        if (cLive.market_cap) center.market_cap = cLive.market_cap;
        const hdrLink = container.querySelector(".bubble-header .touch-name-link[data-open-stock]");
        if (hdrLink) hdrLink.textContent = `${center.symbol} · ${center.name} (${fmtCap(center.market_cap)}) ↗`;
      }
      for (const np of nodesPos) {
        const nLive = liveMap[np.symbol];
        if (nLive) {
          np.close = nLive.close;
          np.change_1d_pct = nLive.change_1d_pct;
          if (nLive.market_cap) np.market_cap = nLive.market_cap;
          bySym[np.symbol] = nLive;
        }
      }
      if (nodesPos.length > 0 && selectedIdx >= 0 && selectedIdx < nodesPos.length) {
        inspectItem(selectedIdx, false);
      }
    };

    container.querySelectorAll(".orbit-bubble[data-idx], .edge-badge[data-idx]").forEach((nodeEl) => {
      nodeEl.addEventListener("click", (e) => {
        if (dragMoved > 7) return;
        e.stopPropagation();
        const idx = Number(nodeEl.dataset.idx);
        const targetItem = nodesPos[idx];
        if (nodeEl.classList.contains("edge-badge") && targetItem?.type === "co_mention") {
          inspectItem(idx, false);
          inspector?.scrollIntoView({ behavior: "smooth", block: "nearest" });
          return;
        }
        if (idx === selectedIdx && nodeEl.classList.contains("orbit-bubble")) {
          recenterOnItem(targetItem);
        } else {
          inspectItem(idx, true);
        }
      });
    });

    container.querySelectorAll("#bubbleQuickSelectBar button").forEach((b) => {
      b.onclick = () => {
        const idx = Number(b.dataset.qsel);
        if (idx === selectedIdx) {
          recenterOnItem(nodesPos[idx]);
        } else {
          inspectItem(idx, true);
        }
      };
    });
    container.querySelectorAll(".rel-conn-card").forEach((card) => {
      card.onclick = (e) => {
        if (e.target.closest("[data-open-stock]")) return;
        const idx = Number(card.dataset.cardIdx);
        if (idx === selectedIdx) {
          recenterOnItem(nodesPos[idx]);
        } else {
          inspectItem(idx, true);
          inspector?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      };
    });

    container.querySelector(".center-bubble")?.addEventListener("click", () => {
      if (dragMoved <= 7) {
        if (state.networkFullscreen) {
          state.networkFullscreen = false;
          document.body.classList.remove("no-scroll");
        }
        openStock(center.symbol);
      }
    });
  }

  function renderNetworkView() {
    const s = state.summary;
    if (!s) return;
    const tickers = [...(s.tickers || [])].sort((a, b) => (b.market_cap || 0) - (a.market_cap || 0));
    if (!tickers.some((t) => t.symbol === state.networkCenter)) {
      state.networkCenter = tickers[0]?.symbol ?? "NVDA";
    }
    renderBubbleNetwork(
      $("globalNetworkContainer"),
      state.networkCenter,
      state.networkFilter,
      (newCenter, newFilter, edgeInfo) => {
        state.networkCenter = newCenter;
        state.networkFilter = newFilter;
        if (edgeInfo) state.networkLastEdge = edgeInfo;
        const existingIdx = state.networkHistory.indexOf(newCenter);
        if (existingIdx !== -1) {
          state.networkHistory = state.networkHistory.slice(0, existingIdx + 1);
        } else {
          state.networkHistory = [...state.networkHistory.slice(-7), newCenter];
        }
        renderNetworkView();
      },
      { history: state.networkHistory, lastEdge: state.networkLastEdge }
    );
  }

  // ---- SMART MONEY / WHALE FLOW ----
  function renderSmartMoney() {
    const sm = (state.summary && state.summary.smart_money) || {};
    const allTickers = state.summary?.tickers || [];
    const vf = sm.volume_flow || [];
    const si = sm.short_interest || [];
    const insBuys = sm.insider_buys || [];
    const insSells = sm.insider_sells || [];

    const calcMean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
    const calcMedian = (arr) => {
      if (!arr.length) return null;
      const s = [...arr].sort((a, b) => a - b);
      const mid = Math.floor(s.length / 2);
      return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
    };

    const chartsEl = $("smartMoneyCharts");
    if (chartsEl) {
      // 1. 1-Day Institutional Dollar Flow Split
      let accUsd = 0;
      let distUsd = 0;
      let accCnt = 0;
      let distCnt = 0;
      for (const x of vf) {
        const dv = Number(x.dollar_volume_usd || 0);
        if (x.flow === "Accumulation") { accUsd += dv; accCnt++; }
        else { distUsd += dv; distCnt++; }
      }
      const totFlow = accUsd + distUsd;
      const netFlow = accUsd - distUsd;
      const accPct = totFlow > 0 ? Math.round((accUsd / totFlow) * 100) : 0;
      const distPct = totFlow > 0 ? 100 - accPct : 0;
      const topFlowItem = [...vf].sort((a, b) => (b.dollar_volume_usd || 0) - (a.dollar_volume_usd || 0))[0];
      const topSharePct = topFlowItem && totFlow > 0 ? ((topFlowItem.dollar_volume_usd || 0) / totFlow) * 100 : 0;

      const r = 38;
      const circ = 2 * Math.PI * r;
      const accDash = (accPct / 100) * circ;
      const distDash = (distPct / 100) * circ;
      const centerPctTxt = accPct >= distPct ? `${accPct}%` : `${distPct}%`;
      const centerLblTxt = accPct >= distPct ? "INFLOW" : "OUTFLOW";
      const centerCol = accPct >= distPct ? "var(--green)" : "var(--red)";

      const insBuyUsd = insBuys.reduce((s, x) => s + Number(x.value_usd || 0), 0);
      const insSellUsd = insSells.reduce((s, x) => s + Number(x.value_usd || 0), 0);

      const flowRegimeNote = totFlow === 0
        ? "No abnormal institutional volume surges (≥1.35x 20d avg) recorded in this session."
        : `${accPct >= 60 ? "Institutional Accumulation regime" : distPct >= 60 ? "Heavy Institutional Distribution regime" : "Mixed Two-Way Institutional Flow"}: ${distCnt} of ${vf.length} high-volume stocks closed lower (${distPct}% of surge dollar flow).${topFlowItem ? ` ${topFlowItem.symbol} alone accounts for ${topSharePct.toFixed(1)}% (${fmtCap(topFlowItem.dollar_volume_usd)}) of total unusual flow.` : ""}`;

      // 2. 20-Day Cross-Sectional Up/Down Volume Regime (All 100 Watchlist Equities)
      const udVals = allTickers.map((t) => t.updown_vol_20d).filter((v) => v != null && Number.isFinite(Number(v))).map(Number);
      const udAcc = udVals.filter((v) => v >= 1.2).length;
      const udDist = udVals.filter((v) => v <= 0.8).length;
      const udNeu = Math.max(0, udVals.length - udAcc - udDist);
      const udTot = Math.max(1, udVals.length);
      const udAccPct = Math.round((udAcc / udTot) * 100);
      const udNeuPct = Math.round((udNeu / udTot) * 100);
      const udDistPct = Math.max(0, 100 - udAccPct - udNeuPct);
      const udMed = calcMedian(udVals);
      const udMean = calcMean(udVals);
      const udTakeaway = udMed == null
        ? "Insufficient 20-day volume history."
        : udMed >= 1.15
          ? `Broad 20-day accumulation across the watchlist (median U/D = ${udMed.toFixed(2)} ≥ 1.15; ${udAcc}/${udVals.length} names in active accumulation).`
          : udMed <= 0.85
            ? `Broad 20-day institutional distribution (median U/D = ${udMed.toFixed(2)} ≤ 0.85; ${udDist}/${udVals.length} stocks seeing heavier red-day than green-day volume).`
            : `Balanced 20-day institutional tape (median U/D = ${udMed.toFixed(2)}, mean = ${udMean.toFixed(2)}); positioning is selective rather than one-sided.`;

      // 3. Institutional Volume Surge Ranking (with 1.35x threshold line & median stats)
      const vfRatios = vf.map((x) => Number(x.vol_ratio_20d || 0)).filter((v) => v > 0);
      const vfRets = vf.map((x) => Number(x.change_1d_pct || 0));
      const vfMedR = calcMedian(vfRatios);
      const vfMeanRet = calcMean(vfRets);
      const maxVolR = Math.max(2.2, ...vfRatios);
      const ref135Pct = (1.35 / maxVolR) * 100;
      const volBarsHtml = vf.length
        ? vf.slice(0, 8).map((x) => {
            const val = Number(x.vol_ratio_20d || 0);
            const pct = Math.min(100, (val / maxVolR) * 100);
            const isUp = x.flow === "Accumulation";
            return `
              <div class="sm-bar-row" data-sym="${esc(x.symbol)}">
                <span class="sm-bar-sym">${esc(x.symbol)}</span>
                <div class="sm-bar-track">
                  <div class="sm-bar-ref" style="left:${ref135Pct.toFixed(1)}%" title="1.35x surge threshold"></div>
                  <div class="sm-bar-fill ${isUp ? "up" : "dn"}" style="width:${pct.toFixed(1)}%"></div>
                </div>
                <span class="sm-bar-val ${isUp ? "pos" : "neg"}">${fmtNum(val, 2)}x (${fmtPct(x.change_1d_pct, 1)})</span>
              </div>`;
          }).join("")
        : `<div class="muted">No unusual volume surges (&ge; 1.35x) on this session.</div>`;

      // 4. Short Interest Distribution (% of Float, with 10% & 20% threshold lines)
      const siVals = si.map((x) => Number(x.short_pct_float || 0)).filter((v) => v > 0);
      const siMed = calcMedian(siVals);
      const siGt10 = siVals.filter((v) => v >= 10).length;
      const siGt20 = siVals.filter((v) => v >= 20).length;
      const maxSi = Math.max(25, ...siVals);
      const ref10Pct = (10 / maxSi) * 100;
      const ref20Pct = (20 / maxSi) * 100;
      const siBarsHtml = si.length
        ? si.slice(0, 8).map((x) => {
            const val = Number(x.short_pct_float || 0);
            const pct = Math.min(100, (val / maxSi) * 100);
            return `
              <div class="sm-bar-row" data-sym="${esc(x.symbol)}">
                <span class="sm-bar-sym">${esc(x.symbol)}</span>
                <div class="sm-bar-track">
                  <div class="sm-bar-ref" style="left:${ref10Pct.toFixed(1)}%" title="10% elevated short interest"></div>
                  <div class="sm-bar-ref" style="left:${ref20Pct.toFixed(1)}%" title="20% extreme short crowding"></div>
                  <div class="sm-bar-fill ${val >= 10 ? "dn" : "warn"}" style="width:${pct.toFixed(1)}%"></div>
                </div>
                <span class="sm-bar-val ${val >= 10 ? "neg" : "warn"}">${fmtNum(val, 1)}% (${fmtPct(x.change_1d_pct, 1)})</span>
              </div>`;
          }).join("")
        : `<div class="muted">No short interest data available.</div>`;

      // 5. Sector Capital Rotation (All 100 equities: Signed Dollar Flow & Avg 20d U/D)
      const secMap = new Map();
      for (const t of allTickers) {
        const sec = t.sector || "other";
        if (!secMap.has(sec)) secMap.set(sec, { sector: sec, signedUsd: 0, totalUsd: 0, udList: [], upCnt: 0, dnCnt: 0 });
        const b = secMap.get(sec);
        const dv = Number(t.dollar_volume_usd || 0);
        const chg = Number(t.change_1d_pct || 0);
        b.totalUsd += dv;
        b.signedUsd += chg >= 0 ? dv : -dv;
        if (chg >= 0) b.upCnt++; else b.dnCnt++;
        if (t.updown_vol_20d != null && Number.isFinite(Number(t.updown_vol_20d))) {
          b.udList.push(Number(t.updown_vol_20d));
        }
      }
      const secFlows = [...secMap.values()]
        .map((b) => ({ ...b, avgUd: calcMean(b.udList) }))
        .sort((a, b) => b.signedUsd - a.signedUsd);
      const maxSecAbs = Math.max(1, ...secFlows.map((x) => Math.abs(x.signedUsd)));
      const secLeader = secFlows[0];
      const secLaggard = secFlows[secFlows.length - 1];
      const secBarsHtml = secFlows.map((x) => {
        const isPos = x.signedUsd >= 0;
        const pct = Math.min(100, (Math.abs(x.signedUsd) / maxSecAbs) * 100);
        return `
          <div class="sm-bar-row sec-row" data-sector-open="${esc(x.sector)}">
            <span class="sm-bar-sym sec-sym">${esc(fmtSector(x.sector))}</span>
            <div class="sm-bar-track">
              <div class="sm-bar-fill ${isPos ? "up" : "dn"}" style="width:${pct.toFixed(1)}%"></div>
            </div>
            <span class="sm-bar-val ${isPos ? "pos" : "neg"}">${isPos ? "+" : "-"}${fmtCap(Math.abs(x.signedUsd))}</span>
          </div>`;
      }).join("");

      // 6. 20-Day Quiet Accumulation vs Silent Distribution Leaders (All 100 equities)
      const withUd = allTickers
        .filter((t) => t.updown_vol_20d != null && Number.isFinite(Number(t.updown_vol_20d)))
        .sort((a, b) => Number(b.updown_vol_20d) - Number(a.updown_vol_20d));
      const topAcc20 = withUd.slice(0, 5);
      const topDist20 = [...withUd].reverse().slice(0, 5);
      const renderUdMini = (list, cls) => list.map((t) => `
        <div class="flow-mini-row" data-sym="${esc(t.symbol)}">
          <span><strong>${esc(t.symbol)}</strong> <span class="muted">${fmtPct(t.change_1d_pct, 1)}</span></span>
          <span class="${cls}" style="font-weight:700;font-variant-numeric:tabular-nums">${fmtNum(t.updown_vol_20d, 2)}x</span>
        </div>`).join("");

      // Executive Flow KPI Strip (4 high-signal cards)
      const kpiEl = $("flowKpiStrip");
      if (kpiEl) {
        const topBuyer = insBuys[0];
        const regimeWord = udMed == null ? "Neutral" : udMed >= 1.15 ? "Accumulation" : udMed <= 0.85 ? "Distribution" : "Balanced";
        const regimeCls = udMed == null ? "" : udMed >= 1.15 ? "pos" : udMed <= 0.85 ? "neg" : "warn";
        kpiEl.innerHTML = `
          <div class="kpi-card">
            <div class="kpi-label">Session Net Surge Flow</div>
            <div class="kpi-val ${clsPct(netFlow)}">${netFlow >= 0 ? "+" : "-"}${fmtCap(Math.abs(netFlow))}</div>
            <div class="kpi-sub">${accPct}% inflow / ${distPct}% outflow (${vf.length} surges)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">20d Tape Regime</div>
            <div class="kpi-val ${regimeCls}">${regimeWord}</div>
            <div class="kpi-sub">Median U/D ${fmtNum(udMed, 2)} · ${udAcc} acc / ${udDist} dist</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Sector Capital Rotation</div>
            <div class="kpi-val" style="font-size:15px;line-height:1.35">
              ${secLeader ? `<span class="pos">${esc(fmtSector(secLeader.sector))}</span>` : "—"}
              <span class="muted"> / </span>
              ${secLaggard ? `<span class="neg">${esc(fmtSector(secLaggard.sector))}</span>` : "—"}
            </div>
            <div class="kpi-sub">Strongest inflow vs heaviest outflow</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">90d Form 4 Insiders</div>
            <div class="kpi-val" style="font-size:16px"><span class="pos">${fmtCap(insBuyUsd)}</span> <span class="muted">/</span> <span class="neg">${fmtCap(insSellUsd)}</span></div>
            <div class="kpi-sub">${insBuys.length} buys vs ${insSells.length} sells${topBuyer ? ` · Top buy: ${esc(topBuyer.symbol)}` : ""}</div>
          </div>
        `;
      }

      chartsEl.innerHTML = `
        <div class="sm-chart-card">
          <div class="sm-chart-hdr">
            <span class="sm-chart-title">1. Session Institutional Dollar Flow</span>
            <span class="muted">n = ${vf.length} / ${allTickers.length} (&ge;1.35x vol)</span>
          </div>
          <div class="sm-donut-wrap">
            <svg class="sm-donut-svg" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--bg-card-2)" stroke-width="11" />
              ${distPct > 0 ? `<circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--red)" stroke-width="11"
                stroke-dasharray="${distDash.toFixed(1)} ${circ.toFixed(1)}"
                stroke-dashoffset="${(-accDash).toFixed(1)}" transform="rotate(-90 50 50)" />` : ""}
              ${accPct > 0 ? `<circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--green)" stroke-width="11"
                stroke-dasharray="${accDash.toFixed(1)} ${circ.toFixed(1)}"
                transform="rotate(-90 50 50)" />` : ""}
              <text x="50" y="48" text-anchor="middle" fill="${centerCol}" font-size="14" font-weight="800">${centerPctTxt}</text>
              <text x="50" y="61" text-anchor="middle" fill="var(--muted)" font-size="8" font-weight="700">${centerLblTxt}</text>
            </svg>
            <div class="sm-donut-legend">
              <div class="sm-dl-row"><span class="pos">Accumulation (${accCnt})</span><strong>${fmtCap(accUsd)} (${accPct}%)</strong></div>
              <div class="sm-dl-row"><span class="neg">Distribution (${distCnt})</span><strong>${fmtCap(distUsd)} (${distPct}%)</strong></div>
              <div class="sm-dl-row"><span class="muted">Net Imbalance</span><strong class="${clsPct(netFlow)}">${netFlow >= 0 ? "+" : "-"}${fmtCap(Math.abs(netFlow))}</strong></div>
              <div class="sm-dl-row" style="padding-top:5px;border-top:1px solid var(--border)">
                <span class="muted">90d Form 4 Buys / Sells</span>
                <strong><span class="pos">${fmtCap(insBuyUsd)}</span> / <span class="neg">${fmtCap(insSellUsd)}</span></strong>
              </div>
            </div>
          </div>
          <div class="sm-note-box">${esc(flowRegimeNote)}</div>
        </div>

        <div class="sm-chart-card">
          <div class="sm-chart-hdr">
            <span class="sm-chart-title">2. 20-Day Accumulation vs Distribution Regime</span>
            <span class="muted">All n = ${udVals.length} (O'Neil U/D)</span>
          </div>
          <div class="sm-stat-strip">
            <div class="sm-stat-cell"><span class="sm-stat-k">Median U/D</span><span class="sm-stat-v ${udMed >= 1.2 ? "pos" : udMed <= 0.8 ? "neg" : ""}">${fmtNum(udMed, 2)}</span></div>
            <div class="sm-stat-cell"><span class="sm-stat-k">Mean U/D</span><span class="sm-stat-v">${fmtNum(udMean, 2)}</span></div>
            <div class="sm-stat-cell"><span class="sm-stat-k">Acc / Dist Split</span><span class="sm-stat-v"><span class="pos">${udAcc}</span> / <span class="neg">${udDist}</span></span></div>
          </div>
          <div class="sm-regime-bar" title="Accumulation ≥1.2 · Neutral 0.8–1.2 · Distribution ≤0.8">
            <div style="width:${udAccPct}%;background:var(--green)"></div>
            <div style="width:${udNeuPct}%;background:var(--border-strong)"></div>
            <div style="width:${udDistPct}%;background:var(--red)"></div>
          </div>
          <div class="sm-dl-row" style="font-size:11.5px">
            <span class="pos">Acc (&ge;1.2): ${udAcc} (${udAccPct}%)</span>
            <span class="muted">Neutral: ${udNeu} (${udNeuPct}%)</span>
            <span class="neg">Dist (&le;0.8): ${udDist} (${udDistPct}%)</span>
          </div>
          <div class="sm-note-box">${esc(udTakeaway)}</div>
        </div>

        <div class="sm-chart-card">
          <div class="sm-chart-hdr">
            <span class="sm-chart-title">3. Sector Capital Rotation (Session Dollar Flow)</span>
            <span class="muted">Signed turnover across all sectors</span>
          </div>
          <div class="sm-bar-list">${secBarsHtml}</div>
          <div class="sm-note-box">Green bars indicate net inflow (advancing turnover); red bars indicate net outflow. Tap any sector to inspect its constituents.</div>
        </div>

        <div class="sm-chart-card">
          <div class="sm-chart-hdr">
            <span class="sm-chart-title">4. 20-Day Quiet Accumulation vs Distribution Leaders</span>
            <span class="muted">Persistent multi-week tape pressure</span>
          </div>
          <div class="flow-dual-grid">
            <div>
              <div class="flow-dual-hdr pos">Top Accumulation (U/D)</div>
              ${renderUdMini(topAcc20, "pos")}
            </div>
            <div>
              <div class="flow-dual-hdr neg">Top Distribution (U/D)</div>
              ${renderUdMini(topDist20, "neg")}
            </div>
          </div>
          <div class="sm-note-box">Catches stealth institutional buying (&ge;1.2x) and silent distribution (&le;0.8x) over the past 20 trading days even without a 1-day spike.</div>
        </div>

        <div class="sm-chart-card">
          <div class="sm-chart-hdr">
            <span class="sm-chart-title">5. Abnormal Volume Surges (RVOL vs 20d Avg)</span>
            <span class="muted">Top ${Math.min(8, vf.length)} of ${vf.length}</span>
          </div>
          <div class="sm-stat-strip">
            <div class="sm-stat-cell"><span class="sm-stat-k">Median RVOL</span><span class="sm-stat-v">${fmtNum(vfMedR, 2)}x</span></div>
            <div class="sm-stat-cell"><span class="sm-stat-k">Mean 1D Ret</span><span class="sm-stat-v ${clsPct(vfMeanRet)}">${fmtPct(vfMeanRet, 1)}</span></div>
            <div class="sm-stat-cell"><span class="sm-stat-k">Total Flow</span><span class="sm-stat-v">${fmtCap(totFlow)}</span></div>
          </div>
          <div class="sm-bar-list">${volBarsHtml}</div>
          <div class="sm-axis-labels"><span>0x</span><span>1.35x threshold</span><span>${fmtNum(maxVolR, 1)}x</span></div>
        </div>

        <div class="sm-chart-card">
          <div class="sm-chart-hdr">
            <span class="sm-chart-title">6. Short Interest Crowding (% of Float)</span>
            <span class="muted">Top ${Math.min(8, si.length)} of ${si.length} tracked</span>
          </div>
          <div class="sm-stat-strip">
            <div class="sm-stat-cell"><span class="sm-stat-k">Median Short</span><span class="sm-stat-v warn">${fmtNum(siMed, 1)}%</span></div>
            <div class="sm-stat-cell"><span class="sm-stat-k">&ge;10% Float</span><span class="sm-stat-v neg">${siGt10}</span></div>
            <div class="sm-stat-cell"><span class="sm-stat-k">&ge;20% Extreme</span><span class="sm-stat-v neg">${siGt20}</span></div>
          </div>
          <div class="sm-bar-list">${siBarsHtml}</div>
          <div class="sm-axis-labels"><span>0%</span><span>10%</span><span>20%</span><span>${Math.round(maxSi)}%</span></div>
        </div>
      `;

      chartsEl.querySelectorAll(".sm-bar-row[data-sym], .flow-mini-row[data-sym]").forEach((row) => {
        row.onclick = () => openStock(row.dataset.sym);
      });
      chartsEl.querySelectorAll(".sm-bar-row[data-sector-open]").forEach((row) => {
        row.onclick = () => openSectorModal(row.dataset.sectorOpen);
      });

      if ($("vfCountBadge")) $("vfCountBadge").textContent = `(${vf.length})`;
      if ($("insBuyMeta")) $("insBuyMeta").textContent = `(n = ${insBuys.length} · ${fmtCap(insBuyUsd)})`;
      if ($("insSellMeta")) $("insSellMeta").textContent = `(n = ${insSells.length} · ${fmtCap(insSellUsd)})`;
      if ($("siMeta")) $("siMeta").textContent = `(Median ${fmtNum(siMed, 1)}%)`;
    }

    const renderSurgeCards = (filterVal) => {
      const list = filterVal === "all" ? vf : vf.filter((x) => x.flow === filterVal);
      $("volumeFlowGrid").innerHTML = list.length ? list.map((x) => {
        const isAcc = x.flow === "Accumulation";
        const ud = Number(x.updown_vol_20d || 0);
        const rvol = Number(x.vol_ratio_20d || 0);
        const signal = isAcc
          ? (ud >= 1.2 && rvol >= 1.8 ? "High-Conviction Accumulation" : ud >= 1.1 ? "Confirming Inflow" : "Counter-Trend Bounce")
          : (ud <= 0.8 && rvol >= 1.8 ? "Climax Distribution" : ud <= 0.9 ? "Confirming Outflow" : "Profit-Taking Spike");
        return `
        <div class="notable-card" data-sym="${esc(x.symbol)}">
          <div class="notable-top">
            <div>
              <div class="notable-sym">${esc(x.symbol)} <span class="tag ${isAcc ? "bull" : "bear"}">${esc(x.flow)}</span></div>
              <div class="notable-name">${esc(x.name || "")}</div>
            </div>
            <div style="text-align:right">
              <div class="price-pill ${clsPct(x.change_1d_pct)}">${fmtPct(x.change_1d_pct, 1)}</div>
              <div style="margin-top:4px"><span class="score-badge">${fmtNum(rvol, 2)}x vol</span></div>
            </div>
          </div>
          <div class="muted" style="margin-top:6px">
            Turnover: <strong>${fmtCap(x.dollar_volume_usd)}</strong> · 20d U/D: <strong class="${ud >= 1.2 ? "pos" : ud <= 0.8 ? "neg" : ""}">${fmtNum(ud, 2)}x</strong>
          </div>
          <div class="muted" style="margin-top:3px;font-size:11.5px">${esc(signal)}</div>
        </div>
      `;
      }).join("") : `<div class="panel muted">No ${filterVal === "all" ? "" : filterVal.toLowerCase() + " "}volume surges (&ge; 1.35x) on this session.</div>`;
      $("volumeFlowGrid").querySelectorAll(".notable-card").forEach((el) => {
        el.onclick = () => openStock(el.dataset.sym);
      });
    };

    let activeFlowFilter = "all";
    renderSurgeCards(activeFlowFilter);
    document.querySelectorAll("#flowSurgeFilters [data-flow-filter]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.flowFilter === activeFlowFilter);
      btn.onclick = () => {
        activeFlowFilter = btn.dataset.flowFilter;
        document.querySelectorAll("#flowSurgeFilters [data-flow-filter]").forEach((b) => {
          b.classList.toggle("active", b.dataset.flowFilter === activeFlowFilter);
        });
        renderSurgeCards(activeFlowFilter);
      };
    });

    const renderInsList = (id, items, emptyTxt, badgeCls) => {
      $(id).innerHTML = (items || []).length ? items.slice(0, 12).map((x) => `
        <div class="feed-item">
          <div class="feed-meta">
            <span class="ticker-pill" data-sym="${esc(x.symbol)}"><strong>${esc(x.symbol)}</strong></span>
            ${x.value_usd ? `<span class="tag ${badgeCls}">${fmtCap(x.value_usd)}</span>` : ""}
            <span>${esc((x.published || "").slice(0, 10))}</span>
          </div>
          <a class="feed-title" href="${esc(secHtmlUrl(x.url))}" target="_blank" rel="noopener">${esc(x.title)}</a>
        </div>
      `).join("") : `<div class="muted">${emptyTxt}</div>`;
      $(id).querySelectorAll(".ticker-pill").forEach((p) => { p.onclick = () => openStock(p.dataset.sym); });
    };

    renderInsList("smInsiderBuys", sm.insider_buys, "No open-market Form 4 insider buys in the 90-day window.", "bull");
    renderInsList("smInsiderSells", sm.insider_sells, "No open-market Form 4 insider sells in the 90-day window.", "bear");

    const wf = sm.whale_filings || [];
    if ($("smWhalePanel")) {
      $("smWhalePanel").classList.toggle("hidden", wf.length === 0);
    }
    $("smWhaleFilings").innerHTML = wf.length ? wf.map((f) => `
      <div class="feed-item">
        <div class="feed-meta">
          <span class="ticker-pill" data-sym="${esc(f.symbol)}"><strong>${esc(f.symbol)}</strong></span>
          <span class="tag amber">${esc(f.form)}</span>
          <span>${esc((f.published || "").slice(0, 10))}</span>
        </div>
        <a class="feed-title" href="${esc(secHtmlUrl(f.url || "#"))}" target="_blank" rel="noopener">${esc(f.title)}</a>
      </div>
    `).join("") : "";
    $("smWhaleFilings").querySelectorAll(".ticker-pill").forEach((p) => { p.onclick = () => openStock(p.dataset.sym); });

    $("smShortInterest").innerHTML = si.length ? si.map((x) => {
      const squeezeTag = x.short_pct_float >= 10 && Number(x.change_1d_pct || 0) >= 2
        ? `<span class="tag bull" style="margin-left:5px">Squeeze</span>`
        : x.short_pct_float >= 20
          ? `<span class="tag bear" style="margin-left:5px">Extreme</span>`
          : "";
      return `
      <div class="level-row" data-sym="${esc(x.symbol)}" style="cursor:pointer">
        <div>
          <strong>${esc(x.symbol)}</strong>
          <span class="muted" style="margin-left:6px">${esc(x.name || "")}</span>${squeezeTag}
        </div>
        <div style="text-align:right">
          <span class="tag ${x.short_pct_float >= 10 ? "bear" : "amber"}">${fmtNum(x.short_pct_float, 1)}% float</span>
          <span class="${clsPct(x.change_1d_pct)}" style="margin-left:6px;font-size:12px;font-weight:700">${fmtPct(x.change_1d_pct, 1)}</span>
        </div>
      </div>
    `;
    }).join("") : `<div class="muted">Short interest unavailable.</div>`;
    $("smShortInterest").querySelectorAll(".level-row").forEach((r) => { r.onclick = () => openStock(r.dataset.sym); });
  }

  // ---- UNIFIED INSTITUTIONAL NEWS DESK & DYNAMIC OVERVIEW ROTATION ----
  const NEWS_DESK_ORDER = [
    ["all", "All News"],
    ["macro_policy", "Macro & Fed"],
    ["ai_tech", "AI & Chips"],
    ["earnings", "Earnings"],
    ["deals", "Deals & M&A"],
    ["analyst", "Analyst Calls"],
    ["sec_legal", "SEC & Legal"],
    ["tape_moves", "Price Shocks"],
  ];
  const NEWS_DESK_LABELS = Object.fromEntries(NEWS_DESK_ORDER);

  function makeNewsUid(title, fallbackKey = "") {
    const stem = String(title || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .slice(0, 9)
      .join("-");
    if (stem) return `nw-${stem.slice(0, 56)}`;
    return `nw-${String(fallbackKey || Math.random()).replace(/[^a-z0-9_-]/gi, "").slice(0, 32)}`;
  }

  function parseNewsTimestampMs(rawPub) {
    if (!rawPub) return 0;
    const ms = Date.parse(String(rawPub).trim());
    if (!Number.isFinite(ms) || ms <= 0) return 0;
    const now = Date.now();
    return ms > now + 60000 ? now : ms;
  }

  function fmtRelNewsTime(pubMs) {
    if (!Number.isFinite(pubMs) || pubMs <= 0) return "Recent";
    const diffMin = Math.max(1, Math.round((Date.now() - pubMs) / 60000));
    if (diffMin <= 2) return "Just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return `${diffH}h ago`;
    const d = new Date(pubMs);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  const LOW_QUAL_NEWS_SRC_RE = /\b(tikr|24\/7 wall|247wallst|motley fool|fool\.com|simply wall|simplywall|marketbeat|pluang|gurufocus|stocktwits|insider monkey|investorplace|zacks|moomoo|the market periodical|themarketperiodical|tokenpost|tradingkey|mlq\.ai|ad-hoc-news|defense world|american banking|head topics|finbold|kalkine)\b/i;
  const LOW_QUAL_NEWS_TITLE_RE = /\b(stock options chain|options chain\s*\||stock quote price|quote price and forecast|on-chain stock futures|polymarket tool predicts|should you buy|should you sell|better buy|stocks? to buy|price prediction|no-brainer|screaming buy|here['’]s why|here['’]s how big a position|i think makes sense|millionaire)\b/i;

  function isLowQualityNewsItem(title, source) {
    const t = String(title || "").trim();
    const s = String(source || "").trim();
    if (!t || t.endsWith("?")) return true;
    return LOW_QUAL_NEWS_SRC_RE.test(s) || LOW_QUAL_NEWS_TITLE_RE.test(t);
  }

  function isFreshNewsTimestamp(pubMs) {
    return Number.isFinite(pubMs) && pubMs > 0 && (Date.now() - pubMs) < 60 * 60000;
  }

  function classifyNewsDesks(item, bySym) {
    const rawCats = (item.categories || []).map((c) => String(c).toLowerCase());
    const src = String(item.source || "");
    const title = String(item.title || "");
    const tl = title.toLowerCase();

    if (rawCats.includes("market_move") || /^live market tape/i.test(src) || /^cboe live/i.test(src)) {
      return { desks: ["tape_moves"], isTape: true };
    }

    const desks = new Set();
    for (const c of rawCats) {
      if (c === "policy_geopolitics" || c === "fed" || c.includes("tariff") || c.includes("trade") || c.includes("macro")) desks.add("macro_policy");
      if (c === "data_centers_ai" || c === "product_tech" || c === "supply_chain_producers") desks.add("ai_tech");
      if (c === "earnings_guidance") desks.add("earnings");
      if (c === "m_and_a" || c === "contract_partnership" || c === "capex_expansion" || c === "capital_markets") desks.add("deals");
      if (c === "analyst") desks.add("analyst");
      if (c === "sec_8k" || c === "official_authority" || c === "regulatory_legal" || c === "management" || c === "ownership") desks.add("sec_legal");
    }

    // Headline keyword refinement so broad "general" stories map to accurate desks
    if (/\b(fed |federal reserve|fomc|powell|inflation|pce|cpi|gdp|jobless|treasury|yields|tariff|tariffs|sanction|white house|china trade|geopolit|opec)\b/i.test(tl)) {
      desks.add("macro_policy");
    }
    if (/\b(ai |artificial intelligence|chip|chips|semiconductor|gpu|blackwell|rubin|hbm|cowos|data center|hyperscaler|cloud|foundry|wafer|nvidia|tsmc|amd|broadcom|openai|agentic)\b/i.test(tl)) {
      desks.add("ai_tech");
    }
    if (/\b(earnings|revenue|eps |quarterly|q[1-4]\b|guidance|outlook|backlog|beats|misses|forecast|profit)\b/i.test(tl)) {
      desks.add("earnings");
    }
    if (/\b(merger|acquire|acquisition|buyout|deal|order|orders|contract|partnership|ipo|valuation|consortium|offer|buyback|joint venture)\b/i.test(tl)) {
      desks.add("deals");
    }
    if (/\b(upgrade|downgrade|price target|overweight|underweight|outperform|morgan stanley|goldman|jpmorgan|bofa|bank of america|barclays|citigroup|citi |ubs |bernstein|wedbush|jefferies|analyst)\b/i.test(tl)) {
      desks.add("analyst");
    }
    if (/\b(8-k|sec |doj|ftc|antitrust|subpoena|lawsuit|probe|investigation|pardon|senate|congress|ceo |cfo |board|insider|diversion|export control|executive order)\b/i.test(tl)) {
      desks.add("sec_legal");
    }

    if (desks.size === 0) {
      const tRow = bySym[item.symbol];
      const sec = String(tRow?.sector || "").toLowerCase();
      if (["semiconductors", "neocloud_ai_infra", "datacenter_neocloud", "ai_cloud", "software", "hardware_infra", "megacap_platforms"].includes(sec)) {
        desks.add("ai_tech");
      } else {
        desks.add("macro_policy");
      }
    }
    return { desks: [...desks], isTape: false };
  }

  function getUnifiedNewsFeed() {
    const tickers = state.summary?.tickers || [];
    const bySym = Object.fromEntries(tickers.map((t) => [t.symbol, t]));
    const rawPool = [];

    for (const it of (state.breaking || [])) {
      rawPool.push({ ...it, _origin: "breaking" });
    }
    for (const w of (state.summary?.feeds?.world || [])) {
      rawPool.push({
        key: w.id || w.url,
        symbol: "MACRO",
        name: "Global Macro",
        title: w.title,
        url: w.url,
        source: w.source || "Global Wire",
        published: w.published,
        summary: w.summary && w.summary !== w.title ? w.summary : "",
        importance: Number(w.importance || 68),
        categories: w.categories || ["policy_geopolitics"],
        _origin: "world",
      });
    }
    for (const f of (state.summary?.feeds?.fed || [])) {
      rawPool.push({
        key: f.id || f.url,
        symbol: "FED",
        name: "Federal Reserve",
        title: f.title,
        url: f.url,
        source: "Federal Reserve",
        published: f.published,
        summary: f.summary && f.summary !== f.title ? f.summary : "",
        importance: Math.max(66, Number(f.importance || 66)),
        categories: ["fed", "policy_geopolitics"],
        _origin: "fed",
      });
    }
    const sortedAuthorities = [...(state.authorities || [])].sort(
      (a, b) => parseNewsTimestampMs(b.published) - parseNewsTimestampMs(a.published)
    );
    for (const a of sortedAuthorities.slice(0, 14)) {
      rawPool.push({
        key: a.url || a.title,
        symbol: String(a.agency || "POLICY").split(/\s+/)[0].toUpperCase().slice(0, 8),
        name: a.agency || "Official Authority",
        title: a.title,
        url: a.url,
        source: a.agency || a.source || "Official",
        published: a.published,
        summary: a.summary && a.summary !== a.title ? a.summary : "",
        importance: Math.max(72, Number(a.importance || 74)),
        categories: ["official_authority", ...(a.categories || [])],
        _origin: "authority",
      });
    }
    // Include older historical news from any hydrated ticker bundles so users can keep navigating older stories seamlessly
    for (const [symKey, bundle] of Object.entries(state.tickerCache || {})) {
      if (!bundle || !Array.isArray(bundle.news)) continue;
      const cleanSym = String(bundle.symbol || symKey.split(":").pop() || "").toUpperCase();
      for (const tn of bundle.news) {
        if (!tn?.title || !tn?.url) continue;
        rawPool.push({
          key: tn.id || tn.url,
          symbol: cleanSym,
          name: bundle.name || cleanSym,
          title: tn.title,
          url: tn.url,
          source: tn.source || "Market Wire",
          published: tn.published,
          summary: tn.summary && tn.summary !== tn.title ? tn.summary : "",
          importance: Number(tn.importance || 60),
          categories: tn.categories || ["general"],
          _origin: "ticker_archive",
        });
      }
    }

    const byUid = new Map();
    for (const raw of rawPool) {
      const title = String(raw.title || "").trim();
      const rawSource = String(raw.source || "Market Wire");
      if (!title || !raw.url || (raw._origin !== "authority" && raw._origin !== "fed" && isLowQualityNewsItem(title, rawSource))) continue;
      // Match ticker if tagged MACRO/POLICY/etc.
      let sym = String(raw.symbol || "MACRO").toUpperCase();
      if (!bySym[sym]) {
        const tl = title.toLowerCase();
        for (const r of tickers) {
          const firstW = String(r.name || "").split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, "") || "";
          if (
            (r.symbol.length >= 3 && !["NOW", "ARM", "APP", "CAT", "ALL"].includes(r.symbol) && new RegExp(`(?<![A-Za-z])${r.symbol.replace("-", "\\-")}(?![A-Za-z])`).test(title)) ||
            (firstW.length >= 5 && !["applied", "advanced", "first", "general", "united", "american", "constellation", "southern"].includes(firstW) && tl.includes(firstW))
          ) {
            sym = r.symbol;
            break;
          }
        }
      }
      const uid = makeNewsUid(title, raw.key);
      const validMs = parseNewsTimestampMs(raw.published);
      const { desks, isTape } = classifyNewsDesks({ ...raw, symbol: sym }, bySym);
      const imp = Number(raw.importance || 55);

      const tRow = bySym[sym] || null;
      const cleanSummary = (() => {
        const sm = String(raw.summary || "").trim();
        if (!sm || sm.length < 28) return "";
        if (sm.toLowerCase().startsWith(title.toLowerCase().slice(0, 32))) return "";
        return sm.length > 190 ? `${sm.slice(0, 188).trim()}…` : sm;
      })();

      const enriched = {
        uid,
        symbol: sym,
        isWatchlist: Boolean(tRow),
        companyName: tRow?.name || raw.name || sym,
        close: tRow?.close ?? null,
        change1d: tRow?.change_1d_pct ?? null,
        title,
        summary: cleanSummary,
        url: raw.url,
        source: String(raw.source || "Market Wire").replace(/^Fed monetary policy press releases$/i, "Federal Reserve"),
        pubMs: validMs,
        relTime: fmtRelNewsTime(validMs),
        importance: imp,
        sigTier: imp >= 76 ? "CRITICAL" : (imp >= 56 ? "HIGH" : "NOTABLE"),
        desks,
        primaryDesk: desks[0] || "macro_policy",
        isTape,
      };

      const prev = byUid.get(uid);
      if (!prev) {
        byUid.set(uid, enriched);
      } else {
        const bestMs = Math.max(prev.pubMs || 0, enriched.pubMs || 0);
        const pick = (enriched.pubMs > prev.pubMs || (enriched.pubMs === prev.pubMs && enriched.importance > prev.importance)) ? enriched : prev;
        byUid.set(uid, { ...pick, pubMs: bestMs, relTime: fmtRelNewsTime(bestMs), importance: Math.max(prev.importance || 0, enriched.importance || 0) });
      }
    }

    // Strict newest-to-oldest ordering across the entire unified feed
    return [...byUid.values()].sort((a, b) => b.pubMs - a.pubMs || b.importance - a.importance);
  }

  function syncNewsBadgeCounts() {
    const all = getUnifiedNewsFeed();
    const edCount = all.filter((x) => !x.isTape).length || all.length;
    if ($("breakingCount")) $("breakingCount").textContent = String(edCount);
    if ($("moreBreakingCount")) $("moreBreakingCount").textContent = String(edCount);
  }

  function sigTierBadgeHtml(imp) {
    const sc = Number(imp || 0);
    if (sc >= 76) return `<span class="news-sig-pill crit">Critical</span>`;
    if (sc >= 56) return `<span class="news-sig-pill high">High</span>`;
    return `<span class="news-sig-pill notable">Radar</span>`;
  }

  function renderNewsTickerChipHtml(item, interactive = true) {
    if (item.isWatchlist && item.close != null) {
      const chg = item.change1d;
      if (interactive) {
        return `<button type="button" class="news-live-ticker ${clsPct(chg)}" data-sym="${esc(item.symbol)}" title="Open ${esc(item.symbol)} chart"><strong>${esc(item.symbol)}</strong><span>$${fmtNum(item.close)}</span><span class="nlt-pct">${fmtPct(chg, 1)}</span></button>`;
      }
      return `<span class="news-live-ticker static ${clsPct(chg)}" data-sym="${esc(item.symbol)}"><strong>${esc(item.symbol)}</strong><span>${fmtPct(chg, 1)}</span></span>`;
    }
    return `<span class="news-entity-tag">${esc(item.symbol)}</span>`;
  }

  // Hydrate older historical news archives on demand from per-ticker bundles so users can keep navigating older news
  async function hydrateOlderNewsBatch(batchSize = 14) {
    if (state.olderNewsLoading || !state.date || !state.summary) return 0;
    const allTickers = [...(state.summary.tickers || [])]
      .sort((a, b) => (b.notable_score || 0) - (a.notable_score || 0))
      .map((t) => t.symbol)
      .filter((sym) => sym && !state.tickerCache[`${state.date}:${sym}`] && !state.tickerCache[sym]);
    if (!allTickers.length) return 0;

    state.olderNewsLoading = true;
    const pick = allTickers.slice(0, batchSize);
    let loaded = 0;
    try {
      await Promise.all(
        pick.map(async (sym) => {
          try {
            const bundle = await fetchJson(`data/${state.date}/tickers/${sym}.json`);
            if (bundle) {
              state.tickerCache[`${state.date}:${sym}`] = bundle;
              loaded++;
            }
          } catch {}
        })
      );
    } finally {
      state.olderNewsLoading = false;
    }
    syncNewsBadgeCounts();
    return loaded;
  }

  function hasMoreUnhydratedNewsArchives() {
    if (!state.summary || !state.date) return false;
    return (state.summary.tickers || []).some(
      (t) => t.symbol && !state.tickerCache[`${state.date}:${t.symbol}`] && !state.tickerCache[t.symbol]
    );
  }

  function openNewsItemInBreaking(uid) {
    if (!uid) {
      setView("breaking");
      return;
    }
    if (state.highlightTimer) {
      clearTimeout(state.highlightTimer);
      state.highlightTimer = null;
    }
    // Reset News filters so the clicked story from Overview is 100% guaranteed present on the News page
    state.breakingCategory = "all";
    state.breakingTier = "all";
    state.breakingSearch = "";
    state.highlightUntilMs = Date.now() + 1800;
    if ($("newsSearchInput")) $("newsSearchInput").value = "";
    document.querySelectorAll("#newsTierBar .news-tier-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.ntier === "all");
    });

    renderBreaking(null);
    setView("breaking", { skipScrollTop: true, preserveHighlight: true });

    const escId = window.CSS && CSS.escape ? CSS.escape(uid) : uid.replace(/"/g, "");
    const secEl = $("view-breaking");
    const locateAndJump = () => {
      const target = document.querySelector(`#view-breaking [data-news-id="${escId}"]`);
      if (!target) {
        window.scrollTo(0, 0);
        return null;
      }
      const topbarH = document.querySelector(".topbar")?.offsetHeight || 56;
      const rect = target.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight || 700;
      const curScroll = window.pageYOffset || document.documentElement.scrollTop || 0;
      const desiredTop = Math.max(topbarH + 18, Math.min(topbarH + 88, (vh - rect.height) * 0.32));
      const destY = Math.max(0, Math.round(curScroll + rect.top - desiredTop));
      window.scrollTo(0, destY);
      document.documentElement.scrollTop = destY;
      document.body.scrollTop = destY;
      return target;
    };

    locateAndJump();
    requestAnimationFrame(() => {
      const target = locateAndJump();
      if (!target) return;
      setTimeout(() => locateAndJump(), 45);
      document.querySelectorAll("#view-breaking .news-highlight-pulse").forEach((el) => el.classList.remove("news-highlight-pulse"));
      void target.offsetWidth;
      secEl?.classList.add("has-focus-pulse");
      target.classList.add("news-highlight-pulse");
      state.highlightTimer = setTimeout(() => {
        secEl?.classList.remove("has-focus-pulse");
        target.classList.remove("news-highlight-pulse");
        state.highlightTimer = null;
      }, 1550);
    });
  }

  function renderOverviewNews() {
    const grid = $("overviewNewsGrid");
    if (!grid) return;
    const feed = getUnifiedNewsFeed();
    const editorial = feed.filter((x) => !x.isTape);
    const pool = editorial.length >= 4 ? editorial : feed;
    if (!pool.length) {
      grid.innerHTML = `<div class="ov-news-empty muted">Loading market headlines…</div>`;
      return;
    }
    // Strictly show ONLY the latest 4 headlines (or latest 4 Critical headlines when personalized to "critical") ordered newest to oldest
    const wantCritical = state.overviewPrefs?.newsMode === "critical";
    let candidatePool = pool;
    if (wantCritical) {
      const critOnly = pool.filter((x) => x.sigTier === "CRITICAL");
      if (critOnly.length >= 4) {
        candidatePool = critOnly;
      } else {
        if (hasMoreUnhydratedNewsArchives() && !state.olderNewsLoading) {
          hydrateOlderNewsBatch(12).then((loaded) => {
            if (loaded > 0 && state.view === "overview") renderOverviewNews();
          }).catch(() => {});
        }
        const restHigh = pool.filter((x) => x.sigTier !== "CRITICAL");
        candidatePool = [...critOnly, ...restHigh].slice(0, 4).sort((a, b) => b.pubMs - a.pubMs || b.importance - a.importance);
      }
    }
    const latest4 = candidatePool.slice(0, 4);
    grid.innerHTML = latest4.map((item) => `
      <article class="ov-news-row sig-${item.sigTier.toLowerCase()}" data-ov-news-id="${esc(item.uid)}" role="button" tabindex="0">
        <div class="ov-news-meta">
          <div class="ov-news-meta-l">
            ${sigTierBadgeHtml(item.importance)}
            <span class="news-desk-tag">${esc(NEWS_DESK_LABELS[item.primaryDesk] || "Market")}</span>
            ${renderNewsTickerChipHtml(item, false)}
          </div>
          <div class="ov-news-meta-r">
            <span class="news-src-lbl">${esc(item.source)}</span>
            <time class="news-age-badge${isFreshNewsTimestamp(item.pubMs) ? " is-fresh" : ""}">${esc(item.relTime)}</time>
          </div>
        </div>
        <div class="ov-news-headline">${esc(item.title)}</div>
      </article>
    `).join("");

    grid.onclick = (e) => {
      const row = e.target.closest(".ov-news-row[data-ov-news-id]");
      if (!row) return;
      e.preventDefault();
      openNewsItemInBreaking(row.dataset.ovNewsId);
    };
    grid.querySelectorAll(".ov-news-row[data-ov-news-id]").forEach((row) => {
      row.onkeydown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openNewsItemInBreaking(row.dataset.ovNewsId);
        }
      };
    });
  }

  function renderBreaking(highlightUid = null) {
    const el = $("breakingList");
    const leadBox = $("breakingLeadSpot");
    const bar = $("breakingCategoryBar");
    const metaEl = $("newsDeskMeta");
    if (!el) return;

    const allItems = getUnifiedNewsFeed();
    syncNewsBadgeCounts();

    if (!allItems.length) {
      if (bar) bar.innerHTML = "";
      if (leadBox) leadBox.innerHTML = "";
      el.innerHTML = `<div class="panel muted">Monitoring live market wires, SEC filings, and official authorities in real time.</div>`;
      return;
    }

    // Apply tier & search filter before computing desk counts so counts stay accurate & consistent
    const q = (state.breakingSearch || "").trim().toLowerCase();
    const baseFiltered = allItems.filter((it) => {
      if (state.breakingTier === "critical" && it.sigTier !== "CRITICAL") return false;
      if (state.breakingTier === "watchlist") {
        if (state.userWatchlist.length > 0) {
          if (!state.userWatchlist.includes(it.symbol)) return false;
        } else if (!it.isWatchlist) {
          return false;
        }
      }
      if (q) {
        const hay = `${it.symbol} ${it.companyName} ${it.title} ${it.source} ${it.desks.map((d) => NEWS_DESK_LABELS[d] || d).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const deskCounts = { all: baseFiltered.filter((x) => !x.isTape).length || baseFiltered.length };
    for (const [dKey] of NEWS_DESK_ORDER) {
      if (dKey === "all") continue;
      deskCounts[dKey] = baseFiltered.filter((it) => it.desks.includes(dKey)).length;
    }

    const visibleDesks = NEWS_DESK_ORDER.filter(([k]) => k === "all" || deskCounts[k] > 0);
    if (!visibleDesks.some(([k]) => k === state.breakingCategory)) {
      state.breakingCategory = "all";
    }

    if (bar) {
      bar.innerHTML = visibleDesks.map(([k, lbl]) => `
        <button type="button" class="chip ${state.breakingCategory === k ? "active" : ""}" data-bcat="${esc(k)}">${esc(lbl)} <span class="chip-cnt">${deskCounts[k]}</span></button>
      `).join("");
      bar.querySelectorAll("button[data-bcat]").forEach((b) => {
        b.onclick = () => {
          state.breakingCategory = b.dataset.bcat;
          renderBreaking();
        };
      });
    }

    let list = state.breakingCategory === "all"
      ? (baseFiltered.some((x) => !x.isTape) ? baseFiltered.filter((x) => !x.isTape) : baseFiltered)
      : baseFiltered.filter((it) => it.desks.includes(state.breakingCategory));

    if (metaEl) {
      const critN = list.filter((x) => x.sigTier === "CRITICAL").length;
      metaEl.textContent = `${list.length} stories · Latest to oldest${critN ? ` · ${critN} critical` : ""}`;
    }

    if (!list.length) {
      el.innerHTML = `<div class="panel muted">No news stories match the current filter.</div>`;
      return;
    }

    const canLoadOlder = hasMoreUnhydratedNewsArchives();
    el.innerHTML = list.map((item) => `
      <article class="news-card sig-${item.sigTier.toLowerCase()}${highlightUid === item.uid ? " news-highlight-pulse" : ""}" data-news-id="${esc(item.uid)}">
        <div class="news-card-meta">
          <div class="news-meta-left">
            ${sigTierBadgeHtml(item.importance)}
            <span class="news-desk-tag">${esc(NEWS_DESK_LABELS[item.primaryDesk] || "Market")}</span>
            <span class="news-src-lbl">${esc(item.source)}</span>
          </div>
          <time class="news-age-badge${isFreshNewsTimestamp(item.pubMs) ? " is-fresh" : ""}">${esc(item.relTime)}</time>
        </div>
        <a class="news-headline-link" href="${esc(item.url)}" target="_blank" rel="noopener">${esc(item.title)}</a>
        <div class="news-card-foot">
          ${renderNewsTickerChipHtml(item, true)}
          <a class="news-ext-link" href="${esc(item.url)}" target="_blank" rel="noopener">Read ↗</a>
        </div>
      </article>
    `).join("") + (canLoadOlder ? `
      <div class="news-load-older-wrap" style="grid-column: 1 / -1">
        <button type="button" class="news-load-older-btn" id="loadOlderNewsBtn" ${state.olderNewsLoading ? "disabled" : ""}>
          <span>↻</span>
          <span>${state.olderNewsLoading ? "Loading older news…" : "Load Older News"}</span>
        </button>
      </div>
    ` : "");

    $("loadOlderNewsBtn")?.addEventListener("click", async () => {
      const btn = $("loadOlderNewsBtn");
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<span>↻</span><span>Loading older news…</span>`;
      }
      const prevScrollY = window.scrollY;
      await hydrateOlderNewsBatch(16);
      renderBreaking();
      window.scrollTo(0, prevScrollY);
    });

    document.querySelectorAll("#view-breaking .news-live-ticker[data-sym]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        openStock(btn.dataset.sym);
      };
    });
  }

  // Merge live unified news feed + ticker-specific news so every Stock Deep-Dive page stays 100% up-to-date
  function getMergedStockNews(t) {
    if (!t || !t.symbol) return [];
    const sym = t.symbol;
    const tickers = state.summary?.tickers || [];
    const bySym = Object.fromEntries(tickers.map((x) => [x.symbol, x]));
    const firstW = String(t.name || "").split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, "") || "";
    const unified = getUnifiedNewsFeed().filter((it) => {
      if (it.isTape) return false;
      if (it.symbol === sym) return true;
      const tl = it.title.toLowerCase();
      if (sym.length >= 3 && !["NOW", "ARM", "APP", "CAT", "ALL"].includes(sym) && new RegExp(`(?<![A-Za-z])${sym.replace("-", "\\-")}(?![A-Za-z])`).test(it.title)) return true;
      if (firstW.length >= 5 && !["applied", "advanced", "first", "general", "united", "american", "constellation", "southern"].includes(firstW) && tl.includes(firstW)) return true;
      return false;
    });

    const byUid = new Map();
    for (const u of unified) {
      byUid.set(u.uid, u);
    }
    for (const raw of (t.news || [])) {
      const title = String(raw.title || "").trim();
      const rawSrc = String(raw.source || "Market Wire");
      if (!title || !raw.url || isLowQualityNewsItem(title, rawSrc)) continue;
      const uid = makeNewsUid(title, raw.id || raw.url);
      if (byUid.has(uid)) continue;
      const validMs = parseNewsTimestampMs(raw.published);
      const { desks } = classifyNewsDesks({ ...raw, symbol: sym }, bySym);
      const imp = Number.isFinite(Number(raw.importance)) && Number(raw.importance) > 0 ? Number(raw.importance) : 62;
      const rawSum = String(raw.summary || "").trim();
      const cleanSummary = (rawSum.length >= 28 && !rawSum.toLowerCase().startsWith(title.toLowerCase().slice(0, 32)))
        ? (rawSum.length > 180 ? `${rawSum.slice(0, 178).trim()}…` : rawSum)
        : "";
      byUid.set(uid, {
        uid,
        symbol: sym,
        title,
        summary: cleanSummary,
        url: raw.url,
        source: String(raw.source || "Market Wire"),
        pubMs: validMs,
        relTime: fmtRelNewsTime(validMs),
        importance: imp,
        sigTier: imp >= 76 ? "CRITICAL" : (imp >= 56 ? "HIGH" : "NOTABLE"),
        desks,
      });
    }
    return [...byUid.values()].sort((a, b) => b.pubMs - a.pubMs || b.importance - a.importance);
  }

  // ---- MACRO ----
  const MONTHLY_FRED_IDS = new Set(["CPIAUCSL", "CPILFESL", "PCEPILFE", "UNRATE", "PAYEMS"]);
  function renderMacro() {
    const s = state.summary;
    const mc = s.macro || {};
    const fomc = mc.fomc || {};
    $("fomcBadge").textContent = fomc.next_meeting
      ? `Live yields & volatility + official FRED releases · Next FOMC: ${fomc.next_meeting[0]} – ${fomc.next_meeting[1]} (${fomc.days_to_decision}d away)`
      : "Live yields & volatility + official FRED macro series";

    const series = mc.series || [];
    $("macroBody").innerHTML = series.map((row) => {
      const showStale = row.stale && !MONTHLY_FRED_IDS.has(row.id);
      const c1d = row.change_1d != null ? `<span class="${clsPct(row.change_1d)}">${fmtSignedDelta(row.change_1d)}</span>` : "—";
      return `
      <tr>
        <td><strong>${esc(row.label)}</strong>${showStale ? ' <span class="tag amber">delayed</span>' : ""}</td>
        <td class="muted">${esc(row.id)}</td>
        <td class="num"><strong>${row.available ? fmtNum(row.latest, 2) : "—"}</strong> <span class="muted">${esc(row.unit || "")}</span></td>
        <td class="num">${c1d}</td>
        <td class="num">${fmtNum(row.change_1w, 2)}</td>
        <td class="num">${fmtNum(row.change_1m, 2)}</td>
        <td class="num">${fmtNum(row.change_3m, 2)}</td>
      </tr>
    `;
    }).join("");

    $("macroCardsMobile").innerHTML = series.map((row) => {
      const c1dSub = row.change_1d != null ? `1D: ${fmtSignedDelta(row.change_1d)} · ` : "";
      return `
      <div class="macro-card">
        <div class="kpi-label">${esc(row.id)}</div>
        <div style="font-size:12px;font-weight:600;margin-top:2px">${esc(row.label)}</div>
        <div class="macro-val">${row.available ? fmtNum(row.latest, 2) : "—"} <span class="muted">${esc(row.unit || "")}</span></div>
        <div class="muted">${c1dSub}1W: ${fmtNum(row.change_1w, 2)} · 1M: ${fmtNum(row.change_1m, 2)}</div>
      </div>
    `;
    }).join("");

    const renderFeed = (id, items) => {
      const sorted = [...(items || [])].sort(
        (a, b) => parseNewsTimestampMs(b.published) - parseNewsTimestampMs(a.published)
      );
      $(id).innerHTML = sorted.length
        ? sorted.slice(0, 10).map((it) => `
          <div class="feed-item">
            <div class="feed-meta"><span>${esc(it.source || "")}</span><span>${esc((it.published || "").slice(0, 10))}</span></div>
            <a class="feed-title" href="${esc(it.url || "#")}" target="_blank" rel="noopener">${esc(it.title)}</a>
          </div>`).join("")
        : `<div class="muted">No items available.</div>`;
    };
    renderFeed("fedFeed", s.feeds?.fed);
    renderFeed("worldFeed", s.feeds?.world);
    renderFeed("regFeed", s.feeds?.regulatory);
  }

  // ---- DEDICATED FORMULAS & QUANTITATIVE METHODOLOGY PAGE (Clean Mobile-First Step-by-Step Layout) ----
  function renderFormulasView(focusSym = null) {
    const box = $("formulasPageContainer");
    const s = state.summary;
    if (!box || !s) return;
    const tickers = [...(s.tickers || [])].sort((a, b) => (b.notable_score || 0) - (a.notable_score || 0));
    const activeSym = focusSym || state.formulaTicker || state.activeTicker || tickers[0]?.symbol || "NVDA";
    state.formulaTicker = activeSym;
    const r = tickers.find((x) => x.symbol === activeSym) || tickers[0] || {};
    const bd = r.notable_bd || {};
    const tm = bd.terms || {};
    const cachedBundle = state.tickerCache[`${state.date}:${r.symbol}`] || state.tickerCache[r.symbol] || null;
    const jc = r.tech_components && Object.keys(r.tech_components).length
      ? r.tech_components
      : (cachedBundle?.technical?.judgment?.score_components || cachedBundle?.technical?.judgment?.components || {});
    const rRisk = r.risk && Object.keys(r.risk).length
      ? r.risk
      : (cachedBundle?.technical?.computed?.risk || {});
    if (!cachedBundle && r.symbol && state.date && !state._formulaHydrating?.[r.symbol]) {
      (state._formulaHydrating ||= {})[r.symbol] = true;
      fetchJson(`data/${state.date}/tickers/${r.symbol}.json`).then((b) => {
        if (b) {
          state.tickerCache[`${state.date}:${r.symbol}`] = b;
          if (state.view === "formulas" && state.formulaTicker === r.symbol) renderFormulasView(r.symbol);
        }
      }).catch(() => {});
    }
    const sc = r.scenarios || { bullish: 0, base: 0, bearish: 0 };
    const rAn = cachedBundle?.fundamentals?.analyst || {};
    const rTMean = Number(rAn.target_mean || 0);
    const rNAn = Number(rAn.n_analysts || 0);
    const rImpPct = (rTMean > 0 && r.close > 0)
      ? (((rTMean - r.close) / r.close) * 100)
      : (r.target_upside_pct != null ? Number(r.target_upside_pct) : null);

    box.innerHTML = `
      <div class="section-header screener-head">
        <div>
          <h2>Quantitative Formulas &amp; Data Sources</h2>
          <p class="section-sub">Transparent math, institutional filters &amp; live data cadence · Touch <strong class="touch-name-link" data-open-stock="${esc(r.symbol)}">${esc(r.symbol)} · ${esc(r.name)} ↗</strong> to inspect live</p>
        </div>
        <div class="screener-controls">
          <div class="control-group">
            <label for="formulaTickerSelect" class="muted">Live Calculator Stock</label>
            <select id="formulaTickerSelect" class="select-control compact">
              ${tickers.map((t) => `<option value="${esc(t.symbol)}" ${t.symbol === r.symbol ? "selected" : ""}>${esc(t.symbol)} — ${esc(t.name)} (Score ${fmtNum(t.notable_score, 0)})</option>`).join("")}
            </select>
          </div>
        </div>
      </div>

      <div class="formula-cards-stack">
        <!-- MODEL 1: NOTABLE SCORE -->
        <div class="formula-card">
          <div class="formula-card-hdr">
            <div>
              <span class="formula-badge">Model 1 · Attention &amp; Catalyst Ranking</span>
              <h3>Daily Notable Score (0 to 100)</h3>
            </div>
            <div class="formula-live-pill">
              <span class="touch-name-link" data-open-stock="${esc(r.symbol)}">${esc(r.symbol)} ↗</span>:
              <strong>${fmtNum(r.notable_score, 1)} / 100</strong>
            </div>
          </div>

          <p class="formula-plain">
            Measures how unusually active a stock is today compared to its own normal daily behavior by adding points from <strong>5 independent factors</strong>:
          </p>

          <div class="formula-summary-eq">
            <span>Total Score</span> = <span>Price Move</span> + <span>Volume Surge</span> + <span>Chart Breakout</span> + <span>Extreme RSI</span> + <span>News &amp; Filings</span>
          </div>

          <div class="formula-steps">
            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">1. Price Move vs Normal Daily Range (ATR Volatility Z-Score)</div>
                <div class="f-step-rule">Formula: <code>Points = 12 × min(3, |1D Return %| ÷ Daily ATR %)</code> (triggers when move &ge; 1.0x ATR, max 36 pts)</div>
                <div class="f-step-calc">Live for ${esc(r.symbol)}: <code>|${fmtPct(r.change_1d_pct, 2)}| ÷ ${bd.atr_pct ?? "—"}% = ${bd.z_atr ?? 0}x normal range</code></div>
              </div>
              <div class="f-step-pts">+${fmtNum(tm.vol_z, 1)} pts</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">2. Unusual Trading Volume Surge (Relative Volume RVOL-20)</div>
                <div class="f-step-rule">Formula: <code>Points = 8 × (min(3, Today Vol ÷ 20d Avg Vol) − 1)</code> (triggers when volume &gt; 1.3x avg, max 16 pts)</div>
                <div class="f-step-calc">Live for ${esc(r.symbol)}: <code>RVOL = ${fmtNum(r.vol_ratio_20d, 2)}x 20-day average volume</code></div>
              </div>
              <div class="f-step-pts">+${fmtNum(tm.rvol, 1)} pts</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">3. Structural Chart Breakout / Breakdown</div>
                <div class="f-step-rule">Formula: <code>+15 pts</code> if breakout/breakdown is volume-confirmed (&ge;1.5x vol), <code>+10 pts</code> unconfirmed, <code>+5 pts</code> failed test</div>
                <div class="f-step-calc">Live for ${esc(r.symbol)}: <code>${(r.patterns || []).length ? r.patterns.map((p) => typeof p === "string" ? p : (p?.label || p?.kind || "")).filter(Boolean).join(" · ") : "No active breakout pattern today"}</code></div>
              </div>
              <div class="f-step-pts">+${fmtNum(tm.pattern, 1)} pts</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">4. Extreme Momentum Tail (Wilder's RSI-14)</div>
                <div class="f-step-rule">Formula: <code>+6 pts</code> when 14-day RSI is deeply Oversold (<code>&le; 25</code>) or heavily Overbought (<code>&ge; 75</code>)</div>
                <div class="f-step-calc">Live for ${esc(r.symbol)}: <code>RSI-14 = ${fmtNum(r.rsi14, 1)}</code></div>
              </div>
              <div class="f-step-pts">+${fmtNum(tm.rsi_extreme, 1)} pts</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">5. News Velocity, SEC Filings, Insider Trades &amp; Earnings Window</div>
                <div class="f-step-rule">Formula: <code>0.25 × Top News Score + 1.5 × min(5, 24h Articles) + 8 (SEC 8-K/10-Q/10-K) + 4 (Form 4 &ge; $1M) + 10 (Earnings &le; 7d)</code> (Total Score capped at 100)</div>
                <div class="f-step-calc">Live for ${esc(r.symbol)}: <code>News +${fmtNum(tm.news, 1)} · SEC +${fmtNum(tm.sec, 1)} · Insider/Earnings +${fmtNum((tm.insider || 0) + (tm.earnings || 0), 1)}</code></div>
              </div>
              <div class="f-step-pts">+${fmtNum((tm.news || 0) + (tm.sec || 0) + (tm.insider || 0) + (tm.earnings || 0), 1)} pts</div>
            </div>
          </div>
        </div>

        <!-- MODEL 2: TECHNICAL SCORE & 20-DAY SCENARIOS -->
        <div class="formula-card">
          <div class="formula-card-hdr">
            <div>
              <span class="formula-badge">Model 2 · Directional Trend &amp; Probability Engine</span>
              <h3>Technical Score (-1.00 to +1.00) &amp; 20-Day Scenarios</h3>
            </div>
            <div class="formula-live-pill">
              Score: <strong>${fmtNum(r.tech_score, 2)}</strong> ·
              <span class="pos">Bull ${sc.bullish}%</span> / <span>Base ${sc.base}%</span> / <span class="neg">Bear ${sc.bearish}%</span>
            </div>
          </div>

          <p class="formula-plain">
            Combines 4 classic technical factors (each scored from <code>-1.0</code> bearish to <code>+1.0</code> bullish) into a weighted balance, then converts that score into <strong>Bull / Base / Bear %</strong> probabilities that always add up to 100%:
          </p>

          <div class="formula-summary-eq">
            <span>Tech Score</span> = <span>30% Trend (SMA)</span> + <span>30% Momentum (RSI/MACD)</span> + <span>25% vs Market (RS)</span> + <span>15% Pattern</span>
          </div>

          <div class="formula-steps">
            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">1. Moving-Average Trend Alignment (30% Weight)</div>
                <div class="f-step-rule">ATR-normalized trend distance: <code>0.4 × tanh((Price − SMA200) ÷ 3·ATR) + 0.3 × tanh((Price − SMA50) ÷ 2·ATR) + 0.3 × tanh((SMA50 − SMA200) ÷ 3·ATR)</code></div>
                <div class="f-step-calc">Live Vote for ${esc(r.symbol)}: <code>${fmtNum(jc.ma_trend?.vote, 2)} × 0.30</code></div>
              </div>
              <div class="f-step-pts">${fmtNum((jc.ma_trend?.vote || 0) * 0.30, 3)}</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">2. RSI-14 &amp; MACD Momentum (30% Weight)</div>
                <div class="f-step-rule">Averages 3 signals: MACD line sign (+1/-1), MACD histogram direction (+1/-1), and normalized RSI-14 <code>(RSI − 50) ÷ 25</code></div>
                <div class="f-step-calc">Live Vote for ${esc(r.symbol)}: <code>${fmtNum(jc.momentum?.vote, 2)} × 0.30</code></div>
              </div>
              <div class="f-step-pts">${fmtNum((jc.momentum?.vote || 0) * 0.30, 3)}</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">3. Relative Strength vs S&amp;P 500 &amp; Sector ETF (25% Weight)</div>
                <div class="f-step-rule">Compares the stock's 63-day return against SPY and its Sector ETF using a smooth hyperbolic tangent curve <code>tanh(Excess Return ÷ 15%)</code></div>
                <div class="f-step-calc">Live Vote for ${esc(r.symbol)}: <code>${fmtNum(jc.relative_strength?.vote, 2)} × 0.25</code> (21d vs SPY: ${fmtPct(r.rs_spy_21d, 1)})</div>
              </div>
              <div class="f-step-pts">${fmtNum((jc.relative_strength?.vote || 0) * 0.25, 3)}</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">4. Chart Pattern &amp; Logistic Probability Conversion (15% Weight)</div>
                <div class="f-step-rule"><code>Base % = clip(45% − 20% × |Score| + 10%·[Range], 20%, 55%)</code> · Remaining probability splits via Sigmoid <code>(1 − Base) ÷ (1 + e^(−3 × Score))</code></div>
                <div class="f-step-calc">Live Result for ${esc(r.symbol)}: <strong class="pos">Bull ${sc.bullish}%</strong> · <strong>Base ${sc.base}%</strong> · <strong class="neg">Bear ${sc.bearish}%</strong></div>
              </div>
              <div class="f-step-pts">${fmtNum((jc.patterns?.vote || 0) * 0.15, 3)}</div>
            </div>
          </div>
        </div>

        <!-- MODEL 3: SUPPORT & RESISTANCE STRENGTH -->
        <div class="formula-card">
          <div class="formula-card-hdr">
            <div>
              <span class="formula-badge">Model 3 · Key Price Floors &amp; Ceilings</span>
              <h3>Support (S1–S3) &amp; Resistance (R1–R3) Strength (0 to 100)</h3>
            </div>
            <div class="formula-live-pill">
              S1: <strong>${r.s1 ? `$${fmtNum(r.s1.price)} (${fmtNum(r.s1.strength, 0)}/100)` : "—"}</strong> ·
              R1: <strong>${r.r1 ? `$${fmtNum(r.r1.price)} (${fmtNum(r.r1.strength, 0)}/100)` : "—"}</strong>
            </div>
          </div>

          <p class="formula-plain">
            Measures how reliable a support floor or resistance ceiling is by scoring 5 factors out of 100 points:
          </p>

          <div class="formula-steps">
            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">1. Historical Bounce Count (35 pts max)</div>
                <div class="f-step-rule"><code>35 × (1 − e^(−Weighted Touches ÷ 3))</code> — More historical reversals at this price zone increase reliability.</div>
              </div>
              <div class="f-step-pts">35%</div>
            </div>
            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">2. Volume-at-Price Concentration (30 pts max)</div>
                <div class="f-step-rule">Share of 252-trading-day (1-year) volume traded within <code>±0.6 × ATR</code> of this price level compared to the highest-volume Point of Control (POC).</div>
              </div>
              <div class="f-step-pts">30%</div>
            </div>
            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">3. Recency of Last Test (20 pts max)</div>
                <div class="f-step-rule"><code>20 × 0.5^(Days Since Last Touch ÷ 120)</code> — Exponential half-life decay (120 days) so recent pivots carry higher weight.</div>
              </div>
              <div class="f-step-pts">20%</div>
            </div>
            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">4. Daily + Weekly Alignment &amp; Round Numbers (15 pts max)</div>
                <div class="f-step-rule"><code>+10 pts</code> if both Daily and Weekly swing highs/lows align; <code>+5 pts</code> at major psychological round prices ($100, $200, $500).</div>
              </div>
              <div class="f-step-pts">15%</div>
            </div>
          </div>
        </div>

        <!-- MODEL 4: STANDARD INDICATORS & NETWORK METRICS -->
        <div class="formula-card">
          <div class="formula-card-hdr">
            <div>
              <span class="formula-badge">Model 4 · Core Indicators &amp; Supply-Chain Metrics</span>
              <h3>Standard Quantitative Indicators</h3>
            </div>
          </div>

          <div class="formula-steps">
            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">Wilder's RSI-14 (14-Day Relative Strength Index)</div>
                <div class="f-step-rule"><code>RSI = 100 − [ 100 ÷ (1 + Avg 14d Up Move ÷ Avg 14d Down Move) ]</code></div>
                <div class="f-step-calc">Below 30 = Oversold · Above 70 = Overbought · Live for ${esc(r.symbol)}: <strong>${fmtNum(r.rsi14, 1)}</strong></div>
              </div>
              <div class="f-step-pts">${fmtNum(r.rsi14, 1)}</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">Wilder's ATR-14 (Average Daily Volatility Range)</div>
                <div class="f-step-rule"><code>True Range = max(High − Low, |High − Prev Close|, |Low − Prev Close|)</code> averaged over 14 days</div>
                <div class="f-step-calc">Shows how many % the stock typically moves in a single day · Live for ${esc(r.symbol)}: <strong>${bd.atr_pct ?? "—"}%</strong></div>
              </div>
              <div class="f-step-pts">${bd.atr_pct ?? "—"}%</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">Institutional Up/Down Volume Ratio (20-Day Accumulation vs Distribution)</div>
                <div class="f-step-rule"><code>Up/Down Ratio = (Total Volume on Green Days) ÷ (Total Volume on Red Days)</code> over the last 20 trading days</div>
                <div class="f-step-calc">Above 1.20 = Institutional Accumulation · Below 0.80 = Distribution · Live for ${esc(r.symbol)}: <strong>${fmtNum(r.updown_vol_20d, 2)}</strong></div>
              </div>
              <div class="f-step-pts">${fmtNum(r.updown_vol_20d, 2)}</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">Supply-Chain 60-Day Return Correlation (r) &amp; Sensitivity Beta (β)</div>
                <div class="f-step-rule"><code>Correlation r = Cov(Stock A, Stock B) ÷ (σ_A × σ_B)</code> from -1.00 to +1.00 · <code>Beta β = Cov(B, A) ÷ Var(A)</code></div>
                <div class="f-step-calc">Shows how closely a supplier or customer moves with the hub stock day-to-day over the past 60 trading days.</div>
              </div>
              <div class="f-step-pts">60d Window</div>
            </div>
          </div>
        </div>

        <!-- MODEL 5: INSTITUTIONAL RISK & TAIL-RISK METRICS -->
        <div class="formula-card">
          <div class="formula-card-hdr">
            <div>
              <span class="formula-badge">Model 5 · Institutional Risk &amp; Tail-Risk Suite</span>
              <h3>Garman-Klass Vol, CAPM Beta/Alpha, Sharpe, Sortino &amp; 95% CVaR</h3>
            </div>
            ${rRisk?.sharpe_1y != null ? `
            <div class="formula-live-pill">
              Sharpe: <strong>${fmtNum(rRisk.sharpe_1y, 2)}</strong> ·
              Sortino: <strong>${fmtNum(rRisk.sortino_1y, 2)}</strong> ·
              Beta: <strong>${fmtNum(rRisk.capm_beta_60d, 2)}x</strong>
            </div>` : ""}
          </div>

          <div class="formula-steps">
            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">1. Garman-Klass (1980) Range-Based Realized Volatility (20d &amp; 60d)</div>
                <div class="f-step-rule"><code>σ_GK = √(252 × Mean[ 0.5·ln(H/L)² − (2·ln(2) − 1)·ln(C/O)² ])</code> — 7.4x more statistically efficient than close-to-close volatility.</div>
                ${rRisk?.realized_vol_20d_pct != null ? `<div class="f-step-calc">Live for ${esc(r.symbol)}: <strong>20d: ${fmtNum(rRisk.realized_vol_20d_pct, 1)}%</strong> · <strong>60d: ${fmtNum(rRisk.realized_vol_60d_pct, 1)}%</strong></div>` : ""}
              </div>
              <div class="f-step-pts">${rRisk?.realized_vol_20d_pct != null ? `${fmtNum(rRisk.realized_vol_20d_pct, 1)}%` : "252d Ann."}</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">2. CAPM Market Beta (β) &amp; Annualized Jensen's Alpha (α) vs SPY</div>
                <div class="f-step-rule"><code>β = Cov(R_i, R_m) ÷ Var(R_m)</code> · <code>α = 252 × [ (R̄_i − R_f) − β × (R̄_m − R_f) ]</code> using simple daily returns (R_f = 4.2% T-Bill).</div>
                ${rRisk?.capm_beta_60d != null ? `<div class="f-step-calc">Live for ${esc(r.symbol)}: <strong>60d β = ${fmtNum(rRisk.capm_beta_60d, 2)}x</strong> (1Y β = ${fmtNum(rRisk.capm_beta_252d, 2)}x) · <strong>60d α = ${fmtPct(rRisk.jensen_alpha_60d_pct, 1)}</strong></div>` : ""}
              </div>
              <div class="f-step-pts">${rRisk?.capm_beta_60d != null ? `${fmtNum(rRisk.capm_beta_60d, 2)}x` : "OLS CAPM"}</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">3. Sharpe Ratio (1994) &amp; Sortino Ratio (Sortino &amp; van der Meer 1991)</div>
                <div class="f-step-rule"><code>Sharpe = (Mean Excess ÷ σ_total) × √252</code> · <code>Sortino = (Mean Excess ÷ √[ (1/N) × Σ min(0, R_t − R_f)² ]) × √252</code></div>
                ${rRisk?.sharpe_1y != null ? `<div class="f-step-calc">Live for ${esc(r.symbol)}: <strong>1Y Sharpe = ${fmtNum(rRisk.sharpe_1y, 2)}</strong> · <strong>1Y Sortino = ${fmtNum(rRisk.sortino_1y, 2)}</strong></div>` : ""}
              </div>
              <div class="f-step-pts">${rRisk?.sharpe_1y != null ? `${fmtNum(rRisk.sharpe_1y, 2)} / ${fmtNum(rRisk.sortino_1y, 2)}` : "1Y Risk-Adj"}</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">4. Maximum Drawdown (1Y) &amp; 95% Expected Shortfall (1D CVaR)</div>
                <div class="f-step-rule"><code>MDD = min(P_t ÷ max_{s≤t} P_s − 1)</code> · <code>CVaR_95% = Mean[ R_t | R_t ≤ Quantile_0.05(R) ]</code> (Basel III / CFA tail-loss standard).</div>
                ${rRisk?.max_drawdown_1y_pct != null ? `<div class="f-step-calc">Live for ${esc(r.symbol)}: <strong>1Y Max DD = ${fmtNum(rRisk.max_drawdown_1y_pct, 1)}%</strong> · <strong>1D 95% CVaR = ${fmtNum(rRisk.cvar_95_1d_pct, 2)}%</strong></div>` : ""}
              </div>
              <div class="f-step-pts">${rRisk?.cvar_95_1d_pct != null ? `${fmtNum(rRisk.cvar_95_1d_pct, 2)}%` : "95% Tail"}</div>
            </div>
          </div>
        </div>

        <!-- MODEL 6: WALL STREET CONSENSUS & INSTITUTIONAL FIRM ACTIONS -->
        <div class="formula-card">
          <div class="formula-card-hdr">
            <div>
              <span class="formula-badge">Model 6 · Sell-Side Consensus &amp; Institutional Research</span>
              <h3>Wall Street Consensus, Price Targets &amp; Recent Institutional Firm Actions</h3>
            </div>
            ${rImpPct != null ? `
            <div class="formula-live-pill">
              ${rTMean > 0 ? `Avg Target: <strong>$${fmtNum(rTMean, 2)}</strong> · ` : ""}
              Implied: <strong class="${clsPct(rImpPct)}">${fmtPct(rImpPct, 1)}</strong>${rNAn > 0 ? ` · ${rNAn} Analysts` : ""}
            </div>` : ""}
          </div>

          <p class="formula-plain">
            Aggregates institutional sell-side analyst estimates from the <strong>LSEG / Refinitiv I/B/E/S</strong> consensus database and filters individual firm rating actions strictly to recognized global investment banks and major institutional research desks.
          </p>

          <div class="formula-summary-eq">
            <span>Implied Upside %</span> = <span>(Avg 12M Target − Live Price) ÷ Live Price × 100</span>
          </div>

          <div class="formula-steps">
            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">1. Sell-Side Consensus Rating (1.0 – 5.0 Scale) &amp; Price Target Corridor</div>
                <div class="f-step-rule">Standard Wall Street scale across all covering analysts: <code>1.0 = Strong Buy · 2.0 = Buy · 3.0 = Hold · 4.0 = Underperform · 5.0 = Sell</code>. Corridor plots <code>Low</code>, <code>Avg Target</code>, and <code>High</code> 12-month targets normalized from <code>min(Low, Price) × 0.96</code> to <code>max(High, Price) × 1.04</code>.</div>
                ${rTMean > 0 ? `<div class="f-step-calc">Live for ${esc(r.symbol)}: <strong>Low $${fmtNum(rAn.target_low, 0)} · Avg $${fmtNum(rTMean, 2)} · High $${fmtNum(rAn.target_high, 0)}</strong> (${rNAn || "—"} covering analysts)</div>` : ""}
              </div>
              <div class="f-step-pts">LSEG I/B/E/S</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">2. Live Implied Upside / Downside Recalculation</div>
                <div class="f-step-rule"><code>Implied % = (Avg Target − Live Price) ÷ Live Price × 100</code> — recalculated automatically on every live quote tick (every 5 seconds in-app &amp; 5-minute live-wire pulse) so both the headline % and corridor dot always reflect current market price.</div>
                ${rImpPct != null ? `<div class="f-step-calc">Live for ${esc(r.symbol)}: <strong class="${clsPct(rImpPct)}">${fmtPct(rImpPct, 1)}</strong> vs current price <strong>$${fmtNum(r.close, 2)}</strong></div>` : ""}
              </div>
              <div class="f-step-pts">${rImpPct != null ? fmtPct(rImpPct, 1) : "Real-Time"}</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">3. Recent Institutional Firm Actions (Tier-1 Bank &amp; Desk Filter)</div>
                <div class="f-step-rule">Small/obscure boutiques are excluded. Only formal rating actions (Upgrade, Downgrade, Initiated, Maintained) from recognized global banks &amp; institutional desks are shown: <strong>JP Morgan, Goldman Sachs, Morgan Stanley, Bank of America (BofA), Citigroup, UBS, Barclays, Wells Fargo, Deutsche Bank, HSBC, BNP Paribas / Exane, Societe Generale, RBC Capital, BMO Capital, Scotiabank, Nomura, Mizuho, Macquarie, Jefferies, Evercore ISI, Bernstein, TD Cowen, Stifel, Raymond James, Piper Sandler, Oppenheimer, Truist, Baird, Guggenheim, Wolfe Research, KeyBanc, Wedbush, Cantor Fitzgerald, Lazard, Rothschild, Morningstar, S&amp;P Global, Moody's &amp; Fitch</strong>.</div>
              </div>
              <div class="f-step-pts">Tier-1 Only</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">4. Quarterly Earnings Surprise &amp; Direct SEC Filing Matching</div>
                <div class="f-step-rule"><code>EPS Surprise % = (Reported EPS − Consensus Est) ÷ |Consensus Est| × 100</code>. Each reported quarter is automatically matched by filing date to its official <strong>SEC 10-Q / 10-K / 20-F / 40-F</strong> or <strong>Item 2.02 8-K</strong> release on <code>sec.gov</code>.</div>
              </div>
              <div class="f-step-pts">SEC EDGAR</div>
            </div>
          </div>
        </div>

        <!-- MODEL 7: VERIFIED DATA SOURCES & LIVE UPDATE CADENCE -->
        <div class="formula-card">
          <div class="formula-card-hdr">
            <div>
              <span class="formula-badge">Data Transparency · Sources &amp; Refresh Cadence</span>
              <h3>Verified Data Sources Across the Platform</h3>
            </div>
            <div class="formula-live-pill">100% Official &amp; Institutional Feeds</div>
          </div>

          <p class="formula-plain">
            Every quote, filing, regulatory notice, and quantitative metric in Equity Intelligence is sourced from verifiable market and government feeds:
          </p>

          <div class="formula-steps">
            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">Live Equities, Sector ETFs, Benchmarks &amp; Macro (SPY, QQQ, VIX, US 10Y, Gold/Silver/Copper)</div>
                <div class="f-step-rule">Real-time exchange quote stream covering Regular, Pre-Market, and After-Hours sessions. Drives live price pills, Day's/52W ranges, P/E adjustment, Target Implied %, and real-time price alerts.</div>
              </div>
              <div class="f-step-pts">5s / 5m Live</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">SEC EDGAR Filings, Form 4 Insiders &amp; 13D/13G Institutional Whales</div>
                <div class="f-step-rule">Direct official feeds from <strong>U.S. SEC EDGAR</strong> (<code>sec.gov</code>): 10-Q/10-K financial statements, Item 2.02 Earnings 8-K, Form 4 officer/director transactions, and Schedule 13D/13G (&gt;5% ownership) filings.</div>
              </div>
              <div class="f-step-pts">5m Live-Wire</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">Official Legal &amp; Regulatory Authorities + Macro Policy</div>
                <div class="f-step-rule">Direct government &amp; central-bank feeds: <strong>Federal Reserve (FOMC)</strong>, <strong>US Treasury / FRED</strong>, <strong>White House / Federal Register</strong>, <strong>DOJ, FTC, FDA, Commerce/BIS, Treasury/OFAC, FERC, NRC, NHTSA, CFTC, EU Commission &amp; UK CMA</strong>.</div>
              </div>
              <div class="f-step-pts">5m Live-Wire</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">Audited Financials, Short Interest &amp; Sell-Side Consensus</div>
                <div class="f-step-rule"><strong>SEC XBRL</strong> financial statements (Revenue, Net Income, Free Cash Flow, Cash/Debt), exchange short interest (% float), and <strong>LSEG / Refinitiv I/B/E/S</strong> analyst consensus &amp; Tier-1 firm rating actions.</div>
              </div>
              <div class="f-step-pts">Daily + Live Adj.</div>
            </div>

            <div class="f-step">
              <div class="f-step-main">
                <div class="f-step-title">Market News Wire &amp; Supply-Chain Value Network</div>
                <div class="f-step-rule">Multi-wire institutional &amp; regulatory news scored for ticker relevance and catalyst severity (<code>Critical</code> vs <code>Latest</code>) every 5 minutes; curated supplier/customer/competitor graph paired with 60-day rolling return correlation (r) and sensitivity beta (β).</div>
              </div>
              <div class="f-step-pts">5m / Daily</div>
            </div>
          </div>
        </div>
      </div>
    `;

    const sel = box.querySelector("#formulaTickerSelect");
    if (sel) sel.onchange = () => renderFormulasView(sel.value);
    box.querySelectorAll("[data-open-stock]").forEach((el) => {
      el.onclick = () => openStock(el.dataset.openStock);
    });
  }

  function fmtSignedDelta(v) {
    if (v == null || !Number.isFinite(Number(v))) return "";
    const n = Number(v);
    return `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(2)}`;
  }

  function renderDualStockQuoteHtml(facts) {
    const regClose = Number(facts?.last_close || 0);
    const regPct = facts?.change_1d_pct;
    let regUsd = facts?.change_1d_usd;
    if ((regUsd == null || !Number.isFinite(Number(regUsd))) && regClose > 0 && regPct != null && Number.isFinite(Number(regPct))) {
      const p = Number(regPct);
      const prev = Math.abs(100 + p) > 1e-6 ? regClose / (1 + p / 100) : regClose;
      regUsd = regClose - prev;
    }
    const hasExt = facts?.ext_price != null && Number(facts.ext_price) > 0 && facts?.ext_label;
    const sessNow = usMarketSessionLabel();
    const isRegOpen = sessNow === "MARKET OPEN";
    const regSessTag = isRegOpen
      ? `<span class="quote-sess-tag live"><span class="sess-dot"></span>Market Open</span>`
      : hasExt
        ? `<span class="quote-sess-tag">At Close</span>`
        : sessNow === "PRE-MARKET"
          ? `<span class="quote-sess-tag pm"><span class="sess-dot"></span>Pre-Market</span>`
          : sessNow === "AFTER-HOURS"
            ? `<span class="quote-sess-tag ah"><span class="sess-dot"></span>After-Hours</span>`
            : `<span class="quote-sess-tag">Market Closed</span>`;
    const regUsdHtml = regUsd != null ? `${fmtSignedDelta(regUsd)} ` : "";

    let extBlockHtml = "";
    if (hasExt) {
      const extP = Number(facts.ext_price);
      const extPct = facts.ext_change_pct;
      const extUsd = facts.ext_change_usd != null && Number.isFinite(Number(facts.ext_change_usd))
        ? Number(facts.ext_change_usd)
        : (regClose > 0 ? extP - regClose : null);
      const isPm = String(facts.ext_label).includes("Pre");
      const extUsdHtml = extUsd != null ? `${fmtSignedDelta(extUsd)} ` : "";
      extBlockHtml = `
        <div class="quote-col ext-col">
          <div class="quote-price-row">
            <span class="stock-price ext-price">$${fmtNum(extP)}</span>
            <span class="quote-ccy">USD</span>
          </div>
          <div class="quote-sub-row">
            <span class="quote-delta ${clsPct(extPct)}">${extUsdHtml}${fmtPct(extPct)}</span>
            <span class="quote-sess-tag ${isPm ? "pm" : "ah"}"><span class="sess-dot"></span>${esc(facts.ext_label)}</span>
          </div>
        </div>
      `;
    }

    return `
      <div class="stock-price-dual ${hasExt ? "has-ext" : ""}">
        <div class="quote-col reg-col">
          <div class="quote-price-row">
            <span class="stock-price">$${fmtNum(regClose)}</span>
            <span class="quote-ccy">USD</span>
          </div>
          <div class="quote-sub-row">
            <span class="quote-delta ${clsPct(regPct)}">${regUsdHtml}${fmtPct(regPct)}</span>
            ${regSessTag}
          </div>
        </div>
        ${extBlockHtml}
      </div>
    `;
  }

  function syncTickerBundleWithLiveRow(t) {
    if (!t || !state.summary) return t;
    const liveRow = (state.summary.tickers || []).find((x) => x.symbol === t.symbol);
    if (!liveRow || liveRow.close == null) return t;
    const liveClose = Number(liveRow.close);
    const liveChg = liveRow.change_1d_pct != null ? Number(liveRow.change_1d_pct) : null;
    if (!Number.isFinite(liveClose) || liveClose <= 0) return t;

    const tech = (t.technical ||= {});
    const facts = (tech.facts ||= {});
    facts.last_close = liveClose;
    if (liveRow.change_1d_usd != null && Number.isFinite(Number(liveRow.change_1d_usd))) {
      facts.change_1d_usd = Number(liveRow.change_1d_usd);
    }
    if (liveChg != null && Number.isFinite(liveChg)) {
      facts.change_1d_pct = liveChg;
    }
    facts.ext_price = liveRow.ext_price ?? null;
    facts.ext_change_usd = liveRow.ext_change_usd ?? null;
    facts.ext_change_pct = liveRow.ext_change_pct ?? null;
    facts.ext_label = liveRow.ext_label ?? null;
    facts.is_reg_open = Boolean(liveRow.is_reg_open);
    if (liveRow.last_bar) {
      facts.last_bar = liveRow.last_bar;
    }
    if (liveRow.volume) {
      facts.last_volume = liveRow.volume;
    }
    const comp = (tech.computed ||= {});
    const ind = (comp.indicators ||= {});
    if (liveRow.vol_ratio_20d != null) {
      ind.vol_ratio_vs_20d = liveRow.vol_ratio_20d;
    }
    const val = t.fundamentals?.valuation;
    if (val && liveClose > 0) {
      if (!val._baseClose) {
        val._baseClose = Number(val._origClose || liveRow._baseClose || liveClose);
        val._baseTrailingPe = val.trailing_pe ?? null;
        val._baseForwardPe = val.forward_pe ?? null;
      }
      if (val._baseClose > 0) {
        const ratio = liveClose / val._baseClose;
        if (val._baseTrailingPe != null) val.trailing_pe = Number((val._baseTrailingPe * ratio).toFixed(2));
        if (val._baseForwardPe != null) val.forward_pe = Number((val._baseForwardPe * ratio).toFixed(2));
      }
    }
    if (t.notable && liveRow.notable_score != null) {
      t.notable.score = Math.min(100, Math.max(0, Number(liveRow.notable_score)));
    }

    // Keep interactive chart's latest daily candle synchronized with the Regular Hero price (never overnight wicks)
    if (Array.isArray(tech.series) && tech.series.length > 0) {
      const lastBar = tech.series[tech.series.length - 1];
      if (liveRow.last_bar && liveRow.last_bar > String(lastBar.t || "")) {
        tech.series.push({
          t: liveRow.last_bar,
          o: liveRow.open || liveClose,
          h: Math.max(liveRow.high || liveClose, liveClose),
          l: Math.min(liveRow.low || liveClose, liveClose),
          c: liveClose,
          v: liveRow.volume || lastBar.v || 0,
          s20: null,
          s50: null,
          s200: null,
        });
      } else {
        lastBar.c = liveClose;
        if (liveRow.high && liveRow.high > (lastBar.h || 0)) lastBar.h = liveRow.high;
        if (liveRow.low && (lastBar.l == null || liveRow.low < lastBar.l)) lastBar.l = liveRow.low;
        if (lastBar.h == null || liveClose > lastBar.h) lastBar.h = liveClose;
        if (lastBar.l == null || liveClose < lastBar.l) lastBar.l = liveClose;
      }
      const nSer = tech.series.length;
      const tailAvg = (win) => {
        if (nSer < Math.min(win, 10)) return null;
        const sl = tech.series.slice(-win);
        return Number((sl.reduce((acc, b) => acc + Number(b.c || 0), 0) / sl.length).toFixed(2));
      };
      const curLast = tech.series[nSer - 1];
      curLast.s20 = tailAvg(20) ?? curLast.s20;
      curLast.s50 = nSer >= 50 ? tailAvg(50) : curLast.s50;
      curLast.s200 = nSer >= 200 ? tailAvg(200) : curLast.s200;
    }
    if (Array.isArray(tech.series_all) && tech.series_all.length > 0) {
      const lastAll = tech.series_all[tech.series_all.length - 1];
      lastAll.c = liveClose;
      if (lastAll.h == null || liveClose > lastAll.h) lastAll.h = liveClose;
      if (lastAll.l == null || liveClose < lastAll.l) lastAll.l = liveClose;
    }
    // For 1D intraday series (which includes Pre-Market & After-Hours), tick with active extended price when off-hours!
    const activeTick = (liveRow.ext_price != null && liveRow.ext_price > 0) ? Number(liveRow.ext_price) : liveClose;
    if (Array.isArray(tech.series_1d) && tech.series_1d.length > 0) {
      const last1d = tech.series_1d[tech.series_1d.length - 1];
      last1d.c = activeTick;
      if (last1d.h == null || activeTick > last1d.h) last1d.h = activeTick;
      if (last1d.l == null || activeTick < last1d.l) last1d.l = activeTick;
    }

    // Recompute Support & Resistance % distance from the synchronized live price
    const lv = tech.computed?.levels;
    if (lv) {
      for (const side of [lv.support || [], lv.resistance || []]) {
        for (const item of side) {
          if (item && item.price > 0) {
            item.distance_pct = Number((((item.price - liveClose) / liveClose) * 100).toFixed(2));
          }
        }
      }
    }
    return t;
  }

  // ---- STOCK DEEP DIVE ----
  function recordRecentTicker(sym) {
    const clean = String(sym || "").trim().toUpperCase();
    if (!clean) return;
    state.recentTickers = [clean, ...state.recentTickers.filter((x) => x !== clean)].slice(0, 6);
    try {
      localStorage.setItem("eq_recent_tickers_v1", JSON.stringify(state.recentTickers));
    } catch {}
  }

  function computeStockHorizonReturns(t) {
    const tech = t?.technical || {};
    const facts = tech.facts || {};
    const ind = tech.computed?.indicators || {};
    const series = Array.isArray(tech.series) ? tech.series : [];
    const curClose = Number(facts.last_close || series[series.length - 1]?.c || 0);
    if (!(curClose > 0)) return [];

    const pctFromBarsAgo = (barsBack, fallbackVal = null) => {
      if (series.length > barsBack) {
        const refC = Number(series[series.length - 1 - barsBack]?.c);
        if (refC > 0) return ((curClose - refC) / refC) * 100;
      }
      return fallbackVal != null && Number.isFinite(Number(fallbackVal)) ? Number(fallbackVal) : null;
    };

    // YTD return from last bar of previous calendar year (or first bar of current calendar year)
    let ytdPct = null;
    if (series.length >= 2) {
      const lastDateStr = String(series[series.length - 1]?.t || "");
      const curYear = lastDateStr.slice(0, 4);
      if (curYear.length === 4) {
        let refBar = null;
        for (let i = series.length - 1; i >= 0; i--) {
          if (String(series[i]?.t || "").slice(0, 4) < curYear) {
            refBar = series[i];
            break;
          }
        }
        if (!refBar) {
          refBar = series.find((b) => String(b?.t || "").slice(0, 4) === curYear);
        }
        if (refBar && Number(refBar.c) > 0) {
          ytdPct = ((curClose - Number(refBar.c)) / Number(refBar.c)) * 100;
        }
      }
    }

    const r1d = facts.change_1d_pct != null ? Number(facts.change_1d_pct) : pctFromBarsAgo(1, ind.return_1d_pct);
    const r5d = pctFromBarsAgo(5, ind.return_5d_pct);
    const r1m = pctFromBarsAgo(21, ind.return_21d_pct);
    const r3m = pctFromBarsAgo(63, ind.return_63d_pct);
    const r6m = pctFromBarsAgo(126, null);
    const r1y = pctFromBarsAgo(Math.min(252, Math.max(1, series.length - 1)), null);

    return [
      { key: "1D", label: "1D", pct: r1d, range: "1D" },
      { key: "5D", label: "5D", pct: r5d, range: "5D" },
      { key: "1M", label: "1M", pct: r1m, range: "1M" },
      { key: "3M", label: "3M", pct: r3m, range: "3M" },
      { key: "6M", label: "6M", pct: r6m, range: "6M" },
      { key: "YTD", label: "YTD", pct: ytdPct, range: "1Y" },
      { key: "1Y", label: "1Y", pct: r1y, range: "1Y" },
    ];
  }

  function renderCompanyProfileHtml(t) {
    const prof = t?.fundamentals?.profile || {};
    const summary = String(prof.summary || "").trim();
    const industry = String(prof.industry || "").trim();
    const emp = Number(prof.employees || 0);
    const rawSite = String(prof.website || "").trim();
    if (!summary && !industry) return "";

    const cleanHost = rawSite.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/.*$/, "");
    const empTxt = emp >= 1000 ? `${(emp / 1000).toFixed(emp >= 10000 ? 0 : 1)}K employees` : (emp > 0 ? `${emp.toLocaleString()} employees` : "");
    return `
      <div class="pro-about-box" id="stkAboutBox" data-expanded="false">
        <div class="pro-about-top">
          <div class="pro-about-chips">
            <span class="pro-about-kicker">About ${esc(t.symbol)}</span>
            ${industry ? `<span class="pro-about-meta">${esc(industry)}</span>` : ""}
            ${empTxt ? `<span class="pro-about-meta">· ${esc(empTxt)}</span>` : ""}
            ${rawSite && cleanHost ? `<a class="pro-about-site" href="${esc(rawSite)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">${esc(cleanHost)} ↗</a>` : ""}
          </div>
          ${summary.length > 140 ? `<button type="button" class="pro-about-toggle" id="stkAboutToggleBtn">More ▾</button>` : ""}
        </div>
        ${summary ? `<p class="pro-about-text" id="stkAboutText">${esc(summary)}</p>` : ""}
      </div>
    `;
  }

  function matchQuarterSecFiling(qDate, filingsArr, secBrowseUrl) {
    const fallback = { url: secBrowseUrl, label: "SEC" };
    if (!qDate || !Array.isArray(filingsArr) || !filingsArr.length) return fallback;
    const qMs = Date.parse(String(qDate).slice(0, 10));
    if (!Number.isFinite(qMs)) return fallback;
    const DAY = 86400000;
    let bestPeriodic = null;
    let bestPeriodicDiff = Infinity;
    let best8k = null;
    let best8kDiff = Infinity;
    for (const f of filingsArr) {
      if (!f?.url || !f?.published) continue;
      const fMs = Date.parse(String(f.published).slice(0, 10));
      if (!Number.isFinite(fMs)) continue;
      const diffDays = (fMs - qMs) / DAY;
      const formRaw = String(f.extra?.form || f.form || "").toUpperCase();
      if (/^(10-Q|10-K|20-F|40-F)\b/.test(formRaw) && diffDays >= -5 && diffDays <= 50) {
        const absD = Math.abs(diffDays);
        if (absD < bestPeriodicDiff) {
          bestPeriodicDiff = absD;
          bestPeriodic = { url: secHtmlUrl(f.url), label: `SEC ${formRaw.split(/\s+/)[0]}` };
        }
      } else if (formRaw === "8-K" && diffDays >= -5 && diffDays <= 14) {
        const items = String(f.extra?.items || "").split(",").map((s) => s.trim());
        if (items.includes("2.02")) {
          const absD = Math.abs(diffDays);
          if (absD < best8kDiff) {
            best8kDiff = absD;
            best8k = { url: secFilingIndexUrl(f.url), label: "SEC 8-K" };
          }
        }
      }
    }
    return bestPeriodic || best8k || fallback;
  }

  const MAJOR_WS_FIRM_RE = /\b(jp\s*morgan|jpmorgan|goldman\s*sachs|morgan\s*stanley|bank\s*of\s*america|b\s*of\s*a|bofa|citigroup|citi\b|ubs\b|barclays|wells\s*fargo|deutsche\s*bank|hsbc|bnp\s*paribas|exane|societe\s*generale|jefferies|rbc\s*capital|evercore|bernstein|td\s*cowen|cowen|bmo\s*capital|scotiabank|nomura|mizuho|macquarie|stifel|raymond\s*james|piper\s*sandler|oppenheimer|truist|baird|guggenheim|wolfe\s*research|keybanc|wedbush|cantor\s*fitzgerald|lazard|rothschild|morningstar|s&p\s*global|moody'?s|fitch)\b/i;

  function renderWallStreetAndEarningsHtml(t, resolvedNextEarn, formalLinks = {}) {
    const an = t?.fundamentals?.analyst || {};
    const allRatings = Array.isArray(t?.fundamentals?.rating_changes) ? t.fundamentals.rating_changes : [];
    const ratings = allRatings.filter((rc) => rc?.firm && MAJOR_WS_FIRM_RE.test(String(rc.firm)));
    const eh = Array.isArray(t?.fundamentals?.earnings_history) ? t.fundamentals.earnings_history : [];
    const cal = t?.fundamentals?.calendar || {};
    const der = t?.fundamentals?.derived || {};
    const curPrice = Number(t?.technical?.facts?.last_close || an.current_price || 0);
    const filingsArr = Array.isArray(t?.filings) ? t.filings : [];
    const symEnc = encodeURIComponent(t?.symbol || "");
    const secBrowseUrl = formalLinks.secBrowseUrl || `https://www.sec.gov/edgar/search/#/q=${symEnc}`;
    const balanceUrl = formalLinks.balanceUrl || secBrowseUrl;

    // 1. Wall Street Consensus & Price Target Corridor
    const tLow = Number(an.target_low || 0);
    const tMean = Number(an.target_mean || 0);
    const tHigh = Number(an.target_high || 0);
    const nAnalysts = Number(an.n_analysts || 0);
    const recKey = String(an.recommendation_key || "").toLowerCase();
    const recMean = an.recommendation_mean != null ? Number(an.recommendation_mean) : null;

    const recMap = {
      strong_buy: { label: "Strong Buy", cls: "bull" },
      buy: { label: "Buy", cls: "bull" },
      outperform: { label: "Outperform", cls: "bull" },
      hold: { label: "Hold", cls: "amber" },
      neutral: { label: "Neutral", cls: "amber" },
      underperform: { label: "Underperform", cls: "bear" },
      sell: { label: "Sell", cls: "bear" },
      strong_sell: { label: "Strong Sell", cls: "bear" },
    };
    const recInfo = recMap[recKey] || (recMean != null
      ? (recMean <= 1.8 ? { label: "Strong Buy", cls: "bull" } : recMean <= 2.5 ? { label: "Buy", cls: "bull" } : recMean <= 3.4 ? { label: "Hold", cls: "amber" } : { label: "Underperform", cls: "bear" })
      : { label: "Consensus", cls: "" });

    const impliedPct = (tMean > 0 && curPrice > 0)
      ? (((tMean - curPrice) / curPrice) * 100)
      : (der.target_mean_vs_price_pct != null ? Number(der.target_mean_vs_price_pct) : null);

    let targetGaugeHtml = `<div class="muted">Wall Street price target breakdown unavailable for this instrument.</div>`;
    if (tMean > 0 && tHigh >= tLow && tLow > 0) {
      const minBound = Math.min(tLow, curPrice > 0 ? curPrice : tLow) * 0.96;
      const maxBound = Math.max(tHigh, curPrice > 0 ? curPrice : tHigh) * 1.04;
      const span = Math.max(1e-6, maxBound - minBound);
      const curPos = curPrice > 0 ? Math.max(2, Math.min(98, ((curPrice - minBound) / span) * 100)) : 50;
      const meanPos = Math.max(2, Math.min(98, ((tMean - minBound) / span) * 100));
      const lowPos = Math.max(0, Math.min(96, ((tLow - minBound) / span) * 100));
      const highPos = Math.max(4, Math.min(100, ((tHigh - minBound) / span) * 100));

      targetGaugeHtml = `
        <div class="ws-consensus-top">
          <div class="ws-rating-block">
            <span class="tag ${recInfo.cls} ws-rec-pill">${esc(recInfo.label)}</span>
            ${nAnalysts > 0 ? `<span class="ws-analyst-cnt">${nAnalysts} Analysts</span>` : ""}
            ${recMean != null ? `<span class="muted ws-score-lbl">· ${fmtNum(recMean, 2)}/5</span>` : ""}
          </div>
          <div class="ws-target-headline">
            <span class="muted">Avg Target</span>
            <span class="ws-target-val-wrap">
              <strong>$${fmtNum(tMean, 2)}</strong>
              ${impliedPct != null ? `<span class="price-pill ${clsPct(impliedPct)}" id="stkWallStUpside" data-ws-mean="${tMean}" style="font-size:11.5px;padding:2px 7px">${fmtPct(impliedPct, 1)}</span>` : ""}
            </span>
          </div>
        </div>

        <div class="ws-corridor-box" id="stkWsCorridor" data-min="${minBound}" data-max="${maxBound}" data-mean="${tMean}">
          <div class="ws-corridor-labels">
            <span class="ws-cl-item"><span class="ws-cl-k">Low</span> <strong>$${fmtNum(tLow, 0)}</strong></span>
            <span class="ws-cl-item ws-cl-mid"><span class="ws-cl-k">Current</span> <strong id="stkWsCurLbl">$${fmtNum(curPrice, 2)}</strong></span>
            <span class="ws-cl-item ws-cl-end"><span class="ws-cl-k">High</span> <strong>$${fmtNum(tHigh, 0)}</strong></span>
          </div>
          <div class="ws-corridor-track">
            <div class="ws-corridor-band" style="left:${lowPos.toFixed(1)}%;width:${Math.max(2, highPos - lowPos).toFixed(1)}%"></div>
            <div class="ws-marker-mean" style="left:${meanPos.toFixed(1)}%" title="Consensus Mean Target $${fmtNum(tMean, 2)}"></div>
            <div class="ws-marker-cur" id="stkWsCurDot" style="left:${curPos.toFixed(1)}%" title="Current Price $${fmtNum(curPrice, 2)}"></div>
          </div>
          <div class="ws-corridor-legend">
            <span><i class="ws-leg-dot cur"></i>Current</span>
            <span><i class="ws-leg-dot mean"></i>Avg Target ($${fmtNum(tMean, 0)})</span>
          </div>
        </div>
      `;
    }

    const recentCallsHtml = ratings.length
      ? `
        <div class="ws-calls-list">
          <div class="ws-sub-hdr">Recent Institutional Firm Actions</div>
          ${ratings.slice(0, 4).map((rc) => {
            const act = String(rc.action || "").toLowerCase();
            const actBadge = act === "up"
              ? `<span class="tag bull">Upgrade</span>`
              : act === "down"
                ? `<span class="tag bear">Downgrade</span>`
                : act === "init"
                  ? `<span class="tag amber">Initiated</span>`
                  : `<span class="tag">Maintained</span>`;
            const ratingFlow = rc.from && rc.from !== rc.to ? `${rc.from} → ${rc.to}` : (rc.to || "");
            return `
              <div class="ws-call-row">
                <div class="ws-call-l">
                  <strong class="ws-call-firm">${esc(rc.firm || "Institution")}</strong>
                  <span class="muted ws-call-date">${esc(rc.date || "")}</span>
                </div>
                <div class="ws-call-r">
                  ${ratingFlow ? `<span class="ws-call-grade">${esc(ratingFlow)}</span>` : ""}
                  ${actBadge}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      `
      : "";

    // 2. Quarterly Earnings Beat/Miss Track Record & Next Consensus
    const reportedQuarters = eh
      .filter((e) => e && e.eps_actual != null && Number.isFinite(Number(e.eps_actual)))
      .slice(0, 4);
    const upcomingQ = eh.find((e) => e && e.eps_actual == null && e.eps_estimate != null);
    const nextEpsEst = cal.eps_avg != null ? Number(cal.eps_avg) : (upcomingQ?.eps_estimate != null ? Number(upcomingQ.eps_estimate) : null);
    const nextRevEst = cal.revenue_avg != null ? Number(cal.revenue_avg) : null;

    const beatsCount = reportedQuarters.filter((q) => q.eps_estimate != null && Number(q.eps_actual) >= Number(q.eps_estimate)).length;

    const earnTrackHtml = (reportedQuarters.length || nextEpsEst != null)
      ? `
        <div class="earn-track-top">
          <div style="min-width:0">
            <span class="muted">Next Quarter Consensus</span>
            <div class="earn-next-line">
              <a class="ws-formal-inline" href="${esc(secBrowseUrl)}" target="_blank" rel="noopener"><strong>${esc(resolvedNextEarn || upcomingQ?.date || "Upcoming")}</strong></a>
              ${nextEpsEst != null ? `<span class="tag amber">Est EPS $${fmtNum(nextEpsEst, 2)}</span>` : ""}
              ${nextRevEst != null && nextRevEst > 0 ? `<span class="tag">Est Rev ${fmtCap(nextRevEst)}</span>` : ""}
            </div>
          </div>
          ${reportedQuarters.length ? `<span class="earn-beat-summary">${beatsCount}/${reportedQuarters.length} EPS Beats</span>` : ""}
        </div>

        ${reportedQuarters.length ? `
          <div class="earn-q-list">
            ${reportedQuarters.map((q) => {
              const act = Number(q.eps_actual);
              const est = q.eps_estimate != null ? Number(q.eps_estimate) : null;
              const surp = q.surprise_pct != null
                ? Number(q.surprise_pct)
                : (est != null && Math.abs(est) > 1e-6 ? (((act - est) / Math.abs(est)) * 100) : null);
              const isBeat = surp != null ? surp >= 0 : (est != null ? act >= est : true);
              const surpTxt = surp != null ? `${surp >= 0 ? "Beat" : "Miss"} ${fmtPct(surp, 1)}` : (isBeat ? "Beat" : "Miss");
              const filingLink = matchQuarterSecFiling(q.date, filingsArr, secBrowseUrl);
              return `
                <a class="earn-q-row" href="${esc(filingLink.url)}" target="_blank" rel="noopener">
                  <div class="earn-q-date">
                    <strong>${esc(q.date || "Quarter")}</strong>
                  </div>
                  <div class="earn-q-vals">
                    <span class="muted">Est ${est != null ? `$${fmtNum(est, 2)}` : "—"}</span>
                    <span>→</span>
                    <strong>Act $${fmtNum(act, 2)}</strong>
                  </div>
                  <div class="earn-q-badge">
                    <span class="tag ${isBeat ? "bull" : "bear"}">${esc(surpTxt)}</span>
                  </div>
                  <span class="earn-q-src">${esc(filingLink.label)} ↗</span>
                </a>
              `;
            }).join("")}
          </div>
        ` : `<div class="muted">Historical quarterly EPS comparison unavailable.</div>`}

        ${(der.free_cash_flow_q != null || der.free_cash_flow_ttm != null || cal.ex_dividend) ? `
          <div class="earn-fin-foot">
            ${der.free_cash_flow_q != null ? `<a class="ws-formal-link" href="${esc(balanceUrl)}" target="_blank" rel="noopener">Qtr FCF: <strong>${fmtCap(der.free_cash_flow_q)}</strong> ↗</a>` : ""}
            ${der.free_cash_flow_ttm != null ? `<a class="ws-formal-link" href="${esc(balanceUrl)}" target="_blank" rel="noopener">TTM FCF: <strong>${fmtCap(der.free_cash_flow_ttm)}</strong> ↗</a>` : ""}
            ${cal.ex_dividend ? `<a class="ws-formal-link" href="${esc(secBrowseUrl)}" target="_blank" rel="noopener">Ex-Div: <strong>${esc(cal.ex_dividend)}</strong> ↗</a>` : ""}
          </div>
        ` : ""}
      `
      : `<div class="muted">Quarterly earnings history unavailable for this benchmark.</div>`;

    return `
      <div class="two-col" id="stk-wallstreet" style="margin-top:14px">
        <div class="panel pro-panel ws-panel">
          <div class="ws-panel-hdr">
            <h3 ${tipAttr("ws_consensus")}>Wall Street Consensus &amp; Price Targets <span class="tip-badge">?</span></h3>
            <button type="button" class="ws-hdr-link ws-method-btn" data-open-formulas="${esc(t.symbol)}">Methodology →</button>
          </div>
          ${targetGaugeHtml}
          ${recentCallsHtml}
        </div>
        <div class="panel pro-panel ws-panel">
          <div class="ws-panel-hdr">
            <h3 ${tipAttr("earnings_track")}>Earnings Track Record &amp; Consensus <span class="tip-badge">?</span></h3>
            <a class="ws-hdr-link" href="${esc(secBrowseUrl)}" target="_blank" rel="noopener">SEC Filings ↗</a>
          </div>
          ${earnTrackHtml}
        </div>
      </div>
    `;
  }

  async function openStock(sym, opts = {}) {
    state.activeTicker = sym;
    recordRecentTicker(sym);
    setView("stock", opts);
    $("stockContent").innerHTML = `<div class="loading-box"><div class="spinner"></div><p>Loading ${esc(sym)}…</p></div>`;
    const cacheKey = `${state.date}:${sym}`;
    try {
      if (!state.tickerCache[cacheKey]) {
        state.tickerCache[cacheKey] = await fetchJson(`data/${state.date}/tickers/${sym}.json`);
      }
      syncTickerBundleWithLiveRow(state.tickerCache[cacheKey]);
      renderStock(state.tickerCache[cacheKey]);
      refreshSingleStockRealtime(sym);
    } catch (err) {
      $("stockContent").innerHTML = `<div class="error-box">Could not load ${esc(sym)}: ${esc(err.message)}</div>`;
    }
  }

  function renderStock(t) {
    const tech = t.technical || {};
    const facts = tech.facts || {};
    const comp = tech.computed || {};
    const ind = comp.indicators || {};
    const risk = comp.risk || {};
    const rs = comp.relative_strength || {};
    const lv = comp.levels || {};
    const patterns = comp.patterns || [];
    const judg = tech.judgment || {};
    const val = t.fundamentals?.valuation || {};
    const der = t.fundamentals?.derived || {};
    const cal = t.fundamentals?.calendar || {};
    const ins = t.insiders?.summary || {};
    const charts = t.charts || [];

    const hasSeries = Array.isArray(tech.series) && tech.series.length > 5;
    state.chartTab = "interactive";

    // Dual Day's Range & 52W Range Visual Bars (Apple Stocks / Yahoo Finance standard)
    const lastSerBar = Array.isArray(tech.series) && tech.series.length ? tech.series[tech.series.length - 1] : null;
    const liveRowForRange = (state.summary?.tickers || []).find((x) => x.symbol === t.symbol) || {};
    const dayLow = Number(liveRowForRange.low || lastSerBar?.l || 0);
    const dayHigh = Number(liveRowForRange.high || lastSerBar?.h || 0);
    const hasDayRange = dayLow > 0 && dayHigh > dayLow && facts.last_close != null;
    const has52wRange = val.fifty_two_week_low != null && val.fifty_two_week_high != null && facts.last_close != null && val.fifty_two_week_high > val.fifty_two_week_low;
    let rangeHtml = "";
    if (hasDayRange || has52wRange) {
      const dayPct = hasDayRange ? Math.max(0, Math.min(100, ((facts.last_close - dayLow) / (dayHigh - dayLow)) * 100)) : 0;
      const w52Pct = has52wRange ? Math.max(0, Math.min(100, ((facts.last_close - val.fifty_two_week_low) / (val.fifty_two_week_high - val.fifty_two_week_low)) * 100)) : 0;
      rangeHtml = `
        <div class="range-dual-grid ${hasDayRange && has52wRange ? "is-dual" : ""}">
          ${hasDayRange ? `
            <div class="range-box" id="stkDayRangeBox" data-low="${dayLow}" data-high="${dayHigh}">
              <div class="range-labels">
                <span>Day Low $${fmtNum(dayLow)}</span>
                <span id="stkDayRangePct">Day Range</span>
                <span>Day High $${fmtNum(dayHigh)}</span>
              </div>
              <div class="range-track"><div class="range-fill day-fill"></div><div class="range-dot" id="stkDayRangeDot" style="left:${dayPct}%"></div></div>
            </div>
          ` : ""}
          ${has52wRange ? `
            <div class="range-box" id="stkRangeBox" data-low="${val.fifty_two_week_low}" data-high="${val.fifty_two_week_high}">
              <div class="range-labels">
                <span>52W Low $${fmtNum(val.fifty_two_week_low)}</span>
                <span id="stkRangePct">${w52Pct.toFixed(0)}% of 52W</span>
                <span>52W High $${fmtNum(val.fifty_two_week_high)}</span>
              </div>
              <div class="range-track"><div class="range-fill"></div><div class="range-dot" id="stkRangeDot" style="left:${w52Pct}%"></div></div>
            </div>
          ` : ""}
        </div>
      `;
    }

    const scByName = Object.fromEntries((judg.scenarios || []).map((x) => [x.name, x.probability_pct || 0]));
    const resLevels = [...(lv.resistance || [])].reverse();
    const supLevels = lv.support || [];

    const renderLevelRow = (x) => `
      <div class="level-row" data-lv-price="${x.price}">
        <div>
          <span class="tag ${x.role === "support" ? "bull" : "bear"}" ${tipAttr("sr_levels")}>${esc(x.label)}</span>
          <strong style="margin-left:6px">$${fmtNum(x.price)}</strong>
          <span class="muted" style="margin-left:5px">($${fmtNum(x.band_low)}–$${fmtNum(x.band_high)})</span>
        </div>
        <div style="text-align:right">
          <span class="lv-dist ${clsPct(x.distance_pct)}" style="font-weight:700;font-size:12.5px">${fmtPct(x.distance_pct, 1)}</span>
          <div class="muted" ${levelStrengthTipAttr(x)}><span class="strength-bar"><span class="strength-fill" style="width:${Math.min(100, x.strength || 0)}%"></span></span>${fmtNum(x.strength, 0)}/100 <span class="tip-badge">?</span></div>
        </div>
      </div>
    `;

    const rsSpy21 = rs.vs_spy?.excess_21d != null ? rs.vs_spy.excess_21d * 100 : rs.vs_spy?.["21d"];
    const rsSec21 = rs.vs_sector?.excess_21d != null ? rs.vs_sector.excess_21d * 100 : rs.vs_sector?.["21d"];
    const dollarVol = (facts.last_close || 0) * (facts.last_volume || 0);
    const activeSignals = [...patterns.map((p) => ({ text: p.label, cls: p.direction === "bullish" ? "bull" : "bear" }))];

    // Single direct link to latest official financial statement (10-Q / 10-K / 20-F / 40-F or Item 2.02 Earnings 8-K)
    const liveSummaryRow = (state.summary?.tickers || []).find((x) => x.symbol === t.symbol) || {};
    const filingsArr = Array.isArray(t.filings) ? t.filings : [];
    const insArr = Array.isArray(t.insiders?.items) ? t.insiders.items : [];
    const cikMatch = [...filingsArr, ...insArr]
      .map((x) => String(x?.url || "").match(/\/edgar\/data\/(\d+)\//i))
      .find(Boolean);
    const cik = liveSummaryRow.cik || (cikMatch ? cikMatch[1] : null);
    const secBrowseUrl = cik
      ? `https://www.sec.gov/edgar/browse/?CIK=${String(cik).padStart(10, "0")}`
      : `https://www.sec.gov/edgar/search/#/q=${encodeURIComponent(t.symbol)}`;
    const periodicFiling = filingsArr.find((f) => /\b(10-Q|10-K|20-F|40-F)\b/i.test(`${f.form || ""} ${f.extra?.form || ""}`));
    const item202Filing = filingsArr.find((f) => {
      const form = String(f.extra?.form || f.form || "").toUpperCase();
      const items = String(f.extra?.items || "").split(",").map((s) => s.trim());
      return form === "8-K" && items.includes("2.02");
    });
    const latestReport = periodicFiling || item202Filing || null;
    const reportDate = latestReport?.published
      ? String(latestReport.published).slice(0, 10)
      : (liveSummaryRow.last_earnings_date || "");
    const balanceUrl = periodicFiling?.url
      ? secHtmlUrl(periodicFiling.url)
      : (item202Filing?.url
          ? secFilingIndexUrl(item202Filing.url)
          : (liveSummaryRow.last_earnings_url || secBrowseUrl));
    const balanceLabel = reportDate
      ? `Latest Financial Filing · ${reportDate}`
      : "SEC Financial Filings";
    // Resolve accurate upcoming & last earnings dates for Stock Hero and Key Metrics
    const ehArr = Array.isArray(t.fundamentals?.earnings_history) ? t.fundamentals.earnings_history : [];
    const todayIsoFallback = new Date().toISOString().slice(0, 10);
    const futureFromBundle = [
      ...(cal.earnings_dates || []).filter((d) => d && d >= todayIsoFallback),
      ...ehArr.filter((e) => e?.date && e.date >= todayIsoFallback && e.eps_actual == null).map((e) => e.date),
    ].sort();
    const resolvedNextEarn = liveSummaryRow.next_earnings_date || futureFromBundle[0] || null;
    const resolvedLastEarn = liveSummaryRow.last_earnings_date || ehArr.find((e) => e?.date && e.date <= todayIsoFallback && e.eps_actual != null)?.date || null;

    const legalBarHtml = `
      <div class="pro-legal-bar">
        <a class="pro-legal-chip" href="${esc(balanceUrl)}" target="_blank" rel="noopener">${esc(balanceLabel)} ↗</a>
        ${resolvedNextEarn ? `<span class="pro-legal-meta">Next Earnings · ${esc(resolvedNextEarn)}</span>` : ""}
      </div>`;

    // Prev / Next Stock Stepper (cycles Watchlist if stock is starred & Watchlist >= 2, else cycles active Screener list)
    const navPool = (isUserStarred(t.symbol) && state.userWatchlist.length >= 2)
      ? state.userWatchlist
      : getFilteredRows().map((r) => r.symbol);
    const curNavIdx = navPool.indexOf(t.symbol);
    const prevSym = navPool.length >= 2 && curNavIdx >= 0 ? navPool[(curNavIdx - 1 + navPool.length) % navPool.length] : null;
    const nextSym = navPool.length >= 2 && curNavIdx >= 0 ? navPool[(curNavIdx + 1) % navPool.length] : null;
    const stepperHtml = (prevSym && nextSym)
      ? `
        <div class="pro-stepper" aria-label="Navigate stocks">
          <button type="button" class="pro-step-btn" data-step-sym="${esc(prevSym)}" title="Previous: ${esc(prevSym)}">‹ ${esc(prevSym)}</button>
          <button type="button" class="pro-step-btn" data-step-sym="${esc(nextSym)}" title="Next: ${esc(nextSym)}">${esc(nextSym)} ›</button>
        </div>
      `
      : "";

    const activeAlertCount = getActiveAlertsForSymbol(t.symbol).length;
    $("stockContent").innerHTML = `
      <div class="stock-hero pro-hero">
        <div class="hero-top">
          <div class="hero-main-col">
            <div class="pro-hero-kicker-row">
              <div class="pro-hero-kicker">
                <span class="pro-sector-link sector-link" data-sector="${esc(t.sector)}">${esc(fmtSector(t.sector))}</span>
                ${t.sector_etf ? `<span class="muted">· ${esc(t.sector_etf)}</span>` : ""}
              </div>
              ${stepperHtml}
            </div>
            <div class="pro-title-row">
              <div class="pro-title-id">
                <h1 class="stock-title">${esc(t.symbol)}</h1>
                <span class="pro-company-name">${esc(t.name)}</span>
              </div>
              <div class="pro-title-actions">
                <button type="button" class="watch-star-btn stk-hero-icon-btn ${isUserStarred(t.symbol) ? "is-on" : ""}" data-watch-sym="${esc(t.symbol)}" aria-label="Toggle ${esc(t.symbol)} in Watchlist" title="${isUserStarred(t.symbol) ? "Remove from Watchlist" : "Add to Watchlist"}">${isUserStarred(t.symbol) ? "★" : "☆"}</button>
                <button type="button" class="stk-hero-icon-btn stk-alert-icon-btn ${activeAlertCount ? "is-on" : ""}" id="stkAlertBtn" aria-label="Set price alert for ${esc(t.symbol)}" title="Price alerts">
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                  ${activeAlertCount ? `<span class="stk-icon-badge">${activeAlertCount}</span>` : ""}
                </button>
                <button type="button" class="stk-hero-icon-btn" id="stkPersonalizeBtn" aria-label="Personalize stock page layout" title="Customize page layout">
                  <svg viewBox="0 0 24 24" width="14.5" height="14.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>
                </button>
              </div>
            </div>
          </div>
          <div class="stock-price-box" id="stockPriceBox">
            ${renderDualStockQuoteHtml(facts)}
          </div>
        </div>
      </div>

      <div id="stockModulesRoot" class="stk-modules-root">
        ${hasSeries ? `
        <div class="stk-module" data-stk-section="chart">
          <div class="chart-card pro-card" id="stk-chart">
            <div id="chartBody"></div>
          </div>
        </div>` : ""}

        <div class="stk-snapshot-card" id="stkSnapshotCard">
          <div class="pro-stat-strip">
            <div class="pro-stat">
              <span class="pro-stat-k">Mkt Cap</span>
              <span class="pro-stat-v" id="stkStatMcap">${fmtCap(val.market_cap)}</span>
            </div>
            <div class="pro-stat" ${tipAttr("rsi14")}>
              <span class="pro-stat-k">RSI 14 <span class="tip-badge">?</span></span>
              <span class="pro-stat-v ${ind.rsi14 < 30 ? "neg" : ind.rsi14 > 70 ? "pos" : ""}">${fmtNum(ind.rsi14, 1)}</span>
            </div>
            <div class="pro-stat" ${tipAttr("vol_ratio")}>
              <span class="pro-stat-k">Rel Vol <span class="tip-badge">?</span></span>
              <span class="pro-stat-v" id="stkStatRvol">${fmtNum(ind.vol_ratio_vs_20d, 2)}x</span>
            </div>
            <div class="pro-stat" ${tipAttr("rs_spy")}>
              <span class="pro-stat-k">vs SPY <span class="tip-badge">?</span></span>
              <span class="pro-stat-v ${clsPct(rsSpy21)}">${fmtPct(rsSpy21, 1)}</span>
            </div>
            <div class="pro-stat" ${tipAttr("updown_vol")}>
              <span class="pro-stat-k">20d U/D <span class="tip-badge">?</span></span>
              <span class="pro-stat-v ${ind.updown_volume_20d != null ? (ind.updown_volume_20d >= 1.2 ? "pos" : ind.updown_volume_20d <= 0.8 ? "neg" : "") : ""}">${fmtNum(ind.updown_volume_20d, 2)}x</span>
            </div>
            <div class="pro-stat" id="stkStatScoreWrap" ${notableScoreTipAttr(t)}>
              <span class="pro-stat-k">Score <span class="tip-badge">?</span></span>
              <span class="pro-stat-v" id="stkStatScore">${fmtNum(t.notable?.score, 0)}<span class="muted">/100</span></span>
            </div>
          </div>
          ${activeSignals.length ? `
          <div class="hero-tags stk-signal-tags">
            ${activeSignals.map((s) => `<span class="tag ${s.cls}">${esc(s.text)}</span>`).join("")}
          </div>` : ""}
          ${rangeHtml}
          ${legalBarHtml}
          ${renderCompanyProfileHtml(t)}
        </div>

        <div class="stk-module" data-stk-section="scenarios">
          <div class="section-header" id="stk-scenarios">
            <div>
              <h2 ${techScenarioTipAttr(judg.score, judg.score_components || judg.components, scByName)}>20-Day Scenario Matrix <span class="tip-badge">?</span></h2>
              <p class="section-sub">Technical composite ${fmtNum(judg.score, 2)}</p>
            </div>
          </div>
          <div class="prob-bar wide">
            <div class="prob-bull" style="width:${scByName.bullish || 0}%"></div>
            <div class="prob-base" style="width:${scByName.base || 0}%"></div>
            <div class="prob-bear" style="width:${scByName.bearish || 0}%"></div>
          </div>
          <div class="scenarios-grid">
            ${(judg.scenarios || []).map((sc) => `
              <div class="scenario-card pro-scenario ${esc(sc.name)}">
                <div class="scenario-head">
                  <strong style="text-transform:capitalize">${esc(sc.name)}</strong>
                  <span class="scenario-prob ${sc.name === "bullish" ? "pos" : sc.name === "bearish" ? "neg" : ""}">${sc.probability_pct}%</span>
                </div>
                <div class="scenario-row"><span class="muted">Trigger</span><div>${esc(sc.trigger?.condition || "—")}</div></div>
                <div class="scenario-row"><span class="muted">Target Zone</span><div><strong>$${fmtNum(sc.target_zone?.low)} – $${fmtNum(sc.target_zone?.high)}</strong></div></div>
                <div class="scenario-row"><span class="muted">Invalidation</span><div>${esc(sc.invalidation?.condition || "—")}</div></div>
              </div>
            `).join("")}
          </div>
        </div>

        <div class="stk-module" data-stk-section="tearsheet">
          <div class="two-col" id="stk-tearsheet">
            <div class="panel pro-panel">
              <h3 ${tipAttr("sr_levels")}>Support &amp; Resistance Ladder <span class="tip-badge">?</span></h3>
              <div class="level-list">
                ${resLevels.map(renderLevelRow).join("")}
                <div class="level-current">Current · $${fmtNum(facts.last_close)}</div>
                ${supLevels.map(renderLevelRow).join("")}
              </div>
            </div>

            <div class="panel pro-panel">
              <h3>Key Metrics &amp; Fundamentals</h3>
              <div class="pro-kv-table">
                <div class="pro-kv-row" ${tipAttr("sma")}><span class="pro-kv-k">SMA 20 / 50 / 200 <span class="tip-badge">?</span></span><span class="pro-kv-v">${fmtNum(ind.sma20, 0)} / ${fmtNum(ind.sma50, 0)} / ${fmtNum(ind.sma200, 0)}</span></div>
                <div class="pro-kv-row" ${tipAttr("rs_sector")}><span class="pro-kv-k">21d vs ${esc(t.sector_etf || "Sector")} <span class="tip-badge">?</span></span><span class="pro-kv-v ${clsPct(rsSec21)}">${fmtPct(rsSec21, 1)}</span></div>
                <div class="pro-kv-row" ${tipAttr("pe")}><span class="pro-kv-k">P/E (TTM / Fwd) <span class="tip-badge">?</span></span><span class="pro-kv-v" id="stkKvPe">${fmtNum(val.trailing_pe, 1)} / ${fmtNum(val.forward_pe, 1)}</span></div>
                <div class="pro-kv-row" ${tipAttr("fcf")}><span class="pro-kv-k">Free Cash Flow (TTM) <span class="tip-badge">?</span></span><a class="pro-kv-v pro-kv-link" href="${esc(balanceUrl)}" target="_blank" rel="noopener">${fmtCap(der.free_cash_flow_ttm)} ↗</a></div>
                <div class="pro-kv-row"><span class="pro-kv-k">Cash / Total Debt</span><a class="pro-kv-v pro-kv-link" href="${esc(balanceUrl)}" target="_blank" rel="noopener">${fmtCap(der.cash)} / ${fmtCap(der.total_debt)} ↗</a></div>
                <div class="pro-kv-row" ${tipAttr("target_upside")}><span class="pro-kv-k">Analyst Target Implied <span class="tip-badge">?</span></span><span class="pro-kv-v ${clsPct(der.target_mean_vs_price_pct)}" id="stkTargetImplied" data-target-mean="${der.target_mean ?? ""}">${fmtPct(der.target_mean_vs_price_pct, 1)}</span></div>
                <div class="pro-kv-row" ${tipAttr("vol_ratio")}><span class="pro-kv-k">Session Dollar Turnover <span class="tip-badge">?</span></span><span class="pro-kv-v" id="stkDollarTurnover">${fmtCap(dollarVol)}</span></div>
                <div class="pro-kv-row" ${tipAttr("updown_vol")}><span class="pro-kv-k">20d Up/Down Volume <span class="tip-badge">?</span></span><span class="pro-kv-v ${ind.updown_volume_20d != null ? (ind.updown_volume_20d >= 1.2 ? "pos" : ind.updown_volume_20d <= 0.8 ? "neg" : "") : ""}">${fmtNum(ind.updown_volume_20d, 2)}x</span></div>
                <div class="pro-kv-row" ${tipAttr("short_float")}><span class="pro-kv-k">Short Interest (% Float) <span class="tip-badge">?</span></span><span class="pro-kv-v">${val.short_pct_float != null ? `${fmtNum(val.short_pct_float * 100, 1)}%` : "—"}</span></div>
                ${risk.realized_vol_20d_pct != null ? `<div class="pro-kv-row" ${tipAttr("gk_vol")}><span class="pro-kv-k">Realized Vol (20d / 60d GK) <span class="tip-badge">?</span></span><span class="pro-kv-v">${fmtNum(risk.realized_vol_20d_pct, 1)}% / ${fmtNum(risk.realized_vol_60d_pct, 1)}%</span></div>` : ""}
                ${risk.capm_beta_60d != null ? `<div class="pro-kv-row" ${tipAttr("capm_beta")}><span class="pro-kv-k">CAPM Beta / Alpha (60d) <span class="tip-badge">?</span></span><span class="pro-kv-v">${fmtNum(risk.capm_beta_60d, 2)}x <span class="${clsPct(risk.jensen_alpha_60d_pct)}">(${fmtPct(risk.jensen_alpha_60d_pct, 1)})</span></span></div>` : ""}
                ${risk.sharpe_1y != null ? `<div class="pro-kv-row" ${tipAttr("sharpe_sortino")}><span class="pro-kv-k">Sharpe / Sortino (1Y) <span class="tip-badge">?</span></span><span class="pro-kv-v">${fmtNum(risk.sharpe_1y, 2)} / ${fmtNum(risk.sortino_1y, 2)}</span></div>` : ""}
                ${risk.max_drawdown_1y_pct != null ? `<div class="pro-kv-row" ${tipAttr("var_cvar")}><span class="pro-kv-k">Max DD (1Y) / 1D CVaR 95% <span class="tip-badge">?</span></span><span class="pro-kv-v neg">${fmtNum(risk.max_drawdown_1y_pct, 1)}% / ${fmtNum(risk.cvar_95_1d_pct, 2)}%</span></div>` : ""}
                <div class="pro-kv-row"><span class="pro-kv-k">Next Earnings</span><a class="pro-kv-v pro-kv-link" href="${esc(secBrowseUrl)}" target="_blank" rel="noopener">${esc(resolvedNextEarn || "—")}${resolvedLastEarn ? ` <span class="muted">(Last: ${esc(resolvedLastEarn)})</span>` : ""} ↗</a></div>
              </div>
            </div>
          </div>
        </div>

        <div class="stk-module" data-stk-section="wallstreet">
          ${renderWallStreetAndEarningsHtml(t, resolvedNextEarn, { secBrowseUrl, balanceUrl })}
        </div>

        <div class="stk-module" data-stk-section="network">
          <div id="stk-network">
            <div id="stockBubbleMount"></div>
          </div>
        </div>

        <div class="stk-module" data-stk-section="intel">
          <div class="panel pro-panel" id="stk-intel" style="margin-top:16px">
            <div class="pro-subtabs" id="stockSubTabs">
              <button type="button" class="pro-subtab ${state.stockTab === "news" ? "active" : ""}" data-stab="news">News <span class="muted" id="stkNewsTabCnt">${getMergedStockNews(t).length}</span></button>
              <button type="button" class="pro-subtab ${state.stockTab === "institutions" ? "active" : ""}" data-stab="institutions">Institutions <span class="muted">${(t.fundamentals?.holders?.institutional || []).length}</span></button>
              <button type="button" class="pro-subtab ${state.stockTab === "insiders" ? "active" : ""}" data-stab="insiders">Insiders <span class="muted">${(t.insiders?.items || []).length}</span></button>
              <button type="button" class="pro-subtab ${state.stockTab === "filings" ? "active" : ""}" data-stab="filings">SEC Filings <span class="muted">${(t.filings || []).length}</span></button>
              <button type="button" class="pro-subtab ${state.stockTab === "regulatory" ? "active" : ""}" data-stab="regulatory">Regulatory <span class="muted">${(t.regulatory?.items || []).length}</span></button>
              <button type="button" class="pro-subtab ${state.stockTab === "peers" ? "active" : ""}" data-stab="peers">Peers</button>
            </div>
            <div id="stockSubContent"></div>
          </div>
        </div>
      </div>
    `;

    applyStockLayout();
    $("stkPersonalizeBtn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      window.EQAuth?.open?.("personalize-stock");
    });
    $("stkAlertBtn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      openPriceAlertModal(t.symbol);
    });

    wireWatchStarButtons($("stockContent"));
    $("stockContent")?.querySelectorAll("[data-step-sym]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        openStock(btn.dataset.stepSym);
      };
    });
    $("stockContent")?.querySelectorAll("[data-open-formulas]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        state.formulaTicker = btn.dataset.openFormulas || t.symbol;
        setView("formulas");
        renderFormulasView(state.formulaTicker);
        window.scrollTo({ top: 0, behavior: "smooth" });
      };
    });
    const aboutBox = $("stkAboutBox");
    const aboutToggle = $("stkAboutToggleBtn");
    if (aboutBox && aboutToggle) {
      aboutBox.onclick = () => {
        const exp = aboutBox.dataset.expanded !== "true";
        aboutBox.dataset.expanded = String(exp);
        aboutToggle.textContent = exp ? "Less ▴" : "More ▾";
      };
    }
    $("stockJumpBar")?.querySelectorAll(".jump-pill[data-jump]").forEach((btn) => {
      btn.onclick = () => {
        const el = $(btn.dataset.jump);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      };
    });

    const renderChartBody = () => {
      const body = $("chartBody");
      if (!body) return;
      destroyInteractiveChart();
      const card = $("stk-chart");
      if (card) card.classList.toggle("is-fullscreen", state.chartFullscreen);
      const hasAll = Array.isArray(tech.series_all) && tech.series_all.length > 5;
      const ranges = hasAll
        ? ["1D", "5D", "1M", "3M", "6M", "1Y", "5Y", "ALL"]
        : ["1D", "5D", "1M", "3M", "6M", "1Y"];
      if (!ranges.includes(state.chartRange)) state.chartRange = "1D";
      state.chartInterval = "auto";
      const effIv = resolveEffectiveInterval(state.chartRange, "auto", hasAll);
      state.tvEffInterval = effIv;

      const ov = state.chartOverlays;
      const anyMa = Boolean(ov.sma20 || ov.sma50 || ov.sma200);
      body.innerHTML = `
        <div class="chart-fs-bar">
          <div class="chart-fs-title">
            <strong>${esc(t.symbol)}</strong>
            <span class="muted">${esc(t.name)}</span>
          </div>
          <div class="chart-fs-quote">
            <strong id="chartFsPrice">$${fmtNum(facts.last_close)}</strong>
            <span class="price-pill ${clsPct(facts.change_1d_pct)}" id="chartFsPill">${fmtPct(facts.change_1d_pct)}</span>
            <span class="ext-fs-inline ${facts.ext_price != null ? "" : "hidden"}" id="chartFsExt">${facts.ext_price != null ? `${esc(facts.ext_label === "Pre-Market" ? "PM" : "AH")} $${fmtNum(facts.ext_price)} (${fmtPct(facts.ext_change_pct)})` : ""}</span>
            <button type="button" class="chart-fs-exit-btn" id="exitChartFsTopBtn" aria-label="Exit full screen">⤡ Exit</button>
          </div>
        </div>
        <div class="tv-toolbar-pro">
          <div class="tv-range-strip" id="rangeBar" role="tablist" aria-label="Timeframe">
            ${ranges.map((r) => `<button type="button" class="tv-rbtn ${state.chartRange === r ? "active" : ""}" data-range="${r}">${r}</button>`).join("")}
          </div>
          ${!state.chartFullscreen ? `<button type="button" class="tv-act-btn tv-fs-trigger" id="toggleChartFsBtn" title="Full screen" aria-label="Full screen">⛶</button>` : ""}
        </div>
        <div class="tv-overlay-bar" id="chartOverlayBar" role="group" aria-label="Chart indicators">
          <button type="button" class="tv-ov-pill ${ov.sr ? "active sr-on" : ""}" data-ov="sr"><span class="ov-dot sr-dot"></span>S/R</button>
          <button type="button" class="tv-ov-pill ${ov.sma20 ? "active ma20-on" : ""}" data-ov="sma20"><span class="ov-dot ma20"></span>MA 20</button>
          <button type="button" class="tv-ov-pill ${ov.sma50 ? "active ma50-on" : ""}" data-ov="sma50"><span class="ov-dot ma50"></span>MA 50</button>
          <button type="button" class="tv-ov-pill ${ov.sma200 ? "active ma200-on" : ""}" data-ov="sma200"><span class="ov-dot ma200"></span>MA 200</button>
        </div>
        <div class="tv-legend" id="tvLegend"></div>
        <div class="tv-ma-legend ${anyMa ? "" : "hidden"}" id="tvMaLegend"></div>
        <div class="tv-chart-wrap" id="tvChartWrap">
          <div class="tv-chart-box" id="tvChart"></div>
          <button type="button" class="tv-floating-latest hidden" id="chartFloatingLatestBtn" title="Return to latest">Latest ▶</button>
        </div>
        <div class="perf-horizon-strip" id="stkHorizonStrip">
          ${computeStockHorizonReturns(t).filter((h) => h.key !== "6M").map((h) => `
            <button type="button" class="perf-h-cell ${state.chartRange === h.key ? "active" : ""}" data-hrange="${esc(h.range)}" data-hkey="${esc(h.key)}">
              <span class="perf-h-lbl">${esc(h.label)}</span>
              <span class="perf-h-val ${clsPct(h.pct)}" ${h.key === "1D" ? 'id="stkHorizon1dVal"' : ""}>${h.pct != null ? fmtPct(h.pct, 1) : "—"}</span>
            </button>
          `).join("")}
        </div>`;

      $("stkHorizonStrip")?.querySelectorAll("button[data-hrange]").forEach((b) => {
        b.onclick = () => {
          const targetRange = b.dataset.hrange;
          if (ranges.includes(targetRange)) {
            state.chartRange = targetRange;
            state.chartInterval = "auto";
            renderChartBody();
          }
        };
      });

      $("rangeBar").querySelectorAll("button[data-range]").forEach((b) => {
        b.onclick = () => {
          state.chartRange = b.dataset.range;
          state.chartInterval = "auto";
          renderChartBody();
        };
      });
      $("chartOverlayBar").querySelectorAll("button[data-ov]").forEach((b) => {
        b.onclick = () => {
          const k = b.dataset.ov;
          const prevRange = state.tvChart?.timeScale?.()?.getVisibleLogicalRange?.() || null;
          state.chartOverlays[k] = !state.chartOverlays[k];
          try { localStorage.setItem("eq_chart_overlays_v1", JSON.stringify(state.chartOverlays)); } catch {}
          window.EQAuth?.syncChartOverlays?.({ ...state.chartOverlays });
          b.classList.toggle("active", Boolean(state.chartOverlays[k]));
          if (k === "sr") b.classList.toggle("sr-on", Boolean(state.chartOverlays[k]));
          if (k === "sma20") b.classList.toggle("ma20-on", Boolean(state.chartOverlays[k]));
          if (k === "sma50") b.classList.toggle("ma50-on", Boolean(state.chartOverlays[k]));
          if (k === "sma200") b.classList.toggle("ma200-on", Boolean(state.chartOverlays[k]));
          const maLeg = $("tvMaLegend");
          if (maLeg) {
            maLeg.classList.toggle("hidden", !(state.chartOverlays.sma20 || state.chartOverlays.sma50 || state.chartOverlays.sma200));
          }
          mountInteractiveChart(t, { preserveRange: prevRange });
        };
      });
      const fsBtn = $("toggleChartFsBtn");
      if (fsBtn) {
        fsBtn.onclick = () => setChartFullscreen(!state.chartFullscreen);
      }
      const exitFsTopBtn = $("exitChartFsTopBtn");
      if (exitFsTopBtn) {
        exitFsTopBtn.onclick = () => setChartFullscreen(false);
      }
      mountInteractiveChart(t);
    };
    state.tvRenderBody = renderChartBody;

    if (hasSeries) renderChartBody();

    const renderSubTab = () => {
      const box = $("stockSubContent");
      if (!box) return;
      const mergedStockNews = getMergedStockNews(t);
      if ($("stkNewsTabCnt")) $("stkNewsTabCnt").textContent = String(mergedStockNews.length);
      if (state.stockTab === "news") {
        box.innerHTML = mergedStockNews.length
          ? `<div class="news-wire-grid">${mergedStockNews.slice(0, 24).map((n) => `
              <article class="news-card sig-${n.sigTier.toLowerCase()}">
                <div class="news-card-meta">
                  <div class="news-meta-left">
                    ${sigTierBadgeHtml(n.importance)}
                    <span class="news-desk-tag">${esc(NEWS_DESK_LABELS[(n.desks || [])[0]] || "Market")}</span>
                    <span class="news-src-lbl">${esc(n.source)}</span>
                  </div>
                  <time class="news-age-badge${isFreshNewsTimestamp(n.pubMs) ? " is-fresh" : ""}">${esc(n.relTime)}</time>
                </div>
                <a class="news-headline-link" href="${esc(n.url || "#")}" target="_blank" rel="noopener">${esc(n.title)}</a>
                <div class="news-card-foot">
                  <span class="news-entity-tag">${esc(t.symbol)}</span>
                  <a class="news-ext-link" href="${esc(n.url || "#")}" target="_blank" rel="noopener">Read ↗</a>
                </div>
              </article>`).join("")}</div>`
          : `<div class="muted">No recent news items.</div>`;
      } else if (state.stockTab === "institutions") {
        const inst = t.fundamentals?.holders?.institutional || [];
        box.innerHTML = inst.length
          ? `<div class="level-list">${inst.slice(0, 12).map((h) => `
              <div class="level-row">
                <div>
                  <strong>${esc(h.holder || "")}</strong>
                  <div class="muted">${h.shares ? Number(h.shares).toLocaleString() + " shares" : ""} ${h.reported ? "· " + esc(h.reported) : ""}</div>
                </div>
                <div style="text-align:right">
                  <strong>${h.pct != null ? `${(Number(h.pct) * 100).toFixed(2)}%` : "—"}</strong>
                  <div class="muted">${fmtCap(h.value)}</div>
                </div>
              </div>`).join("")}</div>`
          : `<div class="muted">Institutional holder breakdown unavailable.</div>`;
      } else if (state.stockTab === "filings") {
        const sortedFilings = [...(t.filings || [])].sort(
          (a, b) => parseNewsTimestampMs(b.published) - parseNewsTimestampMs(a.published)
        );
        box.innerHTML = sortedFilings.length
          ? `<div class="feed-list">${sortedFilings.map((f) => `
              <div class="feed-item">
                <div class="feed-meta"><span class="tag">${esc(f.extra?.form || "")}</span><span>${esc((f.published || "").slice(0, 10))}</span></div>
                <a class="feed-title" href="${esc(f.url || "#")}" target="_blank" rel="noopener">${esc(f.title)}</a>
              </div>`).join("")}</div>`
          : `<div class="muted">No recent SEC filings tracked.</div>`;
      } else if (state.stockTab === "insiders") {
        const sortedIns = [...(t.insiders?.items || [])].sort(
          (a, b) => parseNewsTimestampMs(b.published) - parseNewsTimestampMs(a.published)
        );
        const hdr = `<div class="muted" style="margin-bottom:10px">90d Form 4: <strong>${ins.open_market_buys ?? 0}</strong> buys (${fmtCap(ins.buy_value_usd)}) · <strong>${ins.open_market_sells ?? 0}</strong> sells (${fmtCap(ins.sell_value_usd)})</div>`;
        box.innerHTML = hdr + (sortedIns.length
          ? `<div class="feed-list">${sortedIns.map((x) => `
              <div class="feed-item">
                <div class="feed-meta"><span class="tag ${x.extra?.code === "P" ? "bull" : "bear"}">${esc(x.extra?.code || "")}</span><span>${esc((x.published || "").slice(0, 10))}</span></div>
                <a class="feed-title" href="${esc(secHtmlUrl(x.url))}" target="_blank" rel="noopener">${esc(x.title)}</a>
              </div>`).join("")}</div>`
          : `<div class="muted">No Form 4 insider transactions (foreign issuers do not file Form 4).</div>`);
      } else if (state.stockTab === "regulatory") {
        const sortedReg = [...(t.regulatory?.items || [])].sort(
          (a, b) => parseNewsTimestampMs(b.published) - parseNewsTimestampMs(a.published)
        );
        box.innerHTML = sortedReg.length
          ? `<div class="feed-list">${sortedReg.slice(0, 15).map((x) => `
              <div class="feed-item">
                <div class="feed-meta"><span>${esc(x.source || "")}</span><span>${esc((x.published || "").slice(0, 10))}</span></div>
                <a class="feed-title" href="${esc(secHtmlUrl(x.url))}" target="_blank" rel="noopener">${esc(x.title)}</a>
              </div>`).join("")}</div>`
          : `<div class="muted">No regulatory or legal items found.</div>`;
      } else if (state.stockTab === "peers") {
        const peers = t.sector_context?.peers || [];
        const liveMap = Object.fromEntries((state.summary?.tickers || []).map((x) => [x.symbol, x]));
        const curSelf = liveMap[t.symbol] || {};
        const allRows = [
          {
            symbol: t.symbol,
            isSelf: true,
            ret_1d: curSelf.change_1d_pct ?? facts.change_1d_pct,
            ret_21d: ind.return_21d_pct,
            ret_63d: ind.return_63d_pct,
          },
          ...peers.filter((p) => p.symbol !== t.symbol),
        ];
        box.innerHTML = allRows.length
          ? `<div class="peer-matrix-list">${allRows.map((p) => {
              const lr = liveMap[p.symbol] || {};
              const r1d = lr.change_1d_pct != null ? lr.change_1d_pct : p.ret_1d;
              const pClose = lr.close != null ? `$${fmtNum(lr.close)}` : (p.isSelf && facts.last_close ? `$${fmtNum(facts.last_close)}` : "—");
              const mcapTxt = lr.market_cap ? fmtCap(lr.market_cap) : (p.isSelf && val.market_cap ? fmtCap(val.market_cap) : "");
              const pName = lr.name || (p.isSelf ? t.name : "");
              const fwdPe = lr.forward_pe != null ? `${fmtNum(lr.forward_pe, 1)}x` : (p.isSelf && val.forward_pe != null ? `${fmtNum(val.forward_pe, 1)}x` : "—");
              const rsiVal = lr.rsi14 != null ? Number(lr.rsi14) : (p.isSelf && ind.rsi14 != null ? Number(ind.rsi14) : null);
              return `
                <div class="peer-card-row ${p.isSelf ? "is-self" : ""}" data-sym="${esc(p.symbol)}">
                  <div class="peer-row-main">
                    <div class="peer-sym-wrap">
                      <strong>${esc(p.symbol)}</strong>
                      ${p.isSelf ? `<span class="tag amber" style="font-size:10px;padding:1px 6px">Current</span>` : ""}
                      ${mcapTxt ? `<span class="muted">${esc(mcapTxt)}</span>` : ""}
                    </div>
                    <div class="peer-name-sub muted">${esc(pName)}</div>
                  </div>
                  <div class="peer-metrics-cols is-six">
                    <div class="peer-m-cell">
                      <span class="peer-m-k">Price</span>
                      <strong class="peer-m-v">${pClose}</strong>
                    </div>
                    <div class="peer-m-cell">
                      <span class="peer-m-k">1D</span>
                      <strong class="peer-m-v ${clsPct(r1d)}">${fmtPct(r1d, 2)}</strong>
                    </div>
                    <div class="peer-m-cell">
                      <span class="peer-m-k">1M</span>
                      <strong class="peer-m-v ${clsPct(p.ret_21d)}">${fmtPct(p.ret_21d, 1)}</strong>
                    </div>
                    <div class="peer-m-cell">
                      <span class="peer-m-k">3M</span>
                      <strong class="peer-m-v ${clsPct(p.ret_63d)}">${fmtPct(p.ret_63d, 1)}</strong>
                    </div>
                    <div class="peer-m-cell">
                      <span class="peer-m-k">Fwd P/E</span>
                      <strong class="peer-m-v">${fwdPe}</strong>
                    </div>
                    <div class="peer-m-cell">
                      <span class="peer-m-k">RSI-14</span>
                      <strong class="peer-m-v ${rsiVal != null ? (rsiVal < 30 ? "neg" : rsiVal > 70 ? "pos" : "") : ""}">${rsiVal != null ? fmtNum(rsiVal, 0) : "—"}</strong>
                    </div>
                  </div>
                </div>
              `;
            }).join("")}</div>`
          : `<div class="muted">No peer comparison data.</div>`;
        box.querySelectorAll(".peer-card-row[data-sym]").forEach((row) => {
          row.onclick = () => {
            if (row.dataset.sym !== t.symbol) openStock(row.dataset.sym);
          };
        });
      }
    };

    $("stockSubTabs").querySelectorAll("button").forEach((b) => {
      b.onclick = () => {
        state.stockTab = b.dataset.stab;
        $("stockSubTabs").querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
        renderSubTab();
      };
    });
    renderSubTab();
    state.refreshActiveStockNews = () => {
      if (state.view !== "stock" || state.activeTicker !== t.symbol) return;
      if ($("stkNewsTabCnt")) $("stkNewsTabCnt").textContent = String(getMergedStockNews(t).length);
      if (state.stockTab === "news" || state.stockTab === "peers") renderSubTab();
    };
    wireSectorLinks($("stockContent"));
    const mathBtn = $("openFullMathModalBtn");
    if (mathBtn) {
      mathBtn.onclick = () => {
        renderFormulasView(t.symbol);
        setView("formulas");
      };
    }

    // Mount interactive Ecosystem Bubble Network for this stock (supports hopping bubble-to-bubble)
    state.stockBubbleCenter = t.symbol;
    state.stockBubbleFilter = "all";
    state.stockBubbleHistory = [t.symbol];
    state.stockBubbleLastEdge = null;
    const mountStockBubbles = () => {
      renderBubbleNetwork(
        $("stockBubbleMount"),
        state.stockBubbleCenter,
        state.stockBubbleFilter,
        (newCenter, newFilter, edgeInfo) => {
          state.stockBubbleCenter = newCenter;
          state.stockBubbleFilter = newFilter;
          if (edgeInfo) state.stockBubbleLastEdge = edgeInfo;
          const existingIdx = state.stockBubbleHistory.indexOf(newCenter);
          if (existingIdx !== -1) {
            state.stockBubbleHistory = state.stockBubbleHistory.slice(0, existingIdx + 1);
          } else {
            state.stockBubbleHistory = [...state.stockBubbleHistory.slice(-7), newCenter];
          }
          mountStockBubbles();
        },
        { history: state.stockBubbleHistory, lastEdge: state.stockBubbleLastEdge, embeddedInStock: true }
      );
    };
    mountStockBubbles();
  }

  // ---- INTERACTIVE CANDLESTICK CHART (TradingView Lightweight Charts) ----
  function resolveEffectiveInterval(range, manualIv, hasAll = true) {
    if (manualIv && manualIv !== "auto") return manualIv;
    if (range === "1D") return "5m";
    if (range === "5D") return "15m";
    if (range === "3Y" || range === "5Y") return hasAll ? "1W" : "1D";
    if (range === "ALL") return hasAll ? "1W" : "1D";
    return "1D";
  }

  function alignRangeForManualInterval(curRange, ivKey, hasAll = true) {
    if (ivKey === "1m") return ["1D", "5D"].includes(curRange) ? curRange : "1D";
    if (ivKey === "5m") return ["1D", "5D", "1W"].includes(curRange) ? curRange : "1D";
    if (ivKey === "15m") return ["1D", "5D", "1W", "1M"].includes(curRange) ? curRange : "5D";
    if (ivKey === "1H") {
      if (curRange === "1D") return "5D";
      return ["5D", "1W", "1M", "3M"].includes(curRange) ? curRange : "1M";
    }
    if (ivKey === "1D") return ["1D", "5D"].includes(curRange) ? "3M" : curRange;
    if (ivKey === "1W") return ["1D", "5D", "1W", "1M", "3M"].includes(curRange) ? "1Y" : curRange;
    if (ivKey === "1Mo") return ["3Y", "5Y", "ALL"].includes(curRange) ? curRange : (hasAll ? "ALL" : "1Y");
    return curRange;
  }

  function aggregateBarsBySec(bars, aggSec) {
    if (!Array.isArray(bars) || !bars.length) return [];
    const byBucket = new Map();
    for (const b of bars) {
      const bkt = Math.floor(Number(b.t) / aggSec) * aggSec;
      const cur = byBucket.get(bkt);
      if (!cur) {
        byBucket.set(bkt, { ...b, t: bkt });
      } else {
        if (b.h > cur.h) cur.h = b.h;
        if (b.l < cur.l) cur.l = b.l;
        cur.c = b.c;
        cur.v = (cur.v || 0) + (b.v || 0);
      }
    }
    return [...byBucket.values()];
  }

  function setChartFullscreen(on) {
    const next = Boolean(on);
    const prev = state.chartFullscreen;
    state.chartFullscreen = next;
    const card = $("stk-chart");
    if (card) card.classList.toggle("is-fullscreen", next);
    document.body.classList.toggle("no-scroll", next);
    document.body.classList.toggle("chart-fs-open", next);
    if (next && !prev && !state.isPopping) {
      try { history.pushState({ ...currentHistoryState(), overlay: "chart-fs" }, "", location.href); } catch {}
    }
    const fsBtn = $("toggleChartFsBtn");
    if (fsBtn) {
      fsBtn.classList.toggle("active", next);
      fsBtn.textContent = next ? "⤡" : "⛶";
      fsBtn.title = next ? "Exit full screen (Esc)" : "Full screen chart";
    }
    if (state.tvRenderBody && $("chartBody")) {
      requestAnimationFrame(() => {
        if ($("chartBody")) state.tvRenderBody();
      });
    }
  }

  function withRollingSma(bars) {
    if (!Array.isArray(bars) || !bars.length) return [];
    let sum20 = 0, sum50 = 0, sum200 = 0;
    return bars.map((d, i) => {
      const c = Number(d.c || 0);
      sum20 += c;
      sum50 += c;
      sum200 += c;
      if (i >= 20) sum20 -= Number(bars[i - 20].c || 0);
      if (i >= 50) sum50 -= Number(bars[i - 50].c || 0);
      if (i >= 200) sum200 -= Number(bars[i - 200].c || 0);
      const s20 = d.s20 != null ? d.s20 : Number((sum20 / Math.min(20, i + 1)).toFixed(2));
      const s50 = d.s50 != null ? d.s50 : (i >= 9 ? Number((sum50 / Math.min(50, i + 1)).toFixed(2)) : null);
      const s200 = d.s200 != null ? d.s200 : (i >= 39 ? Number((sum200 / Math.min(200, i + 1)).toFixed(2)) : null);
      const prevC = d.prevC != null ? d.prevC : (i > 0 ? bars[i - 1].c : d.o);
      const chg1d = prevC ? ((c - prevC) / prevC) * 100 : 0;
      return { ...d, s20, s50, s200, prevC, chg1d };
    });
  }

  function aggregateMonthlyBars(bars) {
    if (!Array.isArray(bars) || !bars.length) return [];
    const byMonth = new Map();
    for (const b of bars) {
      const iso = typeof b.t === "string" ? b.t : new Date(Number(b.t) * 1000).toISOString().slice(0, 10);
      const ym = iso.slice(0, 7);
      const cur = byMonth.get(ym);
      if (!cur) {
        byMonth.set(ym, {
          t: iso,
          o: b.o,
          h: b.h,
          l: b.l,
          c: b.c,
          v: Number(b.v || 0),
        });
      } else {
        cur.t = iso;
        if (b.h > cur.h) cur.h = b.h;
        if (b.l < cur.l) cur.l = b.l;
        cur.c = b.c;
        cur.v += Number(b.v || 0);
      }
    }
    return withRollingSma([...byMonth.values()]);
  }

  const _etPartsFmt = (() => {
    try {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
    } catch {
      return null;
    }
  })();

  function barEtInfo(barT, extHint) {
    if (typeof barT === "string") {
      return { iso: barT.slice(0, 10), mins: 570, isExt: false };
    }
    const tsSec = Number(barT);
    if (!Number.isFinite(tsSec)) return { iso: "", mins: 570, isExt: Boolean(extHint) };
    if (_etPartsFmt) {
      try {
        const parts = _etPartsFmt.formatToParts(new Date(tsSec * 1000));
        const m = {};
        for (const p of parts) m[p.type] = p.value;
        const hh = Number(m.hour || 0) % 24;
        const mm = Number(m.minute || 0);
        const mins = hh * 60 + mm;
        const isExt = extHint != null ? Boolean(extHint) : (mins < 570 || mins >= 960);
        return { iso: `${m.year}-${m.month}-${m.day}`, mins, isExt };
      } catch {}
    }
    const iso = new Date(tsSec * 1000).toISOString().slice(0, 10);
    return { iso, mins: 570, isExt: Boolean(extHint) };
  }

  function cnbcTimeWindowStrings(daysBack) {
    const pad2 = (n) => String(n).padStart(2, "0");
    const fmt = (dt) => `${dt.getUTCFullYear()}${pad2(dt.getUTCMonth() + 1)}${pad2(dt.getUTCDate())}000000`;
    const now = new Date();
    const start = new Date(now.getTime() - daysBack * 86400000);
    const end = new Date(now.getTime() + 2 * 86400000);
    return { startStr: fmt(start), endStr: fmt(end) };
  }

  async function fetchCnbcIntradayBars(sym, ivKey) {
    const cnbcSym = sym.replace("-", ".");
    const cfg = ivKey === "1m"
      ? { apiIv: "1M", days: 7, aggSec: 0 }
      : ivKey === "5m"
      ? { apiIv: "5M", days: 14, aggSec: 0 }
      : ivKey === "15m"
      ? { apiIv: "5M", days: 30, aggSec: 900 }
      : ivKey === "1H"
      ? { apiIv: "1H", days: 120, aggSec: 0 }
      : null;
    if (!cfg) return null;
    const { startStr, endStr } = cnbcTimeWindowStrings(cfg.days);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5500);
    try {
      const url = `https://ts-api.cnbc.com/harmony/app/bars/${encodeURIComponent(cnbcSym)}/${cfg.apiIv}/${startStr}/${endStr}/adjusted/EST5EDT.json`;
      const res = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
      clearTimeout(timer);
      if (!res.ok) return null;
      const json = await res.json();
      const rawBars = json?.barData?.priceBars || [];
      if (!Array.isArray(rawBars) || rawBars.length < 2) return null;
      const parsed = [];
      const seen = new Set();
      for (const b of rawBars) {
        const tsSec = Math.floor(Number(b.tradeTimeinMills || 0) / 1000);
        const c = Number(b.close);
        if (!Number.isFinite(tsSec) || tsSec <= 0 || seen.has(tsSec) || !Number.isFinite(c) || c <= 0) continue;
        seen.add(tsSec);
        const o = Number.isFinite(Number(b.open)) && Number(b.open) > 0 ? Number(b.open) : c;
        const h = Number.isFinite(Number(b.high)) && Number(b.high) > 0 ? Number(b.high) : c;
        const l = Number.isFinite(Number(b.low)) && Number(b.low) > 0 ? Number(b.low) : c;
        const v = Number.isFinite(Number(b.volume)) ? Math.max(0, Math.round(Number(b.volume))) : 0;
        const tt = String(b.tradeTime || "");
        const hhmm = tt.length >= 12 ? Number(tt.slice(8, 12)) : null;
        const isExt = hhmm != null ? (hhmm < 930 || hhmm >= 1600 ? 1 : 0) : (barEtInfo(tsSec).isExt ? 1 : 0);
        parsed.push({
          t: tsSec,
          o: Number(o.toFixed(2)),
          h: Number(h.toFixed(2)),
          l: Number(l.toFixed(2)),
          c: Number(c.toFixed(2)),
          v,
          ext: isExt,
        });
      }
      parsed.sort((a, b) => a.t - b.t);
      if (cfg.aggSec > 0) {
        const byBucket = new Map();
        for (const b of parsed) {
          const bkt = Math.floor(b.t / cfg.aggSec) * cfg.aggSec;
          const cur = byBucket.get(bkt);
          if (!cur) {
            byBucket.set(bkt, { ...b, t: bkt });
          } else {
            if (b.h > cur.h) cur.h = b.h;
            if (b.l < cur.l) cur.l = b.l;
            cur.c = b.c;
            cur.v += b.v;
          }
        }
        return [...byBucket.values()];
      }
      return parsed;
    } catch {
      clearTimeout(timer);
      return null;
    }
  }

  const _ivFetchBusy = {};
  async function fetchLiveIntradaySeries(t, ivKey) {
    const sym = t?.symbol;
    if (!sym) return;
    const tech = (t.technical ||= {});
    const cache = (tech._ivCache ||= {});
    const busyKey = `${sym}:${ivKey}`;
    if (_ivFetchBusy[busyKey]) return;
    if (cache[ivKey] && (Date.now() - (cache[ivKey].ts || 0)) < 25000) return;

    const specMap = {
      "1m": { range: "5d", interval: "1m" },
      "5m": { range: "5d", interval: "5m" },
      "15m": { range: "1mo", interval: "15m" },
      "1H": { range: "6mo", interval: "60m" },
    };
    const spec = specMap[ivKey];
    if (!spec) return;

    _ivFetchBusy[busyKey] = true;
    try {
      // 1. Primary direct CORS-native CNBC consolidated bar feed (zero proxy, up-to-the-second Pre-Market/After-Hours + Regular)
      let bars = await fetchCnbcIntradayBars(sym, ivKey);
      let prevClose = Number(tech.prev_close_1d || 0);

      // 2. Fallback to Yahoo Finance via CORS gateway only if direct feed returned empty
      if (!bars || bars.length < 2) {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${spec.range}&interval=${spec.interval}&includePrePost=true`;
        const raw = await fetchViaCors(url, 5500);
        if (raw) {
          const parsed = JSON.parse(raw);
          const res0 = parsed?.chart?.result?.[0];
          const tsArr = res0?.timestamp || [];
          const q0 = res0?.indicators?.quote?.[0] || {};
          const meta = res0?.meta || {};
          prevClose = Number(meta.chartPreviousClose || meta.previousClose || prevClose || 0);
          const seen = new Set();
          bars = [];
          for (let i = 0; i < tsArr.length; i++) {
            const tsSec = Number(tsArr[i]);
            const c = Number(q0.close?.[i]);
            if (!Number.isFinite(tsSec) || seen.has(tsSec) || !Number.isFinite(c) || c <= 0) continue;
            seen.add(tsSec);
            const o = Number.isFinite(Number(q0.open?.[i])) && Number(q0.open[i]) > 0 ? Number(q0.open[i]) : c;
            const h = Number.isFinite(Number(q0.high?.[i])) && Number(q0.high[i]) > 0 ? Number(q0.high[i]) : c;
            const l = Number.isFinite(Number(q0.low?.[i])) && Number(q0.low[i]) > 0 ? Number(q0.low[i]) : c;
            const v = Number.isFinite(Number(q0.volume?.[i])) ? Math.max(0, Math.round(Number(q0.volume[i]))) : 0;
            const et = barEtInfo(tsSec);
            bars.push({
              t: tsSec,
              o: Number(o.toFixed(2)),
              h: Number(h.toFixed(2)),
              l: Number(l.toFixed(2)),
              c: Number(c.toFixed(2)),
              v,
              ext: et.isExt ? 1 : 0,
            });
          }
        }
      }

      if (bars && bars.length >= 2) {
        bars.sort((a, b) => a.t - b.t);
        cache[ivKey] = { ts: Date.now(), bars, prevClose };
        if (ivKey === "5m") {
          tech.series_1d = bars.slice(-260);
          if (!cache["15m"]?.bars?.length) {
            cache["15m"] = { ts: Date.now(), bars: aggregateBarsBySec(bars, 900), prevClose };
          }
        }
        if (state.view === "stock" && state.activeTicker === sym && (state.tvEffInterval === ivKey || (ivKey === "5m" && state.tvEffInterval === "15m")) && $("tvChart")) {
          mountInteractiveChart(t);
        }
      }
    } catch {} finally {
      _ivFetchBusy[busyKey] = false;
    }
  }

  function destroyInteractiveChart() {
    if (state.tvResizeObs) { state.tvResizeObs.disconnect(); state.tvResizeObs = null; }
    if (state.tvChart) { try { state.tvChart.remove(); } catch {} state.tvChart = null; }
    state.tvCandles = null;
    state.tvVol = null;
    state.tvUpdateLegend = null;
    state.tvControls = null;
  }

  function formatEtIntradayTime(tsSec, withDate = false) {
    try {
      const dt = new Date(Number(tsSec) * 1000);
      if (withDate) {
        return dt.toLocaleString("en-US", {
          timeZone: "America/New_York",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }) + " ET";
      }
      return dt.toLocaleTimeString("en-US", {
        timeZone: "America/New_York",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
    } catch {
      return String(tsSec);
    }
  }

  function barToIsoDate(barT) {
    if (typeof barT === "string") return barT.slice(0, 10);
    return barEtInfo(barT).iso;
  }

  function mountInteractiveChart(t, opts = {}) {
    const box = $("tvChart");
    if (!box) return;
    if (!window.LightweightCharts) {
      box.innerHTML = `<div class="loading-box"><div class="spinner"></div><p>Loading chart engine…</p></div>`;
      setTimeout(() => { if ($("tvChart") && window.LightweightCharts) { box.innerHTML = ""; mountInteractiveChart(t); } }, 600);
      return;
    }
    destroyInteractiveChart();
    box.innerHTML = "";

    const tech = t.technical || {};
    const hasAll = Array.isArray(tech.series_all) && tech.series_all.length > 5;
    const effIv = resolveEffectiveInterval(state.chartRange, state.chartInterval, hasAll);
    state.tvEffInterval = effIv;
    const isIntradayIv = effIv === "1m" || effIv === "5m" || effIv === "15m" || effIv === "1H";

    let data = [];
    let basePrevC = null;
    let useIntraday = false;

    if (isIntradayIv) {
      const ivEntry = tech._ivCache?.[effIv];
      let rawIntra = ivEntry?.bars?.length >= 2 ? ivEntry.bars : null;
      if (!rawIntra && effIv === "5m" && Array.isArray(tech.series_1d) && tech.series_1d.length >= 2) {
        rawIntra = tech.series_1d;
      } else if (!rawIntra && effIv === "15m" && Array.isArray(tech.series_1d) && tech.series_1d.length >= 4) {
        rawIntra = aggregateBarsBySec(tech.series_1d, 900);
      }
      if (!ivEntry?.bars?.length) {
        fetchLiveIntradaySeries(t, effIv);
      }
      if (!rawIntra || rawIntra.length < 2) {
        box.innerHTML = `<div class="loading-box" style="padding:48px 0"><div class="spinner"></div><p>Loading ${esc(effIv)} real-time bars…</p></div>`;
        return;
      }
      useIntraday = true;
      const seenTs = new Set();
      const clean = [];
      for (const b of rawIntra) {
        const tsNum = Number(b.t);
        if (!Number.isFinite(tsNum) || seenTs.has(tsNum) || !b.c || b.c <= 0) continue;
        seenTs.add(tsNum);
        clean.push({ ...b, t: tsNum });
      }
      clean.sort((a, b) => a.t - b.t);
      const withEt = clean.map((b) => {
        const et = barEtInfo(b.t, b.ext);
        return { ...b, etIso: et.iso, isExt: et.isExt };
      });
      // Find the latest Regular US session date (09:30–16:00 ET) and the prior day's Regular Close
      let latestRegIso = "";
      for (let i = withEt.length - 1; i >= 0; i--) {
        if (!withEt[i].isExt && withEt[i].etIso) {
          latestRegIso = withEt[i].etIso;
          break;
        }
      }
      let priorRegClose = 0;
      if (latestRegIso) {
        for (let i = withEt.length - 1; i >= 0; i--) {
          if (!withEt[i].isExt && withEt[i].etIso && withEt[i].etIso < latestRegIso) {
            priorRegClose = withEt[i].c;
            break;
          }
        }
      }
      const dailySer = tech.series || [];
      const factsRegClose = Number(tech.facts?.last_close || 0);
      const factsRegPct = Number(tech.facts?.change_1d_pct || 0);
      const derivedPrev = factsRegClose > 0 && Math.abs(100 + factsRegPct) > 1e-6
        ? Number((factsRegClose / (1 + factsRegPct / 100)).toFixed(2))
        : 0;
      basePrevC = priorRegClose || derivedPrev || Number(ivEntry?.prevClose || tech.prev_close_1d) || (dailySer.length >= 2 ? dailySer[dailySer.length - 2].c : (withEt[0]?.o || withEt[0]?.c || 0));
      data = withRollingSma(withEt).map((d, i) => {
        const prevC = state.chartRange === "1D" && basePrevC ? basePrevC : (i > 0 ? withEt[i - 1].c : d.o);
        const chg1d = prevC ? ((d.c - prevC) / prevC) * 100 : 0;
        return { ...d, prevC, chg1d, isIntraday: true, latestRegIso };
      });
    }

    if (!data.length) {
      // Build full-history daily, weekly, or monthly series (never truncated so user can pan/zoom across all dates!)
      useIntraday = false;
      const dailyRaw = Array.isArray(tech.series) ? tech.series : [];
      const weeklyRaw = Array.isArray(tech.series_all) ? tech.series_all : [];
      let rawFull = [];
      if (effIv === "1Mo" && weeklyRaw.length) {
        rawFull = aggregateMonthlyBars(weeklyRaw);
      } else if (effIv === "1W" && weeklyRaw.length) {
        rawFull = withRollingSma(weeklyRaw);
      } else if (dailyRaw.length && weeklyRaw.length) {
        // Prepend historical bars older than dailyRaw[0] so scrolling left on 1D candles seamlessly reaches IPO!
        const firstDailyIso = String(dailyRaw[0].t || "");
        const older = weeklyRaw.filter((b) => String(b.t || "") < firstDailyIso);
        rawFull = withRollingSma([...older, ...dailyRaw]);
      } else {
        rawFull = withRollingSma(dailyRaw.length ? dailyRaw : weeklyRaw);
      }
      // Deduplicate and sort ascending by YYYY-MM-DD
      const byIso = new Map();
      for (const b of rawFull) {
        if (b && b.t && b.c > 0) byIso.set(String(b.t).slice(0, 10), { ...b, t: String(b.t).slice(0, 10), isIntraday: false });
      }
      data = [...byIso.values()].sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
      if (!data.length) {
        box.innerHTML = `<div class="muted">No price history available.</div>`;
        return;
      }
    }

    state.tvIsIntraday = useIntraday;
    state.tvBarCount = data.length;
    const is1M = false;

    const dark = document.documentElement.dataset.theme !== "light";
    const css = getComputedStyle(document.documentElement);
    const textCol = css.getPropertyValue("--muted").trim() || "#8899b4";
    const gridCol = dark ? "rgba(148,163,184,0.11)" : "rgba(15,23,42,0.08)";
    const upCol = css.getPropertyValue("--green").trim() || "#22c55e";
    const dnCol = css.getPropertyValue("--red").trim() || "#f43f5e";
    const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const dayOfWeek = (iso) => {
      if (typeof iso !== "string") return new Date(Number(iso) * 1000).getUTCDay();
      const [y, m, d] = iso.split("-").map(Number);
      return new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay();
    };
    const daysBetween = (isoA, isoB) => {
      const [y1, m1, d1] = String(isoA).split("-").map(Number);
      const [y2, m2, d2] = String(isoB).split("-").map(Number);
      return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
    };

    const ov = state.chartOverlays;
    const timelinePoints = data.map((d) => {
      const wd = dayOfWeek(d.t);
      return { ...d, isClosed: false, wd, wdLabel: WEEKDAYS[wd] };
    });

    const LC = window.LightweightCharts;
    const wrapEl = $("tvChartWrap") || box.parentElement || box;
    const initW = Math.max(200, wrapEl.clientWidth || box.clientWidth || 300);
    const initH = Math.max(160, wrapEl.clientHeight || box.clientHeight || 270);
    const isNarrowMobile = window.innerWidth <= 540;
    const chart = LC.createChart(box, {
      width: initW,
      height: initH,
      layout: { background: { type: "solid", color: "transparent" }, textColor: textCol, fontSize: isNarrowMobile ? 10 : 11 },
      grid: {
        vertLines: { color: gridCol, visible: true },
        horzLines: { color: gridCol, visible: true },
      },
      crosshair: { mode: LC.CrosshairMode.Normal },
      kineticScroll: { touch: true, mouse: true },
      rightPriceScale: { borderColor: gridCol, scaleMargins: { top: 0.08, bottom: 0.2 }, autoScale: true },
      timeScale: {
        borderColor: gridCol,
        visible: !is1M,
        timeVisible: useIntraday,
        secondsVisible: false,
        rightOffset: 2,
        minBarSpacing: 0.03,
        fixLeftEdge: true,
        fixRightEdge: false,
        tickMarkFormatter: (time) => {
          if (typeof time === "number") {
            if (effIv === "15m" || effIv === "1H" || state.chartRange === "5D") {
              try {
                return new Date(time * 1000).toLocaleString("en-US", {
                  timeZone: "America/New_York",
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
                });
              } catch {}
            }
            return formatEtIntradayTime(time, false);
          }
          const s = typeof time === "string" ? time : `${time.year}-${String(time.month).padStart(2, "0")}-${String(time.day).padStart(2, "0")}`;
          const [y, m, d] = s.split("-").map(Number);
          if (effIv === "1Mo" || (state.chartRange === "ALL" && m === 1)) {
            return m === 1 ? String(y) : `${MONTHS[(m || 1) - 1]} '${String(y).slice(2)}`;
          }
          if (d <= 7 && (effIv === "1W" || state.chartRange === "5Y" || state.chartRange === "3Y")) {
            return `${MONTHS[(m || 1) - 1]} '${String(y).slice(2)}`;
          }
          return `${MONTHS[(m || 1) - 1]} ${d} '${String(y).slice(2)}`;
        },
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: { time: true, price: true },
        axisDoubleClickReset: { time: true, price: true },
        mouseWheel: true,
        pinch: true,
      },
    });
    state.tvChart = chart;

    const extUpCol = "#94a3b8";
    const extDnCol = "#64748b";
    const lv = tech.computed?.levels || {};
    const allSrLevels = [...(lv.support || []), ...(lv.resistance || [])].filter((x) => x && x.price != null && x.price > 0);
    const candles = chart.addCandlestickSeries({
      upColor: upCol,
      downColor: dnCol,
      borderUpColor: upCol,
      borderDownColor: dnCol,
      wickUpColor: upCol,
      wickDownColor: dnCol,
      borderVisible: true,
      wickVisible: true,
      autoscaleInfoProvider: ov.sr && !useIntraday ? (original) => {
        const res = original();
        if (!res || !res.priceRange || !allSrLevels.length) return res;
        let minV = res.priceRange.minValue;
        let maxV = res.priceRange.maxValue;
        // Gently include nearest S1/R1 if within 16% of visible candles so toggling S/R immediately frames nearby levels
        for (const x of allSrLevels) {
          if (x.role === "support" && x.price < minV && x.price >= minV * 0.84) minV = x.price * 0.992;
          if (x.role === "resistance" && x.price > maxV && x.price <= maxV * 1.16) maxV = x.price * 1.008;
        }
        return { ...res, priceRange: { minValue: minV, maxValue: maxV } };
      } : undefined,
    });
    candles.setData(timelinePoints.map((d) => {
      if (useIntraday && d.isExt) {
        const ec = d.c >= d.o ? extUpCol : extDnCol;
        return { time: d.t, open: d.o, high: d.h, low: d.l, close: d.c, color: ec, borderColor: ec, wickColor: ec };
      }
      return { time: d.t, open: d.o, high: d.h, low: d.l, close: d.c };
    }));
    state.tvCandles = candles;

    // Volume histogram at bottom — hide right-axis value badge so volume never collides with dollar prices
    const vol = chart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "vol",
      priceLineVisible: false,
      lastValueVisible: false,
    });
    chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    vol.setData(timelinePoints.map((d) => ({
      time: d.t,
      value: d.v,
      color: (useIntraday && d.isExt)
        ? "rgba(148,163,184,0.28)"
        : (d.c >= d.o ? "rgba(34,197,94,0.38)" : "rgba(244,63,94,0.38)"),
    })));
    state.tvVol = vol;

    if (useIntraday && state.chartRange === "1D" && basePrevC && basePrevC > 0) {
      candles.createPriceLine({
        price: basePrevC,
        color: "rgba(148, 163, 184, 0.55)",
        lineWidth: 1,
        lineStyle: LC.LineStyle.Dashed,
        axisLabelVisible: true,
        title: "Prev Close",
      });
    }
    if (useIntraday && state.chartRange === "1D" && tech.facts?.ext_price != null && tech.facts?.last_close > 0) {
      candles.createPriceLine({
        price: Number(tech.facts.last_close),
        color: "rgba(96, 165, 250, 0.5)",
        lineWidth: 1,
        lineStyle: LC.LineStyle.Dotted,
        axisLabelVisible: true,
        title: "At Close",
      });
    }
    const lineDefs = [
      ["sma20", "s20", "#f59e0b", "MA20"],
      ["sma50", "s50", "#3b82f6", "MA50"],
      ["sma200", "s200", "#a855f7", "MA200"],
    ];
    for (const [key, field, color, title] of lineDefs) {
      if (!ov[key]) continue;
      const pts = timelinePoints.filter((d) => d[field] != null).map((d) => ({ time: d.t, value: d[field] }));
      if (!pts.length) continue;
      const s = chart.addLineSeries({
        color,
        lineWidth: 1.8,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: true,
        crosshairMarkerRadius: 3,
        title,
      });
      s.setData(pts);
    }

    // Draw all structural S/R levels (S1–S3, R1–R3) + intraday session floor/ceiling on 1D/5D when structural levels are far away
    if (ov.sr) {
      for (const x of allSrLevels) {
        candles.createPriceLine({
          price: x.price,
          color: x.role === "support" ? upCol : dnCol,
          lineWidth: 1,
          lineStyle: LC.LineStyle.Dashed,
          axisLabelVisible: true,
          title: x.label || (x.role === "support" ? "Sup" : "Res"),
        });
      }
      if (useIntraday && timelinePoints.length >= 4) {
        const refP = Number(timelinePoints[timelinePoints.length - 1]?.c || tech.facts?.last_close || 0);
        const hasNearSup = allSrLevels.some((x) => x.role === "support" && refP > 0 && Math.abs(x.price - refP) / refP <= 0.03);
        const hasNearRes = allSrLevels.some((x) => x.role === "resistance" && refP > 0 && Math.abs(x.price - refP) / refP <= 0.03);
        const winPreview = (() => {
          if (state.chartRange === "1D") {
            const regIso = timelinePoints[timelinePoints.length - 1]?.latestRegIso || barToIsoDate(timelinePoints[timelinePoints.length - 1].t);
            const idx = timelinePoints.findIndex((b) => !b.isExt && b.etIso === regIso);
            return timelinePoints.slice(idx >= 0 ? idx : Math.max(0, timelinePoints.length - 78));
          }
          const cut = Number(timelinePoints[timelinePoints.length - 1].t) - 6 * 86400;
          const idx = timelinePoints.findIndex((b) => Number(b.t) >= cut);
          return timelinePoints.slice(idx >= 0 ? idx : Math.max(0, timelinePoints.length - 120));
        })();
        if (winPreview.length >= 2) {
          let intraLow = Infinity, intraHigh = -Infinity;
          for (const b of winPreview) {
            if (b.l > 0 && b.l < intraLow) intraLow = b.l;
            if (b.h > 0 && b.h > intraHigh) intraHigh = b.h;
          }
          const pfx = state.chartRange === "1D" ? "1D" : "5D";
          if (!hasNearSup && Number.isFinite(intraLow) && intraLow > 0) {
            candles.createPriceLine({
              price: intraLow,
              color: upCol,
              lineWidth: 1,
              lineStyle: LC.LineStyle.Dashed,
              axisLabelVisible: true,
              title: `${pfx} Sup`,
            });
          }
          if (!hasNearRes && Number.isFinite(intraHigh) && intraHigh > 0) {
            candles.createPriceLine({
              price: intraHigh,
              color: dnCol,
              lineWidth: 1,
              lineStyle: LC.LineStyle.Dashed,
              axisLabelVisible: true,
              title: `${pfx} Res`,
            });
          }
        }
      }
    }

    const dayOverlay = $("tvDayOverlay");
    const dayAxis = $("tvDayAxis");
    const dailyStrip = $("tvDailyStrip");

    const sync1MDayColumns = () => {
      if (!is1M || !state.tvChart || !dayOverlay || !dayAxis) return;
      const ts = state.tvChart.timeScale();
      const rightAxisW = state.tvChart.priceScale("right")?.width?.() || 58;
      const plotW = Math.max(100, box.clientWidth - rightAxisW);
      dayOverlay.style.right = `${rightAxisW}px`;
      dayOverlay.style.height = `${box.clientHeight}px`;
      dayAxis.style.paddingRight = `${rightAxisW}px`;

      const lr = ts.getVisibleLogicalRange();
      const i0 = Math.max(0, Math.floor((lr?.from ?? 0) - 1));
      const i1 = Math.min(timelinePoints.length - 1, Math.ceil((lr?.to ?? timelinePoints.length - 1) + 1));
      const visSlice = timelinePoints.slice(i0, i1 + 1);
      const coords = visSlice.map((d) => {
        const x = ts.timeToCoordinate(d.t);
        return { d, x: x != null ? Number(x) : null };
      }).filter((item) => item.x != null && item.x >= 0 && item.x <= plotW);

      if (!coords.length) return;

      const sepLines = [];
      let lastWkndPillX = -999;
      for (let i = 0; i < coords.length; i++) {
        const cur = coords[i];
        if (i > 0) {
          const prev = coords[i - 1];
          const midXNum = (prev.x + cur.x) / 2;
          const midX = midXNum.toFixed(1);
          const gapDays = daysBetween(prev.d.t, cur.d.t);
          if (gapDays >= 2) {
            const showPill = midXNum >= 26 && midXNum <= plotW - 26 && (midXNum - lastWkndPillX) >= 54;
            if (showPill) lastWkndPillX = midXNum;
            sepLines.push(
              `<div class="tv-day-sep wknd-sep" style="left:${midX}px">` +
                (showPill ? `<span class="wknd-pill" title="US Equity Markets Closed (Saturday–Sunday)">Sat–Sun</span>` : "") +
              `</div>`
            );
          } else {
            sepLines.push(`<div class="tv-day-sep" style="left:${midX}px"></div>`);
          }
        }
      }
      dayOverlay.innerHTML = sepLines.join("");

      const minGap = plotW < 440 ? 44 : 38;
      const edgePad = 20;
      const picked = [];
      let lastLabelX = -999;
      let prevMonthSeen = null;

      for (let idx = 0; idx < coords.length; idx++) {
        const { d, x } = coords[idx];
        const [, m, dayNum] = String(d.t).split("-").map(Number);
        const isMonthStart = prevMonthSeen !== null && m !== prevMonthSeen;
        prevMonthSeen = m;
        const isFirst = idx === 0;
        const isLast = idx === coords.length - 1;
        const clampedX = Math.max(edgePad, Math.min(plotW - edgePad, x));

        if (isFirst) {
          picked.push({ d, x: clampedX, m, dayNum, showMonth: true });
          lastLabelX = clampedX;
        } else if (isLast) {
          if (clampedX - lastLabelX >= minGap) {
            picked.push({ d, x: clampedX, m, dayNum, showMonth: picked[picked.length - 1]?.m !== m });
          } else if (picked.length > 1 && clampedX - picked[picked.length - 2].x >= minGap) {
            picked[picked.length - 1] = { d, x: clampedX, m, dayNum, showMonth: picked[picked.length - 2]?.m !== m };
          }
        } else if (clampedX - lastLabelX >= minGap) {
          const lastM = picked[picked.length - 1]?.m;
          picked.push({ d, x: clampedX, m, dayNum, showMonth: isMonthStart || lastM !== m });
          lastLabelX = clampedX;
        } else if (isMonthStart && picked.length > 1 && clampedX - picked[picked.length - 2].x >= minGap) {
          picked[picked.length - 1] = { d, x: clampedX, m, dayNum, showMonth: true };
          lastLabelX = clampedX;
        }
      }

      dayAxis.innerHTML = picked.map(({ d, x, m, dayNum, showMonth }) => {
        const mLabel = MONTHS[(m || 1) - 1];
        const topLabel = showMonth ? `${mLabel} ${dayNum}` : `${dayNum}`;
        const subLabel = d.wdLabel;
        const tip = `${d.t} (${d.wdLabel}): Close $${fmtNum(d.c)} (${fmtPct(d.chg1d, 2)})`;
        return `
          <div class="tv-day-tick" data-day="${esc(d.t)}" style="left:${x.toFixed(1)}px" title="${esc(tip)}">
            <span class="tv-day-num">${esc(topLabel)}</span>
            <span class="tv-day-mon">${esc(subLabel)}</span>
          </div>`;
      }).join("");
    };

    // Compute initial logical window for the selected timeframe while keeping 100% of history scrollable!
    const totalBars = timelinePoints.length;
    const computeInitialWindow = () => {
      if (totalBars <= 2) return { from: -0.5, to: totalBars - 0.2 };
      const rng = state.chartRange;
      if (rng === "ALL") return { from: -0.5, to: totalBars + 1 };

      if (useIntraday) {
        const lastTs = Number(timelinePoints[totalBars - 1].t);
        if (rng === "1D") {
          const targetRegIso = timelinePoints[totalBars - 1]?.latestRegIso || barToIsoDate(lastTs);
          const regOpenIdx = timelinePoints.findIndex((b) => !b.isExt && b.etIso === targetRegIso);
          if (regOpenIdx >= 0 && (totalBars - regOpenIdx) >= 4) {
            return { from: Math.max(-0.5, regOpenIdx - 0.5), to: totalBars + 2 };
          }
          const sameDayIdx = timelinePoints.findIndex((b) => barToIsoDate(b.t) === targetRegIso);
          if (sameDayIdx >= 0 && (totalBars - sameDayIdx) >= 6) {
            return { from: Math.max(-0.5, sameDayIdx - 0.5), to: totalBars + 2 };
          }
          const fb = effIv === "1m" ? 390 : effIv === "5m" ? 105 : effIv === "15m" ? 40 : 18;
          return { from: Math.max(-0.5, totalBars - fb), to: totalBars + 2 };
        }
        const dayMap = { "5D": 6, "1W": 8, "1M": 32, "3M": 93, "6M": 185, "YTD": 300, "1Y": 365, "3Y": 1095, "5Y": 1825 };
        const cutoffSec = lastTs - (dayMap[rng] || 6) * 86400;
        let idx = timelinePoints.findIndex((b) => Number(b.t) >= cutoffSec);
        if (idx < 0 || (totalBars - idx) < 8) idx = Math.max(0, totalBars - Math.min(totalBars, 24));
        return { from: Math.max(-0.5, idx - 0.5), to: totalBars + 1.5 };
      }

      const lastIso = barToIsoDate(timelinePoints[totalBars - 1].t);
      const [ly, lm, ld] = lastIso.split("-").map(Number);
      const lastUtc = Date.UTC(ly || 2026, (lm || 1) - 1, ld || 1);
      let cutoffIso = "";
      if (rng === "YTD") {
        cutoffIso = `${ly}-01-01`;
      } else {
        const calDays = {
          "1D": 5,
          "5D": 8,
          "1W": 9,
          "1M": 32,
          "3M": 93,
          "6M": 185,
          "1Y": 366,
          "3Y": 1096,
          "5Y": 1827,
        }[rng] || 93;
        cutoffIso = new Date(lastUtc - calDays * 86400000).toISOString().slice(0, 10);
      }
      let firstIdx = timelinePoints.findIndex((b) => barToIsoDate(b.t) >= cutoffIso);
      if (firstIdx < 0) firstIdx = Math.max(0, totalBars - 22);
      if (totalBars - firstIdx < 5) firstIdx = Math.max(0, totalBars - Math.min(totalBars, 12));
      return { from: Math.max(-0.5, firstIdx - 0.5), to: totalBars + 1.2 };
    };

    const scrubberEl = $("chartTimeScrubber");
    const spanBadgeEl = $("chartVisibleSpan");
    const dateJumpEl = $("chartDateJump");
    const floatingLatestBtn = $("chartFloatingLatestBtn");
    if (dateJumpEl && timelinePoints.length) {
      dateJumpEl.min = barToIsoDate(timelinePoints[0].t);
      dateJumpEl.max = barToIsoDate(timelinePoints[totalBars - 1].t);
      dateJumpEl.value = barToIsoDate(timelinePoints[totalBars - 1].t);
    }

    let syncingScrubber = false;
    const syncNavDock = () => {
      if (!state.tvChart || !timelinePoints.length) return;
      const lr = state.tvChart.timeScale().getVisibleLogicalRange();
      if (!lr) return;
      const iStart = Math.max(0, Math.min(totalBars - 1, Math.round(lr.from)));
      const iEnd = Math.max(0, Math.min(totalBars - 1, Math.round(lr.to)));
      const bStart = timelinePoints[iStart];
      const bEnd = timelinePoints[iEnd];
      if (spanBadgeEl && bStart && bEnd) {
        const lblA = useIntraday ? formatEtIntradayTime(bStart.t, true).replace(" ET", "") : bStart.t;
        const lblB = useIntraday ? formatEtIntradayTime(bEnd.t, true) : bEnd.t;
        spanBadgeEl.textContent = `${lblA} → ${lblB}`;
      }
      if (floatingLatestBtn) {
        floatingLatestBtn.classList.toggle("hidden", lr.to >= totalBars - 3);
      }
      if (scrubberEl && !syncingScrubber) {
        const span = Math.max(5, lr.to - lr.from);
        const maxFrom = Math.max(0.01, totalBars - span * 0.6);
        const ratio = Math.max(0, Math.min(1, (lr.from + 0.5) / maxFrom));
        scrubberEl.value = String(Math.round(ratio * 1000));
      }
      // Automatically toggle crisp candle borders off when zoomed out past 150 visible bars so wide views stay sharp
      const visCount = lr.to - lr.from;
      candles.applyOptions({ borderVisible: visCount <= 145 });
      if (is1M) sync1MDayColumns();
    };

    let preservedApplied = false;
    const applyRangeWindow = (usePreserved = false) => {
      if (!state.tvChart) return;
      const wNow = wrapEl.clientWidth || box.clientWidth;
      const hNow = wrapEl.clientHeight || box.clientHeight;
      if (wNow && hNow) {
        state.tvChart.applyOptions({ width: wNow, height: hNow });
      }
      state.tvChart.priceScale("right").applyOptions({ autoScale: true });
      const win = (usePreserved && opts.preserveRange && Number.isFinite(opts.preserveRange.from) && Number.isFinite(opts.preserveRange.to))
        ? opts.preserveRange
        : computeInitialWindow();
      try {
        state.tvChart.timeScale().setVisibleLogicalRange(win);
        if (usePreserved) preservedApplied = true;
      } catch {
        state.tvChart.timeScale().fitContent();
      }
      syncNavDock();
    };

    const zoomByFactor = (factor) => {
      if (!state.tvChart || totalBars < 3) return;
      const ts = state.tvChart.timeScale();
      const lr = ts.getVisibleLogicalRange() || computeInitialWindow();
      const curSpan = Math.max(4, lr.to - lr.from);
      const nextSpan = Math.max(6, Math.min(totalBars + 4, curSpan * factor));
      // Anchor zoom near right-center of current viewport
      const anchor = lr.from + curSpan * 0.72;
      let nextFrom = anchor - nextSpan * 0.72;
      let nextTo = nextFrom + nextSpan;
      if (nextTo > totalBars + 3) {
        nextTo = totalBars + 3;
        nextFrom = nextTo - nextSpan;
      }
      if (nextFrom < -0.5) {
        nextFrom = -0.5;
        nextTo = Math.min(totalBars + 3, nextFrom + nextSpan);
      }
      try { ts.setVisibleLogicalRange({ from: nextFrom, to: nextTo }); } catch {}
    };

    const panByFraction = (frac) => {
      if (!state.tvChart || totalBars < 3) return;
      const ts = state.tvChart.timeScale();
      const lr = ts.getVisibleLogicalRange() || computeInitialWindow();
      const span = Math.max(5, lr.to - lr.from);
      const delta = span * frac;
      let nextFrom = lr.from + delta;
      let nextTo = lr.to + delta;
      if (nextFrom < -0.5) {
        nextFrom = -0.5;
        nextTo = nextFrom + span;
      }
      if (nextTo > totalBars + 3) {
        nextTo = totalBars + 3;
        nextFrom = Math.max(-0.5, nextTo - span);
      }
      try { ts.setVisibleLogicalRange({ from: nextFrom, to: nextTo }); } catch {}
    };

    const jumpToLatest = () => {
      if (!state.tvChart || totalBars < 2) return;
      const ts = state.tvChart.timeScale();
      const lr = ts.getVisibleLogicalRange() || computeInitialWindow();
      const span = Math.max(8, Math.min(totalBars, lr.to - lr.from));
      state.tvChart.priceScale("right").applyOptions({ autoScale: true });
      try { ts.setVisibleLogicalRange({ from: Math.max(-0.5, totalBars - span + 1.2), to: totalBars + 1.2 }); } catch {}
    };

    const jumpToDate = (isoStr) => {
      if (!state.tvChart || !isoStr || !timelinePoints.length) return;
      let targetIdx = timelinePoints.findIndex((b) => barToIsoDate(b.t) >= isoStr);
      if (targetIdx < 0) targetIdx = totalBars - 1;
      const ts = state.tvChart.timeScale();
      const lr = ts.getVisibleLogicalRange() || computeInitialWindow();
      const span = Math.max(12, Math.min(totalBars, lr.to - lr.from));
      let nextFrom = targetIdx - span * 0.5;
      let nextTo = targetIdx + span * 0.5;
      if (nextFrom < -0.5) { nextFrom = -0.5; nextTo = nextFrom + span; }
      if (nextTo > totalBars + 2) { nextTo = totalBars + 2; nextFrom = Math.max(-0.5, nextTo - span); }
      state.tvChart.priceScale("right").applyOptions({ autoScale: true });
      try { ts.setVisibleLogicalRange({ from: nextFrom, to: nextTo }); } catch {}
      setLegend(timelinePoints[targetIdx]);
    };

    state.tvControls = { zoomByFactor, panByFraction, jumpToLatest, jumpToDate, reset: () => applyRangeWindow(false) };

    applyRangeWindow(true);
    requestAnimationFrame(() => applyRangeWindow(Boolean(opts.preserveRange && preservedApplied)));
    setTimeout(() => applyRangeWindow(Boolean(opts.preserveRange && preservedApplied)), 65);

    if ($("chartResetDockBtn")) $("chartResetDockBtn").onclick = () => applyRangeWindow(false);
    if ($("chartZoomInBtn")) $("chartZoomInBtn").onclick = () => zoomByFactor(0.68);
    if ($("chartZoomOutBtn")) $("chartZoomOutBtn").onclick = () => zoomByFactor(1.45);
    if (floatingLatestBtn) floatingLatestBtn.onclick = jumpToLatest;
    if (scrubberEl) {
      scrubberEl.oninput = () => {
        if (!state.tvChart || totalBars < 3) return;
        syncingScrubber = true;
        try {
          const ts = state.tvChart.timeScale();
          const lr = ts.getVisibleLogicalRange() || computeInitialWindow();
          const span = Math.max(6, Math.min(totalBars, lr.to - lr.from));
          const maxFrom = Math.max(0, totalBars - span * 0.6);
          const ratio = Number(scrubberEl.value) / 1000;
          const nextFrom = -0.5 + ratio * maxFrom;
          ts.setVisibleLogicalRange({ from: nextFrom, to: nextFrom + span });
        } catch {} finally {
          syncingScrubber = false;
        }
      };
    }
    if (dateJumpEl) {
      dateJumpEl.onchange = () => {
        if (dateJumpEl.value) jumpToDate(dateJumpEl.value);
      };
    }

    chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      requestAnimationFrame(syncNavDock);
    });

    const legend = $("tvLegend");
    const maLegend = $("tvMaLegend");
    const highlightDay = (dateStr) => {
      if (!is1M) return;
      dayAxis?.querySelectorAll(".tv-day-tick").forEach((el) => {
        el.classList.toggle("active", el.dataset.day === dateStr);
      });
      dailyStrip?.querySelectorAll(".daily-bar-cell").forEach((el) => {
        el.classList.toggle("active", el.dataset.day === dateStr);
      });
    };

    const setLegend = (d) => {
      if (!legend || !d) return;
      const chg = d.chg1d ?? 0;
      const timeLabel = typeof d.t === "number"
        ? formatEtIntradayTime(d.t, true).replace(" ET", "")
        : `${d.t}`;
      legend.innerHTML = `
        <span><strong>${esc(timeLabel)}</strong></span>
        <span>O ${fmtNum(d.o)}</span><span>H ${fmtNum(d.h)}</span><span>L ${fmtNum(d.l)}</span>
        <span>C <strong class="${clsPct(chg)}">${fmtNum(d.c)}</strong></span>
        <span class="${clsPct(chg)}"><strong>${fmtPct(chg)}</strong></span>`;
      if (maLegend) {
        const parts = [];
        if (ov.sma20) parts.push(`<span class="ma-val ma20">MA20 ${fmtNum(d.s20)}</span>`);
        if (ov.sma50) parts.push(`<span class="ma-val ma50">MA50 ${fmtNum(d.s50)}</span>`);
        if (ov.sma200) parts.push(`<span class="ma-val ma200">MA200 ${fmtNum(d.s200)}</span>`);
        maLegend.innerHTML = parts.join("");
        maLegend.classList.toggle("hidden", parts.length === 0);
      }
    };
    state.tvUpdateLegend = setLegend;
    const byTime = Object.fromEntries(timelinePoints.map((d) => [d.t, d]));

    setLegend(timelinePoints[totalBars - 1]);
    chart.subscribeCrosshairMove((p) => {
      if (!p || !p.time) { setLegend(timelinePoints[totalBars - 1]); return; }
      const key = typeof p.time === "number" || typeof p.time === "string"
        ? p.time
        : `${p.time.year}-${String(p.time.month).padStart(2, "0")}-${String(p.time.day).padStart(2, "0")}`;
      setLegend(byTime[key] || timelinePoints[totalBars - 1]);
    });

    box.ondblclick = () => applyRangeWindow(false);

    if (window.ResizeObserver) {
      let lastW = wrapEl.clientWidth;
      let lastH = wrapEl.clientHeight;
      state.tvResizeObs = new ResizeObserver(() => {
        const w = wrapEl.clientWidth;
        const h = wrapEl.clientHeight;
        if (state.tvChart && w && h) {
          const sizeChanged = Math.abs(w - lastW) > 2 || Math.abs(h - lastH) > 2;
          if (!sizeChanged) return;
          const prevRange = state.tvChart.timeScale().getVisibleLogicalRange();
          lastW = w;
          lastH = h;
          state.tvChart.applyOptions({ width: w, height: h });
          if (prevRange) {
            try { state.tvChart.timeScale().setVisibleLogicalRange(prevRange); } catch {}
          }
          syncNavDock();
        }
      });
      state.tvResizeObs.observe(wrapEl);
    }
  }

  // ---- EVENTS ----
  function wireEvents() {
    $("brandHome").onclick = (e) => {
      if (e.target.closest("#mobileStockBackBtn")) {
        e.stopPropagation();
        closeStockTab();
        return;
      }
      if (state.view !== "overview") setView("overview");
    };
    if ($("mobileStockBackBtn")) {
      $("mobileStockBackBtn").onclick = (e) => {
        e.stopPropagation();
        closeStockTab();
      };
    }
    if ($("backToOverview")) $("backToOverview").onclick = () => closeStockTab();
    $("viewAllScreenerBtn").onclick = () => setView("screener");
    if ($("viewAllNewsOverviewBtn")) $("viewAllNewsOverviewBtn").onclick = () => setView("breaking");
    if ($("viewAllFlowsOverviewBtn")) $("viewAllFlowsOverviewBtn").onclick = () => setView("smartmoney");
    const newsInp = $("newsSearchInput");
    if (newsInp) {
      newsInp.addEventListener("input", () => {
        state.breakingSearch = newsInp.value;
        renderBreaking();
      });
    }
    document.querySelectorAll("#newsTierBar .news-tier-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.breakingTier = btn.dataset.ntier || "all";
        document.querySelectorAll("#newsTierBar .news-tier-btn").forEach((b) => b.classList.toggle("active", b === btn));
        renderBreaking();
      });
    });

    document.querySelectorAll("#mainNav .nav-tab").forEach((btn) => {
      btn.onclick = () => setView(btn.dataset.view);
    });

    $("dateSelect").onchange = () => loadDate($("dateSelect").value);
    if ($("openMathGuideBtn")) $("openMathGuideBtn").onclick = openMathGuideModal;
    if ($("installAppBtn")) $("installAppBtn").onclick = openAppInstallModal;
    if ($("infoModalCloseBg")) $("infoModalCloseBg").onclick = closeInfoModal;

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
    });

    if ($("sectorSelect")) {
      $("sectorSelect").onchange = () => {
        state.activeSector = $("sectorSelect").value || null;
        renderScreener();
      };
    }

    $("filterBar").querySelectorAll(".chip[data-filter]").forEach((chip) => {
      chip.onclick = () => {
        state.filter = chip.dataset.filter;
        $("filterBar").querySelectorAll(".chip[data-filter]").forEach((c) => c.classList.toggle("active", c === chip));
        renderScreener();
      };
    });

    $("clearSectorChip").onclick = () => {
      state.activeSector = null;
      renderScreener();
    };

    $("mobileSortSelect").onchange = () => {
      const [k, d] = $("mobileSortSelect").value.split(":");
      state.sortKey = k;
      state.sortDir = Number(d);
      renderScreener();
    };

    document.querySelectorAll("#screenerTable th[data-sort]").forEach((th) => {
      th.onclick = () => {
        const key = th.dataset.sort;
        if (state.sortKey === key) state.sortDir *= -1;
        else { state.sortKey = key; state.sortDir = key === "symbol" || key === "sector" ? 1 : -1; }
        renderScreener();
      };
    });

    const inp = $("quickSearch");
    const dd = $("searchDropdown");
    const searchOverlay = $("searchOverlay");
    const openSearchBtn = $("openSearchBtn");
    const searchBackdrop = $("searchOverlayBackdrop");
    let searchActiveIdx = -1;

    const closeSearchOverlay = () => {
      if (!searchOverlay) return;
      searchOverlay.classList.add("hidden");
      inp.value = "";
      inp.blur();
    };

    const renderSearchRow = (h) => {
      const starred = isUserStarred(h.symbol);
      return `
        <div class="search-item" data-sym="${esc(h.symbol)}">
          <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><strong>${esc(h.symbol)}</strong> <span class="muted">${esc(h.name)}</span></span>
          <span class="search-item-right">
            <span class="price-pill ${clsPct(h.change_1d_pct)}" style="font-size:12px">$${fmtNum(h.close)} · ${fmtPct(h.change_1d_pct, 1)}</span>
            <button type="button" class="watch-star-btn ${starred ? "is-on" : ""}" data-search-star="${esc(h.symbol)}" aria-label="${starred ? "Remove from" : "Add to"} Watchlist">${starred ? "★" : "☆"}</button>
          </span>
        </div>
      `;
    };

    const renderSearchHits = (q) => {
      if (!state.summary) { dd.innerHTML = ""; return; }
      const tickers = state.summary.tickers || [];
      const bySym = Object.fromEntries(tickers.map((t) => [t.symbol, t]));
      searchActiveIdx = -1;

      if (!q) {
        const recentSyms = (state.recentTickers || []).filter((s) => bySym[s]);
        const recentHtml = recentSyms.length
          ? `
            <div class="search-recent-box">
              <div class="search-recent-hdr">
                <span>Recent</span>
                <button type="button" class="search-recent-clear" id="clearRecentSearchBtn">Clear</button>
              </div>
              <div class="search-recent-pills">
                ${recentSyms.map((sym) => {
                  const r = bySym[sym];
                  return `<button type="button" class="search-recent-pill" data-recent-sym="${esc(sym)}"><strong>${esc(sym)}</strong><span class="${clsPct(r.change_1d_pct)}">${fmtPct(r.change_1d_pct, 1)}</span></button>`;
                }).join("")}
              </div>
            </div>
          `
          : "";
        const savedRows = state.userWatchlist.map((s) => bySym[s]).filter(Boolean);
        const topMovers = [...tickers]
          .filter((t) => !isUserStarred(t.symbol))
          .sort((a, b) => (b.notable_score || 0) - (a.notable_score || 0))
          .slice(0, savedRows.length ? 6 : 8);

        dd.innerHTML =
          recentHtml +
          (savedRows.length ? `<div class="search-dd-hdr">Watchlist</div>` + savedRows.map(renderSearchRow).join("") : "") +
          `<div class="search-dd-hdr">${savedRows.length ? "Top Movers" : "Popular & Active"}</div>` +
          topMovers.map(renderSearchRow).join("");

        $("clearRecentSearchBtn")?.addEventListener("click", (e) => {
          e.stopPropagation();
          state.recentTickers = [];
          try { localStorage.removeItem("eq_recent_tickers_v1"); } catch {}
          renderSearchHits("");
        });
        dd.querySelectorAll("[data-recent-sym]").forEach((btn) => {
          btn.onclick = (e) => {
            e.stopPropagation();
            closeSearchOverlay();
            openStock(btn.dataset.recentSym);
          };
        });
      } else {
        const hits = tickers.filter((t) =>
          t.symbol.toLowerCase().includes(q) || (t.name || "").toLowerCase().includes(q)
        ).slice(0, 12);
        if (!hits.length) {
          dd.innerHTML = `<div class="muted" style="padding:14px">No matching tickers.</div>`;
          return;
        }
        dd.innerHTML = hits.map(renderSearchRow).join("");
      }

      dd.querySelectorAll("[data-search-star]").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          e.preventDefault();
          toggleUserWatchlist(btn.dataset.searchStar);
          renderSearchHits(inp.value.trim().toLowerCase());
        };
      });
      dd.querySelectorAll(".search-item").forEach((el) => {
        el.onclick = () => { closeSearchOverlay(); openStock(el.dataset.sym); };
      });
    };

    const openSearchOverlay = () => {
      if (!searchOverlay) return;
      searchOverlay.classList.remove("hidden");
      inp.value = "";
      renderSearchHits("");
      inp.focus();
      try { history.pushState({ ...currentHistoryState(), overlay: "search" }, "", location.href); } catch {}
    };

    openSearchBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      openSearchOverlay();
    });
    $("wlManageBtn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      openSearchOverlay();
    });
    syncWatchlistBadges();
    searchBackdrop?.addEventListener("click", closeSearchOverlay);

    inp.addEventListener("input", () => renderSearchHits(inp.value.trim().toLowerCase()));
    inp.addEventListener("keydown", (e) => {
      const items = [...dd.querySelectorAll(".search-item")];
      if (e.key === "ArrowDown" && items.length) {
        e.preventDefault();
        searchActiveIdx = (searchActiveIdx + 1) % items.length;
        items.forEach((el, i) => el.classList.toggle("active", i === searchActiveIdx));
        items[searchActiveIdx].scrollIntoView({ block: "nearest" });
      } else if (e.key === "ArrowUp" && items.length) {
        e.preventDefault();
        searchActiveIdx = (searchActiveIdx - 1 + items.length) % items.length;
        items.forEach((el, i) => el.classList.toggle("active", i === searchActiveIdx));
        items[searchActiveIdx].scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        const pick = (searchActiveIdx >= 0 ? items[searchActiveIdx] : items[0]);
        if (pick) { e.preventDefault(); pick.click(); }
      } else if (e.key === "Escape") {
        closeSearchOverlay();
      }
    });

    // Mobile Bottom Navigation & Swipe-Down Slide-Up More Sheet
    const moreSheet = $("mobileMoreSheet");
    const morePanel = $("mobileMorePanel") || moreSheet?.querySelector(".more-sheet-panel");
    const moreBackdrop = $("mobileMoreBackdrop");
    const openMoreSheet = () => {
      if (!moreSheet || !moreSheet.classList.contains("hidden")) return;
      if (morePanel) {
        morePanel.style.transition = "none";
        morePanel.style.transform = "translateY(100%)";
      }
      if (moreBackdrop) moreBackdrop.style.opacity = "0";
      moreSheet.classList.remove("hidden");
      requestAnimationFrame(() => {
        if (morePanel) {
          morePanel.style.transition = "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)";
          morePanel.style.transform = "translateY(0)";
        }
        if (moreBackdrop) {
          moreBackdrop.style.transition = "opacity 0.2s ease";
          moreBackdrop.style.opacity = "1";
        }
      });
      try { history.pushState({ ...currentHistoryState(), overlay: "more" }, "", location.href); } catch {}
    };
    const closeMoreSheet = (immediate = false) => {
      if (!moreSheet || moreSheet.classList.contains("hidden")) return;
      if (immediate || !morePanel) {
        moreSheet.classList.add("hidden");
        if (morePanel) morePanel.style.transform = "";
        if (moreBackdrop) moreBackdrop.style.opacity = "";
        return;
      }
      morePanel.style.transition = "transform 0.18s ease-in";
      morePanel.style.transform = "translateY(100%)";
      if (moreBackdrop) {
        moreBackdrop.style.transition = "opacity 0.18s ease";
        moreBackdrop.style.opacity = "0";
      }
      setTimeout(() => {
        moreSheet.classList.add("hidden");
        morePanel.style.transform = "";
        if (moreBackdrop) moreBackdrop.style.opacity = "";
      }, 185);
    };

    // Native swipe-down-to-dismiss gesture on More sheet (touch & pointer)
    if (morePanel) {
      let sheetStartY = 0;
      let sheetStartT = 0;
      let sheetDy = 0;
      let sheetDragging = false;

      const onDragStart = (y) => {
        sheetDragging = true;
        sheetStartY = y;
        sheetStartT = performance.now();
        sheetDy = 0;
        morePanel.style.transition = "none";
        if (moreBackdrop) moreBackdrop.style.transition = "none";
      };
      const onDragMove = (y) => {
        if (!sheetDragging) return;
        const dy = Math.max(0, y - sheetStartY);
        sheetDy = dy;
        morePanel.style.transform = `translateY(${dy}px)`;
        if (moreBackdrop) moreBackdrop.style.opacity = String(Math.max(0.15, 1 - dy / 300));
      };
      const onDragEnd = () => {
        if (!sheetDragging) return;
        sheetDragging = false;
        const dt = Math.max(1, performance.now() - sheetStartT);
        const velocity = sheetDy / dt;
        if (sheetDy > 60 || (sheetDy > 24 && velocity > 0.42)) {
          closeMoreSheet(false);
        } else {
          morePanel.style.transition = "transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)";
          morePanel.style.transform = "translateY(0)";
          if (moreBackdrop) {
            moreBackdrop.style.transition = "opacity 0.2s ease";
            moreBackdrop.style.opacity = "1";
          }
        }
      };

      morePanel.addEventListener("touchstart", (e) => {
        if (e.touches.length === 1) onDragStart(e.touches[0].clientY);
      }, { passive: true });
      morePanel.addEventListener("touchmove", (e) => {
        if (sheetDragging && e.touches.length === 1) {
          const dy = e.touches[0].clientY - sheetStartY;
          if (dy > 4) e.preventDefault();
          onDragMove(e.touches[0].clientY);
        }
      }, { passive: false });
      morePanel.addEventListener("touchend", onDragEnd, { passive: true });
      morePanel.addEventListener("touchcancel", onDragEnd, { passive: true });

      morePanel.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "touch") return;
        if (e.target.closest(".more-sheet-item")) return;
        onDragStart(e.clientY);
        try { morePanel.setPointerCapture(e.pointerId); } catch {}
      });
      morePanel.addEventListener("pointermove", (e) => {
        if (e.pointerType === "touch" || !sheetDragging) return;
        onDragMove(e.clientY);
      });
      morePanel.addEventListener("pointerup", (e) => {
        if (e.pointerType === "touch") return;
        onDragEnd();
      });
    }

    // Escape key & Full-Screen Chart keyboard navigation (+, -, ArrowLeft, ArrowRight, 0)
    window.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        if (state.chartFullscreen) {
          setChartFullscreen(false);
          return;
        }
        if (searchOverlay && !searchOverlay.classList.contains("hidden")) {
          closeSearchOverlay();
          return;
        }
        if ($("infoModal") && !$("infoModal").classList.contains("hidden")) {
          closeInfoModal();
        }
        return;
      }
      if (state.chartFullscreen && state.tvControls && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
        if (ev.key === "+" || ev.key === "=") { ev.preventDefault(); state.tvControls.zoomByFactor(0.68); }
        else if (ev.key === "-" || ev.key === "_") { ev.preventDefault(); state.tvControls.zoomByFactor(1.45); }
        else if (ev.key === "ArrowLeft") { ev.preventDefault(); state.tvControls.panByFraction(-0.35); }
        else if (ev.key === "ArrowRight") { ev.preventDefault(); state.tvControls.panByFraction(0.35); }
        else if (ev.key === "0") { ev.preventDefault(); state.tvControls.reset(); }
        else if (ev.key === "End") { ev.preventDefault(); state.tvControls.jumpToLatest(); }
      }
    });

    // Native Phone Back Button & Browser Back/Forward Support
    window.addEventListener("popstate", (ev) => {
      state.isPopping = true;
      try {
        // Close open overlays first
        if (state.chartFullscreen) {
          setChartFullscreen(false);
          return;
        }
        if (searchOverlay && !searchOverlay.classList.contains("hidden")) {
          closeSearchOverlay();
        }
        if (moreSheet && !moreSheet.classList.contains("hidden")) {
          moreSheet.classList.add("hidden");
        }
        if ($("infoModal") && !$("infoModal").classList.contains("hidden")) {
          closeInfoModal();
        }
        const st = ev.state;
        const params = new URLSearchParams(location.search);
        const ticker = (st && st.ticker) || params.get("ticker");
        const view = (st && st.view) || params.get("view") || (ticker ? "stock" : "overview");
        if (view === "stock" && ticker) {
          openStock(String(ticker).toUpperCase(), { fromHistory: true });
        } else {
          setView(view, { fromHistory: true });
        }
      } finally {
        state.isPopping = false;
      }
    });
    document.querySelectorAll("#mobileBottomNav .mnav-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.moreTrigger) {
          if (moreSheet?.classList.contains("hidden")) openMoreSheet();
          else closeMoreSheet();
        } else if (btn.dataset.view) {
          setView(btn.dataset.view);
        }
      });
    });
    $("mobileMoreBackdrop")?.addEventListener("click", closeMoreSheet);
    $("mobileMoreClose")?.addEventListener("click", closeMoreSheet);
    document.querySelectorAll("#mobileMoreSheet .more-sheet-item[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        closeMoreSheet();
        setView(btn.dataset.view);
      });
    });

    // Quick-Jump Section Bars (Overview & Flow)
    document.querySelectorAll(".quick-jump-bar .jump-pill[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = $(btn.dataset.jump);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    // Smart Scroll-Aware Top Bar (hides smoothly on scroll-down, reveals on scroll-up or near top) + Back-to-Top Button
    const scrollTopBtn = $("scrollTopBtn");
    const topbarEl = $("appTopbar") || document.querySelector(".topbar");
    {
      let ticking = false;
      let lastY = Math.max(0, window.scrollY || 0);
      window.addEventListener("scroll", () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          const y = Math.max(0, window.scrollY || 0);
          const dy = y - lastY;
          if (scrollTopBtn) {
            scrollTopBtn.classList.toggle("hidden", y < 360);
          }
          if (topbarEl) {
            const overlayOpen =
              Boolean(document.querySelector(".cselect-wrap.open")) ||
              (searchOverlay && !searchOverlay.classList.contains("hidden")) ||
              ($("authModal") && !$("authModal").classList.contains("hidden")) ||
              (moreSheet && !moreSheet.classList.contains("hidden")) ||
              state.chartFullscreen;
            if (y <= 36 || overlayOpen) {
              topbarEl.classList.remove("is-hidden");
            } else if (dy > 9 && y > 56) {
              topbarEl.classList.add("is-hidden");
            } else if (dy < -11) {
              topbarEl.classList.remove("is-hidden");
            }
          }
          lastY = y;
          ticking = false;
        });
      }, { passive: true });
      if (scrollTopBtn) {
        scrollTopBtn.addEventListener("click", () => {
          topbarEl?.classList.remove("is-hidden");
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
      }
    }

    // Native Pull-to-Refresh on iOS & Android PWAs (when at top of main views)
    {
      let ptrStartY = 0;
      let ptrStartX = 0;
      let ptrActive = false;
      let ptrReady = false;
      document.addEventListener("touchstart", (e) => {
        if (state.view === "stock" || state.chartFullscreen || e.touches.length !== 1) return;
        if (window.scrollY > 2) return;
        if (e.target.closest("#tvChart, .bubble-stage, .auth-modal, .modal, .more-sheet, .search-overlay")) return;
        ptrStartY = e.touches[0].clientY;
        ptrStartX = e.touches[0].clientX;
        ptrActive = true;
        ptrReady = false;
      }, { passive: true });
      document.addEventListener("touchmove", (e) => {
        if (!ptrActive || e.touches.length !== 1) return;
        const dy = e.touches[0].clientY - ptrStartY;
        const dx = Math.abs(e.touches[0].clientX - ptrStartX);
        if (dx > dy || dy < 0) { ptrActive = false; return; }
        if (dy > 78) ptrReady = true;
      }, { passive: true });
      document.addEventListener("touchend", () => {
        if (ptrActive && ptrReady) {
          showAppToast("Refreshing live quotes & news…");
          loadBreaking().catch(() => {});
          checkForNewerReport(true).catch(() => {});
        }
        ptrActive = false;
        ptrReady = false;
      }, { passive: true });
    }

    // Slide-down-to-close on Stock Detail View (pull down from top of page or drag handle)
    const stockViewEl = $("view-stock");
    const stockDragZone = $("stockDragZone");
    if (stockViewEl) {
      let sStartX = 0, sStartY = 0, sStartT = 0, sDy = 0, sDragging = false, sLocked = false;
      const beginSlide = (x, y) => {
        sDragging = true;
        sLocked = false;
        sStartX = x;
        sStartY = y;
        sStartT = performance.now();
        sDy = 0;
        stockViewEl.style.transition = "none";
      };
      const moveSlide = (y) => {
        if (!sDragging) return;
        const dy = Math.max(0, y - sStartY);
        sDy = dy;
        stockViewEl.style.transform = `translateY(${dy}px)`;
        stockViewEl.style.opacity = String(Math.max(0.25, 1 - dy / 380));
      };
      const endSlide = () => {
        if (!sDragging) return;
        sDragging = false;
        sLocked = false;
        const dt = Math.max(1, performance.now() - sStartT);
        const vel = sDy / dt;
        if (sDy > 72 || (sDy > 28 && vel > 0.48)) {
          stockViewEl.style.transition = "transform 0.18s ease-in, opacity 0.18s ease";
          stockViewEl.style.transform = "translateY(120px)";
          stockViewEl.style.opacity = "0";
          setTimeout(() => {
            stockViewEl.style.transition = "";
            stockViewEl.style.transform = "";
            stockViewEl.style.opacity = "";
            closeStockTab();
          }, 175);
        } else {
          stockViewEl.style.transition = "transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease";
          stockViewEl.style.transform = "";
          stockViewEl.style.opacity = "";
        }
      };

      stockViewEl.addEventListener("touchstart", (e) => {
        if (state.chartFullscreen || e.touches.length !== 1) return;
        const t = e.touches[0];
        // Preserve iOS left-edge swipe-back & horizontal pill/chart/network gestures
        if (t.clientX < 24) return;
        if (e.target.closest("#tvChart, .tv-toolbar-pro, .tv-overlay-bar, .bubble-stage, .cselect-menu, .quick-jump-bar, .pro-subtabs, .filter-bar-scroll")) return;
        const onHandle = Boolean(e.target.closest("#stockDragZone, .pro-hero"));
        if (window.scrollY <= 4 || onHandle) {
          beginSlide(t.clientX, t.clientY);
        }
      }, { passive: true });
      stockViewEl.addEventListener("touchmove", (e) => {
        if (!sDragging || e.touches.length !== 1) return;
        const rawDx = e.touches[0].clientX - sStartX;
        const rawDy = e.touches[0].clientY - sStartY;
        if (!sLocked) {
          if (Math.abs(rawDx) > Math.abs(rawDy) && Math.abs(rawDx) > 8) {
            sDragging = false;
            return;
          }
          if (rawDy <= 0) {
            sDragging = false;
            return;
          }
          if (rawDy > 8) sLocked = true;
        }
        if (sLocked) {
          e.preventDefault();
          moveSlide(e.touches[0].clientY);
        }
      }, { passive: false });
      stockViewEl.addEventListener("touchend", endSlide, { passive: true });
      stockViewEl.addEventListener("touchcancel", endSlide, { passive: true });

      if (stockDragZone) {
        stockDragZone.addEventListener("pointerdown", (e) => {
          if (e.pointerType === "touch") return;
          beginSlide(e.clientX, e.clientY);
          try { stockDragZone.setPointerCapture(e.pointerId); } catch {}
        });
        stockDragZone.addEventListener("pointermove", (e) => {
          if (e.pointerType === "touch" || !sDragging) return;
          moveSlide(e.clientY);
        });
        stockDragZone.addEventListener("pointerup", (e) => {
          if (e.pointerType === "touch") return;
          endSlide();
        });
      }
    }

    const closeModal = () => {
      closeInfoModal();
    };
    if ($("modalCloseBtn")) $("modalCloseBtn").onclick = closeModal;
    if ($("modalCloseBg")) $("modalCloseBg").onclick = closeModal;
    document.addEventListener("keydown", (e) => {
      const tag = (e.target && e.target.tagName || "").toLowerCase();
      const inInput = tag === "input" || tag === "textarea" || tag === "select";
      if (e.key === "/" && !inInput && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        openSearchOverlay();
        return;
      }
      if (e.key === "Escape") {
        if (searchOverlay && !searchOverlay.classList.contains("hidden")) {
          closeSearchOverlay();
        } else if (moreSheet && !moreSheet.classList.contains("hidden")) {
          closeMoreSheet();
        } else if ($("infoModal") && !$("infoModal").classList.contains("hidden")) {
          closeModal();
        } else if (state.view === "stock") {
          closeStockTab();
        }
      }
    });
  }

  // ---- HOVER & TOUCH TOOLTIPS FOR SCORES & TECHNICAL TERMS (Viewport-Safe on iOS, Android & Desktop) ----
  function initTooltips() {
    let backdropEl = document.querySelector(".tooltip-backdrop");
    if (!backdropEl) {
      backdropEl = document.createElement("div");
      backdropEl.className = "tooltip-backdrop hidden";
      document.body.appendChild(backdropEl);
    }
    let tipEl = document.querySelector(".floating-tooltip");
    if (!tipEl) {
      tipEl = document.createElement("div");
      tipEl.className = "floating-tooltip hidden";
      document.body.appendChild(tipEl);
    }

    const isMobileScreen = () => window.innerWidth <= 680 || window.matchMedia("(pointer: coarse)").matches;

    let activeTipTarget = null;
    const hideTip = () => {
      activeTipTarget = null;
      tipEl.classList.add("hidden");
      tipEl.classList.remove("mobile-sheet");
      backdropEl.classList.add("hidden");
    };

    state.refreshOpenTooltip = () => {
      if (!activeTipTarget || tipEl.classList.contains("hidden") || !document.body.contains(activeTipTarget)) return;
      const raw = activeTipTarget.getAttribute("data-tip");
      if (!raw) return;
      const [title, body] = raw.includes("|") ? raw.split("|", 2) : ["Definition", raw];
      tipEl.innerHTML = `<strong>${esc(title)}</strong><span>${esc(body)}</span>`;
    };

    backdropEl.addEventListener("click", (e) => {
      e.stopPropagation();
      hideTip();
    });
    tipEl.addEventListener("click", (e) => {
      e.stopPropagation();
      hideTip();
    });

    const showTip = (target, clientX, clientY, fromClick = false) => {
      const raw = target.getAttribute("data-tip");
      if (!raw) return;
      activeTipTarget = target;
      const [title, body] = raw.includes("|") ? raw.split("|", 2) : ["Definition", raw];
      tipEl.innerHTML = `<strong>${esc(title)}</strong><span>${esc(body)}</span>`;

      if (isMobileScreen() && fromClick) {
        tipEl.style.left = "";
        tipEl.style.top = "";
        tipEl.classList.add("mobile-sheet");
        tipEl.classList.remove("hidden");
        backdropEl.classList.remove("hidden");
        return;
      }

      tipEl.classList.remove("mobile-sheet");
      backdropEl.classList.add("hidden");
      tipEl.style.left = "12px";
      tipEl.style.top = "12px";
      tipEl.classList.remove("hidden");

      const rect = tipEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const left = Math.max(12, Math.min(vw - rect.width - 12, clientX - rect.width / 2));
      let top = clientY - rect.height - 14;
      if (top < 12) top = clientY + 18;
      if (top + rect.height > vh - 12) top = Math.max(12, vh - rect.height - 12);
      tipEl.style.left = `${left}px`;
      tipEl.style.top = `${top}px`;
    };

    document.addEventListener("mouseover", (e) => {
      if (isMobileScreen()) return;
      const el = e.target.closest("[data-tip]");
      if (el) {
        const r = el.getBoundingClientRect();
        showTip(el, r.left + r.width / 2, r.top, false);
      }
    });
    document.addEventListener("mouseout", (e) => {
      if (isMobileScreen()) return;
      if (e.target.closest("[data-tip]")) hideTip();
    });
    document.addEventListener("click", (e) => {
      if (e.target.closest(".floating-tooltip")) { hideTip(); return; }
      const el = e.target.closest("[data-tip]");
      const isDirectTipTrigger =
        el &&
        (e.target.classList.contains("tip-badge") ||
          el.classList.contains("scr-mk") ||
          el.classList.contains("scr-prob-edge") ||
          el.classList.contains("kv") ||
          el.classList.contains("kpi-label") ||
          el.classList.contains("score-badge") ||
          !el.closest("tr, .stock-card, .notable-card"));
      if (isDirectTipTrigger) {
        e.preventDefault();
        e.stopPropagation();
        const r = el.getBoundingClientRect();
        showTip(el, r.left + r.width / 2, r.top, true);
      } else {
        hideTip();
      }
    }, true);
    window.addEventListener("scroll", () => {
      if (!tipEl.classList.contains("mobile-sheet")) hideTip();
    }, { passive: true });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") hideTip(); });
  }

  // ---- NON-INTRUSIVE ONE-TIME INSTALL GUIDE ----
  function initAutoInstallPrompt() {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    if (isStandalone) return;
    try {
      if (localStorage.getItem("eq_install_dismissed") === "1") return;
    } catch {}

    const ua = navigator.userAgent || "";
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isInApp = /Telegram|FBAN|FBAV|Instagram|Line|MicroMessenger/i.test(ua);
    const appUrl = "https://esrasekerci.github.io/equity-dashboard/";

    let overlay = null;
    const closeOverlay = () => {
      try { localStorage.setItem("eq_install_dismissed", "1"); } catch {}
      if (overlay) { overlay.remove(); overlay = null; }
    };

    const renderOverlay = (hasNativePrompt) => {
      if (overlay) closeOverlay();
      overlay = document.createElement("div");
      overlay.className = "install-overlay";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");

      const stepsHtml = hasNativePrompt
        ? `<p class="install-modal-desc">Install the app directly to your device home screen for full-screen native access.</p>`
        : isIOS
          ? `<div class="install-steps">
               <div><strong>1.</strong> If opened inside Telegram, tap the <strong>Safari compass icon</strong> at the bottom-right first (Apple only allows app installs from Safari).</div>
               <div><strong>2.</strong> In Safari, tap the <strong>Share</strong> button (bottom bar) → scroll down → tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.</div>
             </div>`
          : isInApp
            ? `<div class="install-steps">
                 <div><strong>1.</strong> Tap the browser menu (<strong>⋯ / ⋮</strong>) and choose <strong>Open in Chrome</strong>.</div>
                 <div><strong>2.</strong> Tap <strong>Menu ⋮ → Install App</strong>.</div>
               </div>`
            : `<div class="install-steps">
                 <div><strong>1.</strong> Tap your browser menu (<strong>⋮</strong>) or address-bar install icon.</div>
                 <div><strong>2.</strong> Select <strong>Install App / Add to Home Screen</strong>.</div>
               </div>`;

      overlay.innerHTML = `
        <div class="install-overlay-bg" id="installOverlayBg"></div>
        <div class="install-modal-card">
          <div class="install-modal-hdr">
            <div>
              <div class="install-modal-eyebrow">${isIOS ? "iOS App Installation" : "App Installation"}</div>
              <h2 class="install-modal-title">Install the App</h2>
            </div>
            <button type="button" class="install-dismiss-btn hidden" id="autoInstallDismissBtn" aria-label="Close"></button>
          </div>
          ${stepsHtml}
          <div class="install-modal-actions">
            ${hasNativePrompt ? `<button type="button" class="btn-primary-accent install-modal-primary" id="autoInstallNowBtn">Install Now</button>` : ""}
            ${!hasNativePrompt && isIOS ? `<button type="button" class="btn-primary-accent install-modal-primary" id="copyIosLinkBtn">Copy Link to Open in Safari</button>` : ""}
            <button type="button" class="btn-secondary install-modal-secondary" id="autoInstallLaterBtn">Continue in Browser</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);

      overlay.querySelector("#installOverlayBg").onclick = closeOverlay;
      overlay.querySelector("#autoInstallDismissBtn").onclick = closeOverlay;
      overlay.querySelector("#autoInstallLaterBtn").onclick = closeOverlay;

      const copyBtn = overlay.querySelector("#copyIosLinkBtn");
      if (copyBtn) {
        copyBtn.onclick = () => {
          navigator.clipboard?.writeText(appUrl).catch(() => {});
          copyBtn.textContent = "✓ Link Copied — Paste in Safari";
        };
      }

      const nowBtn = overlay.querySelector("#autoInstallNowBtn");
      if (nowBtn) {
        nowBtn.onclick = async () => {
          if (!state.deferredInstallPrompt) return;
          state.deferredInstallPrompt.prompt();
          try {
            const choice = await state.deferredInstallPrompt.userChoice;
            if (choice && choice.outcome === "accepted") {
              closeOverlay();
            }
          } catch {}
          state.deferredInstallPrompt = null;
        };
      }
    };

    // Show the install screen immediately on page open when not running as an installed app
    renderOverlay(Boolean(state.deferredInstallPrompt));

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      renderOverlay(true);
    });

    window.addEventListener("appinstalled", () => {
      state.deferredInstallPrompt = null;
      closeOverlay();
    });
  }

  // ---- BOOT ----
  // ---- CUSTOM MINIMALIST DARK INLINE DROPDOWNS (Replaces OS Pop-Out <select>) ----
  function initCustomSelects() {
    let openWrap = null;
    let openMenu = null;

    const closeAll = () => {
      if (openWrap) openWrap.classList.remove("open");
      if (openMenu) openMenu.remove();
      openWrap = null;
      openMenu = null;
    };

    const syncLabel = (sel, btn) => {
      const lbl = btn.querySelector(".cselect-label");
      const opt = sel.options[sel.selectedIndex] || sel.options[0];
      if (lbl) lbl.textContent = opt ? opt.textContent : "Select";
      btn.parentElement.classList.toggle("hidden", sel.classList.contains("hidden"));
    };

    const enhanceOne = (sel) => {
      if (!sel || sel.dataset.cselectInit === "1") return;
      sel.dataset.cselectInit = "1";
      const wrap = document.createElement("div");
      wrap.className = "cselect-wrap" + (sel.classList.contains("hidden") ? " hidden" : "");
      sel.parentNode.insertBefore(wrap, sel);
      wrap.appendChild(sel);
      sel.classList.add("cselect-native");

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cselect-trigger";
      btn.innerHTML = `<span class="cselect-label"></span><svg class="cselect-chev" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`;
      wrap.appendChild(btn);

      const refresh = () => syncLabel(sel, btn);
      refresh();

      sel.addEventListener("change", refresh);
      const optObs = new MutationObserver(refresh);
      optObs.observe(sel, { childList: true, attributes: true, attributeFilter: ["class"] });

      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (openWrap === wrap) {
          closeAll();
          return;
        }
        closeAll();
        openWrap = wrap;
        wrap.classList.add("open");

        const menu = document.createElement("div");
        menu.className = "cselect-menu";
        const curVal = sel.value;
        menu.innerHTML = [...sel.options].map((o) => {
          const isSel = o.value === curVal;
          return `<button type="button" class="cselect-opt${isSel ? " selected" : ""}" data-val="${esc(o.value)}"><span>${esc(o.textContent)}</span>${isSel ? '<span class="cselect-check">✓</span>' : ""}</button>`;
        }).join("");
        document.body.appendChild(menu);
        openMenu = menu;

        const r = btn.getBoundingClientRect();
        const mw = Math.max(r.width, 180);
        menu.style.minWidth = `${Math.min(mw, window.innerWidth - 24)}px`;
        const mr = menu.getBoundingClientRect();
        let left = r.left;
        if (left + mr.width > window.innerWidth - 12) {
          left = Math.max(12, window.innerWidth - mr.width - 12);
        }
        let top = r.bottom + 6;
        if (top + mr.height > window.innerHeight - 16 && r.top - mr.height - 6 > 12) {
          top = r.top - mr.height - 6;
        }
        menu.style.left = `${left}px`;
        menu.style.top = `${top}px`;

        const selBtn = menu.querySelector(".cselect-opt.selected");
        if (selBtn) selBtn.scrollIntoView({ block: "nearest" });

        menu.querySelectorAll(".cselect-opt").forEach((ob) => {
          ob.addEventListener("click", (ev) => {
            ev.stopPropagation();
            const v = ob.dataset.val;
            closeAll();
            if (sel.value !== v) {
              sel.value = v;
              sel.dispatchEvent(new Event("change", { bubbles: true }));
            }
            refresh();
          });
        });
      });
    };

    const scanAll = () => {
      document.querySelectorAll("select.select-control").forEach(enhanceOne);
    };
    scanAll();

    const bodyObs = new MutationObserver(() => scanAll());
    bodyObs.observe(document.body, { childList: true, subtree: true });

    const onOutsideClose = (e) => {
      if (openMenu && !e.target.closest(".cselect-menu") && !e.target.closest(".cselect-wrap")) {
        closeAll();
      }
    };
    document.addEventListener("pointerdown", onOutsideClose, { passive: true });
    document.addEventListener("click", onOutsideClose);
    window.addEventListener("scroll", () => { if (openMenu) closeAll(); }, { passive: true });
    window.addEventListener("resize", () => { if (openMenu) closeAll(); }, { passive: true });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && openMenu) closeAll(); });
  }

  // ---- REAL-TIME PRICE & NEWS ENGINE (Dual-Layer: Cloud Snapshot + Browser Direct Stream) ----
  const CORS_GATEWAYS = [
    (u) => `https://corsproxy.io/?${encodeURIComponent(u)}`,
    (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
    (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
  ];

  async function fetchViaCors(targetUrl, timeoutMs = 5500) {
    for (const buildUrl of CORS_GATEWAYS) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(buildUrl(targetUrl), { signal: ctrl.signal, cache: "no-store" });
        clearTimeout(timer);
        if (res.ok) return await res.text();
      } catch {
        clearTimeout(timer);
      }
    }
    return null;
  }

  const US_MARKET_HOLIDAYS = new Set([
    // 2025
    "2025-01-01", "2025-01-20", "2025-02-17", "2025-04-18", "2025-05-26",
    "2025-06-19", "2025-07-04", "2025-09-01", "2025-11-27", "2025-12-25",
    // 2026
    "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25",
    "2026-06-19", "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
    // 2027
    "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31",
    "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24",
    // 2028
    "2028-01-01", "2028-01-17", "2028-02-21", "2028-04-14", "2028-05-29",
    "2028-06-19", "2028-07-04", "2028-09-04", "2028-11-23", "2028-12-25",
  ]);

  function usMarketSessionLabel() {
    try {
      const now = new Date();
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        weekday: "short",
        hour: "numeric",
        minute: "numeric",
        hour12: false,
      }).formatToParts(now);
      const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
      if (map.weekday === "Sat" || map.weekday === "Sun") return "MARKET CLOSED";
      const etIso = `${map.year}-${map.month}-${map.day}`;
      if (US_MARKET_HOLIDAYS.has(etIso)) return "MARKET CLOSED";
      const h = Number(map.hour || 0) % 24;
      const m = Number(map.minute || 0);
      const mins = h * 60 + m;
      if (mins >= 240 && mins < 570) return "PRE-MARKET";
      if (mins >= 570 && mins < 960) return "MARKET OPEN";
      if (mins >= 960 && mins < 1200) return "AFTER-HOURS";
      return "MARKET CLOSED";
    } catch {
      return "MARKET CLOSED";
    }
  }

  function lastValidNum(arr) {
    if (!Array.isArray(arr)) return null;
    for (let i = arr.length - 1; i >= 0; i--) {
      const v = Number(arr[i]);
      if (arr[i] != null && Number.isFinite(v) && v > 0) return v;
    }
    return null;
  }

  // ---- CLIENT-SIDE REAL-TIME DATABASE (IndexedDB: MarketRealtimeDB) ----
  const MarketRealtimeDB = (() => {
    let dbPromise = null;
    function open() {
      if (dbPromise) return dbPromise;
      if (typeof indexedDB === "undefined") return Promise.resolve(null);
      dbPromise = new Promise((resolve) => {
        try {
          const req = indexedDB.open("MarketRealtimeDB", 1);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains("snapshots")) db.createObjectStore("snapshots");
            if (!db.objectStoreNames.contains("ticks")) db.createObjectStore("ticks");
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
      return dbPromise;
    }
    async function saveSnapshot(quotes) {
      const db = await open();
      if (!db) return;
      try {
        const tx = db.transaction("snapshots", "readwrite");
        tx.objectStore("snapshots").put({ ts: Date.now(), quotes }, "latest");
      } catch {}
    }
    async function loadSnapshot() {
      const db = await open();
      if (!db) return null;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction("snapshots", "readonly");
          const req = tx.objectStore("snapshots").get("latest");
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
    }
    return { saveSnapshot, loadSnapshot };
  })();

  // Exact primary exchange mapping for instant 1-request 115-symbol real-time batch streaming
  const TV_EXCHANGE_MAP = {
    AAPL: "NASDAQ:AAPL", ABBV: "NYSE:ABBV", ADBE: "NASDAQ:ADBE", ADI: "NASDAQ:ADI", AEM: "NYSE:AEM",
    AG: "NYSE:AG", AIQ: "NASDAQ:AIQ", AMAT: "NASDAQ:AMAT", AMD: "NASDAQ:AMD", AMZN: "NASDAQ:AMZN",
    ANET: "NYSE:ANET", APLD: "NASDAQ:APLD", APP: "NASDAQ:APP", ARM: "NASDAQ:ARM", ASML: "NASDAQ:ASML",
    AVGO: "NASDAQ:AVGO", AXP: "NYSE:AXP", AXTI: "NASDAQ:AXTI", BA: "NYSE:BA", BAC: "NYSE:BAC",
    BE: "NYSE:BE", BLK: "NYSE:BLK", "BRK-B": "NYSE:BRK.B", CAT: "NYSE:CAT", CCJ: "NYSE:CCJ",
    CEG: "NASDAQ:CEG", CIFR: "NASDAQ:CIFR", COIN: "NASDAQ:COIN", CORZ: "NASDAQ:CORZ", COST: "NASDAQ:COST",
    CRM: "NYSE:CRM", CRWD: "NASDAQ:CRWD", CRWV: "NASDAQ:CRWV", CVX: "NYSE:CVX", DDOG: "NASDAQ:DDOG",
    DELL: "NYSE:DELL", ETN: "NYSE:ETN", FCX: "NYSE:FCX", FNV: "NYSE:FNV", FSLR: "NASDAQ:FSLR",
    GD: "NYSE:GD", GDX: "AMEX:GDX", GEV: "NYSE:GEV", GLD: "AMEX:GLD", GOOGL: "NASDAQ:GOOGL",
    GS: "NYSE:GS", HD: "NYSE:HD", HON: "NASDAQ:HON", ICLN: "NASDAQ:ICLN", IGV: "CBOE:IGV",
    INTC: "NASDAQ:INTC", INTU: "NASDAQ:INTU", IREN: "NASDAQ:IREN", ISRG: "NASDAQ:ISRG", ITA: "CBOE:ITA",
    JNJ: "NYSE:JNJ", JPM: "NYSE:JPM", KLAC: "NASDAQ:KLAC", KO: "NYSE:KO", LLY: "NYSE:LLY",
    LMT: "NYSE:LMT", LRCX: "NASDAQ:LRCX", MA: "NYSE:MA", MCD: "NYSE:MCD", META: "NASDAQ:META",
    MOD: "NYSE:MOD", MRK: "NYSE:MRK", MRVL: "NASDAQ:MRVL", MS: "NYSE:MS", MSFT: "NASDAQ:MSFT",
    MU: "NASDAQ:MU", NBIS: "NASDAQ:NBIS", NEE: "NYSE:NEE", NEM: "NYSE:NEM", NFLX: "NASDAQ:NFLX",
    NOC: "NYSE:NOC", NOW: "NYSE:NOW", NRG: "NYSE:NRG", NVDA: "NASDAQ:NVDA", NXPI: "NASDAQ:NXPI",
    OKLO: "NYSE:OKLO", ORCL: "NYSE:ORCL", OXY: "NYSE:OXY", PAAS: "NYSE:PAAS", PANW: "NASDAQ:PANW",
    PG: "NYSE:PG", PLTR: "NASDAQ:PLTR", QCOM: "NASDAQ:QCOM", QQQ: "NASDAQ:QQQ", RTX: "NYSE:RTX",
    SCCO: "NYSE:SCCO", SHOP: "NASDAQ:SHOP", SLB: "NYSE:SLB", SLV: "AMEX:SLV", SMCI: "NASDAQ:SMCI",
    SMH: "NASDAQ:SMH", SMR: "NYSE:SMR", SNOW: "NYSE:SNOW", SNPS: "NASDAQ:SNPS", SPOT: "NYSE:SPOT",
    SPY: "AMEX:SPY", TSLA: "NASDAQ:TSLA", TSM: "NYSE:TSM", TXN: "NASDAQ:TXN", UBER: "NYSE:UBER",
    UNH: "NYSE:UNH", V: "NYSE:V", VRT: "NYSE:VRT", VST: "NYSE:VST", WMT: "NASDAQ:WMT",
    WPM: "NYSE:WPM", WULF: "NASDAQ:WULF", XLE: "AMEX:XLE", XLF: "AMEX:XLF", XLK: "AMEX:XLK",
    XLP: "AMEX:XLP", XLU: "AMEX:XLU", XLV: "AMEX:XLV", XLY: "AMEX:XLY", XOM: "NYSE:XOM",
  };

  function recomputeLiveDerivedRow(row) {
    if (!row || !(row.close > 0)) return;
    if (!row._baseClose && row.close > 0) {
      row._baseClose = row.close;
      row._baseMcap = row.market_cap || null;
      if (row.volume > 0 && row.vol_ratio_20d > 0) {
        row._avgVol20d = row.volume / row.vol_ratio_20d;
      }
      if (row.target_upside_pct != null && Number.isFinite(Number(row.target_upside_pct))) {
        row._impliedTarget = row.close * (1 + Number(row.target_upside_pct) / 100);
      }
    }
    if (row._baseClose && row._baseMcap) {
      row.market_cap = Math.round(row._baseMcap * (row.close / row._baseClose));
    }
    if (row._avgVol20d && row._avgVol20d > 0 && row.volume > 0 && row.is_reg_open !== false) {
      row.vol_ratio_20d = Number((row.volume / row._avgVol20d).toFixed(2));
    }
    if (row._impliedTarget && row._impliedTarget > 0) {
      row.target_upside_pct = Number((((row._impliedTarget - row.close) / row.close) * 100).toFixed(2));
    }
    if (row.s1 && row.s1.price > 0) {
      row.s1.distance_pct = Number((((row.s1.price - row.close) / row.close) * 100).toFixed(2));
    }
    if (row.r1 && row.r1.price > 0) {
      row.r1.distance_pct = Number((((row.r1.price - row.close) / row.close) * 100).toFixed(2));
    }
    const bd = row.notable_bd;
    if (bd && bd.terms && bd.atr_pct > 0 && row.change_1d_pct != null) {
      const zAtr = Number(Math.min(3.0, Math.abs(Number(row.change_1d_pct)) / Number(bd.atr_pct)).toFixed(2));
      const ptsVolZ = zAtr >= 1.0 ? Number((12.0 * zAtr).toFixed(1)) : 0;
      bd.z_atr = zAtr;
      bd.terms.vol_z = ptsVolZ;
      if (row.vol_ratio_20d != null && row.vol_ratio_20d > 0) {
        bd.rvol_20d = row.vol_ratio_20d;
        bd.terms.rvol = row.vol_ratio_20d > 1.3 ? Number((8.0 * (Math.min(3.0, row.vol_ratio_20d) - 1.0)).toFixed(1)) : 0;
      }
      const tm = bd.terms;
      const tot = Math.min(100, Number((
        ptsVolZ + (tm.rvol || 0) + (tm.pattern || 0) + (tm.rsi_extreme || 0) +
        (tm.news || 0) + (tm.sec || 0) + (tm.insider || 0) + (tm.earnings || 0)
      ).toFixed(1)));
      bd.total = tot;
      row.notable_score = tot;
    }
  }

  function extractTipRaw(r) {
    const bd = r?.notable_bd || r?.notable?.breakdown;
    if (!bd || !bd.terms) return GLOSSARY.notable_score;
    const tm = bd.terms;
    const parts = [];
    if (tm.vol_z > 0) parts.push(`Price move (${bd.z_atr}x daily range: +${tm.vol_z})`);
    if (tm.rvol > 0) parts.push(`Volume surge (${bd.rvol_20d}x avg: +${tm.rvol})`);
    if (tm.pattern > 0) parts.push(`Chart breakout/pattern (+${tm.pattern})`);
    if (tm.rsi_extreme > 0) parts.push(`Extreme RSI (+${tm.rsi_extreme})`);
    if (tm.news > 0) parts.push(`News activity (+${tm.news})`);
    if (tm.sec > 0) parts.push(`SEC filing (+${tm.sec})`);
    if ((tm.insider || 0) + (tm.earnings || 0) > 0) parts.push(`Insider/Earnings (+${(tm.insider || 0) + (tm.earnings || 0)})`);
    const summary = parts.length ? `Driven today by: ${parts.join(" · ")}.` : "Normal daily activity today.";
    return `Notable Score: ${fmtNum(bd.total, 1)} / 100|Measures how unusually active ${r.symbol} is today. ${summary}`;
  }

  function renderExtMiniHtml(r) {
    if (!r || r.ext_price == null || !r.ext_label) return "";
    const tag = r.ext_label === "Pre-Market" ? "PM" : "AH";
    return `<div class="ext-mini-line"><span class="muted">${tag} $${fmtNum(r.ext_price)}</span> <span class="${clsPct(r.ext_change_pct)}">${fmtPct(r.ext_change_pct, 2)}</span></div>`;
  }

  function applyLiveQuotesMap(quotes) {
    if (!quotes || !state.summary) return;
    const tList = state.summary.tickers || [];
    let changed = false;
    let adv = 0, dec = 0;
    const rets = [];
    const secRets = {};

    for (const row of tList) {
      const q = quotes[row.symbol];
      if (q && q.close != null && Number.isFinite(Number(q.close)) && Number(q.close) > 0) {
        const newClose = Number(Number(q.close).toFixed(2));
        const newChgUsd = q.change_1d_usd != null && Number.isFinite(Number(q.change_1d_usd))
          ? Number(Number(q.change_1d_usd).toFixed(2))
          : row.change_1d_usd;
        const newChg = q.change_1d_pct != null && Number.isFinite(Number(q.change_1d_pct))
          ? Number(Number(q.change_1d_pct).toFixed(2))
          : row.change_1d_pct;
        const newExtP = q.ext_price != null && Number.isFinite(Number(q.ext_price)) && Number(q.ext_price) > 0
          ? Number(Number(q.ext_price).toFixed(2))
          : null;
        const newExtUsd = newExtP != null && q.ext_change_usd != null && Number.isFinite(Number(q.ext_change_usd))
          ? Number(Number(q.ext_change_usd).toFixed(2))
          : (newExtP != null ? Number((newExtP - newClose).toFixed(2)) : null);
        const newExtC = q.ext_change_pct != null && Number.isFinite(Number(q.ext_change_pct))
          ? Number(Number(q.ext_change_pct).toFixed(2))
          : null;
        const newExtL = newExtP != null ? (q.ext_label || null) : null;

        if (row.close !== newClose || row.change_1d_pct !== newChg || row.ext_price !== newExtP || row.ext_change_pct !== newExtC) {
          changed = true;
        }
        row.close = newClose;
        row.change_1d_usd = newChgUsd;
        row.change_1d_pct = newChg;
        row.ext_price = newExtP;
        row.ext_change_usd = newExtUsd;
        row.ext_change_pct = newExtC;
        row.ext_label = newExtL;
        row.is_reg_open = Boolean(q.is_reg_open);
        if (q.last_bar) row.last_bar = q.last_bar;
        if (q.open) row.open = Number(q.open);
        if (q.high) row.high = Number(q.high);
        if (q.low) row.low = Number(q.low);
        if (q.volume) row.volume = Number(q.volume);
        if (q.dollar_volume_usd && Number(q.dollar_volume_usd) > 0) {
          row.dollar_volume_usd = Number(q.dollar_volume_usd);
        }
        recomputeLiveDerivedRow(row);
        const cached = state.tickerCache[`${state.date}:${row.symbol}`];
        if (cached) {
          if (cached.notable && row.notable_bd) {
            cached.notable.score = row.notable_score;
            cached.notable.breakdown = row.notable_bd;
          }
          if (cached.fundamentals?.valuation && row.market_cap) {
            cached.fundamentals.valuation.market_cap = row.market_cap;
          }
          if (cached.fundamentals?.derived && row.target_upside_pct != null) {
            cached.fundamentals.derived.target_mean_vs_price_pct = row.target_upside_pct;
          }
          syncTickerBundleWithLiveRow(cached);
        }
      }
      if (row.change_1d_pct != null) {
        const c = Number(row.change_1d_pct);
        rets.push(c);
        if (c > 0) adv++;
        else if (c < 0) dec++;
        (secRets[row.sector || "other"] ||= []).push(c);
      }
    }

    // Keep Network nodes/links and Smart Money flow items 100% synchronized with live ticker prices
    const bySymLive = Object.fromEntries(tList.map((r) => [r.symbol, r]));
    evaluatePriceAlerts(bySymLive);
    for (const n of state.summary.network?.nodes || []) {
      const lr = bySymLive[n.symbol];
      if (lr) { n.close = lr.close; n.change_1d_pct = lr.change_1d_pct; }
    }
    const lbs = state.summary.network?.links_by_symbol || {};
    for (const lst of Object.values(lbs)) {
      for (const link of lst || []) {
        const lr = bySymLive[link.symbol];
        if (lr) { link.close = lr.close; link.change_1d_pct = lr.change_1d_pct; }
      }
    }
    for (const vfItem of state.summary.smart_money?.volume_flow || []) {
      const lr = bySymLive[vfItem.symbol];
      if (lr) {
        vfItem.close = lr.close;
        vfItem.change_1d_pct = lr.change_1d_pct;
        vfItem.flow = (lr.change_1d_pct ?? 0) >= 0 ? "Accumulation" : "Distribution";
        if (lr.dollar_volume_usd > 0) vfItem.dollar_volume_usd = lr.dollar_volume_usd;
        if (lr.vol_ratio_20d > 0) vfItem.vol_ratio_20d = lr.vol_ratio_20d;
      }
    }
    for (const siItem of state.summary.smart_money?.short_interest || []) {
      const lr = bySymLive[siItem.symbol];
      if (lr) { siItem.change_1d_pct = lr.change_1d_pct; }
    }

    if (rets.length && state.summary.breadth) {
      state.summary.breadth.advancers = adv;
      state.summary.breadth.decliners = dec;
      state.summary.breadth.unchanged = Math.max(0, tList.length - adv - dec);
      state.summary.breadth.avg_ret_1d = Number((rets.reduce((a, b) => a + b, 0) / rets.length).toFixed(2));
    }

    const hm = state.summary.heatmap || {};
    if (quotes.SPY && quotes.SPY.change_1d_pct != null) {
      const spyNext = Number(Number(quotes.SPY.change_1d_pct).toFixed(2));
      if (hm.spy_ret_1d !== spyNext) changed = true;
      hm.spy_ret_1d = spyNext;
    }
    for (const tile of hm.sectors || []) {
      if (tile.etf && quotes[tile.etf] && quotes[tile.etf].change_1d_pct != null) {
        const etfNext = Number(Number(quotes[tile.etf].change_1d_pct).toFixed(2));
        if (tile.etf_ret_1d !== etfNext) changed = true;
        tile.etf_ret_1d = etfNext;
      }
      const sr = secRets[tile.sector];
      if (sr && sr.length) {
        tile.avg_ret_1d = Number((sr.reduce((a, b) => a + b, 0) / sr.length).toFixed(2));
      }
    }

    if (!changed) return;

    // 1. Patch Overview KPI cards (SPY 1D & Breadth) and Sector Heatmap tiles in place
    const kpiCards = document.querySelectorAll("#kpiStrip .kpi-card");
    if (kpiCards.length >= 2) {
      const spyValEl = kpiCards[0].querySelector(".kpi-val");
      if (spyValEl && hm.spy_ret_1d != null) {
        spyValEl.className = `kpi-val ${clsPct(hm.spy_ret_1d)}`;
        spyValEl.textContent = fmtPct(hm.spy_ret_1d);
      }
      const br = state.summary.breadth || {};
      const brValEl = kpiCards[1].querySelector(".kpi-val");
      const brSubEl = kpiCards[1].querySelector(".kpi-sub");
      const brUpEl = kpiCards[1].querySelector(".breadth-up");
      const brDnEl = kpiCards[1].querySelector(".breadth-dn");
      if (brValEl) {
        brValEl.className = `kpi-val ${clsPct(br.avg_ret_1d)}`;
        brValEl.textContent = `${br.advancers ?? 0}↑ / ${br.decliners ?? 0}↓`;
      }
      if (brSubEl) brSubEl.textContent = `Avg 1D: ${fmtPct(br.avg_ret_1d)}`;
      if (brUpEl && brDnEl) {
        const tot = Math.max(1, (br.advancers ?? 0) + (br.decliners ?? 0));
        const pct = Math.round(((br.advancers ?? 0) / tot) * 100);
        brUpEl.style.width = `${pct}%`;
        brDnEl.style.width = `${100 - pct}%`;
      }
    }
    document.querySelectorAll("#sectorHeatmap .heat-tile[data-sector]").forEach((el) => {
      const sec = (hm.sectors || []).find((s) => s.sector === el.dataset.sector);
      if (!sec) return;
      const r = sec.avg_ret_1d != null ? sec.avg_ret_1d : sec.etf_ret_1d;
      const intensity = Math.min(0.28, Math.max(0.08, Math.abs(r || 0) / 28));
      el.style.background = r > 0 ? `rgba(34, 197, 94, ${intensity})` : r < 0 ? `rgba(244, 63, 94, ${intensity})` : "var(--bg-card)";
      const retEl = el.querySelector(".heat-ret");
      const etfEl = el.querySelector(".muted");
      if (retEl) {
        retEl.className = `heat-ret ${clsPct(r)}`;
        retEl.textContent = fmtPct(r);
      }
      if (etfEl && sec.etf_ret_1d != null) {
        etfEl.textContent = `ETF ${fmtPct(sec.etf_ret_1d, 1)}`;
      }
    });

    // 2. Patch Screener table, mobile cards & cohort meta in place
    if ($("screenerCohortMeta")) {
      const fRows = getFilteredRows();
      if ($("screenerCount")) $("screenerCount").textContent = `${fRows.length} stocks`;
      const upCnt = fRows.filter((r) => (r.change_1d_pct ?? 0) > 0).length;
      const dnCnt = fRows.filter((r) => (r.change_1d_pct ?? 0) < 0).length;
      const fRets = fRows.map((r) => r.change_1d_pct).filter((v) => v != null && Number.isFinite(Number(v)));
      const avgRet = fRets.length ? fRets.reduce((a, b) => a + b, 0) / fRets.length : null;
      $("screenerCohortMeta").innerHTML = fRows.length
        ? `<span class="pos">${upCnt}↑</span> <span class="neg">${dnCnt}↓</span>${avgRet != null ? ` · Avg <strong class="${clsPct(avgRet)}">${fmtPct(avgRet, 2)}</strong>` : ""}`
        : "No matches";
    }
    document.querySelectorAll("#screenerBody tr[data-sym]").forEach((tr) => {
      const r = bySymLive[tr.dataset.sym];
      if (!r) return;
      const cells = tr.querySelectorAll("td");
      if (cells[2]) cells[2].innerHTML = `<strong>$${fmtNum(r.close)}</strong>${renderExtMiniHtml(r)}`;
      if (cells[3]) {
        cells[3].className = `num ${clsPct(r.change_1d_pct)}`;
        cells[3].innerHTML = `<strong>${fmtPct(r.change_1d_pct)}</strong>`;
      }
      if (cells[4]) {
        const sb = cells[4].querySelector(".score-badge");
        if (sb) {
          sb.textContent = fmtNum(r.notable_score, 1);
          sb.setAttribute("data-tip", extractTipRaw(r));
        }
      }
      if (cells[8]) {
        const s1Txt = r.s1 ? `S ${fmtPct(r.s1.distance_pct, 1)}` : "—";
        const r1Txt = r.r1 ? `R ${fmtPct(r.r1.distance_pct, 1)}` : "—";
        cells[8].innerHTML = `<span class="muted">${s1Txt} / ${r1Txt}</span>`;
      }
    });
    document.querySelectorAll("#screenerCards .stock-card[data-sym]").forEach((card) => {
      const r = bySymLive[card.dataset.sym];
      if (!r) return;
      const pCol = card.querySelector(".scr-price-col");
      if (pCol) {
        pCol.innerHTML = `
          <div class="scr-price">$${fmtNum(r.close)}</div>
          <span class="price-pill ${clsPct(r.change_1d_pct)}" style="font-size:11.5px;padding:2px 6px">${fmtPct(r.change_1d_pct)}</span>
          ${renderExtMiniHtml(r)}
        `;
      }
      const firstM = card.querySelector(".scr-metrics-row .scr-m");
      if (firstM) {
        const mk = firstM.querySelector(".scr-mk");
        const mv = firstM.querySelector(".scr-mv");
        if (mk) mk.setAttribute("data-tip", extractTipRaw(r));
        if (mv) mv.textContent = fmtNum(r.notable_score, 0);
      }
    });
    renderOverviewWatchlist();
    renderNotableMoversGrid();
    renderOverviewFlows();

    // Patch open Sector Explorer pop-out modal & open Search Spotlight if visible
    if (state.openSectorModalKey && $("infoModal") && !$("infoModal").classList.contains("hidden")) {
      const secObj = (hm.sectors || []).find((s) => s.sector === state.openSectorModalKey);
      const subEl = $("sectorModalSub");
      if (secObj && subEl) {
        subEl.innerHTML = `Benchmark ETF: <strong>${esc(secObj.etf || "—")}</strong> (${fmtPct(secObj.etf_ret_1d, 2)} 1D) · Equal-Weighted Avg 1D: <strong class="${clsPct(secObj.avg_ret_1d)}">${fmtPct(secObj.avg_ret_1d, 2)}</strong>`;
      }
      document.querySelectorAll("#sectorModalCards .rel-conn-card[data-sec-open]").forEach((card) => {
        const r = bySymLive[card.dataset.secOpen];
        if (!r) return;
        const mcapEl = card.querySelector(".modal-mcap");
        if (mcapEl && r.market_cap) mcapEl.textContent = fmtCap(r.market_cap);
        const pCol = card.querySelector(".modal-price-col");
        if (pCol) {
          pCol.innerHTML = `<div style="font-weight:800;font-size:15px">$${fmtNum(r.close)}</div><span class="price-pill ${clsPct(r.change_1d_pct)}" style="font-size:12px">${fmtPct(r.change_1d_pct)}</span>${renderExtMiniHtml(r)}`;
        }
        const stEl = card.querySelector(".modal-score-tip");
        const svEl = card.querySelector(".modal-score-val");
        if (stEl) stEl.setAttribute("data-tip", extractTipRaw(r));
        if (svEl) svEl.textContent = fmtNum(r.notable_score, 1);
      });
    }
    if ($("searchOverlay") && !$("searchOverlay").classList.contains("hidden")) {
      document.querySelectorAll("#searchDropdown .search-item[data-sym]").forEach((el) => {
        const r = bySymLive[el.dataset.sym];
        const pill = el.querySelector(".price-pill");
        if (r && pill) {
          pill.className = `price-pill ${clsPct(r.change_1d_pct)}`;
          pill.textContent = `$${fmtNum(r.close)} · ${fmtPct(r.change_1d_pct, 1)}`;
        }
      });
    }

    // 3. Patch active Stock page (Hero price, Mkt Cap, Score + pop-out, 52W range, S/R distances, Target upside, Turnover & Chart)
    if (state.view === "stock" && state.activeTicker) {
      const r = bySymLive[state.activeTicker];
      if (r) {
        const pBox = $("stockPriceBox");
        const lc = document.querySelector("#stockContent .level-current");
        const fsp = $("chartFsPrice");
        const fspill = $("chartFsPill");
        const fsExt = $("chartFsExt");
        if (pBox) {
          pBox.innerHTML = renderDualStockQuoteHtml({
            last_close: r.close,
            change_1d_usd: r.change_1d_usd,
            change_1d_pct: r.change_1d_pct,
            ext_price: r.ext_price,
            ext_change_usd: r.ext_change_usd,
            ext_change_pct: r.ext_change_pct,
            ext_label: r.ext_label,
            is_reg_open: r.is_reg_open,
          });
        }
        if ($("stkStatMcap") && r.market_cap) $("stkStatMcap").textContent = fmtCap(r.market_cap);
        if ($("stkStatRvol") && r.vol_ratio_20d != null) $("stkStatRvol").textContent = `${fmtNum(r.vol_ratio_20d, 2)}x`;
        if ($("stkStatScore")) $("stkStatScore").innerHTML = `${fmtNum(Math.min(100, Number(r.notable_score || 0)), 0)}<span class="muted">/100</span>`;
        if ($("stkStatScoreWrap")) $("stkStatScoreWrap").setAttribute("data-tip", extractTipRaw(r));
        const cachedCur = state.tickerCache[`${state.date}:${state.activeTicker}`];
        const cVal = cachedCur?.fundamentals?.valuation;
        if ($("stkKvPe") && cVal) {
          $("stkKvPe").textContent = `${fmtNum(cVal.trailing_pe, 1)} / ${fmtNum(cVal.forward_pe, 1)}`;
        }
        const dBox = $("stkDayRangeBox");
        if (dBox && r.close > 0) {
          const dLo = Math.min(Number(dBox.dataset.low || r.close), Number(r.low || r.close), r.close);
          const dHi = Math.max(Number(dBox.dataset.high || r.close), Number(r.high || r.close), r.close);
          if (dHi > dLo) {
            const dPct = Math.max(0, Math.min(100, ((r.close - dLo) / (dHi - dLo)) * 100));
            if ($("stkDayRangeDot")) $("stkDayRangeDot").style.left = `${dPct}%`;
          }
        }
        const rBox = $("stkRangeBox");
        if (rBox) {
          const lo = Number(rBox.dataset.low);
          const hi = Number(rBox.dataset.high);
          if (hi > lo && r.close > 0) {
            const pct = Math.max(0, Math.min(100, ((r.close - lo) / (hi - lo)) * 100));
            if ($("stkRangePct")) $("stkRangePct").textContent = `${pct.toFixed(0)}% of 52W`;
            if ($("stkRangeDot")) $("stkRangeDot").style.left = `${pct}%`;
          }
        }
        const lvAll = [
          ...(cachedCur?.technical?.computed?.levels?.support || []),
          ...(cachedCur?.technical?.computed?.levels?.resistance || []),
        ];
        document.querySelectorAll("#stk-tearsheet .level-row[data-lv-price]").forEach((lRow) => {
          const lp = Number(lRow.dataset.lvPrice);
          const distEl = lRow.querySelector(".lv-dist");
          if (lp > 0 && r.close > 0 && distEl) {
            const dPct = Number((((lp - r.close) / r.close) * 100).toFixed(2));
            distEl.className = `lv-dist ${clsPct(dPct)}`;
            distEl.textContent = fmtPct(dPct, 1);
            const tipDiv = lRow.querySelector("[data-tip]");
            const matchedLv = lvAll.find((x) => Math.abs(Number(x.price) - lp) < 1e-3);
            if (tipDiv && matchedLv) {
              matchedLv.distance_pct = dPct;
              const attrRaw = levelStrengthTipAttr(matchedLv).replace(/^data-tip="/, "").replace(/"$/, "");
              const txt = document.createElement("textarea");
              txt.innerHTML = attrRaw;
              tipDiv.setAttribute("data-tip", txt.value);
            }
          }
        });
        if (state.stockTab === "peers" && state.refreshActiveStockNews) {
          state.refreshActiveStockNews();
        }
        const targetImpEl = $("stkTargetImplied");
        if (targetImpEl) {
          const tMeanAttr = Number(targetImpEl.dataset.targetMean || 0);
          const liveImp = (tMeanAttr > 0 && r.close > 0)
            ? (((tMeanAttr - r.close) / r.close) * 100)
            : r.target_upside_pct;
          if (liveImp != null && Number.isFinite(Number(liveImp))) {
            targetImpEl.className = `pro-kv-v ${clsPct(liveImp)}`;
            targetImpEl.textContent = fmtPct(liveImp, 1);
          }
        }
        if ($("stkHorizon1dVal") && r.change_1d_pct != null) {
          $("stkHorizon1dVal").className = `perf-h-val ${clsPct(r.change_1d_pct)}`;
          $("stkHorizon1dVal").textContent = fmtPct(r.change_1d_pct, 1);
        }
        const wsCorridor = $("stkWsCorridor");
        if (wsCorridor && r.close > 0) {
          const minB = Number(wsCorridor.dataset.min);
          const maxB = Number(wsCorridor.dataset.max);
          const meanT = Number(wsCorridor.dataset.mean);
          if (maxB > minB) {
            const pos = Math.max(2, Math.min(98, ((r.close - minB) / (maxB - minB)) * 100));
            if ($("stkWsCurDot")) $("stkWsCurDot").style.left = `${pos.toFixed(1)}%`;
            if ($("stkWsCurLbl")) $("stkWsCurLbl").textContent = `$${fmtNum(r.close, 2)}`;
          }
          if (meanT > 0 && $("stkWallStUpside")) {
            const upPct = ((meanT - r.close) / r.close) * 100;
            $("stkWallStUpside").className = `price-pill ${clsPct(upPct)}`;
            $("stkWallStUpside").textContent = fmtPct(upPct, 1);
          }
        }
        if ($("stkDollarTurnover") && r.dollar_volume_usd > 0) {
          $("stkDollarTurnover").textContent = fmtCap(r.dollar_volume_usd);
        }
        if (lc) lc.textContent = `Current · $${fmtNum(r.close)}`;
        if (fsp) fsp.textContent = `$${fmtNum(r.close)}`;
        if (fspill) {
          fspill.className = `price-pill ${clsPct(r.change_1d_pct)}`;
          fspill.textContent = fmtPct(r.change_1d_pct);
        }
        if (fsExt) {
          if (r.ext_price != null && r.ext_label) {
            fsExt.classList.remove("hidden");
            fsExt.textContent = `${r.ext_label === "Pre-Market" ? "PM" : "AH"} $${fmtNum(r.ext_price)} (${fmtPct(r.ext_change_pct)})`;
          } else {
            fsExt.classList.add("hidden");
          }
        }
        streamLiveChartTick(state.activeTicker);
      }
    }
    // Patch SVG Bubble Network nodes in place (preserving zoom/pan) & live-refresh Flow / Formulas views when active
    document.querySelectorAll(".orbit-bubble[data-sym]").forEach((g) => {
      const r = bySymLive[g.dataset.sym];
      const txts = g.querySelectorAll("text");
      if (r && txts.length >= 3) {
        txts[2].textContent = fmtPct(r.change_1d_pct, 1);
        txts[2].setAttribute("fill", (r.change_1d_pct ?? 0) >= 0 ? "var(--green)" : "var(--red)");
      }
    });
    document.querySelectorAll(".center-bubble[data-sym]").forEach((g) => {
      const r = bySymLive[g.dataset.sym];
      const txts = g.querySelectorAll("text");
      if (r && txts.length >= 4) {
        txts[2].textContent = `$${fmtNum(r.close)}`;
        txts[3].textContent = fmtPct(r.change_1d_pct, 1);
        txts[3].setAttribute("fill", (r.change_1d_pct ?? 0) >= 0 ? "var(--green)" : "var(--red)");
      }
    });
    // Live-patch stock quote pills inside Overview News & News Desk cards, Bubble Inspectors, and any open Tooltip
    document.querySelectorAll(".news-live-ticker[data-sym]").forEach((chip) => {
      const r = bySymLive[chip.dataset.sym];
      if (!r || r.close == null) return;
      const isStatic = chip.classList.contains("static");
      chip.className = `news-live-ticker${isStatic ? " static" : ""} ${clsPct(r.change_1d_pct)}`;
      if (isStatic) {
        chip.innerHTML = `<strong>${esc(r.symbol)}</strong><span>${fmtPct(r.change_1d_pct, 1)}</span>`;
      } else {
        chip.innerHTML = `<strong>${esc(r.symbol)}</strong><span>$${fmtNum(r.close)}</span><span class="nlt-pct">${fmtPct(r.change_1d_pct, 1)}</span>`;
      }
    });
    if ($("globalNetworkContainer")?._refreshBubbleLive && state.view === "network") {
      $("globalNetworkContainer")._refreshBubbleLive(bySymLive);
    }
    if ($("stockBubbleMount")?._refreshBubbleLive && state.view === "stock") {
      $("stockBubbleMount")._refreshBubbleLive(bySymLive);
    }
    if (state.refreshOpenTooltip) state.refreshOpenTooltip();
    if (state.view === "smartmoney") {
      renderSmartMoney();
    } else if (state.view === "formulas") {
      renderFormulasView(state.formulaTicker);
    }
    document.querySelectorAll("#volumeFlowGrid .notable-card[data-sym]").forEach((card) => {
      const r = bySymLive[card.dataset.sym];
      if (!r) return;
      const pill = card.querySelector(".price-pill");
      if (pill) {
        pill.className = `price-pill ${clsPct(r.change_1d_pct)}`;
        pill.textContent = fmtPct(r.change_1d_pct, 1);
      }
    });
  }

  function streamLiveChartTick(sym) {
    if (state.view !== "stock" || state.activeTicker !== sym) return;
    const cached = state.tickerCache[`${state.date}:${sym}`];
    if (!cached || !state.tvCandles) return;
    const tech = cached.technical || {};

    if (state.tvIsIntraday) {
      const ivEntry = tech._ivCache?.[state.tvEffInterval];
      const ser1d = ivEntry?.bars?.length ? ivEntry.bars : tech.series_1d;
      if (Array.isArray(ser1d) && ser1d.length >= 2) {
        const last = ser1d[ser1d.length - 1];
        const facts = tech.facts || {};
        const activeP = (facts.ext_price != null && facts.ext_price > 0) ? Number(facts.ext_price) : Number(facts.last_close || last.c);
        const updC = activeP > 0 ? activeP : last.c;
        const updH = Math.max(last.h, updC);
        const updL = Math.min(last.l, updC);
        const prevC = Number(tech.prev_close_1d) || last.o;
        const chg1d = prevC ? ((updC - prevC) / prevC) * 100 : 0;
        const isExtBar = Boolean(last.ext) || (facts.ext_price != null && facts.ext_price > 0);
        try {
          if (isExtBar) {
            const ec = updC >= last.o ? "#94a3b8" : "#64748b";
            state.tvCandles.update({ time: Number(last.t), open: last.o, high: updH, low: updL, close: updC, color: ec, borderColor: ec, wickColor: ec });
          } else {
            state.tvCandles.update({ time: Number(last.t), open: last.o, high: updH, low: updL, close: updC });
          }
          if (state.tvVol && last.v != null) {
            state.tvVol.update({
              time: Number(last.t),
              value: last.v,
              color: isExtBar ? "rgba(148,163,184,0.28)" : (updC >= last.o ? "rgba(34,197,94,0.38)" : "rgba(244,63,94,0.38)"),
            });
          }
          if (state.tvUpdateLegend) {
            state.tvUpdateLegend({ ...last, t: Number(last.t), h: updH, l: updL, c: updC, prevC, chg1d });
          }
        } catch {}
      }
      return;
    }

    if (state.tvEffInterval === "1Mo") return;
    const isWeekly = state.tvEffInterval === "1W";
    const ser = isWeekly && Array.isArray(tech.series_all) && tech.series_all.length ? tech.series_all : (tech.series || []);
    if (!ser.length) return;
    const last = ser[ser.length - 1];
    const prevC = ser.length >= 2 ? ser[ser.length - 2].c : last.o;
    const chg1d = prevC ? ((last.c - prevC) / prevC) * 100 : 0;
    try {
      state.tvCandles.update({ time: String(last.t).slice(0, 10), open: last.o, high: last.h, low: last.l, close: last.c });
      if (state.tvVol && last.v != null) {
        state.tvVol.update({
          time: String(last.t).slice(0, 10),
          value: last.v,
          color: last.c >= last.o ? "rgba(34,197,94,0.38)" : "rgba(244,63,94,0.38)",
        });
      }
      if (state.tvUpdateLegend) {
        state.tvUpdateLegend({ ...last, t: String(last.t).slice(0, 10), prevC, chg1d });
      }
    } catch {}
  }

  function parseCleanNum(val) {
    if (val == null) return null;
    const s = String(val).replace(/[,%+]/g, "").trim();
    if (!s || s === "--") return null;
    if (s === "UNCH") return 0;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  function appendLiveTickToCachedSeries(sym, liveTickPrice, tickEpoch, isRegOpen) {
    const cached = state.tickerCache[`${state.date}:${sym}`];
    if (!cached?.technical || !(liveTickPrice > 0) || !(tickEpoch > 0)) return;
    const extFlag = isRegOpen ? 0 : 1;
    const updateBars = (arr, bucketSec) => {
      if (!Array.isArray(arr) || !arr.length) return;
      const bkt = Math.floor(tickEpoch / bucketSec) * bucketSec;
      const last = arr[arr.length - 1];
      if (bkt > Number(last.t)) {
        arr.push({ t: bkt, o: liveTickPrice, h: liveTickPrice, l: liveTickPrice, c: liveTickPrice, v: 0, ext: extFlag });
      } else if (bkt === Number(last.t)) {
        last.c = liveTickPrice;
        if (liveTickPrice > last.h) last.h = liveTickPrice;
        if (liveTickPrice < last.l) last.l = liveTickPrice;
      }
    };
    updateBars(cached.technical.series_1d, 300);
    const ivc = cached.technical._ivCache || {};
    if (ivc["1m"]?.bars) updateBars(ivc["1m"].bars, 60);
    if (ivc["5m"]?.bars) updateBars(ivc["5m"].bars, 300);
    if (ivc["15m"]?.bars) updateBars(ivc["15m"].bars, 900);
    if (ivc["1H"]?.bars) updateBars(ivc["1H"].bars, 3600);
  }

  function applyLiveMacroQuotes(macroMap) {
    if (!macroMap || !state.summary) return;
    const mc = (state.summary.macro ||= {});
    const mp = (mc.pillars ||= {});
    const ser = mc.series || [];
    const todayEt = barEtInfo(Math.floor(Date.now() / 1000)).iso;

    const patchSeriesRow = (fredId, val, chg) => {
      if (val == null || !Number.isFinite(val)) return;
      for (const r of ser) {
        if (r.id === fredId) {
          r.latest = Number(val.toFixed(2));
          r.available = true;
          r.stale = false;
          if (todayEt) r.latest_date = todayEt;
          if (chg != null && Number.isFinite(chg)) {
            r.change_1d = Number(chg.toFixed(2));
            if (r.change_1w == null) r.change_1w = Number(chg.toFixed(2));
          }
        }
      }
    };

    if (macroMap.US10Y) {
      mp.dgs10 = { ...(mp.dgs10 || {}), latest: macroMap.US10Y.val, change_1d: macroMap.US10Y.chg };
      patchSeriesRow("DGS10", macroMap.US10Y.val, macroMap.US10Y.chg);
    }
    if (macroMap.US2Y) {
      patchSeriesRow("DGS2", macroMap.US2Y.val, macroMap.US2Y.chg);
    }
    if (macroMap.US10Y && macroMap.US2Y) {
      const spreadVal = macroMap.US10Y.val - macroMap.US2Y.val;
      const spreadChg = (macroMap.US10Y.chg != null && macroMap.US2Y.chg != null) ? (macroMap.US10Y.chg - macroMap.US2Y.chg) : null;
      patchSeriesRow("T10Y2Y", spreadVal, spreadChg);
    }
    if (macroMap[".VIX"]) {
      mp.vix = { ...(mp.vix || {}), latest: macroMap[".VIX"].val, change_1d: macroMap[".VIX"].chg, change_pct: macroMap[".VIX"].pct };
      patchSeriesRow("VIXCLS", macroMap[".VIX"].val, macroMap[".VIX"].chg);
    }
    if (macroMap["@CL.1"]) {
      mp.wti = { ...(mp.wti || {}), latest: macroMap["@CL.1"].val, change_1d: macroMap["@CL.1"].chg, change_pct: macroMap["@CL.1"].pct };
      patchSeriesRow("DCOILWTICO", macroMap["@CL.1"].val, macroMap["@CL.1"].chg);
    }
    if (macroMap[".DXY"]) {
      patchSeriesRow("DTWEXBGS", macroMap[".DXY"].val, macroMap[".DXY"].chg);
    }

    // Patch Overview KPI cards (US 10Y = index 2, VIX = index 3, WTI Oil = index 4) in place
    const kpiCards = document.querySelectorAll("#kpiStrip .kpi-card");
    if (kpiCards.length >= 5) {
      if (macroMap.US10Y) {
        const vEl = kpiCards[2].querySelector(".kpi-val");
        const sEl = kpiCards[2].querySelector(".kpi-sub");
        if (vEl) vEl.textContent = `${fmtNum(macroMap.US10Y.val, 2)}%`;
        if (sEl && macroMap.US10Y.chg != null) sEl.textContent = `1D: ${fmtSignedDelta(macroMap.US10Y.chg)}pp`;
      }
      if (macroMap[".VIX"]) {
        const vEl = kpiCards[3].querySelector(".kpi-val");
        const sEl = kpiCards[3].querySelector(".kpi-sub");
        if (vEl) {
          vEl.className = `kpi-val ${macroMap[".VIX"].val >= 20 ? "warn" : ""}`;
          vEl.textContent = fmtNum(macroMap[".VIX"].val, 2);
        }
        if (sEl && macroMap[".VIX"].pct != null) sEl.textContent = `1D: ${fmtPct(macroMap[".VIX"].pct, 1)}`;
      }
      if (macroMap["@CL.1"]) {
        const vEl = kpiCards[4].querySelector(".kpi-val");
        const sEl = kpiCards[4].querySelector(".kpi-sub");
        if (vEl) vEl.textContent = `$${fmtNum(macroMap["@CL.1"].val, 2)}`;
        if (sEl && macroMap["@CL.1"].pct != null) sEl.textContent = `1D: ${fmtPct(macroMap["@CL.1"].pct, 1)}`;
      }
    }
    if (state.view === "macro") {
      renderMacro();
    }
  }

  // Primary zero-delay 115-symbol + Macro real-time stream (CNBC Last NASDAQ LS / CTA, Access-Control-Allow-Origin: *, every 5s)
  const LIVE_MACRO_SYMS = ["US10Y", "US2Y", ".VIX", "@CL.1", ".DXY"];
  let tvPollBusy = false;
  async function pollTradingViewDirect() {
    if (tvPollBusy || document.hidden || !state.summary) return;
    tvPollBusy = true;
    try {
      const allSyms = new Set(["SPY", ...(state.summary.tickers || []).map((t) => t.symbol)]);
      for (const s of state.summary.heatmap?.sectors || []) {
        if (s.etf) allSyms.add(s.etf);
      }

      // 1. Primary: CNBC real-time consolidated quote batch (zero Pre-Market/After-Hours delay + live Macro, native CORS)
      try {
        const cnbcList = [...[...allSyms].map((s) => s.replace("-", ".")), ...LIVE_MACRO_SYMS];
        const ctrlC = new AbortController();
        const tC = setTimeout(() => ctrlC.abort(), 4500);
        const cnbcUrl = `https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(cnbcList.join("|"))}&requestMethod=itv&noform=1&partnerId=2&fund=0&exthrs=1&output=json`;
        const resC = await fetch(cnbcUrl, { signal: ctrlC.signal, cache: "no-store" });
        clearTimeout(tC);
        if (resC.ok) {
          const jsonC = await resC.json();
          let fq = jsonC?.FormattedQuoteResult?.FormattedQuote || [];
          if (!Array.isArray(fq)) fq = fq ? [fq] : [];
          const mapC = {};
          const macroC = {};
          for (const item of fq) {
            const rawSym = item?.symbol;
            const regClose = parseCleanNum(item?.last);
            if (!rawSym || regClose == null || regClose <= 0) continue;
            if (LIVE_MACRO_SYMS.includes(rawSym)) {
              macroC[rawSym] = {
                val: regClose,
                chg: parseCleanNum(item?.change),
                pct: parseCleanNum(item?.change_pct),
              };
              continue;
            }
            const sym = String(rawSym).replace(".", "-").toUpperCase();
            const regChgUsd = parseCleanNum(item?.change) ?? 0;
            const regChgPct = parseCleanNum(item?.change_pct) ?? 0;
            const oV = parseCleanNum(item?.open);
            const hV = parseCleanNum(item?.high);
            const lV = parseCleanNum(item?.low);
            const regOpen = oV && oV > 0 ? oV : regClose;
            const regHigh = hV && hV > 0 ? hV : regClose;
            const regLow = lV && lV > 0 ? lV : regClose;
            const vol = Math.max(0, Math.round(parseCleanNum(item?.volume) || 0));
            const mktStatus = String(item?.curmktstatus || "").toUpperCase();
            const isRegOpen = usMarketSessionLabel() === "MARKET OPEN";
            const ltStr = String(item?.last_time || "");
            const regBarIso = ltStr.length >= 10 && ltStr[4] === "-" ? ltStr.slice(0, 10) : null;

            let extPrice = null, extChgUsd = null, extChgPct = null, extLabel = null, extEpoch = 0;
            const extObj = item?.ExtendedMktQuote;
            if (!isRegOpen && extObj && typeof extObj === "object") {
              const ep = parseCleanNum(extObj.last);
              if (ep != null && ep > 0) {
                extPrice = Number(ep.toFixed(2));
                const ecu = parseCleanNum(extObj.change);
                const ecp = parseCleanNum(extObj.change_pct);
                extChgUsd = Number((ecu != null ? ecu : (ep - regClose)).toFixed(2));
                extChgPct = Number((ecp != null ? ecp : (((ep - regClose) / regClose) * 100)).toFixed(2));
                const extType = String(extObj.type || mktStatus).toUpperCase();
                extLabel = extType.includes("PRE") ? "Pre-Market" : "After-Hours";
                const parsedMs = extObj.last_time ? Date.parse(extObj.last_time) : NaN;
                extEpoch = Number.isFinite(parsedMs) ? Math.floor(parsedMs / 1000) : Math.floor(Date.now() / 1000);
              }
            }

            const liveTickPrice = extPrice != null && extPrice > 0 ? extPrice : Number(regClose.toFixed(2));
            const tickEpoch = isRegOpen ? Math.floor(Date.now() / 1000) : extEpoch;
            appendLiveTickToCachedSeries(sym, liveTickPrice, tickEpoch, isRegOpen);

            mapC[sym] = {
              close: regClose,
              open: regOpen,
              high: regHigh,
              low: regLow,
              last_bar: regBarIso,
              change_1d_usd: Number(regChgUsd.toFixed(2)),
              change_1d_pct: Number(regChgPct.toFixed(2)),
              ext_price: extPrice,
              ext_change_usd: extChgUsd,
              ext_change_pct: extChgPct,
              ext_label: extLabel,
              is_reg_open: isRegOpen,
              volume: vol,
              dollar_volume_usd: regClose * vol,
            };
          }
          if (Object.keys(macroC).length) {
            applyLiveMacroQuotes(macroC);
          }
          if (Object.keys(mapC).length >= 50) {
            applyLiveQuotesMap(mapC);
            MarketRealtimeDB.saveSnapshot(mapC);
            return;
          }
        }
      } catch {}

      // 2. Automatic Fallback: TradingView America Scanner API
      const sessLbl = usMarketSessionLabel();
      const tvTickers = [];
      for (const sym of allSyms) {
        if (TV_EXCHANGE_MAP[sym]) {
          tvTickers.push(TV_EXCHANGE_MAP[sym]);
        } else {
          const clean = sym.replace("-", ".");
          tvTickers.push(`NASDAQ:${clean}`, `NYSE:${clean}`, `AMEX:${clean}`);
        }
      }
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch("https://scanner.tradingview.com/america/scan", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({
          symbols: { tickers: tvTickers, query: { types: [] } },
          columns: [
            "name", "open", "high", "low", "close", "change", "volume",
            "premarket_close", "premarket_change", "premarket_time",
            "postmarket_close", "postmarket_change", "postmarket_time",
          ],
        }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return;
      const json = await res.json();
      const rows = json?.data || [];
      const map = {};
      const isRegOpen = sessLbl === "MARKET OPEN";
      const regTodayIso = isRegOpen
        ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
        : null;

      for (const item of rows) {
        const d = item?.d;
        if (!Array.isArray(d) || d[4] == null) continue;
        const sym = String(d[0]).replace(".", "-").toUpperCase();
        const regClose = Number(d[4]);
        if (!Number.isFinite(regClose) || regClose <= 0) continue;
        const regChg = Number(d[5] || 0);
        const prevC = Math.abs(100 + regChg) > 1e-6 ? regClose / (1 + regChg / 100) : regClose;
        const regChgUsd = regClose - prevC;
        const regOpen = d[1] != null ? Number(d[1]) : regClose;
        const regHigh = d[2] != null ? Number(d[2]) : regClose;
        const regLow = d[3] != null ? Number(d[3]) : regClose;
        const vol = Math.max(0, Math.round(Number(d[6] || 0)));

        const pmP = d[7], pmChg = d[8], pmTs = Number(d[9] || 0);
        const ahP = d[10], ahChg = d[11], ahTs = Number(d[12] || 0);
        let extPrice = null, extChg = null, extChgUsd = null, extLabel = null, extTs = 0;

        if (!isRegOpen) {
          if (sessLbl === "PRE-MARKET" && pmP != null && pmTs >= ahTs) {
            extPrice = Number(pmP);
            extChg = Number(pmChg || 0);
            extChgUsd = extPrice - regClose;
            extLabel = "Pre-Market";
            extTs = pmTs;
          } else if (ahP != null && ahTs >= pmTs) {
            extPrice = Number(ahP);
            extChg = Number(ahChg || 0);
            extChgUsd = extPrice - regClose;
            extLabel = "After-Hours";
            extTs = ahTs;
          } else if (pmP != null) {
            extPrice = Number(pmP);
            extChg = Number(pmChg || 0);
            extChgUsd = extPrice - regClose;
            extLabel = "Pre-Market";
            extTs = pmTs;
          }
        }

        const liveTickPrice = extPrice != null && extPrice > 0 ? Number(extPrice.toFixed(2)) : Number(regClose.toFixed(2));
        const tickEpoch = isRegOpen ? Math.floor(Date.now() / 1000) : (extTs || 0);
        appendLiveTickToCachedSeries(sym, liveTickPrice, tickEpoch, isRegOpen);

        map[sym] = {
          close: regClose,
          open: regOpen,
          high: regHigh,
          low: regLow,
          last_bar: regTodayIso,
          change_1d_usd: Number(regChgUsd.toFixed(2)),
          change_1d_pct: regChg,
          ext_price: extPrice,
          ext_change_usd: extChgUsd != null ? Number(extChgUsd.toFixed(2)) : null,
          ext_change_pct: extChg,
          ext_label: extLabel,
          is_reg_open: isRegOpen,
          volume: vol,
          dollar_volume_usd: regClose * vol,
        };
      }

      if (Object.keys(map).length) {
        applyLiveQuotesMap(map);
        MarketRealtimeDB.saveSnapshot(map);
      }
    } catch {} finally {
      tvPollBusy = false;
    }
  }

  async function refreshSingleStockRealtime(sym) {
    if (!sym) return;
    // 1. Trigger instant zero-delay quote tick
    pollTradingViewDirect();
    try {
      const cacheKey = `${state.date}:${sym}`;
      const cached = state.tickerCache[cacheKey];
      // 2. Parallel prefetch of 5m (auto-derives 15m), 1m, and 1H from direct CORS-native CNBC CDN so all intervals switch in 0ms
      const [bars5m, bars1m, bars1h] = await Promise.all([
        fetchCnbcIntradayBars(sym, "5m"),
        fetchCnbcIntradayBars(sym, "1m"),
        fetchCnbcIntradayBars(sym, "1H"),
      ]);
      if (cached) {
        const tech = (cached.technical ||= {});
        tech._ivCache = tech._ivCache || {};
        const prevC = tech.prev_close_1d || 0;
        let updatedActive = false;
        if (bars5m && bars5m.length >= 2) {
          tech.series_1d = bars5m.slice(-260);
          tech._ivCache["5m"] = { ts: Date.now(), bars: bars5m, prevClose: prevC };
          tech._ivCache["15m"] = { ts: Date.now(), bars: aggregateBarsBySec(bars5m, 900), prevClose: prevC };
          if (state.tvEffInterval === "5m" || state.tvEffInterval === "15m") updatedActive = true;
        }
        if (bars1m && bars1m.length >= 2) {
          tech._ivCache["1m"] = { ts: Date.now(), bars: bars1m, prevClose: prevC };
          if (state.tvEffInterval === "1m") updatedActive = true;
        }
        if (bars1h && bars1h.length >= 2) {
          tech._ivCache["1H"] = { ts: Date.now(), bars: bars1h, prevClose: prevC };
          if (state.tvEffInterval === "1H") updatedActive = true;
        }
        if (state.view === "stock" && state.activeTicker === sym && $("tvChart")) {
          if (updatedActive) {
            mountInteractiveChart(cached);
          } else {
            streamLiveChartTick(sym);
          }
        }
      }
    } catch {}

    // Also pull live Google News RSS for the active stock so brand-new headlines appear immediately
    try {
      const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(sym + " stock when:1d")}&hl=en-US&gl=US&ceid=US:en`;
      const xmlTxt = await fetchViaCors(rssUrl, 5000);
      if (!xmlTxt || !xmlTxt.includes("<item>")) return;
      const doc = new DOMParser().parseFromString(xmlTxt, "text/xml");
      const items = [...doc.querySelectorAll("item")].slice(0, 8);
      const cacheKey = `${state.date}:${sym}`;
      const cached = state.tickerCache[cacheKey];
      if (!cached) return;
      const curNews = cached.news || [];
      const seenUids = new Set(curNews.map((n) => makeNewsUid(n.title || "", n.url)));
      const fresh = [];
      for (const it of items) {
        const rawTitle = (it.querySelector("title")?.textContent || "").trim();
        const link = (it.querySelector("link")?.textContent || "").trim();
        const pub = (it.querySelector("pubDate")?.textContent || "").trim();
        const src = (it.querySelector("source")?.textContent || "Market Wire").trim();
        const cleanTitle = rawTitle.replace(/\s+-\s+[^-]+$/, "").trim() || rawTitle;
        if (!cleanTitle || !link || isLowQualityNewsItem(cleanTitle, src)) continue;
        const uid = makeNewsUid(cleanTitle, link);
        if (seenUids.has(uid)) continue;
        seenUids.add(uid);
        const pubMs = pub ? Date.parse(pub) : Date.now();
        if (Number.isFinite(pubMs) && (Date.now() - pubMs) > 36 * 3600000) continue;
        const pubIso = Number.isFinite(pubMs) ? new Date(pubMs).toISOString() : new Date().toISOString();
        const { desks } = classifyNewsDesks({ title: cleanTitle, source: src, symbol: sym, categories: [] }, {});
        const imp = /\b(cnbc|reuters|bloomberg|wsj|barron|financial times|axios)\b/i.test(src) ? 74 : 64;
        fresh.push({
          id: "LIVE",
          kind: "news",
          title: cleanTitle,
          url: link,
          published: pubIso,
          source: src,
          importance: imp,
          categories: desks,
        });
      }
      if (fresh.length) {
        cached.news = [...fresh, ...curNews].sort(
          (a, b) => parseNewsTimestampMs(b.published) - parseNewsTimestampMs(a.published)
        );
        if (state.view === "stock" && state.activeTicker === sym && state.refreshActiveStockNews) {
          state.refreshActiveStockNews();
        }
      }
    } catch {}
  }

  // Direct CORS-native 30s real-time Breaking Wire stream (CNBC Top, Earnings, Tech & Investing)
  const DIRECT_WIRE_FEEDS = [
    { url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664", src: "CNBC" },
    { url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=15839135", src: "CNBC Earnings" },
    { url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=19854910", src: "CNBC Tech" },
    { url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=15839069", src: "CNBC Investing" },
  ];

  async function pollLiveBrowserNews() {
    if (document.hidden || !state.summary) return;
    try {
      const tList = state.summary.tickers || [];
      const seenKeys = new Set((state.breaking || []).map((b) => String(b.title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 48)));
      const discovered = [];

      await Promise.all(DIRECT_WIRE_FEEDS.map(async (feed) => {
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 5000);
          const res = await fetch(feed.url, { signal: ctrl.signal, cache: "no-store" });
          clearTimeout(timer);
          if (!res.ok) return;
          const xml = await res.text();
          if (!xml.includes("<item>")) return;
          const doc = new DOMParser().parseFromString(xml, "text/xml");
          for (const it of [...doc.querySelectorAll("item")].slice(0, 18)) {
            const title = (it.querySelector("title")?.textContent || "").trim();
            const link = (it.querySelector("link")?.textContent || "").trim();
            const pub = (it.querySelector("pubDate")?.textContent || "").trim();
            if (!title || !link || isLowQualityNewsItem(title, feed.src)) continue;
            const norm = title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 48);
            if (!norm || seenKeys.has(norm)) continue;
            const pubMs = pub ? Date.parse(pub) : Date.now();
            if (Number.isFinite(pubMs) && (Date.now() - pubMs) > 6 * 3600000) continue;

            // Match watchlist ticker or major macro/AI/policy catalyst
            let matchedSym = null;
            let matchedName = null;
            const tl = title.toLowerCase();
            for (const row of tList) {
              const symU = row.symbol;
              const firstW = String(row.name || "").split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, "") || "";
              if (
                (symU.length >= 3 && new RegExp(`(?<![A-Za-z])${symU.replace("-", "\\-")}(?![A-Za-z])`).test(title)) ||
                (firstW.length >= 5 && !["applied", "advanced", "first", "general", "united", "american", "constellation", "southern"].includes(firstW) && tl.includes(firstW))
              ) {
                matchedSym = symU;
                matchedName = row.name;
                break;
              }
            }
            let cat = "general";
            let imp = 62;
            if (/\b(earnings|guidance|revenue|beats|misses|outlook|8-k|acquire|merger|tariff|federal reserve|fomc|powell|rate cut|sanction|antitrust|doj|sec )\b/i.test(title)) {
              cat = /\b(tariff|federal reserve|fomc|powell|rate|sanction)\b/i.test(title) ? "policy_geopolitics" : "earnings_guidance";
              imp = 82;
            } else if (/\b(nvidia|apple|microsoft|alphabet|google|amazon|tesla|meta|tsmc|broadcom|amd|palantir|openai|blackwell|data center|ai chip)\b/i.test(title)) {
              if (!matchedSym) {
                if (tl.includes("nvidia") || tl.includes("blackwell")) matchedSym = "NVDA";
                else if (tl.includes("apple") || tl.includes("iphone")) matchedSym = "AAPL";
                else if (tl.includes("microsoft")) matchedSym = "MSFT";
                else if (tl.includes("google") || tl.includes("alphabet")) matchedSym = "GOOGL";
                else if (tl.includes("amazon") || tl.includes("aws")) matchedSym = "AMZN";
                else if (tl.includes("tesla")) matchedSym = "TSLA";
                else if (tl.includes("meta")) matchedSym = "META";
                else if (tl.includes("tsmc")) matchedSym = "TSM";
                else matchedSym = "AI";
              }
              cat = "data_centers_ai";
              imp = 70;
            }
            if (!matchedSym && imp < 80) continue;
            seenKeys.add(norm);
            discovered.push({
              key: norm.slice(0, 16),
              symbol: matchedSym || "MACRO",
              name: matchedName || matchedSym || "Macro Wire",
              title,
              url: link,
              source: feed.src,
              published: Number.isFinite(pubMs) ? new Date(pubMs).toISOString() : new Date().toISOString(),
              importance: imp,
              categories: [cat],
            });
          }
        } catch {}
      }));

      if (discovered.length) {
        state.breaking = [...discovered, ...(state.breaking || [])]
          .sort((a, b) => parseNewsTimestampMs(b.published) - parseNewsTimestampMs(a.published))
          .slice(0, 120);
        syncNewsBadgeCounts();
        renderOverviewNews();
        if (state.view === "breaking" && Date.now() >= (state.highlightUntilMs || 0)) renderBreaking();
        if (state.view === "stock" && state.refreshActiveStockNews) state.refreshActiveStockNews();
      }
    } catch {}
  }

  async function pollBackgroundFeeds() {
    if (document.hidden || !state.summary) return;
    await checkForNewerReport();
    try {
      await loadBreaking();
    } catch {}
    pollLiveBrowserNews();
  }

  function initRealtimeEngine() {
    // Close chart candle interval dropdown when clicking anywhere outside
    document.addEventListener("click", () => {
      $("ivDropdownMenu")?.classList.add("hidden");
    });
    // 1. Immediate real-time 115-symbol + Macro institutional tick stream every 5 seconds
    pollTradingViewDirect();
    setInterval(pollTradingViewDirect, 5000);
    // 2. Direct live breaking-wire RSS + background report rollover check every 30 seconds
    pollLiveBrowserNews();
    setInterval(pollBackgroundFeeds, 30000);

    document.addEventListener("visibilitychange", async () => {
      if (document.hidden) {
        state.lastHiddenAt = Date.now();
      } else {
        pollTradingViewDirect();
        await checkForNewerReport(true);
        pollBackgroundFeeds();
        if (state.view === "overview") {
          renderOverviewNews();
        }
      }
    });
    window.addEventListener("pageshow", (ev) => {
      if (ev.persisted) {
        pollTradingViewDirect();
        checkForNewerReport(true);
      }
    });
  }

  // Lock pinch-zoom and double-tap zoom across all app pages while preserving zoom exclusively inside interactive graphs (#tvChart & .bubble-stage)
  function initPageZoomLock() {
    const isInsideGraph = (target) => Boolean(target && target.closest && target.closest("#tvChart, .bubble-stage"));
    const capOpts = { capture: true, passive: false };

    // 1. Block WebKit/iOS Safari native HTML-page pinch-zoom gestures in capture phase (graphs use TouchEvent internally)
    const blockGesture = (e) => {
      e.preventDefault();
    };
    document.addEventListener("gesturestart", blockGesture, capOpts);
    document.addEventListener("gesturechange", blockGesture, capOpts);
    document.addEventListener("gestureend", blockGesture, capOpts);

    // 2. Intercept multi-finger touchstart & touchmove in capture phase on Android & iOS everywhere outside graphs
    document.addEventListener("touchstart", (e) => {
      if (e.touches && e.touches.length > 1 && !isInsideGraph(e.target)) {
        e.preventDefault();
      }
    }, capOpts);

    document.addEventListener("touchmove", (e) => {
      if (e.touches && e.touches.length > 2) {
        e.preventDefault();
        return;
      }
      const multiTouch = (e.touches && e.touches.length > 1) || (typeof e.scale === "number" && e.scale !== 1);
      if (multiTouch && !isInsideGraph(e.target)) {
        e.preventDefault();
      }
    }, capOpts);

    // 3. Block double-tap page zoom outside graphs (both iOS & Android)
    let lastTouchEndMs = 0;
    document.addEventListener("touchend", (e) => {
      if (isInsideGraph(e.target)) return;
      const now = Date.now();
      if (now - lastTouchEndMs <= 280 && e.cancelable && !e.target.closest("button, a, input, select, textarea, [role='button'], [data-sym], [data-ov-news-id], [data-watch-sym]")) {
        e.preventDefault();
      }
      lastTouchEndMs = now;
    }, capOpts);

    document.addEventListener("dblclick", (e) => {
      if (!isInsideGraph(e.target)) {
        e.preventDefault();
      }
    }, capOpts);

    // 4. Block desktop/tablet Ctrl/Cmd+wheel page zoom outside graphs
    document.addEventListener("wheel", (e) => {
      if ((e.ctrlKey || e.metaKey) && !isInsideGraph(e.target)) {
        e.preventDefault();
      }
    }, capOpts);
  }

  async function boot() {
    initTheme();
    initPageZoomLock();
    initTooltips();
    initCustomSelects();
    wireEvents();
    initAutoInstallPrompt();
    try {
      const [idx, idbSnap] = await Promise.all([
        fetchJson("data/index.json"),
        MarketRealtimeDB.loadSnapshot(),
      ]);
      state.index = idx;
      const dates = state.index.dates || [];
      $("dateSelect").innerHTML = dates.map((d) =>
        `<option value="${esc(d.date)}">${esc(d.date)}</option>`
      ).join("");

      const params = new URLSearchParams(location.search);
      const targetDate = state.index.latest;
      const wantedTicker = params.get("ticker");
      const wantedView = params.get("view");
      if (wantedView && ["overview", "screener", "network", "smartmoney", "breaking", "authorities", "macro", "formulas"].includes(wantedView)) state.view = wantedView;

      await loadBreaking();
      await loadAuthorities();
      await loadDate(targetDate, wantedTicker);
      // Hydrate recent IndexedDB real-time snapshot (< 10 min old) in < 5ms while live 5s stream fires immediately
      if (idbSnap?.quotes && (Date.now() - (idbSnap.ts || 0)) < 600000) {
        applyLiveQuotesMap(idbSnap.quotes);
      }
      initRealtimeEngine();
    } catch (err) {
      $("loadingState").classList.add("hidden");
      $("errorState").textContent = `Failed to load dashboard index: ${err.message}`;
      $("errorState").classList.remove("hidden");
    }
  }

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
        document.addEventListener("visibilitychange", () => { if (!document.hidden) reg.update().catch(() => {}); });
      }).catch(() => {});
    });
    let swReloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (swReloaded) return;
      swReloaded = true;
      location.reload();
    });
  }

  boot();
})();
