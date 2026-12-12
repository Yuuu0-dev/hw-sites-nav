// 最终校验：快路径（9s 超时，2 次尝试；仅 DNS/连接类错误才试 www 与 http 变体）
import fs from 'node:fs';

const inFile = process.argv[2];
const outFile = process.argv[3];
const CONC = Number(process.argv[4] || 32);

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const BLOCKED = new Set([401, 403, 405, 406, 407, 429, 451, 457, 468, 503]);
const DNSISH = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'UND_ERR_CONNECT_TIMEOUT', 'fetch failed', 'ERR_TLS_CERT_ALTNAME_INVALID', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'CERT_HAS_EXPIRED', 'EPROTO', 'EHOSTUNREACH', 'ENETUNREACH']);

const list = JSON.parse(fs.readFileSync(inFile, 'utf8'));

async function once(url, timeout) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  const t0 = Date.now();
  try {
    const r = await fetch(url, {
      redirect: 'follow',
      signal: ctrl.signal,
      headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8' },
    });
    clearTimeout(timer);
    let title = '';
    const ct = r.headers.get('content-type') || '';
    if (ct.includes('text/html')) {
      try {
        const txt = await r.text();
        const m = txt.match(/<title[^>]*>([\s\S]{0,100}?)<\/title>/i);
        if (m) title = m[1].replace(/\s+/g, ' ').trim();
      } catch {}
    } else { try { await r.body?.cancel(); } catch {} }
    return { status: r.status, final: r.url, title, ms: Date.now() - t0 };
  } catch (e) {
    clearTimeout(timer);
    return { status: 0, error: (e?.name === 'AbortError' ? 'timeout' : String(e?.cause?.code || e?.code || e?.message || e)).slice(0, 60), ms: Date.now() - t0 };
  }
}

async function check(item) {
  let url = item.url;
  let r = await once(url, 9000);
  if (r.status === 0) r = await once(url, 12000);
  if (r.status === 0 && DNSISH.has(r.error)) {
    try {
      const u = new URL(url);
      const v = new URL(url);
      v.hostname = u.hostname.startsWith('www.') ? u.hostname.slice(4) : 'www.' + u.hostname;
      const r2 = await once(v.toString(), 9000);
      if (r2.status > 0) { return pack(item, v.toString(), r2); }
    } catch {}
    if (url.startsWith('https://')) {
      const r3 = await once('http://' + url.slice(8), 9000);
      if (r3.status > 0) return pack(item, 'http://' + url.slice(8), r3);
    }
  }
  return pack(item, url, r);
}

function pack(item, url, r) {
  const ok = r.status >= 200 && r.status < 300;
  return { ...item, url, final: r.final || '', status: r.status, title: r.title || '', ok, blocked: !ok && BLOCKED.has(r.status), error: r.error || '', ms: r.ms };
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
    if (done % 100 === 0 || done === total) process.stdout.write(`  ${done}/${total}  ${((Date.now() - started) / 1000).toFixed(0)}s\n`);
  }
}
await Promise.all(Array.from({ length: Math.min(CONC, total) }, () => worker()));

const okN = results.filter(x => x.ok).length;
const bN = results.filter(x => !x.ok && x.blocked).length;
fs.writeFileSync(outFile, JSON.stringify({ summary: { total, ok: okN, blocked: bN, bad: total - okN - bN, seconds: ((Date.now() - started) / 1000).toFixed(0) }, results }, null, 1), 'utf8');
process.stdout.write(`完成: 200通过 ${okN} / 拦截 ${bN} / 失败 ${total - okN - bN}，耗时 ${((Date.now() - started) / 1000).toFixed(0)}s\n`);
