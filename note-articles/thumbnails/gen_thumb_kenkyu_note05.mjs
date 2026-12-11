// 歌舞伎研究ノート5「「切られ与三」を押すのか、張るのか、伸ばすのか」の見出し画像（1280×670）。研究ノート3・4の見出し画像と同じ型
// 写真: 2012年 祭礼公演『切られ与三』源氏店の記録写真 016（与三郎＝書き手本人。正面・頬の疵・煙管）
//   元は縦長 2848×4272。人物を左に置き、右を暗くして題字を置く
// 使い方（リポジトリルートから）: node note-articles/thumbnails/gen_thumb_kenkyu_note05.mjs [案のキー…]
import puppeteer from 'puppeteer';
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const PHOTO = 'D:/気良歌舞伎/記録写真/2012/祭礼公演_曽我対面＋切られ与三/2012_祭礼公演_曽我対面＋切られ与三_016.jpg';
// 頭から胸まで。左の写真枠（760×670）と同じ縦横比で切る
const CROP = { left: 250, top: 330, width: 2280, height: 2010 };
const OUTDIR = 'note-articles/thumbnails';

const buf = await sharp(PHOTO).rotate().extract(CROP)
  .resize(760 * 2, 670 * 2).sharpen({ sigma: 0.8 }).modulate({ saturation: 1.05 }).jpeg({ quality: 92 }).toBuffer();
const img = `data:image/jpeg;base64,${buf.toString('base64')}`;

// l1＝白の前置き、lines＝黄の大文字（行ごと）
const VARIANTS = {
  'A_押すか張るか伸ばすか': { l1: '「切られ与三」を', lines: ['押すか、', '張るか、', '伸ばすか。'], size: 104, series: '八つの録音で比べる｜歌舞伎研究ノート5' },
  'B_与三郎の八十年': { l1: '八つの録音で比べる', lines: ['与三郎の', '八十年。'], size: 118, series: '「切られ与三」を押すか、張るか、伸ばすか｜歌舞伎研究ノート5' },
};
const keys = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(VARIANTS);

const page = (v) => {
  const top0 = v.lines.length === 3 ? 196 : 236;
  const big = v.lines.map((t, i) => `<div class="big y" style="top:${top0 + i * (v.size + 12)}px;font-size:${v.size}px">${t}</div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1280px;height:670px;overflow:hidden;background:#08080e}
.s{position:relative;width:1280px;height:670px;font-family:'Noto Sans JP',sans-serif;font-weight:900;background:#08080e}
.ph{position:absolute;left:0;top:0;width:760px;height:670px;background:url(${img}) center/cover}
.dark{position:absolute;inset:0;background:linear-gradient(270deg,rgba(8,8,14,1) 0%,rgba(8,8,14,1) 40%,rgba(8,8,14,.55) 48%,rgba(8,8,14,0) 58%)}
.tag{position:absolute;right:52px;top:52px;background:#C8102E;color:#fff;font-size:30px;padding:4px 18px 8px;letter-spacing:.04em}
.big{position:absolute;right:48px;text-align:right;color:#fff;line-height:1.05;-webkit-text-stroke:12px #05070f;paint-order:stroke fill;text-shadow:0 6px 18px rgba(0,0,0,.6);white-space:nowrap}
.y{color:#FFD54A}
.series{position:absolute;right:54px;bottom:44px;color:rgba(255,255,255,.92);font-weight:700;font-size:24px;letter-spacing:.08em;text-shadow:0 2px 8px #000}
</style></head><body><div class="s">
  <div class="ph"></div><div class="dark"></div>
  <div class="tag">切られ与三 源氏店</div>
  <div class="big" style="top:124px;font-size:56px">${v.l1}</div>
  ${big}
  <div class="series">${v.series}</div>
</div></body></html>`;
};

const browser = await puppeteer.launch({ headless: true, args: ['--font-render-hinting=none', '--force-color-profile=srgb'] });
try {
  const pg = await browser.newPage();
  await pg.setViewport({ width: 1280, height: 670, deviceScaleFactor: 1 });
  for (const k of keys) {
    await pg.setContent(page(VARIANTS[k]), { waitUntil: 'load' });
    await pg.evaluate(() => document.fonts.ready);
    const out = `${OUTDIR}/kenkyu_note05_header_${k}.png`;
    writeFileSync(out, await pg.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 1280, height: 670 } }));
    console.log('saved', out);
  }
} finally { await browser.close(); }
