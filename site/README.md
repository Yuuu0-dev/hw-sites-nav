# 硬件工程师资源导航（静态站）

在线版：**https://yuuu0-dev.github.io/hw-sites-nav/**

由 `out/hardware_sites_1000.json` 生成的纯静态导航站，无框架、无 CDN、无构建步骤。

## 本地打开

直接双击 `index.html` 即可（数据以 `data/sites.js` 形式加载，`file://` 下也能正常工作）。

建议用 Chrome / Edge / Firefox 最新版。

## 文件

| 文件 | 说明 |
|---|---|
| `index.html` | 页面结构 |
| `styles.css` | 样式（含深色模式、响应式） |
| `app.js` | 搜索、筛选、收藏、懒加载 |
| `data/sites.js` | 数据（`window.SITES_DATA`），供 `file://` 直接打开 |
| `data/sites.json` | 同一份数据的标准 JSON，供其他程序读取 |

## 功能

- 搜索：名称 / 域名 / 标签 / 备注 / 分类模糊匹配，输入即筛；`/` 聚焦，`Esc` 清空
- 分类：左侧 22 个分类（移动端为横向滑动条），显示每类条数
- 地区：下拉筛选（中国 / 美国 / 欧洲 / 日本 / 中国台湾 …）
- 收藏：星标收藏，localStorage 持久化，「★ 收藏」只看收藏
- 随机：从当前筛选结果里随机打开一个
- 懒加载：每批 60 张卡片，滚动到底自动加载，1000 条不卡
- 深色模式：右上角切换，跟随系统偏好

## 部署

任意静态托管都可以，把 `site/` 整个目录上传即可：

- GitHub Pages：仓库 Settings → Pages → 选择分支与 `/site` 目录
- Cloudflare Pages / Netlify / Vercel：构建命令留空，输出目录填 `site`
- 内网：丢到 Nginx 的静态目录

若部署到 Web 服务器，也可以把 `index.html` 里 `data/sites.js` 换成异步读取 `data/sites.json`（需要 HTTP 环境）。

## 更新数据

在项目根目录执行：

```bash
node build-site.mjs
powershell -ExecutionPolicy Bypass -File ..\fix-files.ps1
```

第一行会重新读取 `out/hardware_sites_1000.json` 并覆盖 `site/data/` 下的两个数据文件；第二行是**本机必做**的收尾（见 `../环境注意.md`），否则 `sites.js` 可能变成乱码导致页面空白。

## 备注

- 1000 条全部为 2026-12-12 的 HTTP 200 实测结果。
- 备注是经验性说明，不含价格与库存，采购前以站点实时信息为准。
