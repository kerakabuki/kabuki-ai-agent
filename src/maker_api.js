// src/maker_api.js
// =========================================================
// 白浪五人男 名乗り変換メーカー API — /api/maker
// 5人からランダム抽選し、日常のひとことを七五調の名乗り台詞に超訳
// 誘導先はそのキャラ本人の気良歌舞伎YouTube動画＋台詞稽古ページ
// =========================================================

export const MAKER_MODEL = "gemini-3.5-flash";
const DAILY_LIMIT = 500;
// 社内Wi-Fiや携帯回線の共有IPで初見ユーザーが弾かれないようIP上限は5回/日とし、
// 1人1日1回はブラウザ側(localStorage)と併用して守る
const IP_DAILY_LIMIT = 5;

// 白浪五人男5名の定義（画像・気良歌舞伎の名乗り動画・台詞稽古ページはすべて確認済み）
export const SHIRANAMI_CHARS = [
  {
    id: "dayemon",
    name: "日本駄右衛門",
    shortName: "駄右衛門",
    file: "dayemon.png",
    trait: "五人男の頭領。貫禄たっぷり・どっしり・大物感",
    originalQuote: "問われて名乗るもおこがましいが",
    openingPrefix: "問われて名乗るも",
    videoId: "JsXKbp5oUBo",
    videoTitle: "白浪五人男「日本駄右衛門」の名乗り（稲瀬川勢揃い）",
    videoUrl: "https://youtu.be/JsXKbp5oUBo",
    serifuPath: "/kabuki/dojo/training/serifu/gonin_daemon",
  },
  {
    id: "benten",
    name: "弁天小僧菊之助",
    shortName: "弁天小僧",
    file: "benten.png",
    trait: "粋で色気があり、開き直りや毒舌が冴える",
    originalQuote: "さて、その次ぎは江ノ島の",
    openingPrefix: "さてその次は",
    videoId: "mN1FqZXeLjM",
    videoTitle: "白浪五人男「弁天小僧」の名乗り（稲瀬川勢揃い）",
    videoUrl: "https://youtu.be/mN1FqZXeLjM",
    serifuPath: "/kabuki/dojo/training/serifu/gonin_benten",
  },
  {
    id: "tadanobu",
    name: "忠信利平",
    shortName: "忠信利平",
    file: "tadanobu.png",
    trait: "クールで切れ者、スマートな仕事人肌",
    originalQuote: "続いて後に控えしは",
    openingPrefix: "続いて後に",
    videoId: "RGaNSktrUSE",
    videoTitle: "白浪五人男「忠信利平」の名乗り（稲瀬川勢揃い）",
    videoUrl: "https://youtu.be/RGaNSktrUSE",
    serifuPath: "/kabuki/dojo/training/serifu/gonin_tadanobu",
  },
  {
    id: "akaboshi",
    name: "赤星十三郎",
    shortName: "赤星十三郎",
    file: "akaboshi.png",
    trait: "美形で繊細、切なさやロマンを帯びた語り口",
    originalQuote: "またその次に列なるは",
    openingPrefix: "またその次に",
    videoId: "okvHgcAI2UM",
    videoTitle: "白浪五人男「赤星十三郎」の名乗り（稲瀬川勢揃い）",
    videoUrl: "https://youtu.be/okvHgcAI2UM",
    serifuPath: "/kabuki/dojo/training/serifu/gonin_akaboshi",
  },
  {
    id: "nango",
    name: "南郷力丸",
    shortName: "南郷力丸",
    file: "nango.png",
    trait: "豪快で勢いがあり、男気とユーモアあふれる語り口",
    originalQuote: "さてどんじりに控えしは",
    openingPrefix: "さてどんじりに",
    videoId: "JpL3ost8nU8",
    videoTitle: "白浪五人男「南郷力丸」の名乗り（稲瀬川勢揃い）",
    videoUrl: "https://youtu.be/JpL3ost8nU8",
    serifuPath: "/kabuki/dojo/training/serifu/gonin_nango",
  },
];

