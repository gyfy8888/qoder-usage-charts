// 分页采集端到端测试：用 headless Chrome 打开 tools/paging-fixture.html（250 条 / 每页 100 / 3 页），
// 驱动 panel.js 真实的「翻完当前范围」按钮，断言三页全部走完、250 条都进了本地库。
// 运行：node tools/test-paging.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const CHROME = process.env.CHROME ||
  'C:/Program Files/Google/Chrome/Application/chrome.exe';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'quc-paging-'));

const url = 'file:///' + path.join(root, 'tools', 'paging-fixture.html')
  .split('\\').join('/').replace(/ /g, '%20');

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--user-data-dir=' + tmp.replace(/ /g, ''),
  '--virtual-time-budget=120000', '--dump-dom', url
], { stdio: ['ignore', 'pipe', 'ignore'] });

let dom = '';
chrome.stdout.on('data', (c) => { dom += c; });
chrome.on('close', () => {
  fs.rmSync(tmp, { recursive: true, force: true });
  const m = dom.match(/@@JSON:([\s\S]*?)@@END/);
  if (!m) { console.log('FAIL  页面没有输出（Chrome 可能未启动，或设 CHROME 环境变量指定路径）'); process.exit(1); }
  let r;
  try { r = JSON.parse(m[1]); } catch (e) { console.log('FAIL  输出不是 JSON：' + m[1].slice(0, 300)); process.exit(1); }
  if (r.err) { console.log('FAIL  夹具报错：' + r.err + ' ' + JSON.stringify(r.btns || r.stack || '')); process.exit(1); }

  let failed = 0;
  const check = (name, cond, extra) => {
    if (cond) console.log('  PASS  ' + name);
    else { failed++; console.log('  FAIL  ' + name + (extra ? '  →  ' + JSON.stringify(extra) : '')); }
  };
  console.log('\n[分页] 250 条 / 每页 100 条 / 3 页，走 panel.js 真实采集循环');
  check('识别到共 250 項', r.pageStateBeforeClick.totalRows === 250, r.pageStateBeforeClick);
  check('识别到每页 100 条', r.pageStateBeforeClick.pageSize === 100, r.pageStateBeforeClick);
  check('算出总页数 3', r.pageStateBeforeClick.pages === 3, r.pageStateBeforeClick);
  check('第 1 页时能找到图标化的「下一頁」按钮', r.nextAtStart === true);
  check('最后一页时「下一頁」正确判定为不可点', r.nextAtEnd === false);
  check('翻满 3 页', r.pageCount === 3, r.pageCount);
  check('250 条全部入库（含第 100 条以后）', r.stored === 250, r.stored);
  console.log('  日志尾部：' + JSON.stringify(r.lastLines));
  console.log(failed ? '\n✗ ' + failed + ' 项失败' : '\n✓ 全部通过');
  process.exit(failed ? 1 : 0);
});
