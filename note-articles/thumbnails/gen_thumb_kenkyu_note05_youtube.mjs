// 歌舞伎研究ノート5（動画「『切られ与三』を押すのか、張るのか、伸ばすのか」）の YouTube サムネ（1280×720）。研究ノート4 の YouTube サムネと同じ型
//   赤の演目タグ、白の前置き＋黄の大文字、左下にシリーズ名
// 写真: 2012年 祭礼公演『切られ与三』源氏店の記録写真（与三郎＝書き手本人）
// 使い方（リポジトリルートから）: node note-articles/thumbnails/gen_thumb_kenkyu_note05_youtube.mjs [案のキー…]
import puppeteer from 'puppeteer';
import sharp from 'sharp';
import { writeFileSync, mkdirSync } from 'node:fs';

const PHOTOS = 'D:/気良歌舞伎/記録写真/2012/祭礼公演_曽我対面＋切られ与三';
const ACT = `${PHOTOS}/演目_切られ与三/2012_祭礼公演_曽我対面＋切られ与三_演目_切られ与三`;
const OUTDIR = 'D:/気良歌舞伎/youtubeチャンネル用/歌舞伎研究ノート/05_与三郎/出力/サムネイル案';

// side＝題字を置く側。crop は元写真の画素。half＝縦長写真を左の枠だけに置き、右は暗い地にする（note の見出し画像と同じ）
const VARIANTS = {
  // 動画の問いそのもの。正面の顔と頬の疵
  'A_押すか張るか伸ばすか': {
    file: `${PHOTOS}/2012_祭礼公演_曽我対面＋切られ与三_016.jpg`, crop: { left: 250, top: 330, width: 2280, height: 2100 }, half: 782, side: 'right', size: 112, top: 226,
    l1: '「切られ与三」を', l1size: 60, l1top: 132, l2: ['押すか、', '張るか、', '伸ばすか。'],
  },
  // 張って、照れる言い方。口元がゆるんだ顔
  'B_張って照れる': {
    file: `${ACT}_059.jpg`, crop: { left: 1270, top: 430, width: 3000, height: 1687 }, side: 'right', size: 128,
    l1: '「切られ、」と張って、', l1size: 62, l2: ['照れる', '与三郎。'],
  },
  // 同じ一句の言い方の違い
  'C_同じ台詞がこんなに違う': {
    file: `${ACT}_061.jpg`, crop: { left: 1000, top: 330, width: 3100, height: 1744 }, side: 'right', size: 116,
    l1: '「切られ与三と異名を取り」', l1size: 52, l2: ['同じ台詞が、', 'こんなに違う。'],
  },
};
const keys = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(VARIANTS);

const page = (v, img) => {
  const L = v.side === 'left';
  const grad = v.half ? 'linear-gradient(270deg,rgba(8,8,14,1) 0%,rgba(8,8,14,1) 39%,rgba(8,8,14,.55) 47%,rgba(8,8,14,0) 57%)' : L
    ? 'linear-gradient(90deg,rgba(8,8,14,.88) 0%,rgba(8,8,14,.7) 28%,rgba(8,8,14,.15) 46%,rgba(8,8,14,0) 56%)'
    : 'linear-gradient(270deg,rgba(8,8,14,.88) 0%,rgba(8,8,14,.7) 28%,rgba(8,8,14,.15) 46%,rgba(8,8,14,0) 56%)';
  const pos = L ? 'left:48px;text-align:left' : 'right:48px;text-align:right';
  const big = v.l2.map((t, i) => `<div class="big y" style="${pos};top:${(v.top || 300) + i * ((v.size || 124) + 18)}px;font-size:${v.size || 124}px">${t}</div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1280px;height:720px;overflow:hidden;background:#000}
.s{position:relative;width:1280px;height:720px;font-family:'Noto Sans JP',sans-serif;font-weight:900}
.ph{position:absolute;left:0;top:0;height:720px;width:${v.half || 1280}px;background:url(${img}) center/cover}
.dark{position:absolute;inset:0;background:${grad}}
.btm{position:absolute;inset:0;background:linear-gradient(0deg,rgba(8,8,14,.7) 0%,rgba(8,8,14,0) 18%)}
.tag{position:absolute;${L ? 'left' : 'right'}:52px;top:44px;background:#C8102E;color:#fff;font-size:34px;padding:4px 18px 8px;letter-spacing:.04em}
.big{position:absolute;color:#fff;line-height:1.05;-webkit-text-stroke:12px #05070f;paint-order:stroke fill;text-shadow:0 6px 18px rgba(0,0,0,.6);white-space:nowrap}
.y{color:#FFD54A}
.series{position:absolute;left:52px;bottom:36px;color:rgba(255,255,255,.95);font-weight:700;font-size:28px;letter-spacing:.06em;text-shadow:0 2px 8px #000}
.credit{position:absolute;right:28px;bottom:36px;color:rgba(255,255,255,.85);font-weight:500;font-size:20px;text-shadow:0 2px 6px #000}
</style></head><body><div class="s">
  <div class="ph"></div><div class="dark"></div><div class="btm"></div>
  <div class="tag">切られ与三 源氏店</div>
  <div class="big" style="${pos};top:${v.l1top || 200}px;font-size:${v.l1size || 76}px">${v.l1}</div>
  ${big}
  <div class="series">八つの録音で比べる｜歌舞伎研究ノート5</div>
  ${v.credit ? `<div class="credit">${v.credit}</div>` : ''}
</div></body></html>`;
};

mkdirSync(OUTDIR, { recursive: true });
const browser = await puppeteer.launch({ headless: true, args: ['--font-render-hinting=none', '--force-color-profile=srgb'] });
try {
  const pg = await browser.newPage();
  await pg.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  for (const k of keys) {
    const v = VARIANTS[k];
    const buf = await sharp(v.file).rotate().extract(v.crop).resize((v.half || 1280) * 2, 720 * 2)
      .sharpen({ sigma: 0.8 }).modulate({ saturation: 1.05 }).jpeg({ quality: 92 }).toBuffer();
    await pg.setContent(page(v, `data:image/jpeg;base64,${buf.toString('base64')}`), { waitUntil: 'load' });
    await pg.evaluate(() => document.fonts.ready);
    const png = await pg.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 1280, height: 720 } });
    const out = `${OUTDIR}/${k}.jpg`;
    writeFileSync(out, await sharp(png).jpeg({ quality: 92 }).toBuffer());
    console.log('saved', out);
  }
} finally { await browser.close(); }
