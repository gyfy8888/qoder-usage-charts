import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'tools', '.shots');
fs.mkdirSync(out, { recursive: true });
const base = 'file:///' + path.join(root, 'tools', 'quota-fixture.html').split('\\').join('/').replace(/ /g, '%20');
const shots = [['card-1e8', '?c=1e8&p=0&s=1'], ['card-plan', '?p=0&s=1'], ['card-light', '?c=1e8&p=0&s=1#light'], ['panel', '?c=1e8']];
let k = 0;
const run = ([name, q], win) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'quc-shot-'));
  const file = path.join(out, 'quota-' + name + '.png');
  const args = ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    '--user-data-dir=' + tmp.replace(/ /g, ''), '--window-size=' + (win || '1180,2100'),
    '--virtual-time-budget=15000', '--screenshot=' + file, base + q];
  const c = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', args, { stdio: ['ignore', 'ignore', 'ignore'] });
  c.on('close', () => {
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log((fs.existsSync(file) ? 'OK  ' : 'FAIL') + '  ' + file + (fs.existsSync(file) ? '  ' + fs.statSync(file).size + ' bytes' : ''));
    if (++k < shots.length) run(shots[k]);
  });
};
run(shots[0]);
