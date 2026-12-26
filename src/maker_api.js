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
    videoId: "JpL3ost8nU8",
    videoTitle: "白浪五人男「南郷力丸」の名乗り（稲瀬川勢揃い）",
    videoUrl: "https://youtu.be/JpL3ost8nU8",
    serifuPath: "/kabuki/dojo/training/serifu/gonin_nango",
  },
];

function pickRandomCharacter() {
  const idx = Math.floor(Math.random() * SHIRANAMI_CHARS.length);
  return SHIRANAMI_CHARS[idx];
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

async function incrementLimits(env, ip, state) {
  if (!env.CHAT_HISTORY || !state) return;
  const dailyKey = `maker_daily:${state.day}`;
  const ipKey = `maker_ip_daily:${ip}:${state.day}`;
  try {
    await Promise.all([
      env.CHAT_HISTORY.put(dailyKey, String((state.dailyCount || 0) + 1), { expirationTtl: 172800 }),
      env.CHAT_HISTORY.put(ipKey, String((state.ipCount || 0) + 1), { expirationTtl: 172800 }),
    ]);
  } catch (e) {
    console.error("maker rate limit increment error:", String(e));
  }
}

function buildNanoriPrompt(inputText, charInfo) {
  const systemPrompt = `あなたは岐阜県郡上市の地芝居「気良歌舞伎」の座付作者です。
現代人の「今の気分」や日常のひとことを、『白浪五人男』の「${charInfo.name}」が舞台で堂々と見栄を切る「名乗り口上（七五調）」に超訳します。

今回の配役:
- 役名: ${charInfo.name}
- キャラクター性: ${charInfo.trait}
- 元ネタの名乗り冒頭: 「${charInfo.originalQuote}」

ルール:
1. ${charInfo.name}らしい口調と勢いで、河竹黙阿弥の『白浪五人男』風の粋な江戸っ子調にする。漢字とひらがなを程よく混ぜ、縦書きポスターで映える表記にする（すべてひらがなにはしない）。
2. セリフは必ず「七五調（上の句7音＋半角スペース＋下の句5音）」を3〜4行で組む。思考時にひらがなで1音ずつ数え、各行を厳密に「7音 5音」（最大でも前後1音まで）に揃える。最後の1行は決め台詞としてビシッと締める。意味の通らない造語は作らない。
   リズムの例（ラーメンのお題）:
   夜更けの腹に 鳴る太鼓
   湯気たつ丼 抗えぬ
   罪深き味 箸すすむ
   名乗るは深夜の 麺盗人
   ※この例をそのまま流用せず、必ず入力に合わせて新しく作ること。出力に音数の数字や括弧（7）などは絶対に書かないこと。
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

function sanitizeResult(raw) {
  if (!raw || typeof raw !== "object") return null;
  const serifu = String(raw.serifu || "")
    .replace(/[（(]\s*\d+\s*[）)]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
  const lines = serifu.split(/\n+/).map(s => s.trim()).filter(Boolean);
  if (lines.length < 2) return null;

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

  const charInfo = pickRandomCharacter();
  const promptPair = buildNanoriPrompt(text, charInfo);
  const rawResult = await callGeminiMaker(env, promptPair.systemPrompt, promptPair.userPrompt);
  const cleanResult = sanitizeResult(rawResult);
  if (!cleanResult) {
    return new Response(
      JSON.stringify({ error: "ただいま幕間の準備中です。少し時間をおいて再度お試しください。" }),
      { status: 503, headers }
    );
  }

  // 生成成功後のみカウントを加算
  await incrementLimits(env, ip, limitState);

  return new Response(
    JSON.stringify({
      ok: true,
      mode: "serifu",
      model: MAKER_MODEL,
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
