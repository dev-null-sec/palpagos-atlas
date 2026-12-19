/**
 * 确定性 24fps 高清 Retina（1152x720@1.5x -> 1440x900 CRF 16）纯净操作演示录像器
 * - 视频画面内只保留真实操作 + 贝塞尔平滑鼠标指针 + 点击波纹 + 目标边框微光，绝不在画面内堆叠遮挡字幕
 * - 录制同时精确记录每个演示步骤的起始秒数，写入 src/services/guide-timings.json 供弹窗外部步骤条毫秒级同步
 *
 * 用法：
 *   node scripts/record-guides.mjs              # 录制全部 6 页 -> public/guides/*.mp4
 *   node scripts/record-guides.mjs --only=codex # 仅录制单个页面
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(REPO_ROOT, 'public', 'guides');
const TIMINGS_PATH = path.join(REPO_ROOT, 'src', 'services', 'guide-timings.json');
const APP_URL = process.env.GUIDE_URL || 'http://127.0.0.1:5173/';
const VIEW_W = 1280;
const VIEW_H = 800;
const DPR = 1; // 原生 1:1 像素零缩放直出（规避分数倍 DPR 在毛玻璃弹窗下的死锁，且 0 重采样发糊）
const FPS = 24;

function findBrowserExe() {
  const candidates = [
    process.env.GUIDE_BROWSER,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('未找到本机 Edge 或 Chrome 可执行文件');
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.addEventListener('open', () => resolve());
      this.ws.addEventListener('error', (err) => reject(err));
      this.ws.addEventListener('message', (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve: res, reject: rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
          else res(msg.result);
        }
      });
    });
  }

  send(method, params = {}, timeoutMs = 15000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout (${timeoutMs}ms) on ${method}`));
        }
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`Page eval error: ${res.exceptionDetails.text}`);
    }
    return res.result?.value;
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
  }
}

class GuideRecorder {
  constructor(cdp) {
    this.cdp = cdp;
    this.curX = VIEW_W * 0.5;
    this.curY = VIEW_H * 0.5;
    this.ffmpeg = null;
    this.frameCount = 0;
    this.stepTimes = [];
    this.lastFrameBuf = null;
  }

  async injectOverlay() {
    await this.cdp.eval(`(() => {
      if (document.getElementById('__wb_rec_root')) return;
      const root = document.createElement('div');
      root.id = '__wb_rec_root';
      root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483640;overflow:hidden;';

      const spot = document.createElement('div');
      spot.id = '__wb_rec_spot';
      spot.style.cssText = 'position:fixed;border-radius:10px;border:2px solid rgba(45,212,191,0.92);box-shadow:0 0 0 4px rgba(45,212,191,0.22),0 0 22px rgba(45,212,191,0.38);opacity:0;transition:opacity 0.14s ease;pointer-events:none;';
      root.appendChild(spot);

      const ripple = document.createElement('div');
      ripple.id = '__wb_rec_ripple';
      ripple.style.cssText = 'position:fixed;width:22px;height:22px;border-radius:50%;border:2.5px solid #5eead4;background:rgba(45,212,191,0.26);transform:translate(-50%,-50%) scale(0.4);opacity:0;pointer-events:none;';
      root.appendChild(ripple);

      const cursor = document.createElement('div');
      cursor.id = '__wb_rec_cursor';
      cursor.style.cssText = 'position:fixed;left:560px;top:360px;width:30px;height:30px;transform-origin:3px 3px;filter:drop-shadow(0 3px 6px rgba(0,0,0,0.72));pointer-events:none;';
      cursor.innerHTML = '<svg width="30" height="30" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4.5 2.5L23.5 14.2L15.1 15.8L18.4 23.2L14.7 24.9L11.4 17.5L5.2 22.4L4.5 2.5Z" fill="#FFFFFF" stroke="#0B1315" stroke-width="2" stroke-linejoin="round"/></svg>';
      root.appendChild(cursor);

      document.body.appendChild(root);
    })()`);
  }

  markStep(label) {
    const sec = Number((this.frameCount / FPS).toFixed(2));
    this.stepTimes.push(sec);
    console.log(`  [step ${this.stepTimes.length} @ ${sec}s] ${label}`);
  }

  async setSpotlight(rect) {
    if (!rect) {
      await this.cdp.eval(`(() => { const s = document.getElementById('__wb_rec_spot'); if (s) s.style.opacity = '0'; })()`);
      return;
    }
    const pad = 4;
    await this.cdp.eval(`(() => {
      const s = document.getElementById('__wb_rec_spot');
      if (!s) return;
      s.style.left = '${Math.round(rect.x - pad)}px';
      s.style.top = '${Math.round(rect.y - pad)}px';
      s.style.width = '${Math.round(rect.w + pad * 2)}px';
      s.style.height = '${Math.round(rect.h + pad * 2)}px';
      s.style.opacity = '1';
    })()`);
  }

  async updateCursorVisual(x, y, scale = 1, rippleProgress = -1) {
    await this.cdp.eval(`(() => {
      const c = document.getElementById('__wb_rec_cursor');
      if (c) {
        c.style.left = '${x.toFixed(1)}px';
        c.style.top = '${y.toFixed(1)}px';
        c.style.transform = 'scale(${scale.toFixed(3)})';
      }
      const r = document.getElementById('__wb_rec_ripple');
      if (r) {
        const rp = ${rippleProgress.toFixed(3)};
        if (rp < 0 || rp >= 1) {
          r.style.opacity = '0';
        } else {
          r.style.left = '${x.toFixed(1)}px';
          r.style.top = '${y.toFixed(1)}px';
          const sc = 0.4 + rp * 2.1;
          r.style.transform = 'translate(-50%,-50%) scale(' + sc.toFixed(2) + ')';
          r.style.opacity = String((1 - rp) * 0.92);
        }
      }
    })()`);
  }

  startEncode(outFile) {
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    this.frameCount = 0;
    this.stepTimes = [];
    this.ffmpeg = spawn(
      'ffmpeg',
      [
        '-y',
        '-f',
        'image2pipe',
        '-vcodec',
        'png',
        '-framerate',
        String(FPS),
        '-i',
        '-',
        '-c:v',
        'libx264',
        '-profile:v',
        'high',
        '-level',
        '4.1',
        '-pix_fmt',
        'yuv420p',
        '-crf',
        '15',
        '-preset',
        'medium',
        '-movflags',
        '+faststart',
        outFile,
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] }
    );
    this.ffmpegStderr = '';
    this.ffmpeg.stderr.on('data', (d) => {
      this.ffmpegStderr += d.toString();
    });
    this.ffmpeg.stdin.on('error', () => {});
  }

  async writePngBuf(buf) {
    if (this.ffmpeg.exitCode !== null) {
      throw new Error(`ffmpeg exited (${this.ffmpeg.exitCode}): ${this.ffmpegStderr.slice(-400)}`);
    }
    if (!this.ffmpeg.stdin.write(buf)) {
      await new Promise((r) => this.ffmpeg.stdin.once('drain', r));
    }
    this.frameCount++;
  }

  async captureFrame() {
    const res = await this.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true }, 25000);
    const buf = Buffer.from(res.data, 'base64');
    this.lastFrameBuf = buf;
    await this.writePngBuf(buf);
  }

  async holdFrames(n, liveFirst = 4) {
    const liveCount = Math.min(n, liveFirst);
    for (let i = 0; i < liveCount; i++) {
      await this.captureFrame();
    }
    for (let i = liveCount; i < n; i++) {
      if (this.lastFrameBuf) await this.writePngBuf(this.lastFrameBuf);
      else await this.captureFrame();
    }
  }

  async finishEncode() {
    this.ffmpeg.stdin.end();
    const code = await new Promise((resolve) => this.ffmpeg.on('close', resolve));
    if (code !== 0) {
      throw new Error(`ffmpeg exited with code ${code}: ${this.ffmpegStderr.slice(-600)}`);
    }
    const sec = Number((this.frameCount / FPS).toFixed(2));
    return { frames: this.frameCount, sec, stepTimes: this.stepTimes };
  }

  async moveTo(tx, ty, frames = 13) {
    const sx = this.curX;
    const sy = this.curY;
    const dx = tx - sx;
    const dy = ty - sy;
    const dist = Math.hypot(dx, dy);
    const bend = Math.min(44, dist * 0.14) * (dx >= 0 ? -1 : 1);
    const cx = (sx + tx) / 2 + (dist > 1 ? (-dy / dist) * bend : 0);
    const cy = (sy + ty) / 2 + (dist > 1 ? (dx / dist) * bend : 0);

    for (let i = 1; i <= frames; i++) {
      const u = i / frames;
      const t = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      const inv = 1 - t;
      const x = inv * inv * sx + 2 * inv * t * cx + t * t * tx;
      const y = inv * inv * sy + 2 * inv * t * cy + t * t * ty;
      this.curX = x;
      this.curY = y;
      await this.updateCursorVisual(x, y, 1, -1);
      await this.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await this.captureFrame();
    }
  }

  async clickAt(x, y, rect = null, dbl = false) {
    if (rect) await this.setSpotlight(rect);
    await this.moveTo(x, y, 12);
    await this.holdFrames(3);

    await this.updateCursorVisual(x, y, 0.85, 0.08);
    await this.cdp.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x,
      y,
      button: 'left',
      clickCount: 1,
    });
    await this.captureFrame();
    await this.cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x,
      y,
      button: 'left',
      clickCount: 1,
    });
    if (dbl) {
      await sleep(30);
      await this.cdp.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x,
        y,
        button: 'left',
        clickCount: 2,
      });
      await this.cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x,
        y,
        button: 'left',
        clickCount: 2,
      });
    }
    await sleep(60);

    for (let i = 1; i <= 6; i++) {
      const sc = i === 1 ? 0.92 : 1;
      await this.updateCursorVisual(x, y, sc, 0.16 * i);
      await this.captureFrame();
    }
    await this.updateCursorVisual(x, y, 1, -1);
    await this.setSpotlight(null);
  }

  async findRect(fnSource) {
    return await this.cdp.eval(`(() => {
      const el = (${fnSource})();
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    })()`);
  }

  async hoverByFn(fnSource, frames = 12) {
    const rect = await this.findRect(fnSource);
    if (!rect) return null;
    await this.setSpotlight(rect);
    await this.moveTo(rect.cx, rect.cy, frames);
    await this.holdFrames(10);
    await this.setSpotlight(null);
    return rect;
  }

  async clickByFn(fnSource, { dbl = false, scrollIntoView = true } = {}) {
    if (scrollIntoView) {
      await this.cdp.eval(`(() => {
        const el = (${fnSource})();
        if (el) el.scrollIntoView({ behavior: 'instant', block: 'center' });
      })()`);
      await sleep(80);
    }
    const rect = await this.findRect(fnSource);
    if (!rect) throw new Error(`Target element not found for selector fn`);
    await this.clickAt(rect.cx, rect.cy, rect, dbl);
    return rect;
  }

  async typeText(text) {
    for (const ch of text) {
      await this.cdp.send('Input.insertText', { text: ch });
      await sleep(35);
      await this.captureFrame();
      await this.captureFrame();
    }
  }

  async smoothScrollWindow(targetY, frames = 12) {
    const startY = await this.cdp.eval('window.scrollY');
    for (let i = 1; i <= frames; i++) {
      const u = i / frames;
      const t = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      const y = Math.round(startY + (targetY - startY) * t);
      await this.cdp.eval(`window.scrollTo(0, ${y})`);
      await this.captureFrame();
    }
  }
}

async function prepareFreshPage(cdp, tabLabel) {
  await cdp.send('Page.navigate', { url: APP_URL });
  await sleep(650);
  for (let i = 0; i < 30; i++) {
    const ready = await cdp.eval(`(() => {
      const txt = document.body.innerText || '';
      return txt.includes('326') && txt.includes('290 种帕鲁');
    })()`);
    if (ready) break;
    await sleep(140);
  }
  await cdp.eval(`(() => {
    localStorage.removeItem('palpagos_manual_collected_guids');
    const btns = Array.from(document.querySelectorAll('button'));
    const know = btns.find(b => b.innerText.trim() === '知道了');
    if (know) know.click();
    window.scrollTo(0, 0);
  })()`);
  await sleep(140);

  if (tabLabel) {
    await cdp.eval(`(() => {
      const btns = Array.from(document.querySelectorAll('.wb-rail .wb-nav-btn'));
      const hit = btns.find(b => b.innerText.includes(${JSON.stringify(tabLabel)}));
      if (hit) hit.click();
      window.scrollTo(0, 0);
    })()`);
    await sleep(280);
  }
}

const SCENES = {
  // 1. 牧场总览
  async overview(rec, cdp) {
    await prepareFreshPage(cdp, '牧场总览');
    await rec.injectOverlay();
    rec.curX = 520;
    rec.curY = 240;
    await rec.updateCursorVisual(rec.curX, rec.curY);

    rec.markStep('导入存档菜单演示');
    await rec.holdFrames(12);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('导入存档'))`, { scrollIntoView: false });
    await rec.holdFrames(22);
    await rec.hoverByFn(`() => document.querySelector('.n-dropdown-option-body')`, 10);
    await rec.clickAt(560, 114);
    await rec.holdFrames(8);

    rec.markStep('四大数据卡与一图流名片');
    await rec.hoverByFn(`() => document.querySelectorAll('.wb-stat-card')[0]`, 11);
    await rec.hoverByFn(`() => document.querySelectorAll('.wb-stat-card')[2]`, 11);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('button')).find(b => b.innerText.trim() === '一图流')`, { scrollIntoView: false });
    await sleep(360);
    await rec.holdFrames(24);
    await rec.clickByFn(`() => document.querySelector('.n-card-header__close')`, { scrollIntoView: false });
    await sleep(180);

    rec.markStep('12捕临门一脚直跳图鉴栖息图');
    await rec.smoothScrollWindow(760, 14);
    await rec.holdFrames(12);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.wb-grid-6 [role="button"]'))[0]`, { scrollIntoView: true });
    await sleep(380);
    await rec.holdFrames(32);
  },

  // 2. 配种与「霸」
  async breeding(rec, cdp) {
    await prepareFreshPage(cdp, '配种与「霸」');
    await rec.injectOverlay();
    rec.curX = 480;
    rec.curY = 240;
    await rec.updateCursorVisual(rec.curX, rec.curY);

    rec.markStep('实档多代配种路线计算');
    await rec.holdFrames(14);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('工匠阿努比斯'))`, { scrollIntoView: false });
    await sleep(240);
    await rec.smoothScrollWindow(250, 12);
    await rec.holdFrames(26);
    await rec.smoothScrollWindow(0, 10);

    rec.markStep('配种公式反向查双亲与试配');
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.n-tabs-tab')).find(t => t.innerText.includes('配种公式正反查'))`, { scrollIntoView: false });
    await sleep(200);
    await rec.holdFrames(16);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('限定必含某只亲代'))`, { scrollIntoView: false });
    await sleep(220);
    await rec.holdFrames(14);
    await rec.clickByFn(`() => document.querySelector('.n-modal .n-card-header__close')`, { scrollIntoView: false });
    await sleep(160);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('试配'))`, { scrollIntoView: false });
    await sleep(220);

    rec.markStep('正向单亲推演与 A→B 跨代传词条');
    await rec.holdFrames(18);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('互换'))`, { scrollIntoView: false });
    await rec.holdFrames(14);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.wb-mode-btn')).find(b => b.innerText.includes('跨代传词条'))`, { scrollIntoView: false });
    await sleep(220);
    await rec.holdFrames(32);
  },

  // 3. 据点产能检查
  async base(rec, cdp) {
    await prepareFreshPage(cdp, '据点产能检查');
    await rec.injectOverlay();
    rec.curX = 480;
    rec.curY = 220;
    await rec.updateCursorVisual(rec.curX, rec.curY);

    rec.markStep('切据点核对增益雕像与 100 分扣分账单');
    await rec.holdFrames(14);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.wb-base-tab')).find(b => b.innerText.includes('油田') || b.innerText.includes('#3'))`, { scrollIntoView: false });
    await sleep(220);
    await rec.holdFrames(18);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.wb-base-tab')).find(b => b.innerText.includes('高级矿脉') || b.innerText.includes('#2'))`, { scrollIntoView: false });
    await sleep(220);
    await rec.holdFrames(16);

    rec.markStep('监控台换挡看四大底线与产能公式');
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.n-radio-button')).find(b => b.innerText.includes('卖力'))`, { scrollIntoView: false });
    await sleep(180);
    await rec.holdFrames(12);
    await rec.smoothScrollWindow(500, 12);
    await rec.holdFrames(18);
    await rec.smoothScrollWindow(1080, 12);
    await rec.holdFrames(22);

    rec.markStep('查箱内替补与按夜行/白班排查帕鲁');
    await rec.smoothScrollWindow(1820, 14);
    await rec.holdFrames(16);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.n-radio-button')).find(b => b.innerText.trim() === '夜行')`, { scrollIntoView: true });
    await rec.holdFrames(16);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.n-radio-button')).find(b => b.innerText.trim() === '白班')`, { scrollIntoView: false });
    await rec.holdFrames(22);
  },

  // 4. 全岛收集地图
  async atlas(rec, cdp) {
    await prepareFreshPage(cdp, '全岛收集地图');
    for (let i = 0; i < 40; i++) {
      const ok = await cdp.eval(`(() => !!document.querySelector('svg image') && !document.body.innerText.includes('正在加载'))()`);
      if (ok) break;
      await sleep(140);
    }
    await sleep(220);
    await rec.injectOverlay();
    rec.curX = 520;
    rec.curY = 340;
    await rec.updateCursorVisual(rec.curX, rec.curY);

    rec.markStep('顶部快搜直跳定位');
    await rec.holdFrames(12);
    await rec.clickByFn(`() => document.querySelector('.wb-map-quick-search-wrap input')`, { scrollIntoView: false });
    await rec.typeText('阿努比斯');
    await sleep(180);
    await rec.holdFrames(12);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.wb-map-quick-item')).find(b => b.innerText.includes('55级'))`, { scrollIntoView: false });
    await sleep(220);
    await rec.holdFrames(16);

    rec.markStep('复制游戏坐标与手动打勾标记');
    await rec.clickByFn(`() => document.querySelector('.wb-coord-btn')`, { scrollIntoView: false });
    await rec.holdFrames(18);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.wb-map-detail-card button')).find(b => b.innerText.includes('标记已刷'))`, { scrollIntoView: false });
    await rec.holdFrames(20);

    rec.markStep('双击单类独显与切换世界树图层');
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.wb-layer-chip')).find(b => b.innerText.includes('野外头目'))`, { dbl: true, scrollIntoView: false });
    await rec.holdFrames(20);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.wb-layer-util-btn')).find(b => b.innerText.trim() === '全选')`, { scrollIntoView: false });
    await rec.holdFrames(16);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.n-radio-button')).find(b => b.innerText.includes('世界树区域'))`, { scrollIntoView: false });
    for (let i = 0; i < 40; i++) {
      const ok = await cdp.eval(`(() => !document.body.innerText.includes('正在加载') && !document.body.innerText.includes('正在下载') && !document.body.innerText.includes('正在解码'))()`);
      if (ok) break;
      await sleep(150);
    }
    await sleep(250);
    await rec.holdFrames(24);
  },

  // 5. 帕鲁箱与图纸
  async palbox(rec, cdp) {
    await prepareFreshPage(cdp, '帕鲁箱与图纸');
    await rec.injectOverlay();
    rec.curX = 480;
    rec.curY = 240;
    await rec.updateCursorVisual(rec.curX, rec.curY);

    rec.markStep('多关键词搜胚子与快捷筛条件');
    await rec.holdFrames(12);
    await rec.clickByFn(`() => document.querySelector('main input[placeholder*="空格"]')`, { scrollIntoView: false });
    await rec.typeText('阿努比斯');
    await sleep(160);
    await rec.holdFrames(20);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('main button')).find(b => b.innerText.trim() === '重置')`, { scrollIntoView: false });
    await rec.holdFrames(10);

    rec.markStep('高 IV 筛选与一键带入配种');
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('main .wb-layer-chip')).find(b => b.innerText.includes('高 IV'))`, { scrollIntoView: false });
    await rec.holdFrames(16);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('main button')).find(b => b.innerText.includes('以此当亲代'))`, { scrollIntoView: false });
    await sleep(220);
    await rec.holdFrames(20);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('main button')).find(b => b.innerText.includes('返回上一页'))`, { scrollIntoView: false });
    await sleep(180);

    rec.markStep('传奇/史诗设计图实档查漏');
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.n-tabs-tab')).find(t => t.innerText.includes('设计图'))`, { scrollIntoView: false });
    await sleep(180);
    await rec.holdFrames(14);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('main .n-radio-button')).find(b => b.innerText.trim() === '未获得')`, { scrollIntoView: false });
    await rec.holdFrames(12);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('main .n-radio-button')).find(b => b.innerText.trim() === '传奇')`, { scrollIntoView: false });
    await rec.holdFrames(24);
  },

  // 6. 帕鲁百科图鉴
  async codex(rec, cdp) {
    await prepareFreshPage(cdp, '帕鲁百科图鉴');
    await rec.injectOverlay();
    rec.curX = 480;
    rec.curY = 240;
    await rec.updateCursorVisual(rec.curX, rec.curY);

    rec.markStep('点击工种自动按最高等级排序');
    await rec.holdFrames(12);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('main .wb-layer-chip')).find(b => b.innerText.trim() === '手工')`, { scrollIntoView: false });
    await sleep(180);
    await rec.holdFrames(20);

    rec.markStep('打开详情查看昼/夜栖息分布云图');
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('main .n-card')).find(c => c.innerText.includes('阿努比斯'))`, { scrollIntoView: false });
    await sleep(420);
    await rec.holdFrames(18);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.wb-hab-seg-btn')).find(b => b.innerText.includes('白天'))`, { scrollIntoView: false });
    await rec.holdFrames(14);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.wb-hab-seg-btn')).find(b => b.innerText.includes('夜晚'))`, { scrollIntoView: false });
    await rec.holdFrames(16);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.wb-hab-seg-btn')).find(b => b.innerText.includes('昼夜'))`, { scrollIntoView: false });
    await rec.holdFrames(10);

    rec.markStep('查看配种双亲并点击技能反查物种');
    await cdp.eval(`(() => {
      const target = Array.from(document.querySelectorAll('.n-modal [title*="反查"]'))[0];
      if (target) target.scrollIntoView({ behavior: 'instant', block: 'center' });
    })()`);
    await sleep(150);
    await rec.holdFrames(14);
    await rec.clickByFn(`() => Array.from(document.querySelectorAll('.n-modal [title*="反查"]'))[0]`, { scrollIntoView: true });
    await sleep(320);
    await rec.holdFrames(32);
  },
};

async function recordSingleScene(browserExe, key, timings) {
  if (!SCENES[key]) throw new Error(`未知场景: ${key}`);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), `palpagos-rec-${key}-`));
  const port = 9350 + Math.floor(Math.random() * 400);

  const browser = spawn(
    browserExe,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      `--window-size=${VIEW_W},${VIEW_H}`,
      `--force-device-scale-factor=${DPR}`,
      '--disable-gpu-sandbox',
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  let cdp = null;
  try {
    let wsUrl = null;
    for (let i = 0; i < 40; i++) {
      try {
        const resp = await fetch(`http://127.0.0.1:${port}/json/list`);
        const list = await resp.json();
        const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) {
          wsUrl = page.webSocketDebuggerUrl;
          break;
        }
      } catch {
        // wait
      }
      await sleep(150);
    }
    if (!wsUrl) throw new Error('无法连接 Edge Headless CDP 端口');

    cdp = new CdpClient(wsUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: VIEW_W,
      height: VIEW_H,
      deviceScaleFactor: DPR,
      mobile: false,
    });

    const outFile = path.join(OUT_DIR, `${key}.mp4`);
    const rec = new GuideRecorder(cdp);
    rec.startEncode(outFile);
    console.log(`[record] Recording ${key} (${VIEW_W}x${VIEW_H} 1:1 native CRF 15) ...`);
    await SCENES[key](rec, cdp);
    const { frames, sec, stepTimes } = await rec.finishEncode();
    const sizeKb = (fs.statSync(outFile).size / 1024).toFixed(1);
    timings[key] = { durationSec: sec, stepTimes };
    fs.writeFileSync(TIMINGS_PATH, JSON.stringify(timings, null, 2) + '\n', 'utf8');
    console.log(`[record] OK ${key}.mp4: ${frames} frames (${sec}s), ${sizeKb} KB, steps=${JSON.stringify(stepTimes)}`);
  } finally {
    cdp?.close();
    browser.kill();
    await sleep(200);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

async function main() {
  const onlyArg = process.argv.find((a) => a.startsWith('--only='));
  const targetKeys = onlyArg ? onlyArg.split('=')[1].split(',') : Object.keys(SCENES);
  const browserExe = findBrowserExe();
  const timings = fs.existsSync(TIMINGS_PATH)
    ? JSON.parse(fs.readFileSync(TIMINGS_PATH, 'utf8'))
    : {};

  for (const key of targetKeys) {
    await recordSingleScene(browserExe, key.trim(), timings);
  }
  console.log(`[record] All done! Updated ${TIMINGS_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
