#!/usr/bin/env node
// note 記事の投稿準備: 原稿 Markdown を点検し、note のエディタに貼れる HTML にしてクリップボードへ載せる。
//
//   node scripts/note/prepare.mjs note-articles/kenkyu-note-04-kanpei-seppuku.md
//   node scripts/note/prepare.mjs <原稿.md> --check     点検だけ（クリップボードは触らない）
//   node scripts/note/prepare.mjs <原稿.md> --no-clip   HTML を書き出すだけ
//
// 貼り方: note のエディタで本文欄をクリックして Ctrl+V。見出し・太字・リンク・引用・リストがそのまま入る。
// タイトルは本文に含めない（記事タイトル欄に別に打つ。画面に表示する）。
// HTML は _scratch/note/<原稿名>.html にも残す。
//
// 点検（✖ は直すまでクリップボードに載せない）:
//   ✖ 表（note は非対応で生のまま出る）
//   ✖ 【要確認】の残り
//   ⚠ 太字の崩れ（Markdown のまま貼った場合だけ起きる。HTML で貼るなら実害なし）
//   ⚠ 立場の語（盗・咎・無断・けなす・笑う・資格）、日付つきの告知らしき行 … 目で確かめる
//   ・ 単独行の URL（埋め込みカードにするには、貼ったあと行末で Enter）、画像の位置

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--'));
const checkOnly = args.includes('--check');
const noClip = args.includes('--no-clip') || checkOnly;
if (!file) {
  console.error('使い方: node scripts/note/prepare.mjs <原稿.md> [--check] [--no-clip]');
  process.exit(2);
}

const src = fs.readFileSync(file, 'utf8').replace(/^﻿/, '').replace(/\r\n?/g, '\n');

// ---- frontmatter とタイトル ----
let body = src;
let fm = {};
const fmMatch = body.match(/^---\n([\s\S]*?)\n---\n/);
if (fmMatch) {
  for (const line of fmMatch[1].split('\n')) {
    const m = line.match(/^(\w+):\s*(.*)$/);
    if (m) fm[m[1]] = m[2];
  }
  body = body.slice(fmMatch[0].length);
}
// HTML コメント（画像生成プロンプトなど）を除く
body = body.replace(/<!--[\s\S]*?-->/g, '');
let title = fm.title || '';
const h1 = body.match(/^# (.+)\n/m);
if (h1) {
  title = h1[1].trim();
  body = body.replace(h1[0], '');
}

const lines = body.split('\n');

// ---- 点検 ----
const errors = [];
const warns = [];
const infos = [];
const PUNCT = /[\p{P}\p{S}、。「」『』（）〈〉《》【】…—―・]/u;
const isSpaceOrPunct = ch => !ch || /\s/.test(ch) || PUNCT.test(ch);
const srcLines = src.split('\n');
srcLines.forEach((raw, i) => {
  const n = i + 1;
  const line = raw.replace(/\r$/, '');
  if (fmMatch && n <= fmMatch[0].split('\n').length - 1) return; // frontmatter は見ない
  if (/^\s*\|.*\|\s*$/.test(line)) errors.push(`${n}行: 表（note は非対応）`);
  if (line.includes('【要確認】')) errors.push(`${n}行: 【要確認】が残っている`);
  // 太字: ** を順に開き・閉じと見て、CommonMark の flanking 規則で崩れるものを拾う
  const re = /\*\*/g;
  let m, open = true;
  while ((m = re.exec(line))) {
    const prev = line[m.index - 1], next = line[m.index + 2];
    if (open) {
      const ok = next && !/\s/.test(next) && (!PUNCT.test(next) || isSpaceOrPunct(prev));
      if (!ok) warns.push(`${n}行: 太字の開き「${line.slice(Math.max(0, m.index - 4), m.index + 6)}」が Markdown では効かない（開きの直前に全角空白を）`);
    } else {
      const ok = prev && !/\s/.test(prev) && (!PUNCT.test(prev) || isSpaceOrPunct(next));
      if (!ok) warns.push(`${n}行: 太字の閉じ「${line.slice(Math.max(0, m.index - 4), m.index + 6)}」が Markdown では効かない（閉じの直後に全角空白を）`);
    }
    open = !open;
  }
  const stance = line.match(/盗|咎|無断|けなす|笑う|資格/g);
  if (stance) warns.push(`${n}行: 立場の語「${[...new Set(stance)].join('・')}」— エンタメの物差しで書けているか見る`);
  if (/(チケット|発売中|上演中|開催中|予約受付|好評上演)/.test(line)) warns.push(`${n}行: 日付つきの告知らしき語 — 恒久記事に入れない`);
  if (/^\s*https?:\/\/\S+\s*$/.test(line)) infos.push(`${n}行: 単独行の URL ${line.trim()} — 貼ったあと行末で Enter を押すと埋め込みカードになる`);
  const img = line.match(/!\[[^\]]*\]\(([^)]+)\)/);
  if (img) infos.push(`${n}行: 画像 ${img[1]} — 本文には【画像】の目印が入る。手で差し替える`);
});

