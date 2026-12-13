// 「太十」の名台詞を7つ、一役ずつ（note-articles/taiju-serifu-7-matome.md）の見出し画像（1280×670）
// 7役の顔を縦長に切って横に並べ、下の帯に題字を置く（「一役ずつ」を絵で見せる）
// 素材: 令和6年 気良歌舞伎 気良座こけら落とし公演の4K映像から1コマずつ（右上・左上の公演ロゴは避けて切る）
// 使い方（リポジトリルートから）: node note-articles/thumbnails/gen_thumb_taiju_matome.mjs
import puppeteer from 'puppeteer';
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const VIDEO = 'D:/気良歌舞伎/ビデオ/2024絵本太功記十段目.mp4';
const OUT = 'note-articles/thumbnails/taiju_matome_header_七役.png';
const PW = 1280 / 7, PH = 670;

// t=秒、cx=顔の中心x、y=切り出しの上端、h=切り出しの高さ（4K座標）
const ROLES = [
  { name: '初菊', t: 495, cx: 1290, y: 57, h: 1900 },
  { name: '皐月', t: 2066, cx: 1700, y: 446, h: 1700 },
  { name: '操', t: 2493, cx: 2040, y: 192, h: 1900 },
  { name: '光秀', t: 2626, cx: 1890, y: 298, h: 1850 },
  { name: '十次郎', t: 3200, cx: 1950, y: 505, h: 1500 },
  { name: '久吉', t: 3815, cx: 1890, y: 132, h: 1900 },
  { name: '正清', t: 3750, cx: 1320, y: 0, h: 1900 },
];

const panels = [];
for (const r of ROLES) {
  const f = join(tmpdir(), `taiju_matome_${r.t}.png`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(r.t), '-i', VIDEO, '-frames:v', '1', f]);
  const w = Math.round(r.h * PW / PH);
  const buf = await sharp(f).extract({ left: Math.round(r.cx - w / 2), top: r.y, width: w, height: r.h })
    .resize(Math.round(PW * 2), PH * 2).jpeg({ quality: 92 }).toBuffer();
  panels.push({ name: r.name, src: `data:image/jpeg;base64,${buf.toString('base64')}` });
}

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1280px;height:670px;overflow:hidden;background:#000}
.s{position:relative;width:1280px;height:670px;font-family:'Noto Sans JP',sans-serif;font-weight:900}
.p{position:absolute;top:0;height:670px;background-size:cover;background-position:center;border-right:3px solid #05070f}
.nm{position:absolute;top:18px;left:0;right:0;text-align:center;color:#fff;font-size:30px;letter-spacing:.04em;
  -webkit-text-stroke:7px #05070f;paint-order:stroke fill;text-shadow:0 3px 10px rgba(0,0,0,.7)}
.band{position:absolute;left:0;right:0;bottom:0;height:250px;background:linear-gradient(0deg,rgba(6,7,12,.94) 0%,rgba(6,7,12,.88) 62%,rgba(6,7,12,0) 100%)}
.t{position:absolute;white-space:nowrap;line-height:1;-webkit-text-stroke:12px #05070f;paint-order:stroke fill}
.y{color:#FFD54A}.w{color:#fff}
.credit{position:absolute;right:26px;bottom:18px;color:rgba(255,255,255,.78);font-weight:500;font-size:16px;letter-spacing:.04em}
</style></head><body><div class="s">
  ${panels.map((p, i) => `<div class="p" style="left:${(i * PW).toFixed(2)}px;width:${(PW + (i < 6 ? 0 : 0)).toFixed(2)}px;background-image:url(${p.src})"><div class="nm">${p.name}</div></div>`).join('')}
  <div class="band"></div>
  <div class="t y" style="left:40px;bottom:58px;font-size:150px">太十</div>
  <div class="t w" style="left:372px;bottom:118px;font-size:64px">名台詞を、一役ずつ</div>
  <div class="t w" style="left:376px;bottom:52px;font-size:40px;-webkit-text-stroke:8px #05070f">絵本太功記 十段目｜7本の現代語訳</div>
  <div class="credit">写真：気良歌舞伎 2024年公演</div>
</div></body></html>`;

const browser = await puppeteer.launch({ headless: true, args: ['--font-render-hinting=none', '--force-color-profile=srgb'] });
try {
  const pg = await browser.newPage();
  await pg.setViewport({ width: 1280, height: 670, deviceScaleFactor: 1 });
  await pg.setContent(html, { waitUntil: 'load' });
  await pg.evaluate(() => document.fonts.ready);
  writeFileSync(OUT, await pg.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 1280, height: 670 } }));
  console.log('saved', OUT);
} finally { await browser.close(); }
