// 链接实测校验器 v2：变体探测 + 3 次重试 + 反爬头；不下载正文
import fs from 'node:fs';

const inFile = process.argv[2];
const outFile = process.argv[3];
const CONC = Number(process.argv[4] || 24);
const TIMEOUT = 18000;

const UAS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
];
const BLOCKED = new Set([401, 403, 405, 406, 407, 429, 451, 503, 457, 468]);

const list = JSON.parse(fs.readFileSync(inFile, 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function once(url, ua, extra = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  const t0 = Date.now();
  try {
    const r = await fetch(url, {
      redirect: 'follow',
      signal: ctrl.signal,
      headers: {
        'user-agent': ua,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'accept-language': 'zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7',
        'cache-control': 'no-cache',
        'upgrade-insecure-requests': '1',
        ...extra,
      },
    });
    clearTimeout(timer);
    let title = '';
    const ct = r.headers.get('content-type') || '';
    if (ct.includes('text/html')) {
      try {
        const txt = await r.text();
        const m = txt.match(/<title[^>]*>([\s\S]{0,120}?)<\/title>/i);
        if (m) title = m[1].replace(/\s+/g, ' ').trim();
      } catch {}
    } else {
      try { await r.body?.cancel(); } catch {}
    }
    return { status: r.status, final: r.url, title, ms: Date.now() - t0 };
  } catch (e) {
    clearTimeout(timer);
    return { status: 0, error: (e?.name === 'AbortError' ? 'timeout' : String(e?.cause?.code || e?.code || e?.message || e)).slice(0, 70), ms: Date.now() - t0 };
  }
}

function variants(url) {
  const out = [url];
  try {
    const u = new URL(url);
    if (u.hostname.startsWith('www.')) {
      const v = new URL(url); v.hostname = u.hostname.slice(4); out.push(v.toString());
    } else {
      const v = new URL(url); v.hostname = 'www.' + u.hostname; out.push(v.toString());
    }
    if (u.protocol === 'https:') {
      const v = new URL(url); v.protocol = 'http:'; out.push(v.toString());
      if (out.length > 1) { const w = new URL(out[1]); w.protocol = 'http:'; out.push(w.toString()); }
    }
  } catch {}
  return [...new Set(out)];
}

async function check(item) {
  const cand = variants(item.url);
  let best = null;
  let tried = [];
  for (const u of cand) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const ua = UAS[attempt % UAS.length];
      const r = await once(u, ua, attempt ? { referer: 'https://www.google.com/' } : {});
      tried.push({ u, status: r.status, error: r.error || '' });
      const ok = r.status >= 200 && r.status < 300;
      if (ok) return { ...item, url: u, final: r.final, status: r.status, title: r.title, ok: true, blocked: false, error: '', ms: r.ms, tried };
      if (!best || (r.status > 0 && best.status === 0)) best = { u, ...r };
      if (r.status > 0) break; // 该变体有响应，不必再重试
    }
    if (best && best.status >= 300) break;
  }
  const status = best ? best.status : 0;
  const blocked = BLOCKED.has(status) && status !== 0;
  return {
    ...item,
    url: best ? best.u : item.url,
    final: best?.final || '',
    status,
    title: best?.title || '',
    ok: false,
    blocked,
    error: best?.error || '',
    ms: best?.ms || 0,
    tried,
  };
}

const results = new Array(list.length);
let idx = 0, done = 0;
const total = list.length;
const started = Date.now();
process.stdout.write(`校验 ${total} 条，并发 ${CONC}\n`);

async function worker() {
  while (true) {
    const i = idx++;
    if (i >= list.length) return;
    results[i] = await check(list[i]);
    done++;
    if (done % 50 === 0 || done === total) {
      process.stdout.write(`  ${done}/${total}  ${((Date.now() - started) / 1000).toFixed(0)}s\n`);
    }
  }
}
await Promise.all(Array.from({ length: Math.min(CONC, total) }, () => worker()));

const okN = results.filter(x => x.ok).length;
const blockN = results.filter(x => !x.ok && x.blocked).length;
const badN = results.filter(x => !x.ok && !x.blocked).length;
fs.writeFileSync(outFile, JSON.stringify({ summary: { total, ok: okN, blocked: blockN, bad: badN, seconds: ((Date.now() - started) / 1000).toFixed(0) }, results }, null, 1), 'utf8');
process.stdout.write(`完成: 200通过 ${okN} / 拦截 ${blockN} / 失败 ${badN}，耗时 ${((Date.now() - started) / 1000).toFixed(0)}s\n`);
