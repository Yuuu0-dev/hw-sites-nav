// 汇总：去重 → 结合实测结果 → 选 1000 条 → 输出 JSON/CSV/MD/给AI文本
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const base = path.dirname(fileURLToPath(import.meta.url));
const reportFiles = process.argv.slice(2).filter(a => !a.startsWith('-'));
const loaded = (reportFiles.length ? reportFiles : ['reports/final.json'])
  .map(f => JSON.parse(fs.readFileSync(path.join(base, f), 'utf8')));
const report = { results: loaded.flatMap(r => r.results) };

const CAT_ORDER = ['采购分销','数据手册','芯片原厂','EDA仿真','PCB制造','开源硬件','嵌入式','社区论坛','技术问答','学习教程','资讯媒体','标准认证','测试测量','信号电源完整性','射频天线','机械热设计','效率工具','代码数据','无源连接器','传感器光电','电源电池','职业招聘'];

const norm = u => u.toLowerCase().replace(/^https?:\/\//,'').replace(/^www\./,'').replace(/\/+$/,'');
const BAD_TITLE = /^(404|403|500|502|503|error|forbidden|not found|access denied|request rejected|request unsuccessful|challenge validation|human verification|security checkpoint|验证码|人机验证|请稍候|just a moment|attention required)/i;
const seenUrl = new Set();
const seenName = new Set();
const rows = [];
const failedRows = [];

for (const raw of report.results) {
  const key = norm(raw.url);
  const nkey = raw.name.replace(/\s+/g,'').toLowerCase();
  if (seenUrl.has(key) || seenName.has(nkey)) continue;
  // 二次判定：只认 HTTP 200；标题即错误页/挑战页的也降级为"拦截"
  const badTitle = BAD_TITLE.test((raw.title || '').trim());
  const is200 = raw.status === 200;
  // 无标题且正文极短：多半是 JS 挑战壳，不能算验证通过
  const thinStub = !raw.title && (raw.len || 0) < 900;
  const pass = raw.ok && is200 && !badTitle && !thinStub;
  const responded = (raw.status || 0) > 0;
  const blockedFlag = !pass && responded && (raw.blocked || badTitle || thinStub || raw.status === 202);
  const r = { ...raw, ok: pass, blocked: blockedFlag };
  if (!r.ok && !r.blocked) { failedRows.push(raw); continue; }
  seenUrl.add(key); seenName.add(nkey);
  rows.push(r);
}

const catRank = c => { const i = CAT_ORDER.indexOf(c); return i < 0 ? 99 : i; };
const ok = rows.filter(r => r.ok).sort((a,b)=> catRank(a.cat)-catRank(b.cat) || a.id-b.id);
const blocked = rows.filter(r => !r.ok).sort((a,b)=> catRank(a.cat)-catRank(b.cat) || a.id-b.id);

// 只收录 HTTP 200 实测通过者；超过 1000 时按分类等比例裁剪，保证每类都有覆盖
const TARGET = 1000;
let picked = [];
if (ok.length <= TARGET) {
  picked = [...ok];
} else {
  const groups = new Map();
  for (const r of ok) {
    if (!groups.has(r.cat)) groups.set(r.cat, []);
    groups.get(r.cat).push(r);
  }
  const total = ok.length;
  const alloc = [];
  for (const [cat, arr] of groups) {
    const exact = arr.length * TARGET / total;
    alloc.push({ cat, arr, n: Math.floor(exact), frac: exact - Math.floor(exact) });
  }
  let used = alloc.reduce((s,a)=>s+a.n,0);
  alloc.sort((a,b)=> b.frac - a.frac);
  for (let i = 0; used < TARGET; i++, used++) alloc[i % alloc.length].n++;
  for (const a of alloc) picked.push(...a.arr.slice(0, Math.min(a.n, a.arr.length)));
  picked = picked.slice(0, TARGET);
}
picked.sort((a,b)=> catRank(a.cat)-catRank(b.cat) || a.id-b.id);

const data = picked.map((r, i) => ({
  id: i + 1,
  name: r.name,
  url: r.url,
  cat: r.cat,
  type: r.type,
  region: r.region,
  tags: r.tags,
  note: r.note,
  verify: r.ok ? `HTTP ${r.status} 直连实测通过` : `HTTP ${r.status} 反爬拦截（站点在线）`,
  status: r.status || 0,
}));

const meta = {
  title: '硬件工程师高频电子网站与社区资源库',
  version: 'v1.0',
  generated: '2026-12-12',
  count: data.length,
  verified200: data.filter(d=>d.status>=200&&d.status<300).length,
  blocked: data.filter(d=>!(d.status>=200&&d.status<300)).length,
  schema: {
    id: '编号（1..N）',
    name: '站点名称',
    url: '实测可访问地址（可能为 http 或无 www 变体）',
    cat: '一级分类',
    type: '站点类型',
    region: 'CN / US / EU / JP / TW / KR / IN / 全球',
    tags: '检索标签，逗号分隔',
    note: '中文备注：用途与使用建议',
    verify: '实测结论',
    status: '实测 HTTP 状态码',
  },
  categories: CAT_ORDER.filter(c => data.some(d => d.cat === c)),
};

const outDir = path.join(base, 'out');
fs.mkdirSync(outDir, { recursive: true });

fs.writeFileSync(path.join(outDir, 'hardware_sites_1000.json'), JSON.stringify({ meta, data }, null, 1), 'utf8');

const esc = s => `"${String(s).replace(/"/g,'""')}"`;
const csv = ['id,name,url,cat,type,region,tags,note,verify,status']
  .concat(data.map(d => [d.id,d.name,d.url,d.cat,d.type,d.region,d.tags,d.note,d.verify,d.status].map(esc).join(',')))
  .join('\r\n');
fs.writeFileSync(path.join(outDir, 'hardware_sites_1000.csv'), '\ufeff' + csv, 'utf8');

const txt = data.map(d => `${d.id}\t${d.name}\t${d.url}\t${d.cat}\t${d.note}`).join('\n');
fs.writeFileSync(path.join(outDir, '01_一键复制_给AI.txt'), `# 硬件工程师高频网站资源库 ${data.length} 条\n# 格式：编号\\t名称\\t网址\\t分类\\t备注\n${txt}\n`, 'utf8');

let md = `# 硬件工程师高频电子网站与社区资源库\n\n`;
md += `- 条目数：**${meta.count}**\n- 全部 HTTP 200 实测通过：**${meta.verified200}**\n- 反爬/挑战拦截（另见附录）：**${blocked.length}**\n- 生成日期：${meta.generated}\n\n`;
for (const c of meta.categories) {
  md += `## ${c}\n\n| # | 名称 | 网址 | 备注 | 状态 |\n|---:|---|---|---|---|\n`;
  for (const d of data.filter(x => x.cat === c)) {
    md += `| ${d.id} | ${d.name} | ${d.url} | ${d.note} | ${d.status} |\n`;
  }
  md += `\n`;
}
fs.writeFileSync(path.join(outDir, 'hardware_sites_1000.md'), md, 'utf8');

fs.writeFileSync(path.join(outDir, 'only_200_verified.json'), JSON.stringify({ meta: { ...meta, count: meta.verified200 }, data: data.filter(d=>d.status>=200&&d.status<300) }, null, 1), 'utf8');

// ---- 附录：反爬拦截但在线的站点（未计入 1000 条正式清单）----
const blockedRows = blocked;
fs.writeFileSync(path.join(outDir, 'appendix_waf_blocked.json'), JSON.stringify({
  meta: {
    title: '反爬拦截但在线的站点（附录，不计入正式 1000 条）',
    generated: meta.generated,
    count: blockedRows.length,
    note: '这些站点对脚本/数据中心 IP 返回 401/403/429/5xx，或返回 200 但内容为 JS 挑战页/验证页，浏览器可正常访问。未能通过自动实测，故不计入正式清单。',
  },
  data: blockedRows.map((r, i) => ({
    id: i + 1, name: r.name, url: r.url, cat: r.cat, type: r.type, region: r.region,
    tags: r.tags, note: r.note, verify: `HTTP ${r.status} 反爬拦截（浏览器可访问）`, status: r.status,
  })),
}, null, 1), 'utf8');

// ---- 未通过清单（透明化：说明哪些候选被剔除及原因）----
const failed = failedRows;
const failMd = ['# 未通过实测的候选（已从 1000 条中剔除）', '',
  `共 ${failed.length} 条。状态为 0 的多属于本机网络不可达（如 GitHub / YouTube / Reddit / Google 系），并非站点失效。`, '',
  '| 名称 | 网址 | 状态 | 错误 |', '|---|---|---|---|',
  ...failed.map(f => `| ${f.name} | ${f.url} | ${f.status || '-'} | ${f.error || '-'} |`), ''].join('\n');
fs.writeFileSync(path.join(outDir, 'unreachable.md'), failMd, 'utf8');

// ---- README ----
const readme = `# 硬件工程师高频电子网站与社区资源库（${data.length} 条）

生成日期：${meta.generated}　|　版本：v1.0

## 一、交付物

| 文件 | 用途 |
|---|---|
| \`01_一键复制_给AI.txt\` | **一键复制**：每行 \`编号\\t名称\\t网址\\t分类\\t备注\`，整段丢给 AI 即可 |
| \`hardware_sites_1000.json\` | 结构化数据（含 meta/schema），适合直接建站或导入数据库 |
| \`hardware_sites_1000.csv\` | Excel 可直接打开（UTF-8 BOM） |
| \`hardware_sites_1000.md\` | 按分类分组的表格，适合直接当文档页 |
| \`only_200_verified.json\` | 仅保留 2xx 实测通过的严格子集（本版与主文件一致） |
| \`appendix_waf_blocked.json\` | 附录：反爬拦截但在线的站点（Digi-Key、Mouser 等），未计入 1000 条 |
| \`unreachable.md\` | 被剔除的候选及原因，便于后续补录 |

## 二、验证结论

- 提交实测：**${report.results.length}** 条（含各批次重复提交，去重后 **${rows.length}** 条）
- 收录：**${data.length}** 条，**全部为 HTTP 200 且正文正常，无挑战页/停放页**
- 另有 **${blockedRows.length}** 条站点在线但拦截脚本访问（401/403/429/5xx 或 JS 挑战页），放入 \`appendix_waf_blocked.json\`，不计入正式清单
- 网络不可达 **${failed.length}** 条，已剔除并记录在 \`unreachable.md\`

验证方式：本机 Node 逐条发起真实 HTTP 请求（GET、跟随重定向、9–12 秒超时、失败重试一次、必要时尝试 www / http 变体），同时校验三项：① 状态码必须为 200；② 正文不少于 500 字节；③ 正文与标题不得命中 Cloudflare/Incapsula 挑战页、域名停放页、404/403 错误壳。三条全过才算收录，无一条"未验证"混入。

> 说明：Digi-Key、Mouser、Arrow、Farnell、Keysight、GitHub 等站点会对数据中心 IP 或脚本请求返回 403/429/JS 挑战页。这类站点在浏览器中可正常打开，但无法用自动请求证明可用，因此全部放进附录，未混入 1000 条。

## 三、字段说明

\`\`\`json
{
  "id": 1,                      // 编号
  "name": "Future Electronics", // 名称
  "url": "https://www.futureelectronics.com/", // 实测地址（可能是 http 或无 www 变体）
  "cat": "采购分销",             // 一级分类
  "type": "分销商",              // 站点类型
  "region": "CA",                // CN/US/EU/JP/TW/KR/IN/CA/全球
  "tags": "分销,库存,全球",       // 检索标签
  "note": "全球库存查询与替代料推荐", // 中文备注
  "verify": "HTTP 200 直连实测通过",
  "status": 200                  // 实测状态码
}
\`\`\`

分类：${meta.categories.join('、')}

## 四、给 AI 建站时的建议提示词

见同目录 \`AI提示词.md\`，复制后连同 \`01_一键复制_给AI.txt\` 一起发送即可。

## 五、已知限制

- 版本以 2026-12 的实测为准，站点改版或下线需重新校验（脚本 \`verify4.mjs\` 可复用）。
- 附录中 ${blockedRows.length} 条为反爬拦截站点（如 ${blockedRows.slice(0, 6).map(d => d.name).join('、')} 等），脚本无法取得 2xx，但域名与证书均正常、浏览器可访问。
- 本机网络下 GitHub / YouTube / Reddit / Google 系站点不可达，相关候选已被剔除并记录在 \`unreachable.md\`，未混入正式清单。
- 备注为经验性说明，不含价格与库存，采购前请以站点实时信息为准。
- 各分类条数按实测通过量等比例分配，个别类别（如信号电源完整性）可用站点本身较少，条数偏少属正常。
`;
fs.writeFileSync(path.join(outDir, 'README.md'), readme, 'utf8');

console.log(JSON.stringify({ total: data.length, verified200: meta.verified200, blocked: meta.blocked, pool: rows.length, okPool: ok.length, blockedPool: blocked.length, candidates: report.results.length, failed: failed.length }, null, 1));
const perCat = {};
for (const d of data) perCat[d.cat] = (perCat[d.cat]||0)+1;
console.log(perCat);