function pickRandomCharacter(excludeIds = []) {
  const excluded = new Set(Array.isArray(excludeIds) ? excludeIds.map(String) : []);
  const candidates = SHIRANAMI_CHARS.filter(c => !excluded.has(c.id));
  const pool = candidates.length > 0 ? candidates : SHIRANAMI_CHARS;
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return pool[buf[0] % pool.length];
}

function jstDateStr() {
  const now = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

async function checkLimits(env, ip) {
  if (!env.CHAT_HISTORY) return { ok: true, dailyCount: 0, ipCount: 0, day: jstDateStr() };
  const day = jstDateStr();
  const dailyKey = `maker_daily:${day}`;
  const ipKey = `maker_ip_daily:${ip}:${day}`;

  try {
    const [dailyRaw, ipRaw] = await Promise.all([
      env.CHAT_HISTORY.get(dailyKey),
      env.CHAT_HISTORY.get(ipKey),
    ]);
    const dailyCount = Number(dailyRaw || 0);
    const ipCount = Number(ipRaw || 0);

    if (dailyCount >= DAILY_LIMIT) {
      return {
        ok: false,
        status: 429,
        error: "本日の芝居は満員御礼（日次上限）となりました。明日またお越しください。",
      };
    }
    if (ipCount >= IP_DAILY_LIMIT) {
      return {
        ok: false,
        status: 429,
        error: "今日の一幕はここまで。明日またお越しください。",
      };
    }
    return { ok: true, dailyCount, ipCount, day };
  } catch (e) {
    console.error("maker rate limit check error:", String(e));
    return { ok: true, dailyCount: 0, ipCount: 0, day };
  }
}

async function incrementLimits(env, ip, state, charId) {
  if (!env.CHAT_HISTORY || !state) return { total: 0, today: 0 };
  const dailyKey = `maker_daily:${state.day}`;
  const ipKey = `maker_ip_daily:${ip}:${state.day}`;
  const totalKey = "maker_total";
  const charKey = charId ? `maker_char:${charId}` : null;
  try {
    const [totalRaw, charRaw] = await Promise.all([
      env.CHAT_HISTORY.get(totalKey),
      charKey ? env.CHAT_HISTORY.get(charKey) : Promise.resolve(null),
    ]);
    const nextDaily = (state.dailyCount || 0) + 1;
    const nextTotal = Math.max(Number(totalRaw || 0) + 1, nextDaily);
    const nextChar = Number(charRaw || 0) + 1;

    const puts = [
      env.CHAT_HISTORY.put(dailyKey, String(nextDaily), { expirationTtl: 2592000 }),
      env.CHAT_HISTORY.put(ipKey, String((state.ipCount || 0) + 1), { expirationTtl: 172800 }),
      env.CHAT_HISTORY.put(totalKey, String(nextTotal)),
    ];
    if (charKey) puts.push(env.CHAT_HISTORY.put(charKey, String(nextChar)));
    await Promise.all(puts);
    return { total: nextTotal, today: nextDaily };
  } catch (e) {
    console.error("maker rate limit increment error:", String(e));
    return { total: 0, today: 0 };
  }
}

export async function handleMakerStatsAPI(env) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  };
  const day = jstDateStr();
  if (!env.CHAT_HISTORY) {
    return new Response(
      JSON.stringify({ ok: true, day, total: 0, today: 0, characters: {} }),
      { status: 200, headers }
    );
  }
  try {
    const charIds = SHIRANAMI_CHARS.map(c => c.id);
    const values = await Promise.all([
      env.CHAT_HISTORY.get("maker_total"),
      env.CHAT_HISTORY.get(`maker_daily:${day}`),
      ...charIds.map(id => env.CHAT_HISTORY.get(`maker_char:${id}`)),
    ]);
    const today = Number(values[1] || 0);
    const total = Math.max(Number(values[0] || 0), today);
    const characters = {};
    charIds.forEach((id, i) => {
      characters[id] = Number(values[2 + i] || 0);
    });
    return new Response(
      JSON.stringify({ ok: true, day, total, today, characters }),
      { status: 200, headers }
    );
  } catch (e) {
    console.error("maker stats error:", String(e));
    return new Response(
      JSON.stringify({ ok: false, error: "集計の取得に失敗しました。" }),
      { status: 500, headers }
    );
  }
}

