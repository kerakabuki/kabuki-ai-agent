# 歌舞伎研究ノート5。ノート4のカード、FFmpeg、NVENC を基に組み立てる。
import argparse
import concurrent.futures
import difflib
import hashlib
import io
import json
import math
import os
import re
import subprocess
import sys
import wave
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

from plan import C_LINES, DEMO_AUDIO, KINDS, PHOTO_CREDIT, PLAN, RECORDINGS, SPEED, STAGE_AUDIO, STAGE_CREDIT, TITLE, photo
from transcribe import DEMO, FIG, OUT, SEED, STAGE, WORK, voice_files

NOTE = '歌舞伎研究ノート 5'
STEM = '歌舞伎研究ノート5_切られ与三_v1_1080p'
W, H, FPS = 1920, 1080, 30
RATE = 48000
INK = '#171c1c'; PAPER = '#f0ece2'; RED = '#a84132'; MUTED = '#676a63'; LIGHT = '#f0ece2'
G, R, CHECK = WORK / 'graphics', WORK / 'render', WORK / 'check'
SRC = {'K': str(STAGE)}
BLOCKS = json.loads(SEED.read_text(encoding='utf-8'))['blocks']


def chap(i):
    return BLOCKS[i]['chapter'].split('　', 1)[1]


def ff(args):
    p = subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-y', *map(str, args)],
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if p.returncode:
        raise RuntimeError(p.stderr.decode('utf-8', 'replace')[-5000:])
    return p.stderr.decode('utf-8', 'replace')


def probe(src):
    return json.loads(subprocess.check_output(
        ['ffprobe', '-v', 'error', '-show_format', '-show_streams', '-show_chapters', '-of', 'json', str(src)]))


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def save_json(path, value):
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False), encoding='utf-8')


def loudnorm(inputs, filt, target, peak):
    base = f'loudnorm=I={target}:TP={peak}:LRA=11'
    log = ff([*inputs, '-af', f'{filt},{base}:print_format=json', '-f', 'null', '-'])
    m = json.loads(re.search(r'\{\s*"input_i".*?\}', log, re.S).group())
    if not all(math.isfinite(float(m[key])) for key in ('input_i', 'input_tp', 'input_lra', 'input_thresh', 'target_offset')):
        raise ValueError(f'音声のラウドネスを測れません {inputs}')
    return (f'{base}:measured_I={m["input_i"]}:measured_TP={m["input_tp"]}:measured_LRA={m["input_lra"]}'
            f':measured_thresh={m["input_thresh"]}:offset={m["target_offset"]}:linear=true')


def audio_plan():
    items = []
    cursor = 0

    def add(key, kind, block, path, start=0, end=None, cap=''):
        nonlocal cursor
        if end is None:
            end = float(probe(path)['format']['duration'])
        frames = math.ceil((end-start)*FPS - 1e-6)
        items.append(dict(key=key, kind=kind, block=block, src=str(path), src_in=start, src_out=end,
                          start=cursor/FPS, end=(cursor+frames)/FPS, frames=frames, cap=cap))
        cursor += frames

    def add_stage(block):
        a, b, description, _ = STAGE_AUDIO[block]
        add(f'stage_{block:02}', 'stage', block, STAGE, a, b, description)

    add_stage(0)
    cursor += 21
    previous = None
    for block, path in voice_files():
        if previous is not None:
            cursor += 30 if chap(block-1) != chap(previous-1) else 9
        add(f'{block:02}', 'voice', block, path)
        for index, (take, label, start, end) in enumerate(DEMO_AUDIO.get(block, [])):
            cursor += 9 if index else 13
            add(f'{block:02}_{take}', 'demo', block, DEMO / f'{take}.wav', start, end, label)
        if block in STAGE_AUDIO:
            cursor += 18
            add_stage(block)
            cursor += 15
        previous = block
    return dict(total=(cursor+90)/FPS, items=items)


def norm_audio(item):
    duration = item['src_out'] - item['src_in']
    inputs = ['-ss', item['src_in'], '-t', duration, '-i', item['src'], '-vn']
    stage = item['kind'] == 'stage'
    filt = 'anull' if stage else 'highpass=f=65'
    ln = loudnorm(inputs, filt, -20 if stage else -18, -2)
    # 語りと自演の採用テイクはファイル全体を使う。短いフェードはクリック防止。
    chain = f'{filt},{ln},afade=t=in:d=0.015,afade=t=out:st={duration-.04}:d=0.04'
    dest = CHECK / f'音声_{item["key"]}.wav'
    ff([*inputs, '-af', chain, '-ar', RATE, '-ac', 2, '-c:a', 'pcm_s16le', dest])
    return dest


