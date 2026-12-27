# Qoder Usage Charts · Credits 用量统计

Chrome 扩展（Manifest V3）：把 <https://qoder.com/account/usage> 的 Credits 用量明细抓进本地，
按「參考費用」逐行相加得到总消耗的市场价值口径，并用零依赖 SVG 复刻官方的每日热力图、
趋势曲线与分组条形图；同时往官方页面里注入一张只写自家数据的「我的用量」玻璃拟态卡。

**零第三方依赖、零外部请求、数据不出本机**（只写 `chrome.storage.local`）。

| 面板总览 | 注入到官方用量页的卡 |
| --- | --- |
| ![panel](docs/screens/panel-overview.png) | ![card](docs/screens/injected-card.png) |

## 统计口径（这块是硬要求，别改）

- **金额** = 明细表「參考費用」列**左侧数值逐行相加**。全部取页面显示值，不按单价 × Credits 反推估算。
- **Credits** = 逐行「Credits」列左侧数值（`1.32 / 0.00` 取 `1.32`）；斜杠右侧是真正扣掉配额的量，单列为**实际计费**。
- 顶部套餐剩余额度（如 `2,969 / 2,970`）**不是费用**，只是分母/对照，不能当实际计费。
- 官方页对不足 `$0.01` 的行显示 `<$0.01` 但按 `$0.01` 计入合计，所以合计是上限，真实值略低。
- 官方注明本页面仅统计 Qoder 配额用量，**内建 API Key 的消耗不在本页**，需去对应供应商查。
- 明细超过 100 条（多页）时会**自动翻页采集**，全部入库后再汇总，避免只统计第一页。

## 安装

1. 打开 `chrome://extensions`，右上角开启「开发者模式」。
2. 点「加载已解压的扩展程序」，选择本目录 `qoder-usage-charts/`。
3. 登录并打开 <https://qoder.com/account/usage>，面板会自动挂载；`Alt+U` 开关面板。
4. 首次使用建议先在「采集」页点一次全量翻页，或点工具栏图标 → 「抓取当前页」。

## 功能

- **右下角 mini HUD**：今日 Credits、当日曲线、配额条、本月合计/价值/会话数，可折叠。
- **面板七个标签页**：概览、热力图（官方同款 53 周格子）、趋势（双轴 Credits / 参考费用）、
  分布（客户端 / 操作 / 分级 / 类型 / 时段）、明细（可排序表格 + CSV 导出）、采集、接口。
- **注入官方页的「我的用量」卡**：官方自己的席位/資源套件配额卡原样保留在上面，
  我们的卡只写本地明细——本地累计消耗、积分使用全貌（累计 Credits / 累计参考费用 /
  实际计费 / 配额内未计费 / 本月 / 近 7 天）、按客户端分组、近 14 天柱条。
- **分母口径切换**：`官方配额 / 1 亿 / ∞ 无限 / 自定义`，选择会持久化。
  套餐额度被用满时（`2,970 / 2,970`）不再一路撑满条，切到 1 亿或 ∞ 看总消耗规模；
  官方原值始终原样标注，不改数字。
- **深色 / 浅色玻璃主题**，Shadow DOM 隔离，不污染官方页样式。
- **接口旁听**：只读监听页面自身的 `fetch` / `XHR` 响应拿结构化 JSON，不修改、不重放任何请求。

## 目录

```
manifest.json        MV3 配置，host 仅 qoder.com / qoder.com.cn
background.js        仅维护工具栏角标，不发网络请求
popup.html|js        工具栏弹窗：合计/参考费用/实际计费/近 7 天 + 抓取入口
content/sniffer.js   MAIN world 只读旁听接口响应
content/util.js      数字解析、日期、格式化
content/scrape.js    明细表 + 分页 + 官方配额卡 DOM 解析
content/store.js     chrome.storage.local 读写、去重合并、聚合统计
content/charts.js    零依赖 SVG：热力图 / 双轴曲线 / 分组条形 / 柱状 / sparkline
content/panel.js     面板、HUD、注入卡、分母口径、主题
tools/               无头 Chrome 回归夹具与脚本、图标生成、预览页
```

## 开发与测试

不需要 `npm install`，只要有 Node 和本机 Chrome（可用 `CHROME` 环境变量指定路径）。
夹具是**真实保存页抠出来的 DOM**，跑的是产品代码本身，不是模拟结果。

```bash
node tools/test-parse.mjs    # 明细解析、数字/时长/千分位、图表渲染
node tools/test-paging.mjs   # 250 条 / 每页 100 条 / 3 页，走真实采集循环
node tools/test-quota.mjs    # 官方配额解析 + 注入卡位置 + 分母口径 + 撑满反例
node tools/shot-quota.mjs    # 出图到 tools/.shots/（已 gitignore）
```

想直接看面板效果：用浏览器打开 `tools/preview.html`（本地仿真表格，无需装插件），
支持 `#heatmap` / `#trend` / `#hud` 与 `?theme=light`、`?ceil=1e8` 参数。

## 已知限制

- **Qoder IDE（Electron）里的「我的用量」弹窗注入不了**：manifest 只匹配 qoder.com 域名，
  IDE 不是 Chrome 扩展宿主。要进 IDE 得单独做客户端侧改造。
- 官方页 class 名带构建 hash（如 `progressWrapper--crxxvK9`），已用前缀匹配 +
  `role="progressbar"` 的 `aria-label` 兜底；官方大改版仍可能解析失败，
  此时面板与注入卡会显示诊断提示而不是静默显示 0。
- SPA 首屏渲染晚于 `DOMContentLoaded`，脚本会在 300ms / 1.5s / 3.5s / 7s 重试挂载。
- 参考费用是**市场价值**口径，不等于实际扣费金额。

## 许可

未附带开源许可证，默认保留所有权利（All rights reserved）。