function buildNanoriPrompt(inputText, charInfo) {
  const systemPrompt = `あなたは岐阜県郡上市の地芝居「気良歌舞伎」の座付作者です。
現代人の「今の気分」や日常のひとことを、『白浪五人男』の「${charInfo.name}」が舞台で堂々と見栄を切る「名乗り口上（七五調）」に超訳します。

今回の配役:
- 役名: ${charInfo.name}
- キャラクター性: ${charInfo.trait}
- 1行目の上の句（固定）: 「${charInfo.openingPrefix}」

ルール:
1. ${charInfo.name}らしい口調と勢いで、河竹黙阿弥の『白浪五人男』風の粋な江戸っ子調にする。漢字とひらがなを程よく混ぜ、縦書きポスターで映える表記にする（すべてひらがなにはしない）。
2. セリフは全4行で組む。
   - **1行目**: 必ず「${charInfo.openingPrefix} （下の句5音）」の形にする。上の句「${charInfo.openingPrefix}」を一言一句変えず、半角スペースのあとに、お題につながる5音の下の句を続けること。
   - **2行目〜4行目**: 1行目から自然に意味が繋がるように、必ず「七五調（上の句7音＋半角スペース＋下の句5音）」で組む。思考時にひらがなで1音ずつ数え、各行を厳密に「7音 5音」（最大でも前後1音まで）に揃える。最後の4行目は決め台詞としてビシッと締める。意味の通らない造語は作らない。
   例（南郷力丸・ラーメンのお題）:
   さてどんじりに 腹が減り
   夜更けの街に 鳴る太鼓
   湯気たつ丼 抗えぬ
   名乗るは深夜の 麺盗人
   ※この例の下の句や2〜4行目を流用せず、必ず入力に合わせて新しく作ること。出力に音数の数字や括弧（7）などは絶対に書かないこと。
3. 行と行は改行（\\n）で区切る。
4. 掛け声（kakegoe）は「〇〇屋！」の形で、内容にかけた粋で面白いオリジナル屋号を1つ作る（実在の大歌舞伎の有名な屋号は避け、10文字以内）。
5. comment は気良歌舞伎のAI案内役「けらのすけ」（一人称は「けらのすけ」、語尾は「〜だよ」「〜だね」「〜かな」の親しみやすい口調）として、やさしいツッコミを45文字以内で書く。
6. 暴力的・差別的・露骨に不適切な入力が来た場合は、直接乗らずに江戸の粋な口調でやんわりいなす名乗りに整える。

出力は必ず以下のJSONオブジェクトのみを返すこと（マークダウンのコードブロック不要）:
{
  "serifu": "七五調（7音 スペース 5音）の改行区切り名乗り台詞（3〜4行）",
  "kakegoe": "〇〇屋！（10文字以内）",
  "title": "白浪五人男風の場面タイトル（16文字以内。例：月曜出勤 朝寝坊の場）",
  "comment": "けらのすけ（語尾：だよ・だね・かな）のやさしいツッコミ（45文字以内）"
}`;

  const userPrompt = `元のひとこと: ${inputText}`;
  return { systemPrompt, userPrompt };
}

