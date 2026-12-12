// 最终校验 v4：状态码 + 正文字数 + 反爬/停放页特征识别
// 判定：ok = 2xx 且正文 >= 500 字节 且 未命中挑战页/停放页特征
import fs from 'node:fs';

const inFile = process.argv[2];
const outFile = process.argv[3];
const CONC = Number(process.argv[4] || 32);

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const WAF_CODES = new Set([401, 403, 405, 406, 407, 429, 451, 457, 468, 503, 521, 522, 523]);
const DNSISH = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'UND_ERR_CONNECT_TIMEOUT', 'fetch failed', 'ERR_TLS_CERT_ALTNAME_INVALID', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'CERT_HAS_EXPIRED', 'EPROTO', 'EHOSTUNREACH', 'ENETUNREACH', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT']);

// 挑战页 / 停放页 / 错误壳页特征（小写匹配）
const MARKERS = [
  'cf_app_waf', '_waf_', 'incapsula', 'request unsuccessful', 'just a moment',
  'checking your browser', 'enable javascript and cookies', 'attention required',
  '正在检测当前网络环境', '安全验证', '人机验证', '滑动验证', '访问过于频繁',
  'too many connections', 'one domain', 'xinggongchang', '精品域名', '域名出售',
  'this domain is for sale', 'buy this domain', 'parked domain', 'access denied',
  'error 1020', 'web application firewall',
];

const list = JSON.parse(fs.readFileSync(inFile, 'utf8'));

async function once(url, timeout) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  const t0 = Date.now();
  try {
    const r = await fetch(url, {
      redirect: 'follow',
      signal: ctrl.signal,
      headers: {
        'user-agent': UA,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'upgrade-insecure-requests': '1',
      },
    });
    clearTimeout(timer);
    let body = '';
    let title = '';
    try { body = await r.text(); } catch {}
    const m = body.match(/<title[^>]*>([\s\S]{0,150}?)<\/title>/i);
    if (m) title = m[1].replace(/\s+/g, ' ').trim();
    const low = body.slice(0, 20000).toLowerCase();
    const hit = MARKERS.find(k => low.includes(k)) || '';
    return { status: r.status, final: r.url, title, len: body.length, hit, ms: Date.now() - t0 };
  } catch (e) {
    clearTimeout(timer);
    return { status: 0, error: (e?.name === 'AbortError' ? 'timeout' : String(e?.cause?.code || e?.code || e?.message || e)).slice(0, 60), len: 0, hit: '', ms: Date.now() - t0 };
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
      const r2 = await once(v.toString(), 12000);
      if (r2.status > 0) return pack(item, v.toString(), r2);
    } catch {}
    if (url.startsWith('https://')) {
      const alt = 'http://' + url.slice(8);
      const r3 = await once(alt, 12000);
      if (r3.status > 0) return pack(item, alt, r3);
    }
  }
  return pack(item, url, r);
}

function pack(item, url, r) {
  const httpOk = r.status >= 200 && r.status < 300;
  const thin = r.len > 0 && r.len < 500;      // 极小正文：多半是挑战壳
  const empty = r.len === 0;                  // 空正文：抓取被挡
  const challenge = !!r.hit || thin || (httpOk && empty);
  const ok = httpOk && !challenge;
  const blocked = !ok && (WAF_CODES.has(r.status) || challenge || r.status === 202);
  return { ...item, url, final: r.final || '', status: r.status, title: r.title || '', len: r.len, hit: r.hit || '', ok, blocked, error: r.error || '', ms: r.ms };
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
process.stdout.write(`完成: 严格通过 ${okN} / 拦截 ${bN} / 失败 ${total - okN - bN}，耗时 ${((Date.now() - started) / 1000).toFixed(0)}s\n`);
