const ALLOWED_ORIGINS = new Set([
  "https://nour0112736754-cyber.github.io",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
]);
const SESSION_COOKIE = "gb_dashboard_session";
const SESSION_SECONDS = 8 * 60 * 60;
const encoder = new TextEncoder();

function cairoDay(offset = 0) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  const date = new Date(
    Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day) - offset,
    ),
  );
  return date.toISOString().slice(0, 10);
}

function corsHeaders(origin) {
  const allowedOrigin = ALLOWED_ORIGINS.has(origin) ? origin : "null";
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

function securePage(body, extraHeaders = {}) {
  return new Response(body, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy":
        "default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      ...extraHeaders,
    },
  });
}

function base64Url(bytes) {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

async function signSession(expiry, password) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(expiry),
  );
  return `${expiry}.${base64Url(signature)}`;
}

function constantTimeEqual(left, right) {
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index++) {
    difference |= (a[index] || 0) ^ (b[index] || 0);
  }
  return difference === 0;
}

async function checkRateLimit(binding, request, scope) {
  const clientAddress = request.headers.get("CF-Connecting-IP") || "local";
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(clientAddress),
  );
  const key = `${scope}:${base64Url(digest)}`;
  try {
    const result = await binding.limit({ key });
    return { available: true, success: result.success };
  } catch {
    return { available: false, success: false };
  }
}

function readCookie(request, name) {
  const cookieHeader = request.headers.get("Cookie") || "";
  const prefix = `${name}=`;
  const cookie = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : "";
}

async function hasDashboardSession(request, password) {
  const token = readCookie(request, SESSION_COOKIE);
  const [expiry, signature, extra] = token.split(".");
  if (
    !expiry ||
    !signature ||
    extra ||
    !/^\d+$/.test(expiry) ||
    Number(expiry) < Math.floor(Date.now() / 1000)
  ) {
    return false;
  }
  const expected = await signSession(expiry, password);
  return constantTimeEqual(token, expected);
}

function loginPage(error = false, rateLimited = false) {
  return `<!doctype html><html lang="ar" dir="rtl" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>دخول لوحة الإحصائيات · GAME BOX</title><style>
    :root{font-family:system-ui,"Segoe UI",sans-serif;color-scheme:dark;--bg:#080d1a;--panel:#151d35;--text:#f8fafc;--muted:#a8b3cf;--border:#344363;--accent:#22d3ee;--purple:#8b5cf6}*{box-sizing:border-box}body{margin:0;min-height:100vh;color:var(--text);font-size:17px;background:radial-gradient(ellipse at 85% 8%,#38235d 0,transparent 34%),radial-gradient(ellipse at 8% 75%,#0b3040 0,transparent 35%),var(--bg)}:root[data-theme="light"]{color-scheme:light;--bg:#f4f6fb;--panel:#fff;--text:#18243b;--muted:#596780;--border:#d9e1ef;--accent:#168da5;--purple:#6748e8} :root[data-theme="light"] body{background:var(--bg)}header{height:74px;padding:12px max(22px,5vw);display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--border);background:color-mix(in srgb,var(--bg) 90%,transparent)}.brand{color:var(--text);text-decoration:none;font-weight:900;letter-spacing:.04em}.brand span{color:var(--accent)}.actions{display:flex;gap:9px}button,input{font:inherit}.small{border:1px solid var(--border);border-radius:10px;background:var(--panel);color:var(--text);padding:9px 12px;cursor:pointer}.wrap{width:min(680px,92%);margin:clamp(36px,9vh,90px) auto}.eyebrow{color:var(--accent);font-size:13px;font-weight:800;letter-spacing:.15em}h1{font-size:clamp(32px,6vw,48px);margin:.3em 0}.intro{color:var(--muted);line-height:1.8}.card{margin-top:28px;padding:clamp(22px,5vw,34px);border:1px solid var(--border);border-radius:20px;background:var(--panel);box-shadow:0 24px 70px #0002}.card h2{margin:0 0 8px}.card p{color:var(--muted);line-height:1.7}label{display:block;margin:20px 0 8px;font-weight:700}input{width:100%;padding:14px;border:1px solid var(--border);border-radius:12px;background:var(--bg);color:var(--text)}input:focus{outline:2px solid var(--accent);outline-offset:2px}.submit{width:100%;margin-top:15px;border:0;border-radius:12px;padding:14px;color:white;background:var(--purple);font-weight:800;cursor:pointer}.submit:hover{filter:brightness(1.1)}.error{min-height:24px;color:#fb7185}.error[hidden]{display:none}
    </style></head><body><header><a class="brand" href="https://nour0112736754-cyber.github.io/Game-Box-site/" aria-label="GAME BOX">GAME <span>BOX</span></a><div class="actions"><button class="small" id="language" type="button">English</button><button class="small" id="theme" type="button" aria-label="التبديل إلى الوضع الفاتح">☀</button></div></header><main class="wrap"><p class="eyebrow" data-en="PRIVATE ANALYTICS" data-ar="إحصائيات خاصة">إحصائيات خاصة</p><h1 data-en="Download analytics" data-ar="إحصائيات التنزيلات">إحصائيات التنزيلات</h1><p class="intro" data-en="A clear view of official publisher download activity, with a dated daily report." data-ar="عرض واضح لنشاط التنزيل من الناشرين الرسميين، مع تقرير يومي بالتواريخ.">عرض واضح لنشاط التنزيل من الناشرين الرسميين، مع تقرير يومي بالتواريخ.</p><section class="card"><h2 data-en="Dashboard sign in" data-ar="دخول لوحة الإحصائيات">دخول لوحة الإحصائيات</h2><p data-en="Enter the dashboard password to view the report." data-ar="أدخل كلمة مرور لوحة الإحصائيات لعرض التقرير.">أدخل كلمة مرور لوحة الإحصائيات لعرض التقرير.</p><form method="post" action="/dashboard/login"><label for="password" data-en="Password" data-ar="كلمة المرور">كلمة المرور</label><input id="password" name="password" type="password" autocomplete="current-password" required><button class="submit" type="submit" data-en="Open dashboard" data-ar="فتح لوحة الإحصائيات">فتح لوحة الإحصائيات</button></form><p class="error"${error ? "" : " hidden"} data-en="${rateLimited ? "Too many attempts. Wait one minute, then try again." : "The password was not accepted. Please try again."}" data-ar="${rateLimited ? "محاولات كثيرة. انتظر دقيقة ثم حاول مرة أخرى." : "كلمة المرور غير صحيحة. حاول مرة أخرى."}">${error ? (rateLimited ? "محاولات كثيرة. انتظر دقيقة ثم حاول مرة أخرى." : "كلمة المرور غير صحيحة. حاول مرة أخرى.") : ""}</p></section></main><script>
    const root=document.documentElement,langButton=document.getElementById('language'),themeButton=document.getElementById('theme');function setLang(lang){root.lang=lang;root.dir=lang==='ar'?'rtl':'ltr';document.querySelectorAll('[data-en][data-ar]').forEach(el=>el.textContent=el.dataset[lang]);langButton.textContent=lang==='ar'?'English':'العربية';try{localStorage.setItem('gamebox-dashboard-language',lang)}catch{}}try{setLang(localStorage.getItem('gamebox-dashboard-language')==='en'?'en':'ar');const saved=localStorage.getItem('gamebox-dashboard-theme');if(saved==='light')root.dataset.theme='light'}catch{}function updateThemeButton(){const light=root.dataset.theme==='light';themeButton.textContent=light?'☾':'☀';themeButton.setAttribute('aria-label',root.lang==='ar'?(light?'التبديل إلى الوضع الداكن':'التبديل إلى الوضع الفاتح'):(light?'Switch to dark mode':'Switch to light mode'))}updateThemeButton();themeButton.addEventListener('click',()=>{root.dataset.theme=root.dataset.theme==='light'?'dark':'light';try{localStorage.setItem('gamebox-dashboard-theme',root.dataset.theme)}catch{}updateThemeButton()});langButton.addEventListener('click',()=>setLang(root.lang==='ar'?'en':'ar'));
    </script></body></html>`;
}