export async function callGeminiMaker(env, systemPrompt, userPrompt) {
  if (!env.GEMINI_API_KEY) return null;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MAKER_MODEL}:generateContent?key=${env.GEMINI_API_KEY}`;
  const body = {
    contents: [{ role: "user", parts: [{ text: userPrompt }] }],
    systemInstruction: { parts: [{ text: systemPrompt }] },
    generationConfig: {
      temperature: 0.9,
      topP: 0.95,
      maxOutputTokens: 2048,
      responseMimeType: "application/json",
      thinkingConfig: { thinkingBudget: 256 },
    },
  };

  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timerId);
    if (!res.ok) {
      console.error("callGeminiMaker HTTP error:", res.status, await res.text().catch(() => ""));
      return null;
    }
    const json = await res.json();
    const raw = json.candidates?.[0]?.content?.parts?.find(p => p.text)?.text;
    if (!raw) return null;
    const cleaned = raw.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim();
    return JSON.parse(cleaned);
  } catch (e) {
    clearTimeout(timerId);
    console.error("callGeminiMaker error:", String(e));
    return null;
  }
}

function sanitizeResult(raw, charInfo) {
  if (!raw || typeof raw !== "object") return null;
  const serifu = String(raw.serifu || "")
    .replace(/[（(]\s*\d+\s*[）)]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
  const lines = serifu.split(/\n+/).map(s => s.trim()).filter(Boolean);
  if (lines.length < 2) return null;

  // 1行目の上の句が各キャラの冒頭と一致するよう正規化
  if (charInfo?.openingPrefix) {
    const pref = charInfo.openingPrefix;
    const first = lines[0].replace(/^[\s　]+/, "");
    if (first.startsWith(pref)) {
      const rest = first.slice(pref.length).replace(/^[\s　、,]+/, "");
      lines[0] = rest ? `${pref} ${rest}` : pref;
    } else {
      const parts = first.split(/[\s　]+/);
      const tail = parts.length >= 2 ? parts.slice(1).join("") : first;
      lines[0] = `${pref} ${tail}`;
    }
  }

  const kakegoe = String(raw.kakegoe || "気良屋！").trim().slice(0, 12);
  const title = String(raw.title || "現代の一幕").trim().slice(0, 18);
  const comment = String(raw.comment || "見事な名乗りだね！").trim().slice(0, 60);
  return {
    serifu: lines.slice(0, 4).join("\n"),
    kakegoe,
    title,
    comment,
  };
}

const ARCHIVE_KEY = "maker_archive_v1";
const ARCHIVE_MAX = 30;
const NG_NICK_RE = /https?:\/\/|www\.|<|>|@|死ね|殺す|バカ|アホ|クソ|ちんこ|まんこ|セックス|fuck|shit/i;

async function signArchiveData(env, obj) {
  const secret = env.GEMINI_API_KEY || "kera-maker-local-secret";
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const canonical = JSON.stringify([obj.id, obj.charId, obj.title, obj.serifu, obj.kakegoe]);
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(canonical));
  return Array.from(new Uint8Array(sigBuf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function sanitizeNickname(raw) {
  const s = String(raw || "")
    .replace(/[\r\n\t<>'"`&]/g, "")
    .trim()
    .slice(0, 10);
  if (!s || NG_NICK_RE.test(s)) return "名無しの江戸っ子";
  return s;
}

export async function handleMakerArchiveGet(env) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  };
  if (!env.CHAT_HISTORY) {
    return new Response(JSON.stringify({ ok: true, items: [] }), { status: 200, headers });
  }
  try {
    const raw = await env.CHAT_HISTORY.get(ARCHIVE_KEY);
    const items = raw ? JSON.parse(raw) : [];
    return new Response(
      JSON.stringify({ ok: true, items: Array.isArray(items) ? items : [] }),
      { status: 200, headers }
    );
  } catch (e) {
    console.error("maker archive get error:", String(e));
    return new Response(JSON.stringify({ ok: true, items: [] }), { status: 200, headers });
  }
}

