// 抽查：对无标题 / 可疑标题的 200 条目取正文片段，确认不是停放页
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const base = path.dirname(fileURLToPath(import.meta.url));
const report = JSON.parse(fs.readFileSync(path.join(base, 'reports/final.json'), 'utf8'));
const sus = /for sale|出售|parked|domain|coming soon|under construction|Account Suspended|Default|Welcome to nginx|IIS Windows|test page|Index of|One domain/i;

const targets = report.results.filter(x => x.ok && (sus.test(x.title || '') || !x.title));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function visible(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const out = [];
let i = 0;
async function worker() {
  while (i < targets.length) {
    const t = targets[i++];
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const r = await fetch(t.url, { signal: ctrl.signal, redirect: 'follow', headers: { 'user-agent': UA, 'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8' } });
      const buf = Buffer.from(await r.arrayBuffer());
      const html = buf.toString('utf8');
      const m = html.match(/<title[^>]*>([\s\S]{0,200}?)<\/title>/i);
      const text = visible(html).slice(0, 120);
      out.push({ id: t.id, name: t.name, url: t.url, status: r.status, title: (m ? m[1].replace(/\s+/g, ' ').trim() : '').slice(0, 60), text });
    } catch (e) {
      out.push({ id: t.id, name: t.name, url: t.url, status: 0, title: '', text: 'ERR ' + String(e?.cause?.code || e?.message || e) });
    } finally { clearTimeout(timer); }
  }
}
await Promise.all(Array.from({ length: 12 }, () => worker()));
out.sort((a, b) => a.id - b.id);
fs.writeFileSync(path.join(base, 'reports', 'suspect_check.json'), JSON.stringify(out, null, 1), 'utf8');
for (const o of out) console.log(`${o.id}\t${o.name}\t${o.status}\t${o.title}\t${o.text.slice(0, 70)}`);
