// 链接实测校验器：GET + 跟随重定向 + 超时 + 重试；不下载正文，拿到响应头即断流
import fs from 'node:fs';

const inFile = process.argv[2];
const outFile = process.argv[3];
const CONC = Number(process.argv[4] || 24);
const TIMEOUT = 15000;
const TRIES = 2;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36';
const BLOCKED = new Set([401, 403, 405, 406, 407, 429, 451]);

const list = JSON.parse(fs.readFileSync(inFile, 'utf8'));

async function once(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  const t0 = Date.now();
  try {
    const r = await fetch(url, {
      redirect: 'follow',
      signal: ctrl.signal,
      headers: {
        'user-agent': UA,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7',
      },
    });
    clearTimeout(timer);
    try { await r.body?.cancel(); } catch {}
    return { status: r.status, final: r.url, ms: Date.now() - t0 };
  } catch (e) {
    clearTimeout(timer);
    const timedOut = e?.name === 'AbortError';
    return { status: 0, error: timedOut ? 'timeout' : String(e?.cause?.code || e?.code || e?.message || e).slice(0, 70), ms: Date.now() - t0 };
  }
}

async function check(item) {
  let url = item.url;
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  let r = await once(url);
  if (r.status === 0 && url.startsWith('https://')) {
    const alt = 'http://' + url.slice(8);
    const r2 = await once(alt);
    if (r2.status > 0) r = { ...r2, schemeFallback: true };
  }
  if (r.status === 0) {
    const retry = await once(url);
    if (retry.status > 0) r = retry;
  }
  const ok = r.status >= 200 && r.status < 300;
  const blocked = BLOCKED.has(r.status);
  return { ...item, url, status: r.status, final: r.final || '', ok, blocked, error: r.error || '', ms: r.ms, schemeFallback: !!r.schemeFallback };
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
    if (done % 25 === 0 || done === total) {
      process.stdout.write(`  ${done}/${total}  ${((Date.now() - started) / 1000).toFixed(0)}s\n`);
    }
  }
}

await Promise.all(Array.from({ length: Math.min(CONC, total) }, () => worker()));

const okN = results.filter(x => x.ok).length;
const blockN = results.filter(x => !x.ok && x.blocked).length;
const badN = results.filter(x => !x.ok && !x.blocked).length;
fs.writeFileSync(outFile, JSON.stringify({ summary: { total, ok: okN, blocked: blockN, bad: badN, seconds: ((Date.now() - started) / 1000).toFixed(0) }, results }, null, 1), 'utf8');
process.stdout.write(`完成: 通过 ${okN} / 拦截 ${blockN} / 失败 ${badN}，耗时 ${((Date.now() - started) / 1000).toFixed(0)}s\n`);