export async function handleMakerArchivePost(request, env) {
  const headers = { "Content-Type": "application/json; charset=utf-8" };
  let payload;
  try {
    payload = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "リクエストの形式が正しくありません。" }), { status: 400, headers });
  }

  const token = payload?.archiveToken;
  if (!token || typeof token !== "object" || !token.id || !token.sig) {
    return new Response(JSON.stringify({ error: "掲載用のデータが見つかりません。" }), { status: 400, headers });
  }

  const expectedSig = await signArchiveData(env, token);
  if (token.sig !== expectedSig) {
    return new Response(JSON.stringify({ error: "名乗りデータの検証に失敗しました。" }), { status: 403, headers });
  }

  const charInfo = SHIRANAMI_CHARS.find(c => c.id === token.charId) || SHIRANAMI_CHARS[0];
  const nickname = sanitizeNickname(payload.nickname);
  const nowJst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const createdAt = `${nowJst.getUTCMonth() + 1}/${nowJst.getUTCDate()} ${String(nowJst.getUTCHours()).padStart(2, "0")}:${String(nowJst.getUTCMinutes()).padStart(2, "0")}`;

  const entry = {
    id: String(token.id).slice(0, 32),
    nickname,
    charId: charInfo.id,
    charName: charInfo.shortName,
    charFile: charInfo.file,
    title: String(token.title || "").slice(0, 18),
    serifu: String(token.serifu || "").slice(0, 120),
    kakegoe: String(token.kakegoe || "").slice(0, 12),
    createdAt,
  };

  if (!env.CHAT_HISTORY) {
    return new Response(JSON.stringify({ ok: true, item: entry, items: [entry] }), { status: 200, headers });
  }

  try {
    const raw = await env.CHAT_HISTORY.get(ARCHIVE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const safeList = Array.isArray(list) ? list : [];
    if (safeList.some(x => x && x.id === entry.id)) {
      return new Response(JSON.stringify({ ok: true, already: true, item: entry, items: safeList }), { status: 200, headers });
    }
    const nextList = [entry, ...safeList].slice(0, ARCHIVE_MAX);
    await env.CHAT_HISTORY.put(ARCHIVE_KEY, JSON.stringify(nextList));
    return new Response(JSON.stringify({ ok: true, item: entry, items: nextList }), { status: 200, headers });
  } catch (e) {
    console.error("maker archive post error:", String(e));
    return new Response(JSON.stringify({ error: "名乗り帳への保存に失敗しました。" }), { status: 500, headers });
  }
}

export async function handleMakerAPI(request, env) {
  const headers = { "Content-Type": "application/json; charset=utf-8" };
  let payload;
  try {
    payload = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "リクエストの形式が正しくありません。" }), { status: 400, headers });
  }

  const text = String(payload?.text || "").trim().slice(0, 60);
  if (!text) {
    return new Response(JSON.stringify({ error: "ひとことを入力してください。" }), { status: 400, headers });
  }

  const ip = request.headers.get("CF-Connecting-IP") || "local";
  const limitState = await checkLimits(env, ip);
  if (!limitState.ok) {
    return new Response(JSON.stringify({ error: limitState.error }), { status: limitState.status, headers });
  }

  const excludeIds = Array.isArray(payload?.excludeIds) ? payload.excludeIds : [];
  const charInfo = pickRandomCharacter(excludeIds);
  const promptPair = buildNanoriPrompt(text, charInfo);
  const rawResult = await callGeminiMaker(env, promptPair.systemPrompt, promptPair.userPrompt);
  const cleanResult = sanitizeResult(rawResult, charInfo);
  if (!cleanResult) {
    return new Response(
      JSON.stringify({ error: "ただいま幕間の準備中です。少し時間をおいて再度お試しください。" }),
      { status: 503, headers }
    );
  }

  // 生成成功後のみカウントを加算（日別・IP別・累計・キャラ別）
  const stats = await incrementLimits(env, ip, limitState, charInfo.id);

  // 任意アーカイブ掲載用の署名付きトークンを生成（改ざん防止・KV書き込み不要）
  const draftId = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  const tokenBase = {
    id: draftId,
    charId: charInfo.id,
    title: cleanResult.title,
    serifu: cleanResult.serifu,
    kakegoe: cleanResult.kakegoe,
  };
  const archiveToken = {
    ...tokenBase,
    sig: await signArchiveData(env, tokenBase),
  };

  return new Response(
    JSON.stringify({
      ok: true,
      mode: "serifu",
      model: MAKER_MODEL,
      stats,
      archiveToken,
      result: {
        ...cleanResult,
        character: {
          id: charInfo.id,
          name: charInfo.name,
          shortName: charInfo.shortName,
          file: charInfo.file,
          originalQuote: charInfo.originalQuote,
          serifuPath: charInfo.serifuPath,
        },
        video: {
          id: charInfo.videoId,
          title: charInfo.videoTitle,
          url: charInfo.videoUrl,
          reason: `気良歌舞伎の舞台で「${charInfo.originalQuote}…」を聴いてみよう！`,
        },
      },
    }),
    { status: 200, headers }
  );
}
