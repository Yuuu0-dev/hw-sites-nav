# 硬件工程师高频电子网站与社区资源库

1000 个硬件工程师高频使用的电子网站与社区，每条带中文备注，**全部链接经 HTTP 200 实测通过**（2026-12-12）。

在线浏览：https://yuuu0-dev.github.io/hw-sites-nav/

## 内容

| 路径 | 说明 |
|---|---|
| `site/` | 可直接打开的静态导航站（纯 HTML/CSS/JS，无依赖） |
| `out/hardware_sites_1000.json` | 主数据（含 meta、schema，1000 条） |
| `out/hardware_sites_1000.csv` | Excel 可直接打开（UTF-8 BOM） |
| `out/hardware_sites_1000.md` | 按分类分组的表格 |
| `out/01_一键复制_给AI.txt` | 每行 `编号 名称 网址 分类 备注`，整段喂给 AI 即可建站 |
| `out/appendix_waf_blocked.json` | 271 条反爬拦截但在线的站点（Digi-Key、Mouser 等），未计入 1000 条 |
| `out/unreachable.md` | 166 条不可达候选及原因 |
| `out/README.md` | 统计、字段说明、验证口径、已知限制 |
| `out/AI提示词.md` | 建站 / 清洗 / 增量维护 / 审校四套提示词 |
| `parts/` | 候选池原始文件（part01–part13） |
| `reports/` | 逐条实测报告（含状态码、正文长度、页面标题） |
| `verify*.mjs` | 链接校验脚本，`verify4.mjs` 为严格版（200 + 正文长度 + 挑战页特征） |
| `build.mjs` | 汇总、去重、按分类配额裁剪、输出交付物 |
| `build-site.mjs` | 由主数据生成站点数据文件 |
| `环境注意.md`、`fix-files.ps1` | 本机文件落盘问题的说明与修复脚本 |

## 数据字段

```json
{
  "id": 1,
  "name": "Future Electronics",
  "url": "https://www.futureelectronics.com/",
  "cat": "采购分销",
  "type": "分销商",
  "region": "CA",
  "tags": "分销,代理,库存",
  "note": "库存查询方便，技术支持较强",
  "verify": "HTTP 200 直连实测通过",
  "status": 200
}
```

## 重新构建

```bash
node build.mjs reports/final_v4.json reports/extra_v4.json reports/extra2_v4.json
node build-site.mjs
powershell -ExecutionPolicy Bypass -File .\fix-files.ps1   # 仅本机 Windows 环境需要
```

## 目录

`site/` 是纯静态站，任意静态托管可用；本仓库通过 GitHub Actions 把 `site/` 发布到 Pages。

## 说明

- 链接状态是 2026-12-12 的快照，站点改版或下线需重跑 `verify4.mjs`。
- 备注为经验性描述，不含价格、库存、交期，采购前以站点实时信息为准。
- 附录中的站点（Digi-Key、Mouser、Arrow 等）浏览器可正常访问，但因反爬无法用脚本验证，故未混入正式 1000 条。