function dashboardPage() {
  return `<!doctype html>
<html lang="ar" dir="rtl" data-theme="light">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light">
  <title>إحصائيات GAME BOX</title>
  <style>
    :root {
      font-family: "Segoe UI", Tahoma, Arial, sans-serif;
      color-scheme: light;
      --bg: #f4f6fb; --surface: #fff; --surface2: #f7f8fc;
      --text: #18243b; --muted: #596780; --border: #d9e1ef;
      --accent: #6748e8; --cyan: #168da5; --green: #078565;
      --orange: #bd6a19; --red: #b52f4b; --shadow: #2739580d;
    }
    :root[data-theme="dark"] {
      color-scheme: dark;
      --bg: #0d1424; --surface: #141e32; --surface2: #1b2740;
      --text: #edf2ff; --muted: #a0acc5; --border: #2a3853;
      --accent: #9a86ff; --cyan: #48d6e4; --green: #44d7af;
      --orange: #f2b35c; --red: #ff8192; --shadow: #0003;
    }
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; color: var(--text); background: var(--bg); background-image: none; }
    header {
      min-height: 78px; padding: 12px max(22px, calc((100% - 1180px) / 2)); direction: ltr;
      display: flex; align-items: center; justify-content: space-between; gap: 16px;
      color: #fff; background: #141e39; box-shadow: 0 8px 26px #18254425;
    }
    .brand { color: #fff; font-size: 21px; font-weight: 900; letter-spacing: .05em; text-decoration: none; white-space: nowrap; }
    .brand span { color: #70e0d0; }
    .actions { display: flex; align-items: center; gap: 8px; direction: rtl; }
    button, select { font: inherit; }
    .action { min-height: 40px; padding: 8px 12px; border: 1px solid #ffffff35; border-radius: 10px; color: #edf2ff; background: #ffffff10; cursor: pointer; }
    .action:hover { border-color: #70e0d0; }
    .logout { color: #dbe4f5; }
    main { width: min(1180px, 94%); margin: auto; padding: 32px 0 52px; }
    .heading-row { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; margin-bottom: 18px; }
    .eyebrow { margin: 0 0 7px; color: var(--accent); font-size: 12px; font-weight: 800; letter-spacing: .12em; }
    .title { margin: 0; font-size: clamp(30px, 4vw, 40px); line-height: 1.35; letter-spacing: -.025em; }
    .intro { margin: 5px 0 0; color: var(--muted); line-height: 1.7; }
    .period-control { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
    .period-label { color: var(--muted); font-size: 12px; font-weight: 700; }
    .period-select { min-width: 150px; padding-inline: 12px; color: var(--text); background: var(--surface); border: 1px solid var(--border); }
    .action.refresh { border-color: var(--accent); color: #fff; background: var(--accent); font-weight: 700; padding-inline: 16px; }
    .refresh:disabled { opacity: .6; cursor: wait; }
    .notice { display: flex; align-items: center; gap: 10px; margin: 0 0 14px; padding: 11px 15px; border: 1px solid color-mix(in srgb, var(--green) 23%, var(--border)); border-radius: 12px; color: color-mix(in srgb, var(--green) 70%, var(--text)); background: color-mix(in srgb, var(--green) 9%, var(--surface)); font-size: 12px; line-height: 1.6; }
    .notice-mark { flex: 0 0 21px; width: 21px; height: 21px; display: grid; place-items: center; border-radius: 50%; color: var(--green); background: color-mix(in srgb, var(--green) 16%, transparent); font-weight: 800; }
    .status { min-height: 20px; margin: 0 0 10px; color: var(--muted); font-size: 12px; }
    .status.error { color: var(--red); }
    .metrics { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
    .metric-card { min-width: 0; padding: 15px 16px 14px; border: 1px solid var(--border); border-radius: 16px; background: var(--surface); box-shadow: 0 8px 24px var(--shadow); }
    .metric-label { display: block; min-height: 34px; color: var(--muted); font-size: 13px; font-weight: 600; line-height: 1.6; }
    .metric-value { display: block; margin-top: 3px; color: var(--text); font-size: clamp(23px, 2.4vw, 32px); font-weight: 800; line-height: 1.25; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
    .metric-card:nth-child(2) .metric-value { color: var(--accent); }
    .metric-card:nth-child(3) .metric-value, .metric-change.positive { color: var(--green); }
    .metric-change.negative { color: var(--red); }
    .metric-change { direction: ltr; unicode-bidi: isolate; text-align: right; }
    .metric-card:nth-child(4) .metric-value { color: var(--orange); }
    .metric-card:nth-child(5) .metric-value { color: var(--cyan); }
    .metric-context { display: block; margin-top: 3px; color: var(--muted); font-size: 11px; line-height: 1.6; }
    .panel { min-width: 0; margin-top: 16px; padding: 20px; border: 1px solid var(--border); border-radius: 17px; background: var(--surface); box-shadow: 0 8px 24px var(--shadow); }
    .panel-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 13px; }
    .panel-title { margin: 0; font-size: 19px; font-weight: 750; }
    .panel-subtitle { margin: 3px 0 0; color: var(--muted); font-size: 11px; }
    .today { padding: 8px 12px; border-radius: 10px; color: var(--muted); background: var(--surface2); font-size: 11px; line-height: 1.6; text-align: start; }
    .today strong { color: var(--text); }
    .chart-scroll { overflow-x: auto; padding-bottom: 3px; }
    .chart { height: 310px; min-width: 620px; }
    .chart svg { display: block; width: 100%; height: 100%; }
    .gridline { stroke: var(--border); stroke-width: 1; }
    .chart-empty { fill: var(--muted); font: 600 14px "Segoe UI", Tahoma, sans-serif; }
    .bar { fill: var(--accent); opacity: .94; }
    .bar.today-bar { fill: var(--green); }
    .value { fill: var(--text); font: 700 12px system-ui, sans-serif; }
    .weekday { fill: var(--muted); font: 11px system-ui, sans-serif; }
    .date { fill: var(--text); font: 600 11px system-ui, sans-serif; }
    .lower-grid { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(260px, .75fr); gap: 16px; align-items: stretch; }
    .ranking-head, .rank-row { display: grid; grid-template-columns: minmax(150px, 1.2fr) minmax(100px, 1.6fr) 62px; gap: 12px; align-items: center; }
    .ranking-head { padding: 0 4px 9px; border-bottom: 1px solid var(--border); color: var(--muted); font-size: 10px; }
    .ranking { display: grid; }
    .rank-row { padding: 10px 4px; border-bottom: 1px solid color-mix(in srgb, var(--border) 75%, transparent); }
    .rank-row:last-child { border-bottom: 0; }
    .rank-game { display: flex; align-items: center; gap: 9px; min-width: 0; }
    .rank-number { flex: 0 0 24px; width: 24px; height: 24px; display: grid; place-items: center; border-radius: 8px; color: var(--muted); background: var(--surface2); font-size: 10px; font-weight: 800; }
    .rank-row:first-child .rank-number { color: var(--accent); background: color-mix(in srgb, var(--accent) 13%, var(--surface)); }
    .game { overflow: hidden; color: var(--text); font-size: 12px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
    .track { height: 8px; overflow: hidden; border-radius: 99px; background: color-mix(in srgb, var(--muted) 14%, transparent); }
    .fill { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--accent), var(--cyan)); }
    .count { color: var(--text); font-size: 12px; font-weight: 700; text-align: end; font-variant-numeric: tabular-nums; }
    .empty { margin: 16px 4px; color: var(--muted); font-size: 13px; }
    .distribution-wrap { min-height: 180px; display: grid; grid-template-columns: minmax(130px, .8fr) minmax(110px, 1fr); align-items: center; gap: 16px; }
    .donut { width: min(170px, 100%); aspect-ratio: 1; display: grid; place-items: center; margin: auto; border-radius: 50%; position: relative; }
    .donut::before { content: ""; position: absolute; inset: 24%; border-radius: 50%; background: var(--surface); }
    .donut-center { z-index: 1; text-align: center; }
    .donut-total { display: block; font-size: 22px; font-weight: 800; font-variant-numeric: tabular-nums; }
    .donut-caption { display: block; color: var(--muted); font-size: 10px; }
    .legend { display: grid; gap: 11px; min-width: 0; }
    .legend-row { display: grid; grid-template-columns: 9px minmax(0, 1fr) auto; align-items: center; gap: 7px; font-size: 12px; }
    .legend-dot { width: 8px; height: 8px; border-radius: 50%; }
    .legend-name { overflow: hidden; color: var(--text); text-overflow: ellipsis; white-space: nowrap; }
    .legend-value { color: var(--text); font-weight: 700; font-variant-numeric: tabular-nums; }
    [hidden] { display: none !important; }
    @media (max-width: 900px) { .metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); } .lower-grid { grid-template-columns: 1fr; } }
    @media (max-width: 680px) {
      header { min-height: 66px; padding-inline: 4%; }
      .actions { gap: 5px; }
      .action { min-height: 36px; padding: 7px 9px; font-size: 11px; }
      main { padding-top: 25px; }
      .heading-row { align-items: flex-start; flex-direction: column; }
      .period-control { width: 100%; }
      .period-select { flex: 1; min-width: 0; }
      .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
      .metric-card, .panel { padding: 15px; }
      .metric-label { min-height: 30px; }
      .panel-head { align-items: flex-start; flex-direction: column; }
      .today { width: 100%; }
      .ranking-head, .rank-row { grid-template-columns: minmax(110px, 1fr) minmax(60px, 1fr) 42px; gap: 8px; padding-inline: 2px; }
      .distribution-wrap { grid-template-columns: 1fr 1fr; gap: 10px; }
      .donut { width: min(145px, 100%); }
      .chart { height: 280px; }
    }
    @media (max-width: 390px) {
      .metric-card { padding: 12px 10px; }
      .metric-value { font-size: 21px; }
      .distribution-wrap { grid-template-columns: 1fr; }
      .donut { width: 130px; }
      .legend { grid-template-columns: 1fr 1fr; }
    }
  </style>
</head>
<body>
<header><a class="brand" href="https://nour0112736754-cyber.github.io/Game-Box-site/" aria-label="GAME BOX">GAME <span>BOX</span></a><div class="actions"><button class="action" id="language" type="button">English</button><button class="action" id="theme" type="button" aria-label="التبديل إلى الوضع الفاتح">☀</button><button class="action logout" id="logout" type="button" data-en="Sign out" data-ar="تسجيل الخروج">تسجيل الخروج</button></div></header>
<main>
  <div class="heading-row"><div><p class="eyebrow" data-en="PRIVATE ANALYTICS" data-ar="إحصائيات خاصة">إحصائيات خاصة</p><h1 class="title" data-en="Download analytics" data-ar="إحصائيات التنزيلات">إحصائيات التنزيلات</h1><p class="intro" data-en="A practical view of download activity from official game publishers, with date-based trends and a ranking for the selected period." data-ar="عرض عملي لنشاط التنزيل من الناشرين الرسميين، مع متابعة التغيرات حسب التاريخ وترتيب الألعاب خلال الفترة المختارة.">عرض عملي لنشاط التنزيل من الناشرين الرسميين، مع متابعة التغيرات حسب التاريخ وترتيب الألعاب خلال الفترة المختارة.</p></div><div class="period-control"><label class="period-label" for="period" data-en="REPORTING PERIOD" data-ar="الفترة الزمنية">الفترة الزمنية</label><select class="action period-select" id="period" aria-label="Reporting period"><option value="7" data-en="Last 7 days" data-ar="آخر 7 أيام">آخر 7 أيام</option><option value="30" data-en="Last 30 days" data-ar="آخر 30 يومًا">آخر 30 يومًا</option><option value="90" data-en="Last 90 days" data-ar="آخر 90 يومًا">آخر 90 يومًا</option></select><button class="action refresh" id="refresh" type="button" data-en="Refresh report" data-ar="تحديث التقرير">تحديث التقرير</button></div></div>
  <p class="notice"><span class="notice-mark" aria-hidden="true">i</span><span data-en="These figures count selections of the official download buttons. They do not confirm that a game file finished downloading." data-ar="هذه الأرقام تحصي اختيار أزرار التنزيل الرسمية، ولا تؤكد اكتمال تحميل ملف اللعبة.">هذه الأرقام تحصي اختيار أزرار التنزيل الرسمية، ولا تؤكد اكتمال تحميل ملف اللعبة.</span></p>
  <p class="status" id="status" role="status" aria-live="polite" data-en="Loading report…" data-ar="جارٍ تحميل التقرير…">جارٍ تحميل التقرير…</p>
  <section class="metrics" aria-label="ملخص الإحصائيات">
    <article class="metric-card"><span class="metric-label" data-en="All-time download starts" data-ar="إجمالي مرات بدء التنزيل">إجمالي مرات بدء التنزيل</span><strong class="metric-value" id="total">—</strong><span class="metric-context" data-en="Since tracking began" data-ar="منذ بدء التسجيل">منذ بدء التسجيل</span></article>
    <article class="metric-card"><span class="metric-label" id="periodLabel">تنزيلات آخر 7 أيام</span><strong class="metric-value" id="periodTotal">—</strong><span class="metric-context" id="periodContext">—</span></article>
    <article class="metric-card"><span class="metric-label" data-en="Change vs previous period" data-ar="التغير عن الفترة السابقة">التغير عن الفترة السابقة</span><strong class="metric-value metric-change" id="change">—</strong><span class="metric-context" id="changeContext">—</span></article>
    <article class="metric-card"><span class="metric-label" data-en="Daily average" data-ar="المتوسط اليومي">المتوسط اليومي</span><strong class="metric-value" id="average">—</strong><span class="metric-context" data-en="Download starts per day" data-ar="مرات بدء التنزيل في اليوم">مرات بدء التنزيل في اليوم</span></article>
    <article class="metric-card"><span class="metric-label" data-en="Games with activity" data-ar="ألعاب سُجل لها نشاط">ألعاب سُجل لها نشاط</span><strong class="metric-value" id="active">—</strong><span class="metric-context" id="activeContext">—</span></article>
  </section>
  <section class="panel"><div class="panel-head"><div><h2 class="panel-title" data-en="Daily download activity" data-ar="نشاط التنزيل اليومي">نشاط التنزيل اليومي</h2><p class="panel-subtitle" id="rangeKicker">آخر 7 أيام</p></div><div class="today" id="todaySummary">—</div></div><div class="chart-scroll"><div class="chart" id="chart"></div></div></section>
  <div class="lower-grid">
    <section class="panel">
      <div class="panel-head">
        <div>
          <h2 class="panel-title" data-en="Top games" data-ar="الألعاب الأعلى تنزيلًا">الألعاب الأعلى تنزيلًا</h2>
          <p class="panel-subtitle" data-en="Ranked by download activity in this period" data-ar="مرتبة حسب نشاط التنزيل خلال الفترة">مرتبة حسب نشاط التنزيل خلال الفترة</p>
        </div>
      </div>
      <div class="ranking-head">
        <span data-en="GAME" data-ar="اللعبة">اللعبة</span>
        <span data-en="SHARE OF TOP GAME" data-ar="مقارنة بالأعلى">مقارنة بالأعلى</span>
        <span class="count" data-en="DOWNLOADS" data-ar="التنزيلات">التنزيلات</span>
      </div>
      <div class="ranking" id="ranking" aria-live="polite"></div>
    </section>
    <section class="panel">
      <div class="panel-head">
        <div>
          <h2 class="panel-title" data-en="Activity distribution" data-ar="توزيع النشاط">توزيع النشاط</h2>
          <p class="panel-subtitle" data-en="Share of download starts in this period" data-ar="حصة مرات بدء التنزيل خلال الفترة">حصة مرات بدء التنزيل خلال الفترة</p>
        </div>
      </div>
      <div class="distribution-wrap">
        <div class="donut" id="donut" role="img" aria-label="توزيع نشاط التنزيل">
          <div class="donut-center">
            <span class="donut-total" id="donutTotal">—</span>
            <span class="donut-caption" data-en="download starts" data-ar="عملية تنزيل">عملية تنزيل</span>
          </div>
        </div>
        <div class="legend" id="legend" aria-live="polite"></div>
      </div>
    </section>
  </div>
</main>
<script>
  const root=document.documentElement,langButton=document.getElementById("language"),themeButton=document.getElementById("theme"),periodSelect=document.getElementById("period"),statusBox=document.getElementById("status");let report=null;
  const isAr=()=>root.lang==="ar",fmt=()=>new Intl.NumberFormat("en-US"),tx=(en,ar)=>isAr()?ar:en;
  function setLang(lang){root.lang=lang;root.dir=lang==="ar"?"rtl":"ltr";document.querySelectorAll("[data-en][data-ar]").forEach(el=>{el.textContent=el.dataset[lang]});langButton.textContent=lang==="ar"?"English":"العربية";periodSelect.setAttribute("aria-label",lang==="ar"?"الفترة الزمنية":"Reporting period");if(report)render(report);try{localStorage.setItem("gamebox-dashboard-language",lang)}catch(_){}}
  try{setLang(localStorage.getItem("gamebox-dashboard-language")==="en"?"en":"ar");if(localStorage.getItem("gamebox-dashboard-theme")==="light")root.dataset.theme="light"}catch(_){}
  function updateThemeButton(){const light=root.dataset.theme==="light";themeButton.textContent=light?"☾":"☀";themeButton.setAttribute("aria-label",isAr()?(light?"التبديل إلى الوضع الداكن":"التبديل إلى الوضع الفاتح"):(light?"Switch to dark mode":"Switch to light mode"))}
  updateThemeButton();themeButton.addEventListener("click",()=>{root.dataset.theme=root.dataset.theme==="light"?"dark":"light";try{localStorage.setItem("gamebox-dashboard-theme",root.dataset.theme)}catch(_){}updateThemeButton()});langButton.addEventListener("click",()=>setLang(isAr()?"en":"ar"));
  function pretty(id){return String(id||"").split("-").map(word=>word.length<=2?word.toUpperCase():word[0].toUpperCase()+word.slice(1)).join(" ")}
  function setStatus(message,error){statusBox.textContent=message;statusBox.classList.toggle("error",Boolean(error))}
  function render(data){report=data;const number=fmt(),periodName=tx("Last ","آخر ")+number.format(data.days)+tx(" days"," يومًا");document.getElementById("total").textContent=number.format(data.totalClicks);document.getElementById("periodTotal").textContent=number.format(data.periodClicks);document.getElementById("periodLabel").textContent=tx("Downloads · ","تنزيلات · ")+periodName;document.getElementById("periodContext").textContent=tx("Compared with the previous ","مقارنة بآخر ")+number.format(data.days)+tx(" days"," يومًا");document.getElementById("rangeKicker").textContent=periodName;document.getElementById("average").textContent=new Intl.NumberFormat("en-US",{maximumFractionDigits:1}).format(data.periodClicks/data.days);document.getElementById("active").textContent=number.format(data.activeGames);document.getElementById("activeContext").textContent=tx("During the selected period","خلال الفترة المختارة");const change=document.getElementById("change"),changeContext=document.getElementById("changeContext");if(data.previousClicks===0){change.textContent=data.periodClicks?tx("New activity","نشاط جديد"):tx("No change","لا تغيير");change.className="metric-value metric-change"}else{const percent=((data.periodClicks-data.previousClicks)/data.previousClicks)*100;change.textContent=(percent>0?"+":"")+new Intl.NumberFormat("en-US",{maximumFractionDigits:1}).format(percent)+"%";change.className="metric-value metric-change "+(percent>0?"positive":percent<0?"negative":"")}changeContext.textContent=tx("Previous period: ","الفترة السابقة: ")+number.format(data.previousClicks)+tx(" download starts"," عملية بدء تنزيل");
    const date=new Date(data.today+"T00:00:00Z"),fullDate=new Intl.DateTimeFormat(isAr()?"ar-EG":"en-US",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(date);document.getElementById("todaySummary").innerHTML="<strong>"+tx("Today","اليوم")+"</strong> · "+fullDate+" · "+number.format(data.todayClicks)+" "+tx("download starts","عملية بدء تنزيل")+" · "+tx("Cairo time","توقيت القاهرة");
    const points=data.daily,max=Math.max(1,...points.map(point=>point.clicks)),width=Math.max(760,points.length*(points.length>14?24:90)),height=310,left=34,right=16,top=24,bottom=64,plotHeight=height-top-bottom,plotWidth=width-left-right,slot=plotWidth/Math.max(points.length,1),barWidth=Math.min(48,slot*.58);const bars=points.map((point,index)=>{const dayDate=new Date(point.day+"T00:00:00Z"),x=left+index*slot+(slot-barWidth)/2,barHeight=point.clicks?(point.clicks/max)*plotHeight:0,y=top+plotHeight-barHeight,isToday=point.day===data.today,locale=isAr()?"ar-EG":"en-US",weekday=new Intl.DateTimeFormat(locale,{weekday:"short",timeZone:"UTC"}).format(dayDate),shortDate=new Intl.DateTimeFormat(locale,{day:"2-digit",month:"short",timeZone:"UTC"}).format(dayDate),exactDate=new Intl.DateTimeFormat(locale,{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(dayDate),title=exactDate+": "+number.format(point.clicks)+" "+tx("download starts","عملية بدء تنزيل"),showLabel=points.length<=14||index%(points.length>45?14:7)===0||index===points.length-1;return '<g><rect class="bar'+(isToday?" today-bar":"")+'" x="'+x+'" y="'+y+'" width="'+barWidth+'" height="'+barHeight+'" rx="6"><title>'+title+'</title></rect>'+(points.length<=14&&point.clicks>0?'<text class="value" x="'+(x+barWidth/2)+'" y="'+Math.max(16,y-8)+'" text-anchor="middle">'+number.format(point.clicks)+'</text>':'')+(showLabel?'<text class="weekday" x="'+(x+barWidth/2)+'" y="'+(height-32)+'" text-anchor="middle">'+weekday+'</text>':'')+(showLabel?'<text class="date" x="'+(x+barWidth/2)+'" y="'+(height-10)+'" text-anchor="middle">'+shortDate+'</text>':'')+'</g>'}).join("");const grid=[0,1,2,3].map(step=>{const y=top+(plotHeight*step)/3;return '<line class="gridline" x1="'+left+'" y1="'+y+'" x2="'+(width-right)+'" y2="'+y+'"/>'}).join("");const chart=document.getElementById("chart");chart.style.minWidth=width+"px";const emptyMessage=points.every(point=>point.clicks===0)?'<text class="chart-empty" x="'+(width/2)+'" y="'+(top+plotHeight/2)+'" text-anchor="middle">'+tx("No download activity in this period","لا يوجد نشاط تنزيل خلال هذه الفترة")+'</text>':'';chart.innerHTML='<svg viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+tx("Daily download activity for the last ","نشاط التنزيل اليومي خلال آخر ")+data.days+tx(" days"," يومًا")+'">'+grid+emptyMessage+bars+'</svg>';
    const ranking=data.ranking,maxRank=Math.max(1,...ranking.map(item=>item.clicks));document.getElementById("ranking").innerHTML=ranking.length?ranking.map((item,index)=>'<div class="rank-row"><div class="rank-game"><span class="rank-number">'+(index+1)+'</span><span class="game">'+pretty(item.gameId)+'</span></div><span class="track" role="meter" aria-label="'+tx("Share of top game","مقارنة بالأعلى")+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round((item.clicks/maxRank)*100)+'"><span class="fill" style="width:'+Math.max(2,(item.clicks/maxRank)*100)+'%"></span></span><span class="count">'+number.format(item.clicks)+'</span></div>').join(""):'<p class="empty">'+tx("No download activity has been recorded for this period yet.","لا يوجد نشاط تنزيل مسجل خلال هذه الفترة حتى الآن.")+'</p>';
    renderDistribution(data, number);
  }
  function renderDistribution(data, number) {
    const ranking = data.ranking || [];
    const colors = ["var(--accent)", "var(--green)", "var(--orange)", "var(--cyan)"];
    const entries = ranking.slice(0, 3).map((item, index) => ({
      name: pretty(item.gameId),
      clicks: item.clicks,
      color: colors[index],
    }));
    const rankedClicks = entries.reduce((total, item) => total + item.clicks, 0);
    const otherClicks = Math.max(0, data.periodClicks - rankedClicks);
    if (otherClicks > 0 || entries.length === 0) {
      entries.push({
        name: tx("Other games", "ألعاب أخرى"),
        clicks: otherClicks,
        color: colors[3],
      });
    }

    let position = 0;
    const segments = entries.map((item) => {
      const start = position;
      position += data.periodClicks
        ? (item.clicks / data.periodClicks) * 100
        : 0;
      return item.color + " " + start + "% " + position + "%";
    });
    const donut = document.getElementById("donut");
    donut.style.background = data.periodClicks
      ? "conic-gradient(" + segments.join(",") + ")"
      : "var(--surface2)";
    donut.setAttribute(
      "aria-label",
      tx(
        "Download activity distribution, " + number.format(data.periodClicks) + " starts",
        "توزيع نشاط التنزيل، " + number.format(data.periodClicks) + " عملية",
      ),
    );
    document.getElementById("donutTotal").textContent = number.format(
      data.periodClicks,
    );
    document.getElementById("legend").innerHTML = entries
      .filter((item) => item.clicks > 0 || entries.length === 1)
      .map(
        (item) =>
          '<div class="legend-row"><span class="legend-dot" style="background:' +
          item.color +
          '"></span><span class="legend-name">' +
          item.name +
          '</span><span class="legend-value">' +
          number.format(item.clicks) +
          "</span></div>",
      )
      .join("");
  }
  async function load(){const button=document.getElementById("refresh");button.disabled=true;setStatus(tx("Loading report…","جارٍ تحميل التقرير…"),false);try{const response=await fetch("/dashboard/data?days="+encodeURIComponent(periodSelect.value),{credentials:"same-origin",cache:"no-store"});if(response.status===401){location.replace("/dashboard");return}if(!response.ok)throw new Error("Request failed");const data=await response.json();render(data);setStatus(tx("Report updated.","تم تحديث التقرير."),false)}catch(_){setStatus(tx("Could not load the report. Refresh and try again.","تعذر تحميل التقرير. حدّث الصفحة وحاول مرة أخرى."),true)}finally{button.disabled=false}}
  document.getElementById("refresh").addEventListener("click",load);periodSelect.addEventListener("change",load);document.getElementById("logout").addEventListener("click",async()=>{await fetch("/dashboard/logout",{method:"POST",credentials:"same-origin"});location.replace("/dashboard")});load();
</script>
</body></html>`;
}
function redirect(request, path, headers = {}) {
  return new Response(null, {
    status: 303,
    headers: { Location: new URL(path, request.url).href, ...headers },
  });
}