// ---- HTML 化 ----
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function inline(s) {
  // 画像は目印に
  s = s.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, p) => `\u0000IMG${alt || path.basename(p)}\u0000`);
  const links = [];
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => { links.push([t, u]); return `\u0000L${links.length - 1}\u0000`; });
  s = esc(s);
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^"=])(https?:\/\/[^\s<>「」（）、。]+)/g, (_, pre, u) => `${pre}<a href="${u}">${u}</a>`);
  s = s.replace(/\u0000L(\d+)\u0000/g, (_, i) => {
    const [t, u] = links[i];
    return `<a href="${esc(u)}">${esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</a>`;
  });
  s = s.replace(/\u0000IMG(.*?)\u0000/g, (_, alt) => `【画像: ${esc(alt)}】`);
  return s;
}

const out = [];
let i = 0;
const isBlank = l => /^\s*$/.test(l);
const isSpecial = l => /^(#{1,6} |> ?|\s*[-*+] |\s*\d+\. |---\s*$|\*\*\*\s*$)/.test(l);
while (i < lines.length) {
  const l = lines[i];
  if (isBlank(l)) { i++; continue; }
  let m;
  if ((m = l.match(/^(#{1,6}) (.+)$/))) {
    // note は大見出し(h2)と小見出し(h3)だけ。## → h2、### 以下 → h3
    const tag = m[1].length <= 2 ? 'h2' : 'h3';
    out.push(`<${tag}>${inline(m[2].trim())}</${tag}>`);
    i++; continue;
  }
  if (/^(---|\*\*\*)\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
  if (/^> ?/.test(l)) {
    const q = [];
    while (i < lines.length && /^> ?/.test(lines[i])) { q.push(lines[i].replace(/^> ?/, '')); i++; }
    out.push(`<blockquote><p>${q.map(inline).join('<br>')}</p></blockquote>`);
    continue;
  }
  if (/^\s*[-*+] /.test(l)) {
    const items = [];
    while (i < lines.length && /^\s*[-*+] /.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*+] /, '')); i++; }
    out.push(`<ul>${items.map(t => `<li>${inline(t)}</li>`).join('')}</ul>`);
    continue;
  }
  if (/^\s*\d+\. /.test(l)) {
    const items = [];
    while (i < lines.length && /^\s*\d+\. /.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+\. /, '')); i++; }
    out.push(`<ol>${items.map(t => `<li>${inline(t)}</li>`).join('')}</ol>`);
    continue;
  }
  const para = [];
  while (i < lines.length && !isBlank(lines[i]) && !(para.length && isSpecial(lines[i]))) { para.push(lines[i]); i++; }
  out.push(`<p>${para.map(inline).join('<br>')}</p>`);
}
const html = out.join('\n');

// 変換で取りこぼした記号
html.split('\n').forEach(h => {
  if (/\*\*/.test(h.replace(/<[^>]+>/g, ''))) warns.push(`変換後にも ** が残る: ${h.replace(/<[^>]+>/g, '').slice(0, 40)}…`);
});

// ---- 報告 ----
const name = path.basename(file, path.extname(file));
const outDir = path.join('_scratch', 'note');
fs.mkdirSync(outDir, { recursive: true });
const htmlPath = path.join(outDir, `${name}.html`);
fs.writeFileSync(htmlPath, `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title>\n<body>\n${html}\n</body>\n`, 'utf8');

const plain = html.replace(/<br>/g, '\n').replace(/<\/(p|h2|h3|li|blockquote)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const chars = plain.replace(/\s/g, '').length;
const tags = (plain.match(/#[^\s#]+/g) || []).filter(t => !/^#\d/.test(t));

console.log(`題: ${title || '（無し）'}`);
console.log(`本文: 約${chars.toLocaleString()}字・見出し${(html.match(/<h[23]>/g) || []).length}・ハッシュタグ${tags.length}${fm.status ? `・status: ${fm.status}` : ''}`);
for (const e of errors) console.log(`✖ ${e}`);
for (const w of warns) console.log(`⚠ ${w}`);
for (const n of infos) console.log(`・ ${n}`);
console.log(`HTML: ${htmlPath}`);

if (errors.length) {
  console.log('✖ を直すまでクリップボードには載せません。');
  process.exit(1);
}
if (!noClip) {
  const ps = `$h=[IO.File]::ReadAllText('${path.resolve(htmlPath).replace(/'/g, "''")}',[Text.Encoding]::UTF8); $b=$h.IndexOf('<body>'); Set-Clipboard -AsHtml -Value $h.Substring($b+6).Replace('</body>','')`;
  // -AsHtml は Windows PowerShell 5.1 にしか無い（pwsh 7 では消えた）ので powershell.exe を名指しする
  execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { stdio: 'inherit' });
  console.log('クリップボードに載せました。note の本文欄をクリックして Ctrl+V。');
}
