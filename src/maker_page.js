// src/maker_page.js
// =========================================================
// 白浪五人男 名乗り変換 — /kabuki/dojo/maker
// 日常のひとことを白浪五人男風の名乗り台詞（七五調）に超訳
// =========================================================
import { pageShell } from "./web_layout.js";

export function makerPageHTML({ lang = "ja" } = {}) {
  const bodyHTML = `
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="/">トップ</a><span>›</span><a href="/kabuki/dojo">KABUKI DOJO</a><span>›</span>白浪五人男 名乗り変換
    </nav>

    <section class="mk-hero fade-up">
      <p class="mk-lead">あなたの今の気分を、気良歌舞伎の五人男が七五調で名乗ってくれる。今日の配役は運しだい。</p>
      <div class="mk-cast-strip" id="mk-cast-strip" aria-label="白浪五人男の配役候補">
        <div class="mk-cast-dot" data-cid="dayemon"><img alt="日本駄右衛門" width="44" height="44"><span>駄右衛門</span></div>
        <div class="mk-cast-dot" data-cid="benten"><img alt="弁天小僧" width="44" height="44"><span>弁天小僧</span></div>
        <div class="mk-cast-dot" data-cid="tadanobu"><img alt="忠信利平" width="44" height="44"><span>忠信利平</span></div>
        <div class="mk-cast-dot" data-cid="akaboshi"><img alt="赤星十三郎" width="44" height="44"><span>赤星十三郎</span></div>
        <div class="mk-cast-dot" data-cid="nango"><img alt="南郷力丸" width="44" height="44"><span>南郷力丸</span></div>
      </div>
      <div class="mk-collect-bar" id="mk-collect-bar" hidden></div>
      <div class="mk-usage-bar" id="mk-usage-bar" hidden></div>
    </section>

    <section class="mk-panel fade-up-d1">
      <div class="mk-card">
        <div class="mk-label-row">
          <label class="mk-label" for="mk-serifu-input">今の気分をひとこと</label>
          <span class="mk-counter" id="mk-counter">0 / 60</span>
        </div>
        <textarea id="mk-serifu-input" class="mk-textarea" maxlength="60" rows="2" placeholder="例：今日は最高に気分がいい、月曜の朝がつらい"></textarea>

        <div class="mk-chips-wrap">
          <div class="mk-chips" id="mk-chips" aria-label="お題の例"></div>
          <button type="button" class="mk-chip-shuffle" id="mk-chip-shuffle" title="別のお題を見る">🔄 別のお題</button>
        </div>

        <button type="button" class="mk-submit" id="mk-btn-serifu">いざ、名乗りを上げる</button>
      </div>
    </section>

    <div class="mk-status" id="mk-status" aria-live="polite"></div>

    <!-- 定式幕ローディング演出 -->
    <div class="mk-curtain-box" id="mk-curtain" hidden>
      <div class="mk-curtain-stripe"></div>
      <div class="mk-curtain-msg" id="mk-curtain-msg">チョン、チョン…</div>
    </div>

    <!-- 結果表示エリア -->
    <section class="mk-result" id="mk-result" hidden>
      <div class="mk-canvas-wrap">
        <canvas id="mk-canvas" width="1080" height="1350" role="img" aria-label="生成された白浪五人男の名乗りカード"></canvas>
        <canvas id="mk-stage-motion" width="1080" height="1350" aria-hidden="true" hidden></canvas>
      </div>
      <div class="mk-stage-actions">
        <button type="button" class="mk-share-btn mk-share-copy" id="mk-stage-replay">もう一度見る</button>
        <button type="button" class="mk-share-btn mk-share-copy" id="mk-stage-skip" hidden>スキップ</button>
        <button type="button" class="mk-share-btn mk-share-copy" id="mk-stage-export">縦動画を保存</button>
      </div>
      <p class="mk-share-hint" id="mk-stage-status" aria-live="polite">動画保存は端末内で行います（対応形式は端末によります）。</p>

      <div class="mk-comment-box" id="mk-comment-box">
        <img src="https://kabukiplus.com/assets/keranosukelogo.png" alt="けらのすけ" class="mk-kera-avatar" width="48" height="48">
        <div class="mk-comment-body">
          <div class="mk-kera-name">けらのすけのひと言</div>
          <p id="mk-comment-text"></p>
        </div>
      </div>

      <div class="mk-share-grid">
        <button type="button" class="mk-share-btn mk-share-primary" id="mk-btn-share">画像でシェア（LINE・インスタ・FB・X）</button>
        <p class="mk-share-hint">※画像ごとLINE・インスタ・FBへ送るには上のボタン（スマホ）を使ってください（PCは画像保存）</p>
        <div class="mk-share-subrow">
          <a href="#" target="_blank" rel="noopener" class="mk-share-btn mk-share-x" id="mk-btn-x">Xでポスト</a>
          <a href="#" target="_blank" rel="noopener" class="mk-share-btn mk-share-fb" id="mk-btn-fb">Facebook</a>
          <a href="#" target="_blank" rel="noopener" class="mk-share-btn mk-share-line" id="mk-btn-line">LINE（URL）</a>
        </div>
        <button type="button" class="mk-share-btn mk-share-copy" id="mk-btn-copy">投稿文をコピー（インスタ・FB用）</button>
      </div>

      <!-- 任意掲載: みんなの名乗り帳へ投稿 -->
      <div class="mk-archive-post" id="mk-archive-post" hidden>
        <div class="mk-archive-post-head">📜 この名乗りを「みんなの名乗り帳」に残す（任意）</div>
        <p class="mk-archive-post-note">元の入力文は公開されず、ニックネームと完成した名乗りだけが載ります。</p>
        <div class="mk-archive-form">
          <input type="text" id="mk-nick-input" class="mk-nick-input" maxlength="10" placeholder="ニックネーム（任意・10字まで）">
          <button type="button" class="mk-archive-btn" id="mk-btn-archive">名乗り帳に載せる</button>
        </div>
        <div class="mk-archive-msg" id="mk-archive-msg" aria-live="polite"></div>
      </div>

      <div class="mk-video-card" id="mk-video-card">
        <div class="mk-video-head" id="mk-video-head">本物の名乗りを観る（気良歌舞伎の舞台）</div>
        <a href="#" target="_blank" rel="noopener" class="mk-video-thumb-link" id="mk-video-thumb-link">
          <img id="mk-video-thumb" class="mk-video-thumb" alt="気良歌舞伎の舞台映像サムネイル" loading="lazy">
          <span class="mk-video-play">▶</span>
        </a>
        <div class="mk-video-title" id="mk-video-title"></div>
        <p class="mk-video-reason" id="mk-video-reason"></p>
        <div class="mk-video-actions">
          <a href="#" target="_blank" rel="noopener" class="mk-video-link" id="mk-video-link">YouTubeで観る →</a>
          <a href="/kabuki/dojo/training/serifu" class="mk-video-sublink" id="mk-serifu-link">台詞稽古に挑戦</a>
        </div>
      </div>
    </section>

    <!-- みんなの名乗り帳（アーカイブ一覧） -->
    <section class="mk-archive-sec" id="mk-archive-sec" hidden>
      <h3 class="mk-archive-title">📜 みんなの名乗り帳</h3>
      <p class="mk-archive-sub">これまでに投稿された名乗りコレクション</p>
      <div class="mk-archive-list" id="mk-archive-list"></div>
    </section>

    <section class="mk-foot-note">
      <p>生成結果はAIによるエンタメ表現です。1日1回の運だめしとしてお楽しみください。</p>
      <p><a href="/kerakabuki">気良歌舞伎について知る</a> ／ <a href="/kabuki/dojo">KABUKI DOJOへ戻る</a></p>
    </section>

    <script>
    (function(){
      var CHAR_FILES = {
        dayemon: "dayemon.png",
        benten: "benten.png",
        tadanobu: "tadanobu.png",
        akaboshi: "akaboshi.png",
        nango: "nango.png"
      };
      var isLocalHost = location.hostname === "localhost" || location.hostname === "127.0.0.1";
      function charImgUrl(file) {
        return isLocalHost
          ? "/assets/shiranami/" + file
          : "https://raw.githubusercontent.com/kerakabuki/kabuki-ai-agent/main/assets/shiranami/" + file;
      }

      // 上部の五人男ミニ顔写真アイコンをセット
      document.querySelectorAll(".mk-cast-dot").forEach(function(el){
        var cid = el.getAttribute("data-cid");
        var img = el.querySelector("img");
        if (img && CHAR_FILES[cid]) img.src = charImgUrl(CHAR_FILES[cid]);
      });

      var inputEl = document.getElementById("mk-serifu-input");
      var counterEl = document.getElementById("mk-counter");
      var statusEl = document.getElementById("mk-status");
      var curtainEl = document.getElementById("mk-curtain");
      var curtainMsgEl = document.getElementById("mk-curtain-msg");
      var resultEl = document.getElementById("mk-result");
      var submitBtn = document.getElementById("mk-btn-serifu");
      var canvas = document.getElementById("mk-canvas");
      var ctx = canvas.getContext("2d");
      var curtainTimer = null;
      var lastShareMeta = { text: "", url: "", file: "shiranami-nanori.png" };
      var currentArchiveToken = null;
      var currentArchived = false;

      function updateCounter() {
        counterEl.textContent = inputEl.value.length + " / 60";
      }
      inputEl.addEventListener("input", updateCounter);

      var PRESET_POOL = [
        { label: "今日は最高に気分がいい", text: "理由はなくても今日はなんだか最高に気分がいい" },
        { label: "週末が待ち遠しい", text: "週末の予定が楽しみすぎてそわそわしている" },
        { label: "美味しいご飯に出会えた", text: "今日のランチが美味しすぎて幸せな気分だ" },
        { label: "今日こそやる気満々", text: "めずらしくやる気がみなぎっていて何でもできそうだ" },
        { label: "推しが尊い", text: "推しが尊すぎて言葉にならない" },
        { label: "好きな人に告白したい", text: "好きな人に思いを伝えたいが勇気が出ない" },
        { label: "旅に出たい気分", text: "どこか遠くの温泉や芝居小屋へふらっと旅に出たい" },
        { label: "誰かに褒められたい", text: "今日も一日ちゃんと頑張ったから誰かに褒められたい" },
        { label: "月曜の朝がつらい", text: "月曜の朝がつらい、布団から出られない" },
        { label: "上司が理不尽", text: "上司に理不尽なことで怒られた" },
        { label: "夜中にラーメン", text: "夜中にラーメンを食べすぎて後悔している" },
        { label: "給料日前でピンチ", text: "給料日まであと少しなのに財布が軽すぎる" },
        { label: "ダイエットは明日から", text: "ダイエットは明日からと今日も甘い物を食べた" },
        { label: "休みが一瞬で終わった", text: "待ちわびた休日がまばたきする間に終わった" },
        { label: "会議が長すぎる", text: "終わらない会議でそろそろ魂が抜けそうだ" },
        { label: "電車に乗り遅れた", text: "走ったのに目の前で電車のドアが閉まった" },
        { label: "既読スルーがつらい", text: "既読がついたのにいつまでも返事が来ない" },
        { label: "また衝動買いした", text: "深夜のネット通販でまた衝動買いをしてしまった" },
        { label: "明日こそ早く寝る", text: "明日こそ早く寝ると毎日誓って夜更かししている" },
        { label: "定時なのに終わらない", text: "定時が来たのに仕事がまだ山のように残っている" },
        { label: "宝くじを当てたい", text: "宝くじが当たったら明日から優雅に暮らしたい" },
        { label: "洗濯物がびしょ濡れ", text: "急に雨が降ってきて洗濯物がびしょ濡れになった" },
        { label: "充電が残り3%", text: "スマホの充電が残り3%なのに帰り道がまだ長い" },
        { label: "連休明けのメール地獄", text: "連休明けの未読メール件数を見て画面をそっと閉じた" },
        { label: "美容院で言えない", text: "美容院で少し短すぎたのに「いい感じです」と言った" },
        { label: "冷蔵庫が空っぽ", text: "期待して冷蔵庫を開けたのに何もなくてそっと閉じた" },
        { label: "ジムに行った気だけ", text: "ジムに入会しただけで少し痩せた気になっている" },
        { label: "コンビニスイーツの罠", text: "お茶だけ買うつもりが新作スイーツをカゴに入れていた" },
        { label: "コーヒーが沁みる", text: "ほっと一息ついた一杯のコーヒーが体に沁みわたる" },
        { label: "今夜は一杯やりたい", text: "仕事を終えて今夜はうまい酒をゆっくり飲みたい" }
      ];

      function renderRandomChips() {
        var box = document.getElementById("mk-chips");
        if (!box) return;
        var shuffled = PRESET_POOL.slice().sort(function(){ return Math.random() - 0.5; });
        var picked = shuffled.slice(0, 4);
        box.innerHTML = "";
        picked.forEach(function(item){
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "mk-chip";
          btn.textContent = item.label;
          btn.addEventListener("click", function(){
            inputEl.value = item.text;
            updateCounter();
            inputEl.focus();
          });
          box.appendChild(btn);
        });
      }
      renderRandomChips();
      document.getElementById("mk-chip-shuffle").addEventListener("click", renderRandomChips);

      // コンプリート進捗（localStorage）
      var COLLECT_KEY = "kera_maker_collected_v1";
      function getCollected() {
        try {
          var arr = JSON.parse(localStorage.getItem(COLLECT_KEY) || "[]");
          return Array.isArray(arr) ? arr : [];
        } catch (e) { return []; }
      }
      function addCollected(cid) {
        if (!cid) return;
        var arr = getCollected();
        if (arr.indexOf(cid) < 0) {
          arr.push(cid);
          try { localStorage.setItem(COLLECT_KEY, JSON.stringify(arr)); } catch (e) {}
        }
        renderCollected();
      }
      function renderCollected() {
        var arr = getCollected();
        document.querySelectorAll(".mk-cast-dot").forEach(function(el){
          var cid = el.getAttribute("data-cid");
          el.classList.toggle("is-collected", arr.indexOf(cid) >= 0);
        });
        var bar = document.getElementById("mk-collect-bar");
        if (arr.length === 0) {
          bar.hidden = true;
          return;
        }
        bar.hidden = false;
        var remain = 5 - arr.length;
        bar.textContent = remain <= 0
          ? "白浪五人男 全5名コンプリート！"
          : "白浪五人男コンプリートまであと " + remain + " 人（" + arr.length + "/5）";
      }
      renderCollected();

      function renderUsageStats(stats) {
        var bar = document.getElementById("mk-usage-bar");
        if (!bar || !stats || !stats.total || stats.total <= 0) return;
        bar.hidden = false;
        bar.textContent = "これまで " + Number(stats.total).toLocaleString("ja-JP") + " 幕の名乗りが誕生（本日 " + Number(stats.today || 0).toLocaleString("ja-JP") + " 幕）";
      }
      fetch("/api/maker/stats").then(function(r){ return r.ok ? r.json() : null; }).then(function(j){
        if (j && j.ok) renderUsageStats(j);
      }).catch(function(){});

      function renderArchiveList(items) {
        var sec = document.getElementById("mk-archive-sec");
        var list = document.getElementById("mk-archive-list");
        if (!sec || !list) return;
        if (!Array.isArray(items) || items.length === 0) {
          sec.hidden = true;
          return;
        }
        sec.hidden = false;
        list.innerHTML = "";
        items.forEach(function(item){
          var card = document.createElement("article");
          card.className = "mk-arch-card";

          var head = document.createElement("div");
          head.className = "mk-arch-head";

          var img = document.createElement("img");
          img.className = "mk-arch-avatar";
          img.width = 40;
          img.height = 40;
          img.alt = item.charName || "";
          img.src = charImgUrl(item.charFile || "benten.png");
          head.appendChild(img);

          var meta = document.createElement("div");
          meta.className = "mk-arch-meta";
          var nick = document.createElement("div");
          nick.className = "mk-arch-nick";
          nick.textContent = (item.nickname || "名無しの江戸っ子") + "（" + (item.charName || "") + "）";
          var sub = document.createElement("div");
          sub.className = "mk-arch-date";
          sub.textContent = (item.title || "") + (item.createdAt ? " ・ " + item.createdAt : "");
          meta.appendChild(nick);
          meta.appendChild(sub);
          head.appendChild(meta);

          var body = document.createElement("p");
          body.className = "mk-arch-serifu";
          body.textContent = item.serifu || "";

          var foot = document.createElement("div");
          foot.className = "mk-arch-foot";
          var badge = document.createElement("span");
          badge.className = "mk-arch-kakegoe";
          badge.textContent = "「" + (item.kakegoe || "気良屋！") + "」";
          foot.appendChild(badge);

          card.appendChild(head);
          card.appendChild(body);
          card.appendChild(foot);
          list.appendChild(card);
        });
      }

      fetch("/api/maker/archive").then(function(r){ return r.ok ? r.json() : null; }).then(function(j){
        if (j && j.ok) renderArchiveList(j.items);
      }).catch(function(){});

      function startCurtain() {
        var msgs = ["チョン、チョン…", "配役を決めております…", "名乗りの稽古中…"];
        var idx = 0;
        curtainMsgEl.textContent = msgs[0];
        curtainEl.hidden = false;
        if (curtainTimer) clearInterval(curtainTimer);
        curtainTimer = setInterval(function(){
          idx = (idx + 1) % msgs.length;
          curtainMsgEl.textContent = msgs[idx];
        }, 1400);
      }
      function stopCurtain() {
        if (curtainTimer) { clearInterval(curtainTimer); curtainTimer = null; }
        curtainEl.hidden = true;
      }

      // 縦書きテキスト描画（小書き仮名・句読点・長音・スペース幅を精密調整）
      function drawVerticalColumn(text, x, startY, fontSize, lineStep, color, fontWeight) {
        ctx.save();
        ctx.fillStyle = color;
        ctx.font = (fontWeight || "700") + " " + fontSize + "px 'Shippori Mincho B1', 'Noto Serif JP', 'Yu Mincho', serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        var chars = Array.from(text);
        var y = startY;
        var rotateChars = "ー〜―…（）()「」『』";
        var punctChars = "、。";
        var smallKana = "っゃゅょぁぃぅぇぉッャュョァィゥェォ";
        for (var i = 0; i < chars.length; i++) {
          var ch = chars[i];
          if (ch === " " || ch === "　") {
            y += lineStep * 0.55;
            continue;
          }
          if (rotateChars.indexOf(ch) >= 0) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(Math.PI / 2);
            ctx.fillText(ch, 0, 0);
            ctx.restore();
          } else if (punctChars.indexOf(ch) >= 0) {
            ctx.fillText(ch, x + fontSize * 0.28, y - fontSize * 0.22);
          } else if (smallKana.indexOf(ch) >= 0) {
            ctx.fillText(ch, x + fontSize * 0.12, y - fontSize * 0.12);
          } else {
            ctx.fillText(ch, x, y);
          }
          y += lineStep;
        }
        ctx.restore();
      }

      // Canva元データから切り出した透過PNG「氣良」六角落款を配置
      function drawKeraSeal(sealImg, cx, cy, size) {
        if (!sealImg) return;
        var dw = size;
        var dh = Math.floor(size * (sealImg.height / sealImg.width));
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.45)";
        ctx.shadowBlur = 10;
        ctx.drawImage(sealImg, cx - dw / 2, cy - dh / 2, dw, dh);
        ctx.restore();
      }

      // NFT画像の右上から本物の勘亭流「役名名札」を1px単位の実測座標で切り抜いて配置
      function drawNftNameplate(photo, dx, dy, dw) {
        if (!photo) return;
        var sx = Math.round(photo.width * 0.7469);
        var sy = Math.round(photo.height * 0.0303);
        var sw = Math.round(photo.width * 0.2047);
        var sh = Math.round(photo.height * 0.5293);
        var dh = Math.round(dw * (sh / sw));
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.65)";
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 6;
        ctx.drawImage(photo, sx, sy, sw, sh, dx, dy, dw, dh);
        ctx.restore();
      }

      function loadImageCORS(url) {
        return new Promise(function(resolve){
          var img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = function(){ resolve(img); };
          img.onerror = function(){ resolve(null); };
          img.src = url;
        });
      }

      async function loadShiranamiImage(file) {
        var f = file || "benten.png";
        var urls = isLocalHost
          ? ["/assets/shiranami/" + f, "https://raw.githubusercontent.com/kerakabuki/kabuki-ai-agent/main/assets/shiranami/" + f]
          : ["https://raw.githubusercontent.com/kerakabuki/kabuki-ai-agent/main/assets/shiranami/" + f];
        for (var i = 0; i < urls.length; i++) {
          var img = await loadImageCORS(urls[i]);
          if (img) return img;
        }
        return null;
      }

      // 客席からの大向こう。保存用の原寸画像と画面の演出で同じ筆文字を使う。
      function drawKakegoe(text) {
        var call = document.createElement("canvas");
        call.width = 540;
        call.height = 260;
        var brush = call.getContext("2d");
        brush.translate(290, 114);
        brush.rotate(-12 * Math.PI / 180);
        brush.font = "88px 'Yuji Boku', 'Shippori Mincho B1', 'Yu Mincho', serif";
        brush.textAlign = "center";
        brush.textBaseline = "middle";
        brush.lineJoin = "round";
        var fit = Math.min(1, 410 / Math.max(1, brush.measureText(text).width));
        brush.scale(fit, 0.95 * Math.sqrt(fit));
        brush.strokeStyle = "#170B06";
        brush.lineWidth = 15;
        brush.strokeText(text, 0, 0);
        brush.strokeStyle = "#AD251A";
        brush.lineWidth = 6;
        brush.strokeText(text, -2, 4);
        brush.strokeStyle = brush.fillStyle = "#FFFAEA";
        brush.lineWidth = 2;
        brush.strokeText(text, 0, 0);
        brush.fillText(text, 0, 0);

        ctx.drawImage(call, 0, 204);
      }

      // 完成PNGは常に保持し、画面・縦動画の演出は複製したレイヤーだけで再生する。
      var stageMotion = document.getElementById("mk-stage-motion");
      var stageReplay = document.getElementById("mk-stage-replay");
      var stageSkip = document.getElementById("mk-stage-skip");
      var stageExport = document.getElementById("mk-stage-export");
      var stageStatus = document.getElementById("mk-stage-status");
      var stageFrames = [];
      var stageRaf = 0;
      var stageAudio = null;
      var stageExporting = false;
      var stageDuration = 14000;
      function captureStageFrame() {
        var frame = document.createElement("canvas");
        frame.width = canvas.width;
        frame.height = canvas.height;
        frame.getContext("2d").drawImage(canvas, 0, 0);
        stageFrames.push(frame);
      }
      function openStageAudio() {
        try {
          var Ac = window.AudioContext || window.webkitAudioContext;
          if (!Ac) return;
          if (!stageAudio || stageAudio.state === "closed") stageAudio = new Ac();
          if (stageAudio.state === "suspended") stageAudio.resume().catch(function(){});
        } catch (e) {}
      }
      // 柝のような短い打音（端末内で合成する効果音。音楽・AI APIは使わない）。
      function stageKnock(ac, destination, when) {
        if (!ac || ac.state !== "running") return;
        try {
          var n = Math.floor(ac.sampleRate * .085);
          var b = ac.createBuffer(1, n, ac.sampleRate);
          var a = b.getChannelData(0);
          for (var i = 0; i < n; i++) {
            var t = i / ac.sampleRate;
            a[i] = ((Math.random() * 2 - 1) * .44 + Math.sin(t * 2 * Math.PI * 1200) * .38)
              * Math.exp(-t * 55);
          }
          var src = ac.createBufferSource();
          var gain = ac.createGain();
          gain.gain.value = .36;
          src.buffer = b;
          src.connect(gain); gain.connect(destination);
          src.start(Math.max(ac.currentTime, when));
        } catch (e) {}
      }
      function stageFrameAt(ms, frames) {
        var lines = Math.max(0, frames.length - 2);
        if (ms >= 10000) return frames[frames.length - 1];
        var count = Math.max(0, Math.min(lines, Math.floor((ms - 3200) / 1600) + 1));
        return frames[count] || frames[0];
      }
      function paintStage(target, frames, ms, portrait) {
        var c = target.getContext("2d"), w = target.width, h = target.height;
        var dw = portrait ? Math.round(w * .90) : w;
        var dh = Math.round(dw * 1350 / 1080);
        var dx = Math.round((w - dw) / 2);
        var dy = portrait ? Math.round((h - dh) * .45) : 0;
        c.fillStyle="#120e0c"; c.fillRect(0,0,w,h);
        if (portrait) {
          c.fillStyle="#e8c76a"; c.textAlign="center"; c.textBaseline="middle";
          c.font="700 " + Math.round(w * .038) + "px 'Shippori Mincho B1', 'Yu Mincho', serif";
          c.fillText("歌舞伎 × AI  白浪五人男 名乗り変換", w/2, Math.round(h * .075));
          c.font="700 " + Math.round(w * .042) + "px 'Noto Sans JP', sans-serif";
          c.fillText("KABUKI PLUS 歌舞伎道場", w/2, Math.round(h * .855));
          c.font="500 " + Math.round(w * .032) + "px 'Noto Sans JP', sans-serif";
          c.fillStyle="#fff8ea";
          c.fillText("で検索 ／ 一日一回のお楽しみ", w/2, Math.round(h * .898));
        }
        var frame = stageFrameAt(ms,frames);
        if (frame) c.drawImage(frame,dx,dy,dw,dh);
        // 定式幕を横へ引き、役者の写真を現す。画面全体を点滅させない。
        var progress = Math.min(1, Math.max(0,(ms - 350) / 1650));
        if (progress < 1) {
          var slide = progress * progress * (3 - 2 * progress) * dw;
          c.save(); c.beginPath(); c.rect(dx,dy,dw,dh); c.clip();
          var colors=["#181818","#C84B24","#2E6F40"], sw=dw/9;
          for(var j=0;j<9;j++){
            c.fillStyle=colors[j%3]; c.fillRect(dx+slide+j*sw,dy,sw+1,dh);
          }
          c.restore();
        }
      }
      function stopStage() {
        if (stageRaf) cancelAnimationFrame(stageRaf);
        stageRaf=0; stageMotion.hidden=true; stageSkip.hidden=true;
      }
      function playStage(withSound) {
        if (!stageFrames.length) return;
        stopStage();
        stageMotion.hidden=false; stageSkip.hidden=false;
        var frames=stageFrames.slice(), start=performance.now(), knock=-1;
        function tick(now) {
          var ms=now-start;
          paintStage(stageMotion,frames,ms,false);
          if (withSound && stageAudio) {
            var milestones=[0,350,10000];
            if (knock+1 < milestones.length && ms >= milestones[knock+1]) {
              knock++;
              stageKnock(stageAudio,stageAudio.destination,stageAudio.currentTime);
            }
          }
          if (ms<stageDuration) stageRaf=requestAnimationFrame(tick);
          else stopStage();
        }
        stageRaf=requestAnimationFrame(tick);
      }
      stageReplay.addEventListener("click",function(){openStageAudio();playStage(true);});
      stageSkip.addEventListener("click",stopStage);

      // 動画は720×1280のCanvasを録画する。台詞再生成、サーバーへの送信、外部変換は一切なし。
      if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) {
        stageExport.disabled=true;
        stageStatus.textContent="このブラウザでは動画保存に非対応です。画像保存は引き続き使えます。";
      }
      stageExport.addEventListener("click",async function(){
        if (stageExporting || !stageFrames.length) return;
        var choices=["video/mp4;codecs=avc1.42001f,mp4a.40.2","video/mp4;codecs=avc1,mp4a.40.2","video/webm;codecs=vp8,opus","video/webm;codecs=vp9,opus","video/webm"];
        var type=choices.find(function(t){return !MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(t);});
        if(!type){ stageStatus.textContent="対応する動画形式がありません。画像保存をご利用ください。"; return; }
        openStageAudio();
        stageExporting=true; stageExport.disabled=true;
        stageStatus.textContent="縦動画を作成中（約14秒）。この画面を開いたままお待ちください。";
        var out=document.createElement("canvas"); out.width=720;out.height=1280;
        var frames=stageFrames.slice(), stream=null, recorder=null, timer=0, start=0, chunks=[], recordingFailed=false;
        var fileName="nanori_"+(lastShareMeta.file||"kera").replace(/^nanori_|[.]png$/g,"");
        var finish=function(){
          if(timer) clearInterval(timer);
          if(stream) stream.getTracks().forEach(function(t){t.stop();});
          stageExporting=false;stageExport.disabled=false;
        };
        try {
          paintStage(out,frames,0,true);
          stream=out.captureStream(24);
          // 録画にも同じ短い効果音を入れる。音声非対応時は映像のみで保存する。
          var audioOut=null;
          try {
            if(stageAudio && stageAudio.state==="running" && stageAudio.createMediaStreamDestination){
              audioOut=stageAudio.createMediaStreamDestination();
              audioOut.stream.getAudioTracks().forEach(function(t){stream.addTrack(t);});
            }
            recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:3000000});
          } catch(e) {
            stream.getAudioTracks().forEach(function(t){stream.removeTrack(t);t.stop();});
            audioOut=null;
            var silentTypes=["video/mp4;codecs=avc1.42001f","video/mp4;codecs=avc1","video/webm;codecs=vp8","video/webm"];
            type=silentTypes.find(function(t){return !MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(t);}) || type;
            recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:3000000});
          }
          recorder.ondataavailable=function(e){if(e.data.size) chunks.push(e.data);};
          recorder.onerror=function(){
            recordingFailed=true;
            finish();stageStatus.textContent="動画保存に失敗しました。画像保存は使用できます。";
          };
          recorder.onstop=function(){
            if(recordingFailed) return;
            var blob=new Blob(chunks,{type:recorder.mimeType||type});
            if(!blob.size){finish();stageStatus.textContent="動画が作成できませんでした。";return;}
            var ext=/mp4/i.test(blob.type)?"mp4":"webm";
            var a=document.createElement("a");a.href=URL.createObjectURL(blob);
            a.download=fileName+"."+ext;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(function(){URL.revokeObjectURL(a.href);},30000);
            finish();
            stageStatus.textContent=ext==="mp4"?"MP4動画を保存しました。SNSに投稿できます。":"WebM動画を保存しました。SNSによってはMP4変換が必要です。";
          };
          recorder.start();start=performance.now();
          if(audioOut && stageAudio){
            var t=stageAudio.currentTime+.04;
            [0,.35,10].forEach(function(offset){stageKnock(stageAudio,audioOut,t+offset);});
          }
          timer=setInterval(function(){
            var ms=performance.now()-start;
            paintStage(out,frames,Math.min(ms,stageDuration),true);
            if(ms>=stageDuration){clearInterval(timer);timer=0;if(recorder.state!=="inactive")recorder.stop();}
          },1000/24);
        } catch(e){finish();stageStatus.textContent="動画保存が利用できません。画像保存をご利用ください。";}
      });

      async function drawNanoriCard(data, originalText) {
        var W = 1080, H = 1350;
        var ch = data.character || { id: "benten", name: "弁天小僧菊之助", file: "benten.png" };

        // フォント読み込みを待機（サブセット文字を指定して初回崩れを防止）
        try {
          var sampleChars = (data.serifu || "") + (data.title || "") + (data.kakegoe || "") + (ch.name || "") + "氣良白浪五人男名乗り変換";
          if (document.fonts && document.fonts.load) {
            await Promise.race([
              Promise.all([
                document.fonts.load("700 52px 'Shippori Mincho B1'", sampleChars),
                document.fonts.load("88px 'Yuji Boku'", data.kakegoe || "屋！")
              ]),
              new Promise(function(r){ setTimeout(r, 1500); })
            ]);
          }
        } catch (e) {}

        var results = await Promise.all([
          loadShiranamiImage(ch.file),
          loadShiranamiImage("kera-seal.png")
        ]);
        var photo = results[0];
        var sealImg = results[1];

        // 新しい結果に切り替える。完成画像と画面演出を分離する。
        stopStage();
        stageFrames=[];
        ctx.fillStyle = "#120E0C";
        ctx.fillRect(0, 0, W, H);

        // 左側に白浪五人男の舞台写真を左寄りで明るく配置（元写真の六角マークが入らない高さ0.84でトリミング）
        if (photo) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(44, 88, W - 88, H - 176);
          ctx.clip();

          var srcX = Math.floor(photo.width * 0.04);
          var srcW = Math.floor(photo.width * 0.66);
          var srcH = Math.floor(photo.height * 0.84);
          var destH = H - 200;
          var destW = Math.floor(destH * (srcW / srcH));
          ctx.drawImage(photo, srcX, 0, srcW, srcH, 10, 100, destW, destH);

          // 役者の顔より右（x=410）から滑らかに暗くして、右の台詞と一切かぶらないようにする
          var gradR = ctx.createLinearGradient(410, 0, W - 44, 0);
          gradR.addColorStop(0, "rgba(18, 14, 12, 0)");
          gradR.addColorStop(0.24, "rgba(18, 14, 12, 0.68)");
          gradR.addColorStop(0.46, "rgba(18, 14, 12, 0.94)");
          gradR.addColorStop(1, "rgba(18, 14, 12, 0.98)");
          ctx.fillStyle = gradR;
          ctx.fillRect(44, 88, W - 88, H - 176);

          var gradT = ctx.createLinearGradient(0, 88, 0, 290);
          gradT.addColorStop(0, "rgba(18, 14, 12, 0.86)");
          gradT.addColorStop(1, "rgba(18, 14, 12, 0)");
          ctx.fillStyle = gradT;
          ctx.fillRect(44, 88, W - 88, 202);

          var gradB = ctx.createLinearGradient(0, 990, 0, H - 88);
          gradB.addColorStop(0, "rgba(18, 14, 12, 0)");
          gradB.addColorStop(0.55, "rgba(18, 14, 12, 0.86)");
          gradB.addColorStop(1, "rgba(18, 14, 12, 0.96)");
          ctx.fillStyle = gradB;
          ctx.fillRect(44, 990, W - 88, H - 88 - 990);
          ctx.restore();
        }

        // 定式幕と金の二重枠
        var stripes = ["#181818", "#C84B24", "#2E6F40"];
        var sw = W / 9;
        for (var s = 0; s < 9; s++) {
          ctx.fillStyle = stripes[s % 3];
          ctx.fillRect(s * sw, 0, sw + 1, 46);
        }
        ctx.fillStyle = "#D4AF37";
        ctx.fillRect(0, 46, W, 6);
        ctx.strokeStyle = "#D4AF37";
        ctx.lineWidth = 4;
        ctx.strokeRect(44, 88, W - 88, H - 176);
        ctx.strokeStyle = "rgba(212,175,55,0.45)";
        ctx.lineWidth = 2;
        ctx.strokeRect(60, 104, W - 120, H - 208);

        // フッタークレジット
        ctx.fillStyle = "#C8B89A";
        ctx.font = "600 26px 'Noto Sans JP', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("気良歌舞伎  ×  KABUKI PLUS+  |  kabukiplus.com", W / 2, H - 36);

        // 上部ラベルと場面タイトル
        ctx.fillStyle = "#D4AF37";
        ctx.font = "700 26px 'Shippori Mincho B1', 'Noto Serif JP', serif";
        ctx.textAlign = "center";
        ctx.fillText("—  白浪五人男 名乗り変換  —", W / 2, 148);

        ctx.fillStyle = "#FFF8EA";
        ctx.font = "700 36px 'Shippori Mincho B1', 'Noto Serif JP', serif";
        ctx.fillText(data.title || "現代の一幕", W / 2, 206);

        // 右上にNFT元画像の本物の勘亭流「役名名札」をそのまま配置
        if (photo) {
          drawNftNameplate(photo, 898, 258, 114);
        }

        ctx.textBaseline = "middle";
        // 元のひとこと
        ctx.fillStyle = "#C8B89A";
        ctx.font = "500 25px 'Noto Sans JP', sans-serif";
        ctx.textAlign = "center";
        var shortOrig = originalText.length > 26 ? originalText.slice(0, 26) + "…" : originalText;
        ctx.fillText("お題：" + shortOrig, W / 2, 1192);

        drawKeraSeal(sealImg, 152, 1138, 124);

        captureStageFrame();

        // 名乗り台詞（右側の暗いエリアに縦書き・最後の1行を金色で強調）
        var lines = String(data.serifu || "").split(/\\n+/).map(function(s){ return s.trim(); }).filter(Boolean).slice(0, 4);
        var colCount = lines.length || 1;
        var maxWeighted = Math.max.apply(null, lines.map(function(l){
          return Array.from(l).reduce(function(acc, c){ return acc + ((c === " " || c === "　") ? 0.55 : 1); }, 0);
        }).concat([1]));
        var areaTop = 278;
        var areaBottom = 990;
        var availH = areaBottom - areaTop;
        var lineStep = Math.min(58, Math.floor(availH / Math.max(maxWeighted, 1)));
        var fontSize = Math.min(48, Math.max(28, Math.floor(lineStep * 0.86)));
        var colGap = Math.min(86, Math.max(66, Math.floor(fontSize * 1.75)));
        var rightEdge = 842;
        var blockH = (maxWeighted - 0.6) * lineStep;
        var startY = areaTop + Math.max(0, Math.floor((availH - blockH) / 2));

        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.88)";
        ctx.shadowBlur = 10;
        for (var i = 0; i < lines.length; i++) {
          var isLast = i === lines.length - 1;
          var x = rightEdge - i * colGap;
          var colFont = isLast ? Math.min(54, Math.floor(fontSize * 1.08)) : fontSize;
          var colColor = isLast ? "#E8C76A" : "#FFF8EA";
          drawVerticalColumn(lines[i], x, startY, colFont, lineStep, colColor, "700");
          captureStageFrame();
        }
        ctx.restore();

        if (data.kakegoe) drawKakegoe(data.kakegoe);
        captureStageFrame();
        canvas.setAttribute("aria-label", "白浪五人男 名乗り変換 配役：" + (ch.name || "") + " " + (data.serifu || "").replace(/\\n/g, " ") + (data.kakegoe ? " 大向こう「" + data.kakegoe + "」" : ""));
      }

      async function renderResult(data, metaText) {
        await drawNanoriCard(data, metaText);

        var ch = data.character || {};
        addCollected(ch.id);

        document.getElementById("mk-comment-text").textContent = data.comment || "見事な名乗りだね！";
        var v = data.video || {};
        document.getElementById("mk-video-head").textContent = "本物の「" + (ch.shortName || ch.name || "白浪五人男") + "」の名乗りを観る（気良歌舞伎）";
        document.getElementById("mk-video-title").textContent = v.title || "気良歌舞伎 公式YouTube";
        document.getElementById("mk-video-reason").textContent = v.reason || "";
        var videoUrl = v.url || "https://www.youtube.com/@kerakabuki";
        document.getElementById("mk-video-link").href = videoUrl;
        document.getElementById("mk-video-thumb-link").href = videoUrl;
        var thumbEl = document.getElementById("mk-video-thumb");
        if (v.id) {
          thumbEl.src = "https://i.ytimg.com/vi/" + v.id + "/hqdefault.jpg";
          document.getElementById("mk-video-thumb-link").hidden = false;
        } else {
          document.getElementById("mk-video-thumb-link").hidden = true;
        }
        if (ch.serifuPath) {
          document.getElementById("mk-serifu-link").href = ch.serifuPath;
        }

        // X・LINEシェア文（冒頭に「気良歌舞伎のゲーム」だと一目でわかる看板を配置）
        var shareUrl = window.location.origin + "/kabuki/dojo/maker";
        var shareText =
          "🎭 気良歌舞伎｜白浪五人男 名乗り変換\\n"
          + "今日の配役は「" + (ch.name || "弁天小僧") + "」！\\n"
          + "『" + (data.title || "現代の一幕") + "』\\n"
          + "「" + (data.kakegoe || "気良屋！") + "」\\n\\n"
          + "あなたの今の気分も七五調の名乗りにしてみて👇\\n"
          + "#白浪五人男 #名乗り変換 #気良歌舞伎\\n";

        lastShareMeta = {
          text: shareText,
          url: shareUrl,
          file: "nanori_" + (ch.id || "kera") + ".png"
        };

        document.getElementById("mk-btn-x").href =
          "https://twitter.com/intent/tweet?text=" + encodeURIComponent(shareText) + "&url=" + encodeURIComponent(shareUrl);
        document.getElementById("mk-btn-fb").href =
          "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(shareUrl);
        document.getElementById("mk-btn-line").href =
          "https://social-plugins.line.me/lineit/share?url=" + encodeURIComponent(shareUrl) + "&text=" + encodeURIComponent(shareText);

        resultEl.hidden = false;
      }

      var STORAGE_KEY = "kera_maker_daily_v1";

      function todayJST() {
        var now = new Date(Date.now() + 9 * 60 * 60 * 1000);
        return now.getUTCFullYear() + "-" + String(now.getUTCMonth() + 1).padStart(2, "0") + "-" + String(now.getUTCDate()).padStart(2, "0");
      }

      function getTodaySaved() {
        try {
          var raw = localStorage.getItem(STORAGE_KEY);
          if (!raw) return null;
          var obj = JSON.parse(raw);
          if (obj && obj.day === todayJST() && obj.result) return obj;
          return null;
        } catch (e) { return null; }
      }

      function applyDailyLockUI(saved) {
        if (isLocalHost) {
          submitBtn.disabled = false;
          submitBtn.textContent = "いざ、名乗りを上げる";
          statusEl.className = "mk-status is-done";
          statusEl.textContent = "※ローカル確認中のため何回でも連続テストできます（本番は1日1回制限）";
          return;
        }
        var locked = !!saved;
        submitBtn.disabled = locked;
        inputEl.disabled = locked;
        submitBtn.textContent = locked ? "今日の一幕はおしまい（明日またどうぞ）" : "いざ、名乗りを上げる";
        if (locked) {
          statusEl.className = "mk-status is-done";
          statusEl.textContent = "今日の一幕はここまで。明日は誰が名乗るかな？";
        }
      }

      async function runGenerate() {
        if (submitBtn.disabled) return;
        var already = getTodaySaved();
        if (!isLocalHost && already) {
          applyDailyLockUI(already);
          return;
        }
        var txt = inputEl.value.trim();
        if (!txt) {
          statusEl.className = "mk-status is-error";
          statusEl.textContent = "ひとことを入力してください。";
          inputEl.focus();
          return;
        }

        submitBtn.disabled = true;
        openStageAudio();
        statusEl.textContent = "";
        startCurtain();
        try {
          var res = await fetch("/api/maker", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mode: "serifu", text: txt, excludeIds: getCollected() })
          });
          var json = await res.json();
          if (!res.ok || !json.ok) {
            stopCurtain();
            submitBtn.disabled = false;
            statusEl.className = "mk-status is-error";
            statusEl.textContent = json.error || "生成に失敗しました。";
            return;
          }
          var record = { day: todayJST(), result: json.result, metaText: txt, archiveToken: json.archiveToken || null, archived: false };
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(record)); } catch (e) {}
          if (json.stats) renderUsageStats(json.stats);
          setupArchiveBox(record.archiveToken, false);
          await renderResult(json.result, txt);
          stopCurtain();
          applyDailyLockUI(record);
          // 当日のカードを復元したときは、入力欄を通り過ぎないようにする。
          resultEl.scrollIntoView({ behavior: "smooth", block: "start" });
          if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) playStage(true);
        } catch (e) {
          stopCurtain();
          submitBtn.disabled = false;
          statusEl.className = "mk-status is-error";
          statusEl.textContent = "通信エラーが発生しました。もう一度お試しください。";
        }
      }

      submitBtn.addEventListener("click", runGenerate);
      inputEl.addEventListener("keydown", function(e){
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          runGenerate();
        }
      });

      // Web Share API 優先、非対応ブラウザはPNG保存
      document.getElementById("mk-btn-share").addEventListener("click", function(){
        canvas.toBlob(async function(blob){
          if (!blob) return;
          try {
            var file = new File([blob], lastShareMeta.file, { type: "image/png" });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
              await navigator.share({
                files: [file],
                text: lastShareMeta.text,
                url: lastShareMeta.url
              });
              return;
            }
          } catch (e) {
            if (e && e.name === "AbortError") return;
          }
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = lastShareMeta.file;
          a.click();
          setTimeout(function(){ URL.revokeObjectURL(a.href); }, 5000);
        }, "image/png");
      });

      // 投稿文コピー（インスタ・FB用）
      var copyBtn = document.getElementById("mk-btn-copy");
      copyBtn.addEventListener("click", async function(){
        var fullText = (lastShareMeta.text || "") + (lastShareMeta.url || "");
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(fullText);
          } else {
            var ta = document.createElement("textarea");
            ta.value = fullText;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            document.body.removeChild(ta);
          }
          copyBtn.textContent = "投稿文をコピーしました！";
          setTimeout(function(){ copyBtn.textContent = "投稿文をコピー（インスタ・FB用）"; }, 2200);
        } catch (e) {
          copyBtn.textContent = "コピーに失敗しました";
          setTimeout(function(){ copyBtn.textContent = "投稿文をコピー（インスタ・FB用）"; }, 2200);
        }
      });

      // 名乗り帳への任意掲載処理
      var archBox = document.getElementById("mk-archive-post");
      var archNickEl = document.getElementById("mk-nick-input");
      var archBtn = document.getElementById("mk-btn-archive");
      var archMsg = document.getElementById("mk-archive-msg");

      function setupArchiveBox(token, alreadyArchived) {
        currentArchiveToken = token || null;
        currentArchived = !!alreadyArchived;
        if (!archBox) return;
        if (!currentArchiveToken) {
          archBox.hidden = true;
          return;
        }
        archBox.hidden = false;
        if (currentArchived) {
          archBtn.disabled = true;
          archNickEl.disabled = true;
          archBtn.textContent = "掲載済み";
          archMsg.textContent = "みんなの名乗り帳に載せました！";
        } else {
          archBtn.disabled = false;
          archNickEl.disabled = false;
          archBtn.textContent = "名乗り帳に載せる";
          archMsg.textContent = "";
        }
      }

      if (archBtn) {
        archBtn.addEventListener("click", async function(){
          if (!currentArchiveToken || currentArchived) return;
          archBtn.disabled = true;
          archMsg.textContent = "名乗り帳に記しております…";
          try {
            var res = await fetch("/api/maker/archive", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                archiveToken: currentArchiveToken,
                nickname: archNickEl.value.trim()
              })
            });
            var json = await res.json();
            if (!res.ok || !json.ok) {
              archBtn.disabled = false;
              archMsg.textContent = json.error || "掲載に失敗しました。";
              return;
            }
            currentArchived = true;
            archNickEl.disabled = true;
            archBtn.textContent = "掲載済み";
            archMsg.textContent = "みんなの名乗り帳に載せました！";
            if (Array.isArray(json.items)) renderArchiveList(json.items);
            var saved = getTodaySaved();
            if (saved) {
              saved.archived = true;
              try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch (e) {}
            }
          } catch (e) {
            archBtn.disabled = false;
            archMsg.textContent = "通信エラーが発生しました。";
          }
        });
      }

      var initialSaved = getTodaySaved();
      if (initialSaved) {
        setupArchiveBox(initialSaved.archiveToken, initialSaved.archived);
        renderResult(initialSaved.result, initialSaved.metaText);
        applyDailyLockUI(initialSaved);
      }
    })();
    </script>
  `;

  const headExtra = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@700&family=Yuji+Boku&display=swap">
  <style>
    .mk-hero { text-align: center; padding: 6px 0 14px; max-width: 560px; margin: 0 auto; }
    .mk-lead { font-size: 14px; line-height: 1.7; color: var(--text-secondary, #5A4D41); margin: 0 0 12px; }

    .mk-cast-strip { display: flex; justify-content: center; gap: 10px; flex-wrap: nowrap; }
    .mk-cast-dot {
      display: flex; flex-direction: column; align-items: center; gap: 4px; width: 56px;
      opacity: 0.62; transition: opacity 0.2s, transform 0.2s;
    }
    .mk-cast-dot.is-collected { opacity: 1; }
    .mk-cast-dot img {
      width: 44px; height: 44px; border-radius: 50%; object-fit: cover; object-position: 35% 18%;
      border: 2px solid var(--border-medium, #DDD5C8); background: #1a1410;
    }
    .mk-cast-dot.is-collected img { border-color: var(--gold, #C5A255); box-shadow: 0 0 0 2px rgba(197,162,85,0.28); }
    .mk-cast-dot span { font-size: 10px; color: var(--text-secondary, #6B5D50); white-space: nowrap; }

    .mk-collect-bar {
      display: inline-block; margin-top: 10px; padding: 4px 12px; border-radius: 999px;
      background: var(--gold-soft, #F5EDD8); color: var(--text-primary, #3D3127);
      font-size: 12px; font-weight: 700;
    }
    .mk-usage-bar {
      margin-top: 6px; font-size: 12px; color: var(--text-tertiary, #8C8175);
    }

    .mk-panel { max-width: 560px; margin: 0 auto; }
    .mk-card {
      background: var(--bg-card, #fff); border: 1px solid var(--border-light, #EDE7DD);
      border-radius: var(--radius-md, 14px); padding: 18px; box-shadow: 0 4px 16px rgba(0,0,0,0.05);
    }
    .mk-label-row { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px; }
    .mk-label { font-size: 13px; font-weight: 700; color: var(--text-primary, #3D3127); }
    .mk-counter { font-size: 12px; color: var(--text-tertiary, #9A8F82); }
    .mk-textarea {
      width: 100%; box-sizing: border-box; padding: 12px; border-radius: 10px;
      border: 1.5px solid var(--border-medium, #DDD5C8); font-size: 16px; font-family: inherit;
      background: #fff; color: var(--text-primary, #3D3127);
    }
    .mk-chips-wrap { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 10px; }
    .mk-chips { display: contents; }
    .mk-chip {
      font-size: 12px; padding: 6px 10px; border-radius: 999px;
      border: 1px solid var(--border-medium, #DDD5C8); background: var(--bg-subtle, #F3EDE4);
      color: var(--text-primary, #3D3127); cursor: pointer;
    }
    .mk-chip-shuffle {
      font-size: 11px; padding: 5px 9px; border-radius: 999px;
      border: 1px dashed var(--gold, #C5A255); background: #fff;
      color: var(--text-secondary, #6B5D50); cursor: pointer; font-weight: 600;
    }

    .mk-submit {
      width: 100%; margin-top: 16px; padding: 14px; border: none; border-radius: var(--radius-md, 12px);
      background: linear-gradient(135deg, var(--accent-1, #D4614B), #A8432F); color: #fff;
      font-size: 16px; font-weight: 700; cursor: pointer; letter-spacing: 0.04em;
    }
    .mk-submit:disabled { opacity: 0.52; cursor: not-allowed; }

    .mk-status { text-align: center; margin: 14px auto; font-size: 14px; font-weight: 600; min-height: 22px; max-width: 560px; }
    .mk-status.is-error { color: #B83227; }
    .mk-status.is-done { color: var(--text-secondary, #6B5D50); font-weight: 500; }

    .mk-curtain-box {
      max-width: 560px; margin: 16px auto; border-radius: 14px; overflow: hidden;
      background: #161311; color: #F5EEDB; text-align: center; padding-bottom: 24px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.16);
    }
    .mk-curtain-stripe {
      height: 18px; width: 200%;
      background: repeating-linear-gradient(90deg, #181818 0 40px, #C84B24 40px 80px, #2E6F40 80px 120px);
      animation: mkSlide 2.2s linear infinite;
    }
    @keyframes mkSlide { from { transform: translateX(0); } to { transform: translateX(-120px); } }
    .mk-curtain-msg { padding: 26px 16px 4px; font-family: 'Noto Serif JP', serif; font-size: 16px; letter-spacing: 0.08em; }

    .mk-result { max-width: 560px; margin: 18px auto 0; }
    .mk-canvas-wrap { position: relative; border-radius: 14px; overflow: hidden; box-shadow: 0 10px 28px rgba(0,0,0,0.18); background: #120E0C; }
    #mk-canvas { width: 100%; height: auto; display: block; }
    #mk-stage-motion { position:absolute; inset:0; width:100%; height:100%; pointer-events:none; }
    #mk-stage-motion[hidden], .mk-stage-actions [hidden] { display:none !important; }
    .mk-stage-actions { margin:12px 0 4px; display:flex; flex-wrap:wrap; gap:8px; }
    .mk-stage-actions button { flex:1; min-width:110px; border:1px solid #a8873a; }
    .mk-stage-actions button:disabled { opacity:.5; cursor:not-allowed; }

    .mk-comment-box {
      margin-top: 14px; padding: 14px; border-radius: var(--radius-md, 14px);
      background: var(--bg-subtle, #F3EDE4); border: 1px solid var(--border-light, #EDE7DD);
      display: flex; align-items: center; gap: 12px;
    }
    .mk-kera-avatar {
      width: 48px; height: 48px; border-radius: 50%; object-fit: cover; flex-shrink: 0;
      border: 2px solid var(--gold, #C5A255); background: #fff;
    }
    .mk-comment-body { flex: 1; min-width: 0; }
    .mk-kera-name { font-size: 11px; font-weight: 700; color: var(--accent-3, #6B9E78); margin-bottom: 3px; letter-spacing: 0.04em; }
    .mk-comment-box p { margin: 0; font-size: 14px; line-height: 1.6; color: var(--text-primary, #3D3127); }

    .mk-share-grid { display: flex; flex-direction: column; gap: 10px; margin-top: 14px; }
    .mk-share-hint { margin: -4px 0 2px; text-align: center; font-size: 11px; color: var(--text-tertiary, #8C8175); }
    .mk-share-subrow { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .mk-share-btn {
      display: block; text-align: center; text-decoration: none; padding: 13px 8px; border-radius: 10px;
      font-size: 13px; font-weight: 700; cursor: pointer; border: none;
    }
    .mk-share-primary { background: var(--accent-3, #6B9E78); color: #fff; font-size: 14px; }
    .mk-share-x { background: #14171A; color: #fff; }
    .mk-share-fb { background: #1877F2; color: #fff; }
    .mk-share-line { background: #06C755; color: #fff; }
    .mk-share-copy {
      background: var(--bg-subtle, #F3EDE4); color: var(--text-primary, #3D3127);
      border: 1px solid var(--border-medium, #DDD5C8);
    }

    .mk-video-card {
      margin-top: 16px; padding: 16px; border-radius: var(--radius-md, 12px);
      border: 1.5px solid var(--gold, #C5A255); background: #FFFDF8;
    }
    .mk-video-head { font-size: 12px; font-weight: 700; color: var(--accent-1, #D4614B); margin-bottom: 10px; }
    .mk-video-thumb-link {
      position: relative; display: block; border-radius: 10px; overflow: hidden; margin-bottom: 10px;
      aspect-ratio: 16 / 9; background: #161311;
    }
    .mk-video-thumb { width: 100%; height: 100%; object-fit: cover; display: block; }
    .mk-video-play {
      position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
      font-size: 36px; color: #fff; background: rgba(0,0,0,0.28); text-shadow: 0 2px 10px rgba(0,0,0,0.6);
    }
    .mk-video-title { font-size: 15px; font-weight: 700; margin-bottom: 6px; color: var(--text-primary, #3D3127); }
    .mk-video-reason { font-size: 13px; margin: 0 0 12px; color: var(--text-secondary, #6B5D50); }
    .mk-video-actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .mk-video-link {
      display: inline-block; padding: 9px 14px; border-radius: 8px;
      background: var(--accent-1, #D4614B); color: #fff; text-decoration: none; font-size: 13px; font-weight: 700;
    }
    .mk-video-sublink {
      display: inline-block; padding: 9px 14px; border-radius: 8px;
      border: 1.5px solid var(--accent-3, #6B9E78); background: #fff; color: var(--accent-3, #6B9E78);
      text-decoration: none; font-size: 13px; font-weight: 700;
    }

    .mk-archive-post {
      margin-top: 16px; padding: 14px; border-radius: var(--radius-md, 12px);
      background: var(--bg-card, #fff); border: 1px solid var(--border-medium, #DDD5C8);
    }
    .mk-archive-post-head { font-size: 13px; font-weight: 700; color: var(--text-primary, #3D3127); margin-bottom: 4px; }
    .mk-archive-post-note { font-size: 11px; color: var(--text-tertiary, #8C8175); margin: 0 0 10px; }
    .mk-archive-form { display: flex; gap: 8px; }
    .mk-nick-input {
      flex: 1; min-width: 0; padding: 10px 12px; border-radius: 8px;
      border: 1.5px solid var(--border-medium, #DDD5C8); font-size: 16px; font-family: inherit;
      background: #fff; color: var(--text-primary, #3D3127);
    }
    .mk-archive-btn {
      flex-shrink: 0; padding: 10px 14px; border-radius: 8px; border: none;
      background: var(--gold-dark, #A8873A); color: #fff; font-size: 13px; font-weight: 700; cursor: pointer;
    }
    .mk-archive-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .mk-archive-msg { font-size: 12px; color: var(--accent-3, #6B9E78); font-weight: 600; margin-top: 8px; min-height: 16px; }

    .mk-archive-sec { max-width: 560px; margin: 28px auto 0; }
    .mk-archive-title {
      font-family: 'Noto Serif JP', serif; font-size: 18px; margin: 0 0 4px;
      color: var(--text-primary, #3D3127); text-align: center;
    }
    .mk-archive-sub { font-size: 12px; color: var(--text-tertiary, #8C8175); text-align: center; margin: 0 0 14px; }
    .mk-archive-list { display: flex; flex-direction: column; gap: 10px; }
    .mk-arch-card {
      background: var(--bg-card, #fff); border: 1px solid var(--border-light, #EDE7DD);
      border-radius: var(--radius-md, 12px); padding: 14px; box-shadow: 0 2px 10px rgba(0,0,0,0.04);
    }
    .mk-arch-head { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
    .mk-arch-avatar {
      width: 40px; height: 40px; border-radius: 50%; object-fit: cover; object-position: 35% 18%;
      border: 2px solid var(--gold, #C5A255); flex-shrink: 0; background: #1a1410;
    }
    .mk-arch-meta { min-width: 0; flex: 1; }
    .mk-arch-nick { font-size: 13px; font-weight: 700; color: var(--text-primary, #3D3127); }
    .mk-arch-date { font-size: 11px; color: var(--text-tertiary, #8C8175); }
    .mk-arch-serifu {
      margin: 0 0 8px; font-family: 'Noto Serif JP', serif; font-size: 14px; line-height: 1.7;
      white-space: pre-line; color: var(--text-primary, #3D3127);
      padding: 10px 12px; border-radius: 8px; background: var(--bg-subtle, #F3EDE4);
    }
    .mk-arch-foot { display: flex; justify-content: flex-end; }
    .mk-arch-kakegoe {
      font-size: 12px; font-weight: 700; padding: 3px 10px; border-radius: 999px;
      background: #A92B1E; color: #FFF8EA;
    }

    .mk-foot-note { text-align: center; font-size: 12px; color: var(--text-tertiary, #8C8175); margin: 24px 0 84px; line-height: 1.8; }
    .mk-foot-note a { color: inherit; }
  </style>`;

  return pageShell({
    title: "白浪五人男 名乗り変換",
    subtitle: "あなたの今の気分を、五人男が七五調で名乗る",
    ogDesc: "気良歌舞伎の遊び企画。今の気分や日常のひとことを『白浪五人男』風の七五調名乗り台詞に変換！",
    bodyHTML,
    headExtra,
    activeNav: "dojo",
    lang,
  });
}