async function dashboardData(env, requestedDays = 7) {
  const days = [7, 30, 90].includes(Number(requestedDays))
    ? Number(requestedDays)
    : 7;
  const totals = await env.DB.prepare(
    "SELECT COUNT(*) AS total_clicks, COUNT(DISTINCT game_id) AS active_games FROM game_download_clicks",
  ).first();
  const today = cairoDay();
  const startDay = cairoDay(days - 1);
  const previousEnd = cairoDay(days);
  const previousStart = cairoDay(days * 2 - 1);
  const periodTotals = await env.DB.prepare(
    "SELECT COUNT(*) AS total_clicks, COUNT(DISTINCT game_id) AS active_games FROM game_download_clicks WHERE click_day >= ? AND click_day <= ?",
  )
    .bind(startDay, today)
    .first();
  const previousTotals = await env.DB.prepare(
    "SELECT COUNT(*) AS total_clicks FROM game_download_clicks WHERE click_day >= ? AND click_day <= ?",
  )
    .bind(previousStart, previousEnd)
    .first();
  const dailyRows = await env.DB.prepare(
    "SELECT click_day AS day, COUNT(*) AS clicks FROM game_download_clicks WHERE click_day >= ? AND click_day <= ? GROUP BY click_day ORDER BY click_day",
  )
    .bind(startDay, today)
    .all();
  const rankingRows = await env.DB.prepare(
    "SELECT game_id, COUNT(*) AS clicks FROM game_download_clicks WHERE click_day >= ? AND click_day <= ? GROUP BY game_id ORDER BY clicks DESC, game_id ASC LIMIT 10",
  )
    .bind(startDay, today)
    .all();
  const dailyMap = new Map(
    (dailyRows.results || []).map((row) => [row.day, Number(row.clicks) || 0]),
  );
  const daily = [];
  const todayUtc = new Date(`${today}T00:00:00Z`);
  for (let offset = days - 1; offset >= 0; offset--) {
    const date = new Date(todayUtc);
    date.setUTCDate(date.getUTCDate() - offset);
    const day = date.toISOString().slice(0, 10);
    daily.push({ day, clicks: dailyMap.get(day) || 0 });
  }
  const todayClicks = dailyMap.get(today) || 0;
  return {
    today,
    days,
    totalClicks: Number(totals?.total_clicks) || 0,
    activeGames: Number(periodTotals?.active_games) || 0,
    todayClicks,
    periodClicks: Number(periodTotals?.total_clicks) || 0,
    previousClicks: Number(previousTotals?.total_clicks) || 0,
    daily,
    ranking: (rankingRows.results || []).map((row) => ({
      gameId: row.game_id,
      clicks: Number(row.clicks) || 0,
    })),
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, service: "GAME BOX analytics" }, 200, origin);
    }

    if (url.pathname === "/dashboard" || url.pathname === "/dashboard/") {
      if (!env.DASHBOARD_PASSWORD)
        return securePage(
          "Dashboard password is not configured. Set the DASHBOARD_PASSWORD Worker secret.",
          { "Content-Type": "text/plain; charset=utf-8" },
        );
      if (request.method !== "GET")
        return new Response("Method not allowed", { status: 405 });
      const authenticated = await hasDashboardSession(
        request,
        env.DASHBOARD_PASSWORD,
      );
      return securePage(authenticated ? dashboardPage() : loginPage());
    }
    if (url.pathname === "/dashboard/login" && request.method === "POST") {
      if (!env.DASHBOARD_PASSWORD)
        return new Response("Dashboard password is not configured.", {
          status: 503,
        });
      if (!env.LOGIN_RATE_LIMITER)
        return new Response("Login rate limiting is not configured.", {
          status: 503,
        });
      const loginLimit = await checkRateLimit(
        env.LOGIN_RATE_LIMITER,
        request,
        "dashboard-login",
      );
      if (!loginLimit.available)
        return new Response("Login rate limiting is temporarily unavailable.", {
          status: 503,
        });
      if (!loginLimit.success) {
        return new Response(loginPage(true, true), {
          status: 429,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
            "Retry-After": "60",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "X-Frame-Options": "DENY",
            "Content-Security-Policy":
              "default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
          },
        });
      }
      const contentLength = Number(request.headers.get("Content-Length") || 0);
      if (contentLength > 4096)
        return new Response("Request too large", {
          status: 413,
          headers: { "Cache-Control": "no-store" },
        });
      let form;
      try {
        form = await request.formData();
      } catch {
        return securePage(loginPage(true), {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        });
      }
      const submitted = String(form.get("password") || "");
      if (
        submitted.length > 256 ||
        !constantTimeEqual(submitted, env.DASHBOARD_PASSWORD)
      ) {
        return securePage(loginPage(true), {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        });
      }
      const expiry = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
      const token = await signSession(expiry, env.DASHBOARD_PASSWORD);
      return redirect(request, "/dashboard", {
        "Set-Cookie": `${SESSION_COOKIE}=${encodeURIComponent(token)}; Max-Age=${SESSION_SECONDS}; Path=/; HttpOnly; Secure; SameSite=Strict`,
      });
    }
    if (url.pathname === "/dashboard/logout" && request.method === "POST") {
      return redirect(request, "/dashboard", {
        "Set-Cookie": `${SESSION_COOKIE}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Strict`,
      });
    }
    if (url.pathname === "/dashboard/data" && request.method === "GET") {
      if (
        !env.DASHBOARD_PASSWORD ||
        !(await hasDashboardSession(request, env.DASHBOARD_PASSWORD))
      ) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
          },
        });
      }
      try {
        return new Response(
          JSON.stringify(
            await dashboardData(env, Number(url.searchParams.get("days") || 7)),
          ),
          {
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "Cache-Control": "no-store",
            },
          },
        );
      } catch {
        return new Response(
          JSON.stringify({ error: "Analytics temporarily unavailable" }),
          {
            status: 503,
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "Cache-Control": "no-store",
            },
          },
        );
      }
    }

    if (request.method !== "POST" || url.pathname !== "/api/download") {
      return json({ error: "Not found" }, 404, origin);
    }
    if (!ALLOWED_ORIGINS.has(origin)) {
      return json({ error: "Origin not allowed" }, 403, origin);
    }
    if (!env.DOWNLOAD_RATE_LIMITER) {
      return json(
        { error: "Analytics rate limiting is not configured" },
        503,
        origin,
      );
    }
    const downloadLimit = await checkRateLimit(
      env.DOWNLOAD_RATE_LIMITER,
      request,
      "download-click",
    );
    if (!downloadLimit.available)
      return json(
        { error: "Analytics rate limiting is temporarily unavailable" },
        503,
        origin,
      );
    if (!downloadLimit.success) {
      return json(
        { error: "Too many clicks. Try again shortly." },
        429,
        origin,
      );
    }
    let payload;
    try {
      payload = await request.json();
    } catch {
      return json({ error: "Invalid JSON" }, 400, origin);
    }

    const gameId = typeof payload?.gameId === "string" ? payload.gameId : "";
    if (!/^[a-z0-9-]{1,80}$/.test(gameId)) {
      return json({ error: "Invalid game id" }, 400, origin);
    }
    try {
      await env.DB.prepare(
        "INSERT INTO game_download_clicks (game_id, click_day) VALUES (?, ?)",
      )
        .bind(gameId, cairoDay())
        .run();
      return json({ ok: true }, 201, origin);
    } catch {
      return json({ error: "Analytics temporarily unavailable" }, 503, origin);
    }
  },
};