def build_audio():
    tl = audio_plan()
    items = tl['items']
    raw = WORK / 'assembly.wav'
    position = 0
    with wave.open(str(raw), 'wb') as dst, concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        dst.setparams((2, 2, RATE, 0, 'NONE', 'not compressed'))
        for item, path in zip(items, pool.map(norm_audio, items)):
            start = round(item['start'] * RATE)
            assert start >= position, (item['key'], start, position)
            dst.writeframes(bytes(4*(start-position)))
            with wave.open(str(path), 'rb') as src:
                count = min(src.getnframes(), item['frames'] * (RATE//FPS))
                # リサンプラーで末尾が欠けていないことを確認する。
                expected = round((item['src_out']-item['src_in'])*RATE)
                assert abs(expected-count) < RATE*.03, item['key']
                dst.writeframes(src.readframes(count))
            position = start+count
            path.unlink()
        dst.writeframes(bytes(4*(round(tl['total']*RATE)-position)))
    inputs = ['-i', raw]
    ln = loudnorm(inputs, 'anull', -16, -1.5)
    ff([*inputs, '-af', ln, '-ar', RATE, '-c:a', 'pcm_s16le', WORK / 'master.wav'])
    raw.unlink()
    save_json(WORK / 'timeline.json', tl)
    print(f'音声 {tl["total"]:.3f}秒、{len(items)}素材', flush=True)


fonts = {}
def font(size, serif=False, bold=False):
    k = (int(size), serif, bold)
    if k not in fonts:
        fonts[k] = ImageFont.truetype('C:/Windows/Fonts/' + ('yumin.ttf' if serif else 'YuGothB.ttc' if bold else 'YuGothM.ttc'), int(size))
    return fonts[k]

def text(im, xy, s, size=42, color=INK, serif=False, bold=False, spacing=18, maxw=None, hl=None):
    d = ImageDraw.Draw(im); lines = s.split('\n'); actual = size
    maxw = maxw or (W - xy[0] - 90)
    while max(d.textlength(l, font=font(actual, serif, bold)) for l in lines) > maxw and actual > 18: actual -= 1
    y = xy[1]
    for l in lines:
        d.text((xy[0], y), l, font=font(actual, serif, bold), fill=(RED if hl and hl in l else color)); y += actual + spacing
    return y

def shell(chapter, source):
    im = Image.new('RGB', (W, H), PAPER); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 20, H), fill=INK)
    text(im, (92, 40), NOTE, 40, serif=True)
    tw = d.textlength(chapter, font=font(32)); text(im, (int(1826 - tw), 50), chapter, 32, color=RED)
    d.line((94, 121, 1826, 121), fill='#b7b4a9', width=1); d.rectangle((94, 119, 202, 122), fill=RED)
    if source:
        d.line((94, 966, 1826, 966), fill='#c9c4b8', width=1)
        text(im, (94, 990), source, 30, color=MUTED, maxw=1730)
    return im

def src_of(a): return ('出典：' + a['src']) if a.get('src') else ''

def g_card(i, a):
    im = shell(chap(i), src_of(a)); d = ImageDraw.Draw(im)
    text(im, (96, 175), a['title'], 72, serif=True)
    n = len(a['items']); y = 330
    step = min(190, (930 - 330 - 110) // max(1, n - 1)) if n > 1 else 190
    for k, (head, body) in enumerate(a['items']):
        text(im, (98, y + 12), f'{k+1:02}', 32, color=RED)
        d.line((166, y + 12, 166, y + (step - 30 if n > 1 else 120)), fill='#ccc5b8', width=2)
        text(im, (196, y), head, 56 if n < 5 else 50, bold=True, maxw=1630)
        if body: text(im, (198, y + (70 if n < 5 else 62)), body, 40 if n < 5 else 34, color=MUTED, maxw=1630)
        y += step
    return im

def g_quote(i, a):
    im = shell(chap(i), src_of(a)); d = ImageDraw.Draw(im)
    size = 64 if a.get('small') else 80
    nl = a['text'].count('\n') + 1
    top = max(170, 540 - nl * (size + 36) // 2 - 30)
    d.rectangle((96, top, 106, top + nl * (size + 36) - 36), fill=RED)
    y = text(im, (150, top), a['text'], size, serif=True, spacing=36, maxw=1660, hl=a.get('hl'))
    if a.get('sub'): text(im, (152, y + 40), a['sub'], 42, color=MUTED, maxw=1660)
    return im

def lower(cap, source, chapter=''):
    fg = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(fg)
    for y in range(H):
        a = int(max(0, (y - 700) / 380) * 215)
        if y < 160: a = max(a, 150 - y)
        if a: d.line((0, y, W, y), fill=(10, 16, 16, a))
    text(fg, (88, 36), NOTE, 40, color=LIGHT, serif=True)
    if chapter:
        tw = d.textlength(chapter, font=font(32)); text(fg, (int(1830 - tw), 46), chapter, 32, color=LIGHT)
    d.rectangle((92, 902, 102, 962), fill=RED)
    text(fg, (126, 898), cap, 54, color=LIGHT, serif=True, maxw=1700)
    text(fg, (128, 994), source, 30, color='#d6d3ca', maxw=1700)
    return fg

def g_title(i, a):
    im = shell('', '')
    d = ImageDraw.Draw(im)
    text(im, (96, 295), '「切られ与三」を\n押すのか、張るのか、\n伸ばすのか', 77, serif=True, spacing=23, maxw=965)
    text(im, (98, 650), '八つの録音で比べる\n与三郎の八十年', 46, color=MUTED, spacing=14)
    text(im, (98, 960), '語り・構成　気良歌舞伎', 30, color=MUTED)
    with Image.open(photo(16, '')[1]['path']) as raw:
        portrait = ImageOps.contain(ImageOps.exif_transpose(raw).convert('RGB'), (760, 765))
    im.paste(portrait, (1450-portrait.width//2, 540-portrait.height//2))
    d.line((96, 248, 205, 248), fill=RED, width=4)
    return im


def g_end(i, a):
    im = Image.new('RGB', (W, H), PAPER)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 20, H), fill=INK)
    text(im, (96, 150), NOTE, 50, serif=True)
    d.rectangle((98, 235, 200, 239), fill=RED)
    text(im, (96, 300), '次に源氏店を観る時は、\n「切られ」の一言に耳を澄ませて。', 80, serif=True, spacing=30)
    text(im, (98, 600), '出典の一覧と note 記事、公演映像へのリンクは概要欄に。', 42, color=MUTED)
    text(im, (98, 960), '語り・構成　気良歌舞伎', 30, color=MUTED)
    return im


def g_words(i, a):
    im = shell(chap(i), '')
    text(im, (96, 175), '「切られ与三と異名を取り」', 72, serif=True)
    for n, word in enumerate(KINDS[:a['count']]):
        text(im, (150, 332 + 174*n), word + 'か', 96, serif=True, color=RED if n+1 == a['count'] else INK)
    return im


def g_table(i, a):
    im = shell(chap(i), '')
    d = ImageDraw.Draw(im)
    text(im, (96, 151), '八つの録音', 66, serif=True)
    xs = (110, 320, 1090, 1550)
    for x, head in zip(xs, ('年', '与三郎', '録音の種類', '当時の年齢')):
        text(im, (x, 257), head, 35, color=RED)
    for k, row in enumerate(RECORDINGS):
        y = 317 + 76*k
        d.line((96, y-6, 1824, y-6), fill='#ccc5b8')
        for x, value in zip(xs, row):
            text(im, (x, y+9), value, 39, maxw=430 if x == 1090 else 700)
    return im


def g_speed(i, a):
    im = shell(chap(i), '')
    d = ImageDraw.Draw(im)
    text(im, (96, 150), '身の上語りの速さ', 68, serif=True)
    text(im, (96, 252), '「命の綱の切れたのを」から「格子造りの囲いもの」まで', 36, color=MUTED)
    for n, (name, length) in enumerate(SPEED):
        y = 343 + 81*n
        text(im, (100, y), name, 40, maxw=595)
        d.rectangle((730, y+10, 730+int(1050*length/53.9), y+40),
                    fill=RED if n in (0, len(SPEED)-1) else '#837f75')
    return im


def g_pitch(i, a):
    im = shell(chap(i), '')
    d = ImageDraw.Draw(im)
    rows = a['rows']
    text(im, (96, 153), a['title'], 60, serif=True)
    with Image.open(FIG / (a['file']+'.png')) as raw:
        src = raw.convert('RGB')
    if a['full']:
        assert src.size == (2340, 2184)
        # 左右の目盛りと最下部の説明を外し、同じ尺度で全段を並べる。
        bounds = ((126,352), (377,603), (629,854), (880,1105),
                  (1131,1357), (1383,1608), (1634,1859), (1885,2111))
        for row, (top, bottom) in enumerate(bounds):
            y = 260+82*row
            year, who, _, _ = RECORDINGS[row]
            highlighted = row in rows
            text(im, (98, y+6), who, 32, color=RED if highlighted else INK, maxw=470)
            text(im, (99, y+45), year, 25, color=MUTED)
            plot = src.crop((217, top, 2292, bottom+1))
            im.paste(plot.resize((1200, 70), Image.Resampling.LANCZOS), (614, y))
            if highlighted:
                d.rectangle((610, y-4, 1818, y+73), outline=RED, width=4)
        text(im, (100, 963), '赤い線は声の高さ　灰色は声の大きさ', 32, color=MUTED)
        return im
    assert src.size == (1100, 1430)
    if len(rows) == 1:
        row = rows[0]
        # 軸の文字は取り除き、同じプロットの線を拡大する。
        top = 52 + 165*row
        plot = src.crop((165, top, 1084, top+144))
        x, y, width, height = 290, 320, 1500, 350
        im.paste(plot.resize((width, height), Image.Resampling.LANCZOS), (x, y))
        for dy, label in ((36, '高い'), (175, 'ふだん'), (284, '低い')):
            text(im, (100, y+dy), label, 36, color=MUTED)
        if a['mark']:
            d.ellipse((x+22, y-4, x+182, y+146), outline=RED, width=5)
            text(im, (x+30, y-62), '「切られ」', 35, color=RED)
    else:
        n = len(rows)
        for index, row in enumerate(rows):
            y = 260 + index*max(82, 625//n)
            year, who, _, _ = RECORDINGS[row]
            short = who.replace('市村', '').replace('市川', '').replace('尾上', '').replace('片岡', '')
            text(im, (98, y+5), short, 32, maxw=480)
            text(im, (99, y+46), year, 25, color=MUTED)
            top = 52 + 165*row
            plot = src.crop((165, top, 1084, top+144))
            im.paste(plot.resize((1200, 72 if n > 5 else 102), Image.Resampling.LANCZOS), (614, y))
    text(im, (100, 963), '赤い線と点線を比べると、ふだんの話し声より高いか低いかが分かります。', 32, color=MUTED)
    return im


def photo_card(a):
    with Image.open(a['path']) as raw:
        im = ImageOps.exif_transpose(raw).convert('RGB')
    if im.width/im.height >= 1.48:
        bg = ImageOps.fit(im, (W, H), centering=(.5, .37), method=Image.Resampling.LANCZOS)
    else:
        bg = Image.new('RGB', (W, H), '#232b2b')
        im = ImageOps.contain(im, (W, H), Image.Resampling.LANCZOS)
        bg.paste(im, ((W-im.width)//2, (H-im.height)//2))
    return bg


def g_demo(item):
    if item['key'] == '05_C_02':
        _, args = photo(129, 'しがねえ恋の情けが仇', '演目_切られ与三')
        im = photo_card(args)
        overlay = lower(args['cap'], PHOTO_CREDIT, '実演')
        im.paste(overlay, (0, 0), overlay)
        return im, args['number']
    im = shell('実演', '')
    text(im, (96, 195), '言い方の聞き比べ', 48, color=MUTED)
    text(im, (96, 388), item['cap'], 104, serif=True)
    text(im, (98, 690), '「今に忘れず、念仏の一遍も唱えていたんだ」' if '_B' in item['key']
         else '「切られ与三と異名を取り」', 52, serif=True, color=MUTED)
    return im, None


DRAW = dict(title=g_title, end=g_end, card=g_card, quote=g_quote, words=g_words, pitch=g_pitch,
            table=g_table, speed=g_speed)


def build_graphics():
    tl = read_json(WORK / 'timeline.json')
    asr = read_json(WORK / 'asr.json')
    scenes = []

    def emit(item, frame, end_frame, entry):
        if end_frame <= frame:
            return
        kind, args = entry
        block = item['block']
        path = G / f'{len(scenes):03}_{kind}.png'
        scene = dict(kind='still', block=block, key=item['key'], start=frame/FPS,
                     dur=(end_frame-frame)/FPS, src=str(path), last=kind == 'end')
        if kind == 'video':
            lower(args['cap'], STAGE_CREDIT, '公演映像' if item['kind'] == 'stage' else chap(block-1)).save(path)
            scene.update(kind='video', src='K', t=args['t'], overlay=str(path))
        elif kind == 'photo':
            overlay = lower(args['cap'], PHOTO_CREDIT, chap(block-1))
            im = photo_card(args)
            im.paste(overlay, (0, 0), overlay)
            im.save(path)
            scene['photo'] = args['number']
        elif kind == 'demo':
            im, number = g_demo(item)
            im.save(path)
            if number:
                scene['photo'] = number
        else:
            DRAW[kind](block-1, args).save(path)
        scenes.append(scene)

    items = tl['items']
    for index, item in enumerate(items):
        start = round(item['start']*FPS)
        voice_end = round(item['end']*FPS)
        end = round((items[index+1]['start'] if index+1 < len(items) else tl['total'])*FPS)
        block = item['block']
        if item['kind'] == 'stage':
            emit(item, start, voice_end, ('video', dict(t=item['src_in'], cap=item['cap'])))
            # 音声の区間で上映を終え、次の語りまで無音の案内を置く。
            emit(item, voice_end, end, PLAN[block or 1][0][1])
        elif item['kind'] == 'demo':
            emit(item, start, end, ('demo', {}))
        else:
            plan = PLAN[block]
            align = align_text(item, asr[item['key']], sub_text(block))
            starts = [start]
            for when, *_ in plan[1:]:
                if isinstance(when, str):
                    phrase = normalized(when)
                    offset = normalized(sub_text(block)).index(phrase)
                    wanted = round(align(offset)*FPS)
                else:
                    wanted = start + round(when*(voice_end-start))
                starts.append(min(end-1, max(wanted, starts[-1]+1)))
            for entry, a, b in zip(plan, starts, starts[1:]+[end]):
                _, visual, *fallback = entry
                if visual[0] == 'video':
                    args = visual[1]
                    clip_end = min(b, a+round((args['out']-args['t'])*FPS))
                    emit(item, a, clip_end, visual)
                    if clip_end < b:
                        emit(item, clip_end, b, next(iter(fallback), ('quote', {'text': args['cap'], 'small': True})))
                else:
                    emit(item, a, b, visual)
    assert abs(sum(s['dur'] for s in scenes)-tl['total']) < 1e-6
    save_json(WORK / 'scenes.json', scenes)
    print(f'画面 {len(scenes)}場面', flush=True)


ENC = ['-c:v', 'h264_nvenc', '-preset', 'p5', '-tune', 'hq', '-rc', 'vbr', '-cq', '20', '-b:v', '0', '-maxrate', '12M', '-bufsize', '24M',
       '-g', '60', '-bf', '0', '-profile:v', 'high',  # B-frame を使うと DTS が負になり、concat のつなぎ目で約3コマずつ落ちる
       '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-video_track_timescale', '15360']

def render_one(pair):
    i, s = pair
    n = round((s['start'] + s['dur']) * FPS) - round(s['start'] * FPS)
    dest = R / f'{i:03}.mp4'
    files = [s[k] for k in ('bg', 'overlay') if k in s] + ([s['src']] if s['kind'] == 'still' else [])
    digest = hashlib.sha256((json.dumps(s, sort_keys=True) + json.dumps(ENC)).encode())
    for f in files:
        digest.update(Path(f).read_bytes())
    if s['kind'] == 'video':
        digest.update(str(STAGE.stat().st_mtime_ns).encode())
    sig = digest.hexdigest()
    if dest.exists() and (R / f'{i:03}.sha').exists() and (R / f'{i:03}.sha').read_text() == sig: return dest
    cmd = []
    if s['kind'] in ('video', 'stagevideo'):
        c = s.get('crop'); pre = f'crop={c[2]}:{c[3]}:{c[0]}:{c[1]},' if c else ''
        cmd = ['-ss', s['t'], '-i', SRC[s['src']], '-loop', 1, '-framerate', FPS, '-i', s['overlay'],
               '-filter_complex', f'[0:v]fps=30,{pre}scale=1920:1080:flags=lanczos,setsar=1,setpts=PTS-STARTPTS[v];[v][1:v]overlay=0:0:format=auto,format=yuv420p[o]', '-map', '[o]']
    else:
        vf = 'scale=1920:1080,format=yuv420p,setsar=1'
        if s.get('last'): vf += f',fade=t=out:st={max(0, n / FPS - 2.0):.2f}:d=2.0'
        cmd = ['-loop', 1, '-framerate', FPS, '-i', s['src'], '-vf', vf]
    ff(['-filter_threads', '2', '-filter_complex_threads', '2'] + cmd + ['-an', '-frames:v', n, '-r', FPS] + ENC + [dest])
    (R / f'{i:03}.sha').write_text(sig); print('RENDERED', i, s['kind'], n, flush=True)
    return dest

# seed と録音の差分。誤認識された固有名詞と古い台詞の表記は seed・記事に合わせる。
EDITS = {
    3: [('役者をやっている、', '役者をやっています、'), ('松本幸四郎さんですね、', '松本幸四郎さん、')],
    4: [('誰かの物まねではなく、', '役者さんの物まねをするのではなく、')],
    9: [('一方の「調法に」', '一方、「調法に」')],
    16: [('言い切るんですね。', '言い切るんです。')],
    18: [('ふたつめは、', '二つ目の言い方です。'), ('やってみますね。', 'やってみます。')],
    19: [('、あとの「与三と異名を取り」より、耳には', '、そのあとの「与三と異名を取り」よりも')],
    21: [('みっつめは、張らずに、伸ばすか、間を取る言い方です。仁左衛門さんと染五郎さんですね。',
          'そして三つ目の言い方。張らずに伸ばすか、間を取る言い方です。仁左衛門さんと染五郎さんです。'),
         ('最初から、', 'こちらは最初から、')],
    22: [('中村梅玉さんや、近年の中村隼人さんも、この句は', '中村梅玉さんの与三郎、また近年の中村隼人さんの与三郎、この句は'),
         ('多いようです。', '多いように感じます。')],
    23: [('面白いのは梅玉さんです。', 'ここで面白いのは、梅玉さんのインタビューでのお話です。'),
         ('十一代目の与三郎に', '十一代目團十郎の与三郎に'), ('同じ1月の、同じ顔ぶれの舞台', '同じ1月の舞台')],
    25: [('二回しごき、染五郎さんはしごかずに三回ねじります。一息で言う十一代目は',
          '二回しごきます。染五郎さんはしごかずに三回ねじります。この台詞を一息で言う十一代目は'),
         ('この句で声を変える', 'この句で声の調子を変える')],
    27: [('台詞の後半、', 'さて、与三郎の台詞の後半、'), ('今に忘れずにな、', '今に忘れず、')],
    34: [('58、9歳', '50代後半'), ('67、8歳', '60代後半')],
    35: [('祭礼公演です。', '祭礼公演でした。'), ('気良歌舞伎には、型を教えてくれる師匠がいないので、', ''),
         ('組み立てます。', '組み立てました。'), ('手本に選んだのが', '手本に選んだのは')],
    36: [('しかも、その録画は、私が生まれた1978年の舞台です。', 'ちなみにその録画は、私が生まれた1978年の舞台でした。')],
    37: [('客席から見て左の、', '客席から見て左側の、')],
    40: [('間を取ったりするんですね。', '間を取ったりするんです。')],
    41: [('ただ、この台詞の歩みには、まだ聞けていない人もいます。',
          'ただ、この八十年の台詞の歩みには、まだ聞けていない名優もいます。'),
         ('七代目菊五郎さんのお子さんの、', 'そして、七代目菊五郎さんのお子さんの、'),
         ('まだ確かめられていません。', 'まだ聞けていません。'),
         ('勤めていますが、私はまだ聞けていません。', '勤めています。ただ、私はまだ聞けていません。')],
}


def sub_text(block):
    value = BLOCKS[block-1]['text']
    if block == 10:
        value = value.split('\n1928', 1)[0]
    for before, after in EDITS.get(block, ()):
        if before not in value:
            raise ValueError(f'ブロック{block}の台本に差分の対象語がありません {before}')
        value = value.replace(before, after, 1)
    return value


def normalized(s):
    return re.sub(r'[\s、。，．「」『』（）()…―—\-・！？!?〽／]', '', s)


def align_text(item, transcript, text_value):
    ref = normalized(text_value)
    hyp, times = '', []
    for segment in transcript['segments']:
        if item['block'] != 43 and 'ありがとうございました' in segment['text']:
            words = []
            for word in segment['words']:
                if any(mark in word['word'] for mark in ('ご視聴', 'ありがとう')):
                    break
                words.append(word)
        else:
            words = segment['words']
        for word in words:
            chars = normalized(word['word'])
            hyp += chars
            times.extend(word['start']+(word['end']-word['start'])*k/len(chars) for k in range(len(chars)))
    if not times:
        raise ValueError(f'単語時刻がありません {item["key"]}')
    pairs = {m.a+k: times[m.b+k]
             for m in difflib.SequenceMatcher(None, ref, hyp, autojunk=False).get_matching_blocks()
             for k in range(m.size)}
    if not pairs:
        raise ValueError(f'字幕を単語時刻に合わせられません {item["key"]}')
    keys = sorted(pairs)
    pairs.setdefault(0, min(pairs[keys[0]], times[0]))
    pairs.setdefault(len(ref), min(item['src_out'], transcript['segments'][-1]['end']))
    keys = sorted(pairs)

    def resolve(pos):
        if pos in pairs:
            relative = pairs[pos]
        else:
            lo = max(x for x in keys if x < pos)
            hi = min(x for x in keys if x > pos)
            relative = pairs[lo] + (pairs[hi]-pairs[lo]) * (pos-lo)/(hi-lo)
        return min(item['end'], max(item['start'], item['start']+relative-item['src_in']))
    return resolve


def chunks(t):
    out = []
    for sent in re.findall(r'[^。！？\n]+[。！？」』]*', t.replace('\n\n', '\n')):
        sent = sent.strip()
        if not sent:
            continue
        while len(sent) > 38:
            cands = [m.end() for m in re.finditer('[、」]', sent) if 12 <= m.end() <= 38]
            cut = min(cands, key=lambda c: abs(c-len(sent)/2)) if cands else 30
            out.append(sent[:cut])
            sent = sent[cut:]
        out.append(sent)
    return out


def wrap(c):
    if len(c) <= 22:
        return c
    cands = [m.end() for m in re.finditer('[、」』]', c) if 10 <= m.end() <= 23 and 8 <= len(c)-m.end() <= 23]
    cut = min(cands, key=lambda x: abs(x-len(c)/2)) if cands else len(c)//2
    return c[:cut]+'\n'+c[cut:]


def stamp(t, comma=','):
    total_ms = round(t*1000)
    h, rem = divmod(total_ms, 3600000)
    m, rem = divmod(rem, 60000)
    s, ms = divmod(rem, 1000)
    return f'{h:02}:{m:02}:{s:02}{comma}{ms:03}'


def captions(item, asr):
    key, kind = item['key'], item['kind']
    start, end = item['start'], item['end']
    if kind == 'stage':
        lines = [(1874.28, '疵がもっけの幸えに、'), (1877.56, '切られ与三と異名を取り。')]
        if item['block']:
            lines.insert(0, (1869.16, '面に受けた看板の、'))
        return [(start+a-item['src_in'], min(end, start+b-item['src_in']), label)
                for (a, label), b in zip(lines, [a for a, _ in lines[1:]]+[1884.77])]
    if kind == 'demo':
        if key == '05_C_02':
            return [(start+a, start+min(b-.05, a+8), label)
                    for (a, label), b in zip(C_LINES, [a for a, _ in C_LINES[1:]]+[87.0])]
        if key.startswith('02_'):
            return [(start, end, item['cap'])]
        return [(start, end, '今に忘れず、念仏の一遍も\n唱えていたん' +
                 ('でい。' if '_B1' in key else 'だ。') if '_B' in key else '切られ与三と異名を取り。')]
    content = sub_text(item['block'])
    align = align_text(item, asr[key], content)
    parts = chunks(content)
    offset = 0
    cue_starts = []
    for part in parts:
        cue_starts.append(align(offset))
        offset += len(normalized(part))
    cue_end = min(end, max(cue_starts[-1]+.7, align(offset-1)+.42))
    # 認識が苦手な固有名詞で境界が詰まった場合も、最後から一定の表示時間を確保する。
    latest = cue_end
    fixed = []
    for t in reversed(cue_starts):
        t = max(start, min(t, latest-.55))
        fixed.append(t)
        latest = t
    fixed.reverse()
    return [(a, b-.02, wrap(c)) for a,b,c in zip(fixed, fixed[1:]+[cue_end], parts) if a < b-.02]


def build_render():
    scenes = read_json(WORK / 'scenes.json')
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        files = list(pool.map(render_one, enumerate(scenes)))
    (R / 'concat.txt').write_text(
        '\n'.join(f"file '{f.name}'\nduration {s['dur']:.6f}" for f,s in zip(files,scenes)), encoding='utf-8')
    print(f'映像 {len(files)}場面', flush=True)


def build_mux():
    tl = read_json(WORK / 'timeline.json')
    asr = read_json(WORK / 'asr.json')
    subs = [cue for it in tl['items'] for cue in captions(it, asr)]
    assert all(a < b and (i == 0 or a+1e-6 >= subs[i-1][1]) for i,(a,b,_) in enumerate(subs))
    forbidden = re.compile(r'Hz|半音|秒|dB|ドレミ', re.I)
    assert all(not forbidden.search(line) for _,_,line in subs), '字幕に禁止された表記があります'
    srt = '\n\n'.join(f'{k}\n{stamp(a)} --> {stamp(b)}\n{t}' for k,(a,b,t) in enumerate(subs,1))
    srtp = OUT / (STEM+'.srt')
    srtp.write_text(srt+'\n', encoding='utf-8')
    chapters, seen = [], set()
    for item in tl['items']:
        if item['kind'] == 'voice':
            title = chap(item['block']-1)
            if title not in seen:
                chapters.append((item['start'] if seen else 0, title))
                seen.add(title)
        if item['key'] == 'stage_37':
            chapters.append((item['start'], STAGE_AUDIO[37][3]))
    meta = ';FFMETADATA1\ntitle='+TITLE+'\n'
    for (a,title), b in zip(chapters, [a for a,_ in chapters[1:]]+[tl['total']]):
        meta += f'[CHAPTER]\nTIMEBASE=1/1000\nSTART={round(a*1000)}\nEND={round(b*1000)}\ntitle={title}\n'
    (WORK / 'chapters.ffmeta').write_text(meta, encoding='utf-8')
    (OUT / 'チャプター_v1.txt').write_text(
        '\n'.join(f'{int(a//60)}:{int(a%60):02} {title}' for a,title in chapters)+'\n', encoding='utf-8')
    dest = OUT / (STEM+'.mp4')
    temp = WORK / (STEM+'.mp4')
    ff(['-f', 'concat', '-safe', 0, '-i', R / 'concat.txt', '-i', WORK / 'master.wav', '-i', srtp,
        '-i', WORK / 'chapters.ffmeta', '-map', '0:v', '-map', '1:a', '-map', '2:s', '-map_metadata', '3',
        '-map_chapters', '3', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-c:s', 'mov_text',
        '-metadata:s:s:0', 'language=jpn', '-t', f'{tl["total"]:.6f}',
        '-movflags', '+faststart', temp])
    temp.replace(dest)
    print(f'書き出し {dest}、{len(subs)}字幕、{len(chapters)}章', flush=True)


def frame_at(src, t):
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-ss', str(t), '-i', str(src),
                                   '-frames:v', '1', '-vf', 'scale=480:270',
                                   '-c:v', 'mjpeg', '-f', 'image2pipe', '-'])
    with Image.open(io.BytesIO(raw)) as im:
        return im.convert('RGB')


def sheet(src, entries, dest):
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        frames = list(pool.map(lambda row: frame_at(src, row[0]), entries))
    grid = Image.new('RGB', (1600, math.ceil(len(entries)/5)*211), '#eee8dc')
    for i, ((at, label), im) in enumerate(zip(entries,frames)):
        x,y = i%5*320, i//5*211
        grid.paste(im.resize((320,180), Image.Resampling.LANCZOS), (x,y))
        text(grid, (x+5,y+186), label, 17, maxw=308)
    grid.save(dest, quality=92)


def check_boundaries(src, items):
    scale = 40
    boundaries = []
    for item in items:
        if item['kind'] == 'voice':
            continue
        boundaries.extend((item, edge) for edge in ('start','end'))
    sheet = Image.new('RGB', (1320, len(boundaries)*98), PAPER)
    d = ImageDraw.Draw(sheet)
    for row, (item, edge) in enumerate(boundaries):
        at = item[edge]
        start = max(0, at-2.4)
        length = 4.8
        name = f'{item["key"]}_{edge}'
        clip = CHECK / f'挿入点_{name}.wav'
        ff(['-ss', f'{start:.6f}', '-i', src, '-t', length, '-vn', '-c:a', 'pcm_s16le', clip])
        from array import array
        with wave.open(str(clip), 'rb') as wav:
            pcm = array('h', wav.readframes(wav.getnframes()))
            step = max(2, (len(pcm)//1050)//2*2)
        peaks = [max(abs(sample) for sample in pcm[i:i+step]) for i in range(0,len(pcm),step)][:1050]
        y = 98*row
        text(sheet, (10,y+5), name, 16, maxw=200)
        text(sheet, (10,y+30), stamp(at,'.'), 16, maxw=200)
        d.line((230,y+47,1280,y+47), fill='#bbaea3')
        for shift, peak in enumerate(peaks):
            height = round(scale*peak/32768)
            d.line((230+shift,y+47-height,230+shift,y+47+height), fill=INK)
        x = round((at-start)*wav.getframerate()*2/step)+230
        d.line((x,y+5,x,y+88), fill=RED, width=2)
    sheet.save(CHECK / '挿入点の波形.jpg', quality=93)


def build_check():
    dest = OUT / (STEM+'.mp4')
    tl = read_json(WORK / 'timeline.json')
    scenes = read_json(WORK / 'scenes.json')
    items = tl['items']
    voices = [i for i in items if i['kind'] == 'voice']
    assert [i['block'] for i in voices] == list(range(1, 44))
    assert len([i for i in items if i['kind'] == 'stage']) == 2
    assert len({i['src'] for i in items if i['kind'] == 'demo'}) == 6
    assert all(a['end'] <= b['start'] for a,b in zip(items,items[1:]))
    allowed = {str(p) for _,p in voice_files()} | {str(STAGE)} | {str(DEMO / f'{take}.wav')
               for group in DEMO_AUDIO.values() for take, *_ in group}
    assert {i['src'] for i in items} == allowed
    for p in scenes:
        if p['kind'] == 'video':
            assert p['src'] == 'K'
    info = probe(dest)
    streams = {s['codec_type']: s for s in info['streams']}
    video = streams['video']
    assert (video['codec_name'],video['width'],video['height'],video['r_frame_rate']) == ('h264',1920,1080,'30/1')
    assert int(video['nb_frames']) == round(tl['total']*FPS)
    assert streams['audio']['codec_name'] == 'aac'
    assert streams['subtitle']['codec_name'] == 'mov_text'
    assert streams['subtitle']['tags']['language'] == 'jpn'
    embedded = subprocess.check_output(
        ['ffmpeg', '-v', 'error', '-i', str(dest), '-map', '0:s:0', '-f', 'srt', '-']).decode('utf-8')
    external = (OUT / (STEM+'.srt')).read_text(encoding='utf-8')
    assert embedded.replace('\r\n', '\n').strip() == external.strip(), '内蔵字幕とSRTが一致しません'
    assert len(info['chapters']) == 11
    assert abs(float(info['format']['duration'])-tl['total']) < .1
    levels = ff(['-i', dest, '-vn', '-sn', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'])
    measure = json.loads(re.search(r'\{\s*"input_i".*?\}', levels, re.S).group())
    assert abs(float(measure['input_i'])+16) < .5, measure
    ff(['-v','error','-xerror','-i',dest,'-map','0:v:0','-map','0:a:0','-f','null','-'])
    save_json(CHECK / 'ffprobe.json', info)
    save_json(CHECK / 'loudnorm.json', measure)
    entries = [(0.15, '冒頭　2012年の舞台')] + [
        (it['start']+.10, f'{it["block"]:02} {BLOCKS[it["block"]-1]["title"]}') for it in voices]
    sheet(dest, entries, OUT / 'コンタクトシート_v1.jpg')
    sheet(dest, [(it['start']+min(.10,it['dur']/2), f'{n:02} {it["key"]} {it["kind"]}')
                 for n,it in enumerate(scenes)], CHECK / '全場面.jpg')
    check_boundaries(dest, items)
    result = [
        '# 歌舞伎研究ノート5 動画 v1',
        '',
        '## 書き出しと機械検証',
        '',
        f'- 全体 {stamp(tl["total"],".")}。1920×1080、30fps、H.264（NVENC）、AAC、日本語の切替字幕、チャプター11件。',
        f'- AAC書き出し後の音量 {measure["input_i"]} LUFS、トゥルーピーク {measure["input_tp"]} dBTP。',
        '- ffprobe と全編の映像・音声デコードを通過。語り43本、実演6種（挿入9件）、気良2012の舞台音声2件。音声の範囲に重複なし。',
        '- 内蔵字幕をSRTとして抽出し、同梱SRTの文面と時刻の一致を確認。MP4では日本語トラックが既定。プレーヤーごとの切替操作は未確認。',
        '- 入力元は採用語り、指定の実演、気良2012の映像・写真、許可された比較図と文字。比較録音の音源・映像ファイルを参照する経路はない。',
        '- 確認資料は出力のコンタクトシートと、作業/check の全場面シート・挿入点の WAV と波形・ffprobe・loudnorm。',
        '',
        '## ブロック開始時刻',
        '',
        '|番号|開始|見出し|',
        '|---:|:---|:---|',
    ]
    for it in voices:
        b = it['block']
        result.append(f'|{b:02}|{stamp(it["start"],".")}|{BLOCKS[b-1]["title"]}|')
    result += ['', '## 舞台映像・写真・実演', '', '|使用箇所|舞台映像の元時刻（秒）|', '|---|---:|']
    for s in scenes:
        if s['kind'] == 'video':
            result.append(f'|{s["key"]}|{s["t"]:.3f}〜{s["t"]+s["dur"]:.3f}|')
    numbers = [s['photo'] for s in scenes if s.get('photo')]
    result += ['', '写真は表紙・【03】に016、ほかは '+ '、'.join(numbers[1:])+'。', '',
               '|実演|動画内の開始|録音からの使用範囲（秒）|','|---|---|---:|']
    for i in items:
        if i['kind'] == 'demo':
            result.append(f'|{i["key"]}|{stamp(i["start"],".")}|{i["src_in"]:.3f}〜{i["src_out"]:.3f}|')
    result += ['', '## 編集上の判断・未確認', '',
               '- 【37】は正本の台詞指定を採用し、台本末尾の目安1855秒を、再文字起こしと波形から「面に受けた看板の」の直前に移した。',
               '- 【10】の一覧は画面のみ。録音の種類と年齢を示し、収録物の所在は掲載していない。',
               '- 図からは比較に使う段のプロットを取り出し、単位・数値目盛り・音名は外した。',
               '- 全編の連続試聴と耳による切れ目の確認は未実施。字幕は台本・引き継ぎの指定と自動文字起こしによる照合。',
               '- 公開操作は未実施。']
    (OUT / 'result.md').write_text('\n'.join(result)+'\n', encoding='utf-8')
    print(f'検証 {info["format"]["duration"]}秒、{measure["input_i"]} LUFS', flush=True)


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser()
    parser.add_argument('step', nargs='?', default='all', choices=('audio','graphics','render','mux','check','all'))
    step = parser.parse_args().step
    for directory in (WORK,OUT,G,R,CHECK):
        directory.mkdir(parents=True, exist_ok=True)
    if len(BLOCKS) != 43 or set(PLAN) != set(range(1,44)):
        raise ValueError('seed と PLAN の43ブロックが揃っていません')
    if step in ('audio','all'):
        build_audio()
    if step in ('graphics','all'):
        build_graphics()
    if step in ('render','all'):
        build_render()
    if step in ('mux','all'):
        build_mux()
    if step in ('check','all'):
        build_check()


if __name__ == '__main__':
    main()

