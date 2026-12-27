// worker.js（ルート）
// =========================================================
//
// ── Data Storage Rules ────────────────────────────────────
// KV (CHAT_HISTORY) = "状態"
//   session, wizard progress, membership, short-term cache,
//   account links, editor/join requests (with TTL)
// R2 = "資産"
//   enmoku guides, scripts, training packs, archives,
//   static content (kawaraban, stories, glossary, actors)
// Catalog pattern:
//   R2の一覧取得には *_catalog キー（e.g. catalog.json）を別途管理
// Size limits:
//   group_notes → 200 items max
//   userdata.theater_log.entries → 500 items max
// ──────────────────────────────────────────────────────────
//
// ── Permission Matrix (see src/auth.js for details) ───────
// master  → global : all operations, bypasses group checks
// editor  → global : enmoku content create/edit (any group)
// manager → group  : group admin (members, scripts, profile)
// member  → group  : read group content, upload scripts, notes
// ──────────────────────────────────────────────────────────
//
// Imports
// =========================================================
import { handleQuizMessage, loadQuizState, clearQuizCache } from "./src/quiz.js";
import { handleReception } from "./src/reception.js";
import { handleSurvey } from "./src/survey.js";

import { mainMenuFlex, mainMenuMessage } from "./src/flex_menu.js";

import {
  loadEnmokuCatalog,
  loadEnmokuJson,
  clearEnmokuCatalogCache,
  enmokuPromptMessage,
  enmokuListFlex,
  groupSubMenuFlex,
  sectionMenuMessage,
  castListFlex,
  castDetailFlex,
  enmokuSectionDetailFlex,
  sectionNavMessage,
  castNavMessage
} from "./src/flex_enmoku.js";

import {
  GLOSSARY_CAT_ORDER,
  glossaryCategoryFlex,
  glossaryTermListFlex,
  glossaryTermDetailFlex,
  glossarySearchResultFlex
} from "./src/flex_glossary.js";

import {
  recommendListFlex,
  recommendDetailFlex
} from "./src/flex_recommend.js";

// ★ 歌舞伎ログ（閲覧履歴・クリップ）
import {
  loadLog,
  appendRecent,
  clearRecent,
  toggleClip,
  myPageFlex,
  myPageWeb,
  recentListFlex,
  recentListWeb,
  clipsMenuFlex,
  clipsMenuWeb,
  clipsListFlex,
  clipsListWeb,
  quizReviewFlex,
  quizReviewWeb
} from "./src/user_log.js";

// ★ 追加：気良歌舞伎ナビ（FAQ）
import {
  talkMenuFlex,
  talkAnswerFlex,
  findTalkTopic
} from "./src/flex_talk.js";

// ★ お稽古モード HTML
import { kakegoePageHTML } from "./src/kakegoe_page.js";
import { kakegoeEditorHTML } from "./src/kakegoe_editor.js";
import { serifuEditorHTML } from "./src/serifu_editor.js";
import { serifuPageHTML, SERIFU_MENU } from "./src/serifu_page.js";
import { serifuMenuPageHTML } from "./src/serifu_menu_page.js";

// ★ 認証（LINE Login + Google Sign-In）
import {
  lineLoginRedirect, lineLoginCallback, verifyGoogleToken,
  getSession, destroySession, authMe,
  migrateUserData, getUserData, putUserData,
  requireEditor, requestEditorAccess,
  listEditorRequests, approveEditor, revokeEditor,
  checkIsMaster, requireGroupRole,
  loadGroupMembers, saveGroupMembers,
  requestGroupJoin, listGroupJoinRequests,
  approveGroupMember, changeGroupMemberRole, removeGroupMember,
  cleanupGroup,
} from "./src/auth.js";

// ★ ニュース（Google News RSS → KV）
import { fetchAndCacheNews, getCachedNews, backfillNews, searchActorNews } from "./src/news.js";
import { newsFlexMessage, newsWebHTML } from "./src/news_card.js";

// ★ 歌舞伎美人 公演情報（kabuki-bito.jp → KV）
import { refreshPerformancesCache, getPerformancesCached } from "./src/kabuki_bito.js";

// ★ 注目演目（LIVE×NAVI連携）
import { pickFeatured, saveMissedToKV, loadMissedFromKV, normalizeTitle } from "./src/featured_enmoku.js";

// ★ WEBページ（フルページ）
import { topPageHTML } from "./src/top_page.js";
import { newsPageHTML } from "./src/news_page.js";
import { enmokuPageHTML, enmokuDetailSSR } from "./src/enmoku_page.js";
import { glossaryPageHTML, glossaryTermSSR, glossaryCategorySSR } from "./src/glossary_page.js";
import { recommendPageHTML } from "./src/recommend_page.js";
import { quizPageHTML } from "./src/quiz_page.js";
import { kawarabanPageHTML } from "./src/kawaraban_page.js";
import { nftGuidePageHTML } from "./src/nft_guide_page.js";
import { storyPageHTML } from "./src/story_page.js";
import { KERA_OGP_PATH } from "./src/kera_brand.js";
import { keraOgpJPEG } from "./src/kera_ogp_image.js";
import { keraOfficialPageHTML } from "./src/kera_official_page.js";
import { pressPageHTML } from "./src/press_page.js";
import { keraGuidePageHTML } from "./src/kera_guide_page.js";
import { postcardPageHTML } from "./src/postcard_page.js";
import { annaiPageHTML } from "./src/annai_page.js";
import { kaisetsuPageHTML } from "./src/kaisetsu_page.js";
import { keraArchivePageHTML } from "./src/kera_archive_page.js";
import { mypagePageHTML, recoProfilePageHTML } from "./src/mypage_page.js";
import { naviPageHTML } from "./src/navi_page.js";
import { yuraiPageHTML } from "./src/yurai_page.js";
import { columnListPageHTML, columnDetailSSR } from "./src/column_page.js";
import { chatPageHTML } from "./src/chat_page.js";
import { t, langPrefix } from "./src/i18n.js";
import { mannersPageHTML } from "./src/manners_page.js";
import { kangekinaviPageHTML } from "./src/kangekinavi_page.js";
import { livePageHTML } from "./src/live_page.js";
import { laboHubPageHTML } from "./src/labo_hub_page.js";
import { laboEnmokuPageHTML } from "./src/labo_page.js";
import { laboGlossaryPageHTML } from "./src/labo_glossary_page.js";
import { laboQuizPageHTML } from "./src/labo_quiz_page.js";
import { dojoPageHTML } from "./src/dojo_page.js";
import { makerPageHTML } from "./src/maker_page.js";
import { handleMakerAPI, handleMakerStatsAPI, handleMakerArchiveGet, handleMakerArchivePost } from "./src/maker_api.js";
import { groupMembersPageHTML } from "./src/group_members_page.js";
import { groupInvitePageHTML } from "./src/group_invite_page.js";
import { groupPerformancePageHTML } from "./src/group_performance_page.js";
import { groupRecordsPageHTML } from "./src/group_records_page.js";
import { groupEnmokuSelectPageHTML } from "./src/group_enmoku_select_page.js";
import { groupActorsPageHTML } from "./src/group_actors_page.js";
import { groupNotesPageHTML } from "./src/group_notes_page.js";
import { groupScriptListPageHTML, groupScriptViewerPageHTML, groupScriptTextViewerHTML, groupScriptPdfViewerHTML } from "./src/group_script_page.js";
import { groupTrainingPageHTML } from "./src/group_training_page.js";
import { groupSchedulePageHTML } from "./src/group_schedule_page.js";
import { groupAccountingPageHTML, groupAccountingAccessPageHTML } from "./src/group_accounting_page.js";
import { readEvidenceFile } from "./src/accounting_evidence.js";
import { requireAccountingAccess, accountingResponse, accountingJSON, accountingWriteAllowed, isAccountingEvidenceFilename, validAccountingEvidenceReferences } from "./src/accounting_access.js";
import { groupOnboardingPageHTML } from "./src/group_onboarding_page.js";
import { groupDeleteRequestPageHTML } from "./src/group_delete_request_page.js";
import { sharedScriptsPageHTML } from "./src/shared_scripts_page.js";
import { infoHubPageHTML, infoTheatersPageHTML } from "./src/info_hub_page.js";
import { infoGroupsPageHTML } from "./src/info_groups_page.js";
import { infoEventsPageHTML } from "./src/info_events_page.js";
import { infoNewsPageHTML } from "./src/info_news_page.js";
import { gatePageHTML, gateTopPageHTML } from "./src/gate_page.js";
import { baseHubPageHTML } from "./src/base_hub_page.js";
import { gateEditorPageHTML, gateEditorListPageHTML } from "./src/gate_editor_page.js";
import { theaterEditorPageHTML } from "./src/theater_editor_page.js";
import { projectPageHTML } from "./src/project_page.js";
import { architecturePageHTML } from "./src/architecture_page.js";
import { joinPageHTML } from "./src/join_page.js";
import { feedbackPageHTML } from "./src/feedback_page.js";
import { pageShell } from "./src/web_layout.js";
import { kabukiHelpPageHTML } from "./src/kabuki_help_page.js";
import { jikabukiHelpPageHTML } from "./src/jikabuki_help_page.js";


/* =========================================================
   Utils
========================================================= */
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// 気良歌舞伎の共有画像（OGP）。base64 は起動時に一度だけデコードして使い回す
const KERA_OGP_BYTES = Uint8Array.from(atob(keraOgpJPEG), c => c.charCodeAt(0));

/** CSV値のエスケープ（ダブルクォート対応） */
function csvEscape(val) {
  const s = String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

/** 演目：recommend.json等のエイリアスID → catalog ID（= R2ファイル名） */
const ENMOKU_ALIAS = {
  moritsuna: "moritunajinya",
  moritsuna_jinya: "moritunajinya",
  sodehagi: "adachigaharasandanme",
  sodehagi_saimon: "adachigaharasandanme",
  chushingura07: "gionichiriki",
  chushingura_7: "gionichiriki",
  chushingura_7danme: "gionichiriki",
  gion_ichiryoku: "gionichiriki",
  gion_ichiryoku_chaya: "gionichiriki",
  chushingura09: "yamashinakankyo",
  chushingura_9: "yamashinakankyo",
  chushingura_9danme: "yamashinakankyo",
  yamashina: "yamashinakankyo",
  kirare: "kirareyosa",
  kirare_yosa: "kirareyosa",
  yowanasake: "kirareyosa",
  hamamamatsuya: "hamamatsuya",
  sannin_kichisa: "sanninkichisa",
  sanninkichiza: "sanninkichisa",
  sonezaki_shinju: "sonezakisinju",
  sonezaki: "sonezakisinju",
};

/* =========================================================
   団体シードデータ（JIKABUKI PLUS+ マルチテナント基盤）
========================================================= */
const DEFAULT_GROUPS = {
  kera: {
    group_id: "kera",
    name: "気良歌舞伎",
    name_kana: "けらかぶき",
    tagline: "山里に灯る、もうひとつの舞台。",
    prefecture: "岐阜県",
    description: "岐阜県郡上市明宝気良。世帯数は130世帯ぐらいの小さな集落。\n2005年、地元の若者たちが集まり、地域の活性化のため、17年ぶりに歌舞伎を復活。\nそれから20年が過ぎ、メンバーは20代から50代まで約40名に。今では地域の毎年の恒例行事として皆に楽しみにしていただけるようになった。",
    venue: {
      name: "気良座",
      address: "岐阜県郡上市明宝気良（旧明方小学校講堂）"
    },
    contact: {
      instagram: "https://www.instagram.com/kerakabuki_official/",
      website: "https://kabukiplus.com/kerakabuki",
      youtube: "https://www.youtube.com/@kerakabuki",
      x: "https://x.com/KeraKabuki",
      facebook: "https://www.facebook.com/kerakabuki/",
    },
    featured_video: "https://www.youtube.com/watch?v=E1FPzo1PORo",
    theater_id: "kera_za",
    faq: [
      { key: "about_what", category: "{団体名}について", q: "{団体名}とは？（どんな地歌舞伎？）", a: "岐阜県郡上市明宝（めいほう）気良（けら）地区に伝わる地歌舞伎です。地域の人たちが受け継いできた芝居文化として、昔ながらの歌舞伎の心を大切にしながら上演を続けています。" },
      { key: "about_history", category: "{団体名}について", q: "歴史・歩み（いつ頃から／特徴）", a: "江戸時代末期から明治時代にかけて成立したと考えられています。長い歴史の中で一度途絶えましたが、2005年（平成17年）に復活。以来、地域に根ざした活動を続けながら、時代に合わせた新しい取り組みも行っています。" },
      { key: "about_join", category: "{団体名}について", q: "参加したい／手伝いたい（演者・裏方・ボランティア）", a: "新しい仲間を随時募集しています。経験は問いません。稽古に参加できる方であれば歓迎します。" },
      { key: "about_support", category: "{団体名}について", q: "応援したい（ご祝儀・おひねり・寄付・スポンサー）", a: "観覧時のご祝儀・おひねりや公式SNSのフォローも大切な応援の形です。無理のない範囲でお楽しみください。" },
      { key: "viewing_ticket", category: "観劇の基本", q: "チケットは必要？料金は？予約は？", a: "気良座での定期公演は予約不要・自由席・無料です（ご祝儀・おひねり歓迎）。チケットも不要なので、そのまま会場にお越しください。※公演内容や運営方法は年によって変わることがあります。最新情報は公式サイトもご確認ください。" },
      { key: "viewing_photo", category: "観劇の基本", q: "写真・動画撮影はOK？（幕間のみ等ルール）", a: "撮影についてのルールは公演ごとに案内があります。当日のアナウンスや掲示を必ずご確認ください。" },
      { key: "viewing_clothing", category: "観劇の基本", q: "服装のおすすめ／持ち物（寒暖対策・座布団等）", a: "自由席です。椅子はありますが数に限りがあるため、座布団や敷物があると安心です。秋の公演は会場周辺が肌寒いこともある一方、会場内は熱気で暑くなることも。脱ぎ着しやすい服装がおすすめです。" },
      { key: "viewing_food", category: "観劇の基本", q: "飲食はできる？（持ち込み／売店）", a: "常設の飲食店・売店はありません。公演によっては屋外で軽食の出店（バザー）が出ることがあります。飲み物は持参がおすすめです（においの強いものは控えてください）。" },
      { key: "facility_toilet", category: "会場・設備", q: "トイレはある？", a: "明宝歴史民俗資料館のトイレをご利用ください。" },
      { key: "facility_barrier_free", category: "会場・設備", q: "バリアフリー対応（段差／車椅子／優先席）", a: "バリアフリー対応の施設ではありません。入口で靴を脱いで上がる際に段差があります。靴を入れるポリ袋は会場で用意しています。大きな荷物の預かりやロッカーはないため、できるだけ最小限の荷物でのご来場をおすすめします。" },
      { key: "access_directions", category: "アクセス・駐車場", q: "会場へのアクセスは？（住所／ナビ設定）", a: "【住所】岐阜県郡上市明宝気良154\n【車】郡上八幡ICから約30分。ナビは「明宝歴史民俗資料館」を目指してください。駐車場は無料です。\n【公共交通】郡上八幡駅から明宝線バスで明宝庁舎前下車、徒歩約10分。終演後はバスがないため、公共交通のみの往復は難しい場合があります。" },
      { category: "観劇の基本", q: "ご祝儀・おひねりってなに？", a: "ご祝儀は応援の気持ちとして受付でお預かりするものです。おひねりは主に小銭などを紙に包んだもので、役者が決めポーズ（見得など）をしたタイミングで舞台に向かって投げて応援します。どちらも必須ではありませんので、無理のない範囲でお楽しみください。" },
      { key: "about_costume", category: "{団体名}について", q: "衣装はどうしている？", a: "衣装は貸衣装を利用しています。" },
      { key: "about_makeup", category: "{団体名}について", q: "化粧（メイク）は誰がやっている？", a: "化粧は専門の方にお願いしています。" },
      { key: "about_props", category: "{団体名}について", q: "大道具・小道具はどうしている？", a: "大道具・小道具は座員が自分たちで手作りしています。" },
      { key: "about_music", category: "{団体名}について", q: "義太夫・三味線は誰が演奏している？", a: "義太夫・三味線は他の団体の方にお願いしています。" },
    ],
    next_performance: {
      title: "令和8年 気良歌舞伎公演（予定）",
      play: "曽根崎心中",
      date: "令和8年9月26日（土） 18:00 開演",
      venue: "気良座（旧明方小学校講堂）",
      enmoku_id: "sonezakisinju",
      note: "詳細は決まり次第お知らせします。最新情報はInstagramでもご確認いただけます。"
    },
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2026-02-16T00:00:00Z"
  }
};

const GATE_GROUPS = [
  { id: "kera", name: "気良歌舞伎" },
];

async function loadGateGroups(env) {
  const raw = await env.CHAT_HISTORY.get("gate_registry");
  if (raw) return JSON.parse(raw);
  const seed = GATE_GROUPS.map(g => ({ ...g, addedAt: "2024-01-01T00:00:00Z" }));
  await env.CHAT_HISTORY.put("gate_registry", JSON.stringify(seed));
  return seed;
}

async function addToGateRegistry(env, groupId, groupName) {
  const list = await loadGateGroups(env);
  if (list.some(g => g.id === groupId)) return list;
  list.push({ id: groupId, name: groupName, addedAt: new Date().toISOString() });
  await env.CHAT_HISTORY.put("gate_registry", JSON.stringify(list));
  return list;
}

async function removeFromGateRegistry(env, groupId) {
  const list = await loadGateGroups(env);
  const filtered = list.filter(g => g.id !== groupId);
  if (filtered.length !== list.length) {
    await env.CHAT_HISTORY.put("gate_registry", JSON.stringify(filtered));
  }
  return filtered;
}

function verifyGroupAuth(request, group) {
  if (!group || !group.passcode) return true;
  const authHeader = request.headers.get("X-Group-Passcode") || "";
  const url = new URL(request.url);
  const qsPasscode = url.searchParams.get("passcode") || "";
  return authHeader === group.passcode || qsPasscode === group.passcode;
}

async function getGroup(env, groupId) {
  const kvKey = `group:${groupId}`;
  const raw = await env.CHAT_HISTORY.get(kvKey);
  if (raw) return JSON.parse(raw);
  if (DEFAULT_GROUPS[groupId]) {
    await env.CHAT_HISTORY.put(kvKey, JSON.stringify(DEFAULT_GROUPS[groupId]));
    return DEFAULT_GROUPS[groupId];
  }
  return null;
}

async function listGroups(env) {
  const gateList = await loadGateGroups(env);
  const groups = [];
  for (const entry of gateList) {
    const g = await getGroup(env, entry.id);
    if (g) groups.push({ group_id: g.group_id, name: g.name, tagline: g.tagline });
  }
  return groups;
}

/* =========================================================
   Main fetch
========================================================= */
export default {
  async fetch(request, env, ctx) {
    // ---------- CORS preflight ----------
    if (request.method === "OPTIONS") {
      return corsResponse(request, new Response("", { status: 204 }));
    }

    // www → ルートドメインへリダイレクト
    const reqUrl = new URL(request.url);
    if (reqUrl.hostname === "www.kabukiplus.com") {
      reqUrl.hostname = "kabukiplus.com";
      return Response.redirect(reqUrl.toString(), 301);
    }

    // HTTP → HTTPS リダイレクト（SEO重複防止）
    if (reqUrl.protocol === "http:" && reqUrl.hostname === "kabukiplus.com") {
      reqUrl.protocol = "https:";
      return Response.redirect(reqUrl.toString(), 301);
    }

    // 末尾スラッシュ除去（"/" 以外）— SEO canonical統一
    if (reqUrl.pathname.length > 1 && reqUrl.pathname.endsWith("/")) {
      reqUrl.pathname = reqUrl.pathname.replace(/\/+$/, "");
      return Response.redirect(reqUrl.toString(), 301);
    }

    // 旧URL → 正規パスへ301リダイレクト（SEO 404解消）
    const legacyRedirects = { "/reco": "/kabuki/reco" };
    if (legacyRedirects[reqUrl.pathname]) {
      reqUrl.pathname = legacyRedirects[reqUrl.pathname];
      return Response.redirect(reqUrl.toString(), 301);
    }

    // 必須バインドの存在確認（undefined.get エラー防止）
    if (!env?.CHAT_HISTORY) {
      console.error("CHAT_HISTORY binding missing. Add kv_namespaces in wrangler.toml.");
      return new Response(JSON.stringify({ error: "Server misconfiguration" }), { status: 500, headers: { "Content-Type": "application/json" } });
    }

    const url = new URL(request.url);
    let path = url.pathname;
    const receptionResponse = await handleReception(request, env);
    if (receptionResponse) return receptionResponse;
    const surveyResponse = await handleSurvey(request, env);
    if (surveyResponse) return surveyResponse;
    // originを保持（メニューの稽古モードリンク生成用）
    env._origin = url.origin;

    // ── 英語版: /en/ プレフィックス抽出 ──
    let lang = "ja";
    if (path.startsWith("/en/") || path === "/en") {
      lang = "en";
      path = path.replace(/^\/en/, "") || "/";
    }

    const HTML_HEADERS = {
      "Content-Type": "text/html; charset=utf-8",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Robots-Tag": "index, follow",
      "Content-Language": lang,
    };

    // 会計の全操作をルーティング前に保護する（/en/別名も同じ条件）。
    const accountingPageRoute = path.match(/^\/groups\/([a-zA-Z0-9_-]+)\/accounting$/);
    const accountingApiRoute = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/expenses(?:\/(.*))?$/);
    if (accountingPageRoute || accountingApiRoute) {
      const gid = (accountingPageRoute || accountingApiRoute)[1];
      const access = await requireAccountingAccess(request, env, gid);
      if (!access.ok) {
        if (accountingPageRoute) return accountingResponse(new Response(request.method === "HEAD" ? null : groupAccountingAccessPageHTML(access.status), { status: access.status, headers: HTML_HEADERS }));
        return accountingJSON({ error: access.error }, access.status);
      }
      const action = accountingApiRoute && accountingApiRoute[2];
      const methods = accountingPageRoute || action === "export" ? ["GET", "HEAD"] : !action ? ["GET", "HEAD", "POST"] : ["POST"];
      if (action && !["scan", "upload", "export"].includes(action)) return accountingJSON({ error: "Not Found" }, 404);
      if (!methods.includes(request.method)) return accountingResponse(new Response(null, { status: 405, headers: { Allow: methods.join(", ") } }));
      if (request.method === "POST" && !accountingWriteAllowed(request)) return accountingJSON({ error: "この画面から操作してください。" }, 403);
    }

    /* ─── 気良歌舞伎の共有画像（og:image / twitter:image） ─── */
    if (path === KERA_OGP_PATH && (request.method === "GET" || request.method === "HEAD")) {
      return new Response(request.method === "HEAD" ? null : KERA_OGP_BYTES, {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": "public, max-age=31536000, immutable",
          "Content-Length": String(KERA_OGP_BYTES.byteLength),
        },
      });
    }

    /* =====================================================
       0) Assets配信（R2 → 画像/JS/CSSを返す）
    ===================================================== */
    if (path.startsWith("/assets/")) {
      const key = path.replace(/^\/assets\//, "");

      if (!key || key.includes("..")) {
        return new Response("Bad Request", { status: 400 });
      }

      const obj = await env.ASSETS_BUCKET.get(key);
      if (!obj) return new Response("Not Found", { status: 404 });

      const ct =
        key.endsWith(".png") ? "image/png" :
        key.endsWith(".jpg") || key.endsWith(".jpeg") ? "image/jpeg" :
        key.endsWith(".webp") ? "image/webp" :
        key.endsWith(".gif") ? "image/gif" :
        key.endsWith(".svg") ? "image/svg+xml" :
        key.endsWith(".ico") ? "image/x-icon" :
        key.endsWith(".js") ? "application/javascript; charset=utf-8" :
        key.endsWith(".css") ? "text/css; charset=utf-8" :
        "application/octet-stream";

      const cacheVal = (key.endsWith(".ico") || key.endsWith(".svg") && key.includes("favicon"))
        ? "public, max-age=3600"
        : "public, max-age=31536000, immutable";

      return new Response(obj.body, {
        headers: {
          "Content-Type": ct,
          "Cache-Control": cacheVal,
        },
      });
    }

    /* =====================================================
       0.2) PWA: manifest.json & Service Worker
    ===================================================== */
    if (path === "/manifest.json") {
      const manifest = {
        name: "KABUKI PLUS+",
        short_name: "KABUKI+",
        description: "歌舞伎をもっと面白く。演目ガイド・公演情報・観劇記録・団体運営をデジタルでサポート。",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        theme_color: "#A8873A",
        background_color: "#FAF7F2",
        lang: "ja",
        categories: ["entertainment", "education"],
        icons: [
          { src: "/assets/icon-192.png",  sizes: "192x192",  type: "image/png", purpose: "any" },
          { src: "/assets/icon-512.png",  sizes: "512x512",  type: "image/png", purpose: "any" },
          { src: "/assets/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
          { src: "/assets/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        shortcuts: [
          { name: "NAVI — 演目ガイド", short_name: "NAVI", url: "/kabuki/navi", icons: [{ src: "/assets/icon-192.png", sizes: "192x192" }] },
          { name: "LIVE — 公演情報",   short_name: "LIVE", url: "/kabuki/live", icons: [{ src: "/assets/icon-192.png", sizes: "192x192" }] },
          { name: "RECO — 観劇記録",   short_name: "RECO", url: "/kabuki/reco", icons: [{ src: "/assets/icon-192.png", sizes: "192x192" }] },
        ],
      };
      return new Response(JSON.stringify(manifest), {
        headers: {
          "Content-Type": "application/manifest+json; charset=utf-8",
          "Cache-Control": "public, max-age=86400",
        },
      });
    }

    if (path === "/sw.js") {
      const swCode = `
// KABUKI PLUS+ Service Worker
const CACHE_VERSION = 'kp-v5-accounting-private';
const STATIC_CACHE = CACHE_VERSION + '-static';
const RUNTIME_CACHE = CACHE_VERSION + '-runtime';

// プリキャッシュ対象（シェル用最低限のアセット）
const PRECACHE_URLS = [
  '/',
];

// インストール: プリキャッシュ
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then(cache => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

// アクティベート: 旧キャッシュ削除
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key.startsWith('kp-') && key !== STATIC_CACHE && key !== RUNTIME_CACHE)
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

// フェッチ戦略
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // 同一オリジンのみ処理
  if (url.origin !== self.location.origin) return;

  // API・会計・認証は英語別名も含めネットワーク直通。
  const route = url.pathname.startsWith('/en/') ? url.pathname.slice(3) : url.pathname;
  if (route.startsWith('/kerakabuki/reception/') ||
      route.startsWith('/kerakabuki/survey/') ||
      route.startsWith('/api/') ||
      (route.startsWith('/groups/') && route.endsWith('/accounting')) ||
      route.startsWith('/auth/') ||
      route.startsWith('/line')) {
    return;
  }

  // 静的アセット: Cache-first
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(cached => {
        if (cached) return cached;
        return fetch(request).then(response => {
          if (response.ok && !/no-store|private/i.test(response.headers.get('Cache-Control') || '')) {
            const clone = response.clone();
            caches.open(RUNTIME_CACHE).then(cache => cache.put(request, clone));
          }
          return response;
        });
      })
    );
    return;
  }

  // HTMLページ: Network-first（フォールバック: キャッシュ）
  if (request.headers.get('Accept')?.includes('text/html')) {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok && !/no-store|private/i.test(response.headers.get('Cache-Control') || '')) {
            const clone = response.clone();
            caches.open(RUNTIME_CACHE).then(cache => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => caches.match(request).then(cached => cached || offlinePage()))
    );
    return;
  }
});

// オフラインフォールバックページ
function offlinePage() {
  var html = '<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    + '<title>\\u30aa\\u30d5\\u30e9\\u30a4\\u30f3 | KABUKI PLUS+</title>'
    + '<meta name="theme-color" content="#A8873A">'
    + '<style>'
    + '*{margin:0;padding:0;box-sizing:border-box}'
    + 'body{font-family:"Noto Sans JP",sans-serif;background:#FAF7F2;color:#3D3127;'
    + 'display:flex;flex-direction:column;align-items:center;justify-content:center;'
    + 'min-height:100vh;text-align:center;padding:2rem;'
    + 'padding-top:env(safe-area-inset-top,0);padding-bottom:env(safe-area-inset-bottom,0)}'
    + '.brand{font-size:10px;letter-spacing:4px;color:#C5A255;margin-bottom:2rem}'
    + '.icon{font-size:4rem;margin-bottom:1.5rem;animation:pulse 2s ease infinite}'
    + '@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}'
    + 'h1{font-size:1.2rem;font-weight:700;margin-bottom:.5rem;letter-spacing:2px;color:#A8873A}'
    + 'p{font-size:.9rem;color:#7A6F63;line-height:1.7;margin-bottom:1.5rem}'
    + 'button{padding:.7rem 2rem;border:1px solid #C5A255;border-radius:8px;'
    + 'background:linear-gradient(135deg,#C5A255,#A8873A);color:#fff;'
    + 'font-size:.9rem;cursor:pointer;font-family:inherit;font-weight:600;letter-spacing:1px}'
    + 'button:hover{opacity:.9}'
    + '#cp{margin-top:2rem;text-align:left;width:100%;max-width:320px}'
    + '#cp h2{font-size:.8rem;color:#A89E93;margin-bottom:.5rem;letter-spacing:1px}'
    + '#cp a{display:block;padding:.5rem 0;color:#A8873A;text-decoration:none;'
    + 'border-bottom:1px solid #EDE7DD;font-size:.85rem}'
    + '#cp a:hover{color:#C5A255}'
    + '</style></head><body>'
    + '<div class="brand">KABUKI PLUS+</div>'
    + '<div class="icon">\\ud83c\\udfad</div>'
    + '<h1>\\u30aa\\u30d5\\u30e9\\u30a4\\u30f3\\u3067\\u3059</h1>'
    + '<p>\\u30a4\\u30f3\\u30bf\\u30fc\\u30cd\\u30c3\\u30c8\\u306b\\u63a5\\u7d9a\\u3067\\u304d\\u307e\\u305b\\u3093\\u3002<br>'
    + '\\u96fb\\u6ce2\\u306e\\u826f\\u3044\\u5834\\u6240\\u3067\\u518d\\u5ea6\\u304a\\u8a66\\u3057\\u304f\\u3060\\u3055\\u3044\\u3002</p>'
    + '<button onclick="location.reload()">\\u518d\\u8aad\\u307f\\u8fbc\\u307f</button>'
    + '<div id="cp"></div>'
    + '<script>'
    + '(async function(){'
    + 'try{var c=await caches.open("kp-v1-runtime");var k=await c.keys();'
    + 'var p=k.filter(function(r){return r.url.indexOf("/assets/")<0&&r.url.indexOf("/api/")<0;});'
    + 'if(!p.length)return;var el=document.getElementById("cp");'
    + 'var h="<h2>\\u95b2\\u89a7\\u6e08\\u307f\\u30da\\u30fc\\u30b8</h2>";'
    + 'p.slice(0,8).forEach(function(r){var u=new URL(r.url);'
    + 'var l=u.pathname==="/"?"\\u30c8\\u30c3\\u30d7":u.pathname.replace(/\\\\//g," / ").trim();'
    + 'h+="<a href=\\""+u.pathname+"\\">"+l+"</a>";});'
    + 'el.innerHTML=h;}catch(e){}'
    + '})();'
    + '<\\/script>'
    + '</body></html>';
  return new Response(html, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
`;
      return new Response(swCode.trim(), {
        headers: {
          "Content-Type": "application/javascript; charset=utf-8",
          "Cache-Control": "no-cache, max-age=0",
          "Service-Worker-Allowed": "/",
        },
      });
    }

    /* =====================================================
       0.25) SEO / AI検索最適化: robots.txt, sitemap.xml, llms.txt
    ===================================================== */
    if (path === "/robots.txt") {
      return new Response(
        [
          "User-agent: *",
          "Allow: /",
          "Disallow: /api/",
          "Disallow: /auth/",
          "",
          "# AI Crawlers",
          "User-agent: GPTBot",
          "Allow: /",
          "User-agent: Google-Extended",
          "Allow: /",
          "User-agent: ChatGPT-User",
          "Allow: /",
          "User-agent: PerplexityBot",
          "Allow: /",
          "User-agent: ClaudeBot",
          "Allow: /",
          "User-agent: anthropic-ai",
          "Allow: /",
          "User-agent: Claude-Web",
          "Allow: /",
          "User-agent: CCBot",
          "Allow: /",
          "",
          "User-agent: Bytespider",
          "Disallow: /",
          "",
          "Sitemap: https://kabukiplus.com/sitemap.xml",
        ].join("\n"),
        { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" } }
      );
    }

    if (path === "/sitemap.xml") {
      const baseUrl = "https://kabukiplus.com";
      const pages = [
        { loc: "/",                         priority: "1.0",  changefreq: "weekly" },
        { loc: "/kabuki/navi",              priority: "0.9",  changefreq: "weekly" },
        { loc: "/kabuki/navi/enmoku",       priority: "0.9",  changefreq: "monthly" },
        { loc: "/kabuki/navi/glossary",     priority: "0.8",  changefreq: "monthly" },
        { loc: "/kabuki/navi/recommend",    priority: "0.8",  changefreq: "monthly" },
        { loc: "/kabuki/navi/theater",      priority: "0.7",  changefreq: "monthly" },
        { loc: "/kabuki/navi/manners",      priority: "0.7",  changefreq: "monthly" },
        { loc: "/kabuki/navi/yurai",        priority: "0.7",  changefreq: "monthly" },
        { loc: "/kabuki/live",              priority: "0.9",  changefreq: "daily" },
        { loc: "/kabuki/live/news",         priority: "0.8",  changefreq: "daily" },
        { loc: "/kabuki/reco",              priority: "0.8",  changefreq: "weekly" },
        { loc: "/kabuki/dojo",              priority: "0.7",  changefreq: "monthly" },
        { loc: "/kabuki/dojo/quiz",         priority: "0.7",  changefreq: "monthly" },
        { loc: "/kabuki/chat",              priority: "0.7",  changefreq: "monthly" },
        { loc: "/kabuki/kawaraban",         priority: "0.7",  changefreq: "weekly" },
        { loc: "/kabuki/help",              priority: "0.5",  changefreq: "monthly" },
        { loc: "/jikabuki/info",            priority: "0.8",  changefreq: "weekly" },
        { loc: "/jikabuki/info/news",       priority: "0.7",  changefreq: "daily" },
        { loc: "/jikabuki/info/events",     priority: "0.7",  changefreq: "weekly" },
        { loc: "/jikabuki/info/groups",     priority: "0.8",  changefreq: "monthly" },
        { loc: "/jikabuki/help",            priority: "0.5",  changefreq: "monthly" },
        // 気良歌舞伎 公式サイト（/kerakabuki/pc ははがきQRのスキャン数を数えているので入れない。/kerakabuki/annai・受付も入れない）
        { loc: "/kerakabuki",               priority: "0.9",  changefreq: "weekly" },
        { loc: "/kerakabuki/guide",         priority: "0.8",  changefreq: "monthly" },
        { loc: "/kerakabuki/press",         priority: "0.7",  changefreq: "monthly" },
        { loc: "/kerakabuki/archive",       priority: "0.7",  changefreq: "monthly" },
        { loc: "/kerakabuki/story",         priority: "0.7",  changefreq: "monthly" },
        { loc: "/kerakabuki/kaisetsu",      priority: "0.6",  changefreq: "yearly" },
        { loc: "/kerakabuki/nft",           priority: "0.5",  changefreq: "monthly" },
      ];
      // 演目個別ページを動的に追加
      try {
        const catalog = await loadEnmokuCatalog(env);
        for (const item of (catalog || [])) {
          pages.push({ loc: `/kabuki/navi/enmoku/${encodeURIComponent(item.id)}`, priority: "0.8", changefreq: "monthly" });
        }
      } catch (e) { console.error("sitemap enmoku err:", String(e)); }
      // 用語辞典の個別ページを動的に追加
      const glossaryI18nPairs = []; // { ja, en } pairs for sitemap hreflang
      try {
        const glossary = await loadGlossary(env);
        const cats = new Set();
        const catsEn = new Set();
        for (const t of (glossary || [])) {
          const jaLoc = `/kabuki/navi/glossary/term/${encodeURIComponent(t.term)}`;
          pages.push({ loc: jaLoc, priority: "0.6", changefreq: "monthly" });
          if (t.term_en) {
            glossaryI18nPairs.push({ ja: jaLoc, en: `/kabuki/navi/glossary/term/${encodeURIComponent(t.term_en)}` });
          }
          if (t.category) cats.add(t.category);
          if (t.category_en) catsEn.add(t.category_en);
        }
        for (const cat of cats) {
          pages.push({ loc: `/kabuki/navi/glossary/${encodeURIComponent(cat)}`, priority: "0.7", changefreq: "monthly" });
        }
        // 英語カテゴリページもpagesに追加（英語専用URL）
        const catArr = [...cats];
        const catEnArr = [...catsEn];
        for (let i = 0; i < catEnArr.length; i++) {
          glossaryI18nPairs.push({
            ja: `/kabuki/navi/glossary/${encodeURIComponent(catArr[i] || catEnArr[i])}`,
            en: `/kabuki/navi/glossary/${encodeURIComponent(catEnArr[i])}`,
          });
        }
      } catch (e) { console.error("sitemap glossary err:", String(e)); }
      // コラム個別ページを動的に追加
      try {
        const columns = await loadColumns(env);
        pages.push({ loc: "/kabuki/navi/column", priority: "0.8", changefreq: "weekly" });
        for (const col of (columns || [])) {
          pages.push({ loc: `/kabuki/navi/column/${encodeURIComponent(col.id)}`, priority: "0.7", changefreq: "monthly" });
        }
      } catch (e) { console.error("sitemap column err:", String(e)); }
      // 英語対応ページ（hreflang付きで出力）
      const i18nPaths = new Set([
        "/", "/kabuki/navi", "/kabuki/navi/enmoku", "/kabuki/navi/glossary",
        "/kabuki/navi/recommend", "/kabuki/navi/theater", "/kabuki/navi/manners",
        "/kabuki/help", "/kabuki/chat", "/kabuki/dojo", "/kabuki/navi/column",
      ]);
      // 演目個別ページも英語対応（日英同じID）
      const enmokuI18n = new Set();
      for (const p of pages) {
        if (p.loc.startsWith("/kabuki/navi/enmoku/")) {
          enmokuI18n.add(p.loc);
        }
      }

      // glossaryI18nPairs は用語セクションで構築済み（日英でURLが異なる）
      const glossaryJaLocs = new Set(glossaryI18nPairs.map(p => p.ja));

      const today = new Date().toISOString().split("T")[0];
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${pages.map(p => {
  // 静的ページ・演目: 日英同じパス
  const samePathEn = i18nPaths.has(p.loc) || enmokuI18n.has(p.loc);
  // 用語: 日英パスが異なる
  const glossaryPair = glossaryI18nPairs.find(g => g.ja === p.loc);
  const hasEn = samePathEn || !!glossaryPair;
  const enLoc = glossaryPair ? glossaryPair.en : p.loc;
  return `  <url>
    <loc>${baseUrl}${p.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${p.changefreq}</changefreq>
    <priority>${p.priority}</priority>${hasEn ? `
    <xhtml:link rel="alternate" hreflang="ja" href="${baseUrl}${p.loc}"/>
    <xhtml:link rel="alternate" hreflang="en" href="${baseUrl}/en${enLoc}"/>` : ""}
  </url>`;
}).join("\n")}
${[...i18nPaths, ...enmokuI18n].map(loc => `  <url>
    <loc>${baseUrl}/en${loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
    <xhtml:link rel="alternate" hreflang="en" href="${baseUrl}/en${loc}"/>
    <xhtml:link rel="alternate" hreflang="ja" href="${baseUrl}${loc}"/>
  </url>`).join("\n")}
${glossaryI18nPairs.map(g => `  <url>
    <loc>${baseUrl}/en${g.en}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
    <xhtml:link rel="alternate" hreflang="en" href="${baseUrl}/en${g.en}"/>
    <xhtml:link rel="alternate" hreflang="ja" href="${baseUrl}${g.ja}"/>
  </url>`).join("\n")}
</urlset>`;
      return new Response(xml, {
        headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=86400" },
      });
    }

    if (path === "/llms.txt") {
      return new Response(
        [
          "# KABUKI PLUS+ / JIKABUKI PLUS+",
          "",
          "> 歌舞伎を、もっと面白く。地歌舞伎を、テクノロジーの力でもっと身近に。",
          "",
          "## KABUKI PLUS+（歌舞伎ファン・初心者向け）",
          "",
          "歌舞伎の演目ガイド、用語辞典、人物事典、公演スケジュール、",
          "観劇記録、歌舞伎クイズ、台詞稽古チャレンジなどを提供する",
          "歌舞伎総合プラットフォームです。",
          "",
          "URL: https://kabukiplus.com",
          "",
          "### 主要コンテンツ",
          "",
          "- **KABUKI NAVI** — 演目ガイド・人物事典・用語いろは・おすすめ演目診断・劇場案内・観劇マナー",
          "- **KABUKI LIVE** — 歌舞伎座・国立劇場など主要劇場の最新公演スケジュールとニュース",
          "- **KABUKI RECO** — 観劇記録・バッジコレクション・推し俳優の記録・公開プロフィール",
          "- **KABUKI DOJO** — 歌舞伎クイズ（初級〜上級）・台詞稽古チャレンジ・大向う道場",
          "- **コラム** — 歌舞伎の台詞解説・初心者ガイド・活動レポートなどの読み物",
          "",
          "### ページ一覧",
          "",
          "- [トップ](https://kabukiplus.com/)",
          "- [NAVI — 演目ガイド](https://kabukiplus.com/kabuki/navi)",
          "- [演目事典](https://kabukiplus.com/kabuki/navi/enmoku)",
          "- [歌舞伎用語集](https://kabukiplus.com/kabuki/navi/glossary)",
          "- [おすすめ演目診断](https://kabukiplus.com/kabuki/navi/recommend)",
          "- [劇場ガイド](https://kabukiplus.com/kabuki/navi/theater)",
          "- [観劇マナー](https://kabukiplus.com/kabuki/navi/manners)",
          "- [コラム](https://kabukiplus.com/kabuki/navi/column)",
          "- [LIVE — 公演情報](https://kabukiplus.com/kabuki/live)",
          "- [歌舞伎ニュース](https://kabukiplus.com/kabuki/live/news)",
          "- [RECO — 観劇記録](https://kabukiplus.com/kabuki/reco)",
          "- [DOJO — 修行場](https://kabukiplus.com/kabuki/dojo)",
          "- [歌舞伎クイズ](https://kabukiplus.com/kabuki/dojo/quiz)",
          "- [AIチャット](https://kabukiplus.com/kabuki/chat)",
          "- [大向う道場](https://kabukiplus.com/kabuki/dojo/training/kakegoe)",
          "- [台詞稽古チャレンジ](https://kabukiplus.com/kabuki/dojo/training/serifu)",
          "- [ヘルプ](https://kabukiplus.com/kabuki/help)",
          "",
          "## JIKABUKI PLUS+（地歌舞伎の演者・運営者向け）",
          "",
          "地歌舞伎（地域で受け継がれる素人歌舞伎）の保存・活性化を支援する",
          "デジタルプラットフォームです。",
          "",
          "### 主要コンテンツ",
          "",
          "- **JIKABUKI GATE** — 団体公式サイト自動生成・チャットボット・公演情報",
          "- **JIKABUKI INFO** — 地歌舞伎ニュース・イベントカレンダー・団体一覧",
          "- **JIKABUKI BASE** — 公演記録・デジタル台本・業界共有データベース",
          "- **JIKABUKI LABO** — 稽古モード・台詞チャレンジ・ベータテスト",
          "",
          "### ページ一覧",
          "",
          "- [INFO — 地歌舞伎の入口](https://kabukiplus.com/jikabuki/info)",
          "- [地歌舞伎ニュース](https://kabukiplus.com/jikabuki/info/news)",
          "- [公演カレンダー](https://kabukiplus.com/jikabuki/info/events)",
          "- [全国の地歌舞伎団体](https://kabukiplus.com/jikabuki/info/groups)",
          "- [ヘルプ](https://kabukiplus.com/jikabuki/help)",
          "",
          "## 気良歌舞伎（公式サイト）",
          "",
          "URL: https://kabukiplus.com/kerakabuki",
          "",
          "岐阜県郡上市明宝気良の地歌舞伎。1988年を最後に途絶え、2005年に地元の若者が復活させた。",
          "定期公演は毎年9月第4土曜日（白山神社祭礼）。会場は気良座（1937年築の旧明方小学校の木造講堂。郡上市指定重要文化財）。入場無料・予約不要。",
          "KABUKI PLUS+ / JIKABUKI PLUS+ は気良歌舞伎がプロデュースしています（Produced by KERAKABUKI）。",
          "",
          "### ページ一覧",
          "",
          "- [気良歌舞伎 公式サイト](https://kabukiplus.com/kerakabuki)",
          "- [観劇ガイド](https://kabukiplus.com/kerakabuki/guide)",
          "- [PRESS](https://kabukiplus.com/kerakabuki/press)",
          "- [公演アーカイブ](https://kabukiplus.com/kerakabuki/archive)",
          "- [復活ストーリー](https://kabukiplus.com/kerakabuki/story)",
          "",
          "## AIアシスタント",
          "",
          "けらのすけ — 歌舞伎の「友達」AI。LINE・Webで歌舞伎の質問に回答します。",
          "歌舞伎の演目・用語・歴史・観劇マナーなど幅広い質問に対応。",
          "",
          "## 地歌舞伎とは",
          "",
          "岐阜県を中心に約200団体が活動する、地域住民による素人歌舞伎。",
          "江戸時代から続く伝統芸能で、各地の芝居小屋で上演される。",
          "プロの歌舞伎（大歌舞伎）とは異なり、地域の祭礼や奉納として演じられる。",
          "",
          "## お問い合わせ",
          "",
          "JIKABUKI×AI プロジェクトが運営しています。",
        ].join("\n"),
        { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" } }
      );
    }

    /* =====================================================
       0.3) WEBページ（フルページ）
    ===================================================== */
    if (path === "/") {
      return new Response(topPageHTML({ lang }), { headers: HTML_HEADERS });
    }

    /* ─── 301: KABUKI PLUS+ 旧URL → /kabuki/* ─── */
    if (path === "/navi") return new Response(null, { status: 301, headers: { "Location": "/kabuki/navi" } });

    /* ─── KABUKI PLUS+ 新URL: /kabuki/* ─── */
    if (path === "/kabuki") return new Response(null, { status: 301, headers: { "Location": (lang === "en" ? "/en" : "") + "/kabuki/navi" } });
    if (path === "/kabuki/help") return new Response(kabukiHelpPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), { headers: HTML_HEADERS });
    if (path === "/kabuki/navi") return new Response(naviPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), { headers: HTML_HEADERS });
    if (path === "/kabuki/navi/theater") return new Response(kangekinaviPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), { headers: HTML_HEADERS });
    if (path === "/kabuki/navi/manners") return new Response(mannersPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), { headers: HTML_HEADERS });
    if (path === "/kabuki/navi/yurai") return new Response(yuraiPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), { headers: HTML_HEADERS });
    /* ─── 旧URLの301リダイレクト（404解消） ─── */
    if (path === "/training/kakegoe") return new Response(null, { status: 301, headers: { "Location": `${lang === "en" ? "/en" : ""}/kabuki/dojo/training/kakegoe` } });
    if (path === "/enmoku-select") return new Response(null, { status: 301, headers: { "Location": `${lang === "en" ? "/en" : ""}/kabuki/navi/recommend` } });
    if (path === "/members") return new Response(null, { status: 301, headers: { "Location": "/jikabuki/gate" } });
    if (path === "/kabuki/navi/enmoku") return new Response(enmokuPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), { headers: HTML_HEADERS });
    /* ─── 演目詳細 SSR（SEO対応） ─── */
    if (path.startsWith("/kabuki/navi/enmoku/")) {
      const enmokuId = decodeURIComponent(path.replace("/kabuki/navi/enmoku/", "").split("?")[0].trim());
      let loadFailed = false;
      if (enmokuId) {
        const aliasKey = ENMOKU_ALIAS[enmokuId];
        if (aliasKey && aliasKey !== enmokuId) {
          return new Response(null, { status: 301, headers: { "Location": `${lang === "en" ? "/en" : ""}/kabuki/navi/enmoku/${encodeURIComponent(aliasKey)}` } });
        }
        try {
          let data = await loadEnmokuJson(env, enmokuId, lang);
          if (!data) {
            const catalog = await loadEnmokuCatalog(env);
            const entry = Array.isArray(catalog) && catalog.find(
              c => c.id === enmokuId || String(c.short || "") === String(enmokuId) || String(c.full || "") === String(enmokuId)
            );
            if (entry) data = await loadEnmokuJson(env, entry.id, lang) || await loadEnmokuJson(env, entry.short, lang);
          }
          if (data) {
            let relatedColumns = [];
            let glossaryTerms = [];
            let catalog = [];
            try {
              const [allCols, gTerms, cat] = await Promise.all([
                loadColumns(env).catch(() => []),
                loadGlossary(env).catch(() => []),
                loadEnmokuCatalog(env).catch(() => []),
              ]);
              relatedColumns = (allCols || []).filter(c => c.enmoku_id === enmokuId);
              glossaryTerms = gTerms || [];
              catalog = cat || [];
            } catch (_) {}
            return new Response(enmokuDetailSSR({ id: enmokuId, data, relatedColumns, glossaryTerms, catalog, lang }), {
              headers: { ...HTML_HEADERS, "Cache-Control": "public, max-age=3600, s-maxage=86400" }
            });
          }
        } catch (e) {
          loadFailed = true;
          console.error("enmoku SSR error:", String(e));
        }
      }
      // 読み込み例外は 503（検索インデックス脱落防止）、存在しない演目IDはソフト404を避けるため 404
      return new Response(enmokuPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), { status: loadFailed ? 503 : 404, headers: HTML_HEADERS });
    }
    /* ─── 用語辞典 SSR（SEO対応） ─── */
    if (path.startsWith("/kabuki/navi/glossary/term/")) {
      const termName = decodeURIComponent(path.replace("/kabuki/navi/glossary/term/", "").split("?")[0].trim());
      if (termName) {
        try {
          const rawTerms = await loadGlossary(env);
          const isEn = lang === "en";
          const term = rawTerms.find(t =>
            t.term === termName || t.id === termName || (isEn && t.term_en === termName)
          );
          // 日本語パスで英語term_enにマッチ → /en/ へ301リダイレクト（SEO canonical統一）
          if (!term && !isEn) {
            const enTerm = rawTerms.find(t => t.term_en === termName);
            if (enTerm) {
              return new Response(null, { status: 301, headers: { "Location": `/en/kabuki/navi/glossary/term/${encodeURIComponent(termName)}` } });
            }
          }
          if (term) {
            const allTerms = isEn ? rawTerms.map(t => ({
              ...t, term: t.term_en || t.term, category: t.category_en || t.category,
              desc: t.desc_en || t.desc,
            })) : rawTerms;
            const displayTerm = isEn ? { ...term, term: term.term_en || term.term, category: term.category_en || term.category, desc: term.desc_en || term.desc } : term;
            return new Response(glossaryTermSSR({ term: displayTerm, allTerms, lang }), {
              headers: { ...HTML_HEADERS, "Cache-Control": "public, max-age=3600, s-maxage=86400" }
            });
          }
        } catch (e) { console.error("glossary term SSR error:", String(e)); }
      }
      // 用語が見つからない場合は404（ソフト404防止）
      return new Response(glossaryPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), { status: 404, headers: HTML_HEADERS });
    }
    if (path.startsWith("/kabuki/navi/glossary/") && path !== "/kabuki/navi/glossary/") {
      const category = decodeURIComponent(path.replace("/kabuki/navi/glossary/", "").split("?")[0].trim());
      if (category) {
        try {
          const rawTerms = await loadGlossary(env);
          const isEn = lang === "en";
          const catTerms = rawTerms.filter(t =>
            t.category === category || (isEn && (t.category_en === category))
          );
          // 日本語パスで英語category_enにマッチ → /en/ へ301リダイレクト
          if (!catTerms.length && !isEn) {
            const enCatTerms = rawTerms.filter(t => t.category_en === category);
            if (enCatTerms.length) {
              return new Response(null, { status: 301, headers: { "Location": `/en/kabuki/navi/glossary/${encodeURIComponent(category)}` } });
            }
          }
          if (catTerms.length) {
            const displayTerms = isEn ? catTerms.map(t => ({
              ...t, term: t.term_en || t.term, category: t.category_en || t.category,
              desc: t.desc_en || t.desc,
            })) : catTerms;
            return new Response(glossaryCategorySSR({ category, terms: displayTerms, lang }), {
              headers: { ...HTML_HEADERS, "Cache-Control": "public, max-age=3600, s-maxage=86400" }
            });
          }
        } catch (e) { console.error("glossary cat SSR error:", String(e)); }
      }
      // カテゴリが見つからない場合は404（ソフト404防止）
      return new Response(glossaryPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), { status: 404, headers: HTML_HEADERS });
    }
    if (path === "/kabuki/navi/glossary") return new Response(glossaryPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), { headers: HTML_HEADERS });
    if (path === "/kabuki/navi/recommend" || path.startsWith("/kabuki/navi/recommend/")) return new Response(recommendPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), { headers: HTML_HEADERS });
    /* ─── コラム SSR（SEO対応） ─── */
    if (path === "/kabuki/navi/column") {
      const columns = await loadColumns(env);
      return new Response(columnListPageHTML({ columns, googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), {
        headers: { ...HTML_HEADERS, "Cache-Control": "public, max-age=3600, s-maxage=86400" }
      });
    }
    if (path.startsWith("/kabuki/navi/column/")) {
      const colId = decodeURIComponent(path.replace("/kabuki/navi/column/", "").split("?")[0].trim());
      if (colId) {
        try {
          const article = await loadColumnArticle(env, colId);
          if (article) {
            let relatedEnmoku = null;
            if (article.enmoku_id) {
              try {
                const catalog = await loadEnmokuCatalog(env);
                relatedEnmoku = Array.isArray(catalog) && catalog.find(c => c.id === article.enmoku_id);
              } catch (_) {}
            }
            return new Response(columnDetailSSR({ article, relatedEnmoku, lang }), {
              headers: { ...HTML_HEADERS, "Cache-Control": "public, max-age=3600, s-maxage=86400" }
            });
          }
        } catch (e) { console.error("column SSR error:", String(e)); }
      }
      // フォールバック: 一覧ページ
      const columns = await loadColumns(env);
      return new Response(columnListPageHTML({ columns, googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), { headers: HTML_HEADERS });
    }
    if (path === "/kabuki/live") return new Response(await livePageHTML(env, { lang }), { headers: HTML_HEADERS });
    if (path === "/kabuki/live/news") return new Response(newsPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), { headers: HTML_HEADERS });
    if (path === "/kabuki/reco") return new Response(mypagePageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), { headers: HTML_HEADERS });
    /* ─── 公開プロフィール /reco/{userId} ─── */
    {
      const recoMatch = path.match(/^\/reco\/([^/]+)$/);
      if (recoMatch) {
        const recoUserId = decodeURIComponent(recoMatch[1]);
        try {
          const raw = await env.CHAT_HISTORY.get(`userdata:${recoUserId}`);
          if (!raw) {
            return new Response(recoProfilePageHTML(null), { headers: HTML_HEADERS });
          }
          const userData = JSON.parse(raw);
          const profile = userData.profile || {};
          if (!profile.is_public) {
            return new Response(recoProfilePageHTML(null), { headers: HTML_HEADERS });
          }
          const entries = (userData.theater_log && userData.theater_log.entries) || [];
          const profileData = {
            is_public: true,
            userId: recoUserId,
            display_name: profile.display_name || "",
            avatar_url: profile.avatar_url || "",
            favorite_actors: userData.favorite_actors || [],
            entries: entries.slice(0, 20).map(e => ({
              date: e.date,
              venue_name: e.venue_name,
              venue_id: e.venue_id,
              performance_title: e.performance_title,
              play_titles: e.play_titles,
              viewing_type: e.viewing_type,
              media_title: e.media_title,
              image_url: e.image_url,
              /* memo は除外 */
            })),
            total_count: entries.length,
          };
          return new Response(recoProfilePageHTML(profileData), { headers: { ...HTML_HEADERS, "Cache-Control": "public, max-age=300" } });
        } catch (e) {
          return new Response(recoProfilePageHTML(null), { headers: HTML_HEADERS });
        }
      }
    }
    if (path === "/kabuki/dojo") return new Response(dojoPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), { headers: HTML_HEADERS });
    if (path === "/kabuki/dojo/maker") return new Response(makerPageHTML({ lang }), { headers: HTML_HEADERS });
    if (path === "/kabuki/dojo/quiz") return new Response(quizPageHTML({ lang }), { headers: HTML_HEADERS });
    if (path === "/kabuki/dojo/training") return new Response(null, { status: 301, headers: { "Location": "/kabuki/dojo" } });
    if (path === "/kabuki/dojo/training/kakegoe") return new Response(kakegoePageHTML({ lang }), { headers: HTML_HEADERS });
    if (path === "/kabuki/dojo/training/kakegoe/editor") return new Response(kakegoeEditorHTML(), { headers: HTML_HEADERS });
    if (path === "/kabuki/dojo/training/serifu") return new Response(serifuMenuPageHTML({ lang }), { headers: HTML_HEADERS });
    if (path === "/kabuki/dojo/training/serifu/editor") return new Response(serifuEditorHTML(), { headers: HTML_HEADERS });
    {
      const serifuMatch = path.match(/^\/kabuki\/dojo\/training\/serifu\/([a-z_]+)$/);
      if (serifuMatch && SERIFU_MENU.some(m => m.id === serifuMatch[1])) {
        return new Response(serifuPageHTML({ lang, serifuId: serifuMatch[1] }), { headers: { ...HTML_HEADERS, "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate", "Pragma": "no-cache", "Expires": "0" } });
      }
    }

    /* ─── けらのすけに聞く（Webチャット） ─── */
    if (path === "/kabuki/chat") return new Response(chatPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "", lang }), { headers: HTML_HEADERS });

    /* ─── 気良歌舞伎 公式LP ─── */
    if (path === "/kerakabuki" || path === "/jikabuki/gate/kera/official") return new Response(keraOfficialPageHTML(), { headers: HTML_HEADERS });
    if (path === "/jikabuki/gate/kera/story") return new Response(null, { status: 301, headers: { "Location": "/kerakabuki/story" } });

    /* ─── /kerakabuki/* 気良歌舞伎専用サブページ ─── */
    if (path === "/kerakabuki/story" || path.startsWith("/kerakabuki/story/") || path.startsWith("/jikabuki/gate/kera/story/")) return new Response(storyPageHTML(path), { headers: HTML_HEADERS });
    if (path === "/kerakabuki/kawaraban" || path === "/jikabuki/gate/kera/kawaraban") return new Response(null, { status: 301, headers: { "Location": "/kerakabuki/press#kawaraban" } });
    if (path === "/kerakabuki/press" || path === "/jikabuki/gate/kera/press") return new Response(pressPageHTML(), { headers: HTML_HEADERS });
    if (path === "/kerakabuki/guide" || path === "/jikabuki/gate/kera/guide") return new Response(keraGuidePageHTML(), { headers: HTML_HEADERS });
    // 当日の演目解説。登録も何も要らずに読める（当日QRの飛び先）
    if (path === "/kerakabuki/kaisetsu" || path === "/jikabuki/gate/kera/kaisetsu") {
      return new Response(kaisetsuPageHTML(), { headers: HTML_HEADERS });
    }
    // 公演案内の受け取り方法（登録専用・恒久ページ）。はがき・芳名帳・受付の共通導線
    if (path === "/kerakabuki/annai" || path === "/jikabuki/gate/kera/annai") {
      return new Response(annaiPageHTML(), { headers: HTML_HEADERS });
    }
    // ポストカードQRの着地ページ（/pc は短縮パス。スキャン数の計測を兼ねる）
    if (path === "/kerakabuki/pc") {
      try { await bumpPcVisit(env, ctx); } catch (e) { console.error("pc visit count:", e); }
      return new Response(postcardPageHTML(), { headers: { ...HTML_HEADERS, "Cache-Control": "public, max-age=300" } });
    }
    if (path === "/kerakabuki/archive" || path === "/jikabuki/gate/kera/archive") return new Response(keraArchivePageHTML(), { headers: HTML_HEADERS });
    if (path === "/kerakabuki/nft" || path === "/jikabuki/gate/kera/nft") return new Response(nftGuidePageHTML(), { headers: HTML_HEADERS });
    if (path === "/jikabuki/gate/kera/performance") return new Response(null, { status: 302, headers: { "Location": "/jikabuki/gate/kera" } });
    const kwGateMatch = path.match(/^\/kerakabuki\/kawaraban\/pdf\/(\d{2})$/) || path.match(/^\/jikabuki\/gate\/kera\/kawaraban\/pdf\/(\d{2})$/);
    if (kwGateMatch) {
      try {
        let obj = await env.CONTENT_BUCKET.get(`kawaraban/kawaraban-${kwGateMatch[1]}.pdf`);
        let contentType = "application/pdf";
        let filename = `kawaraban-${kwGateMatch[1]}.pdf`;
        if (!obj) {
          obj = await env.CONTENT_BUCKET.get(`kawaraban/kawaraban-${kwGateMatch[1]}.png`);
          if (obj) { contentType = "image/png"; filename = `kawaraban-${kwGateMatch[1]}.png`; }
        }
        if (!obj) return new Response("Not found", { status: 404 });
        return new Response(obj.body, { headers: { "Content-Type": contentType, "Content-Disposition": `inline; filename="${filename}"`, "Cache-Control": "public, max-age=86400" } });
      } catch (e) { return new Response("Error: " + e.message, { status: 500 }); }
    }

    /* ─── JIKABUKI GATE トップ（団体一覧） ─── */
    if (path === "/jikabuki/gate") {
      const gateList = await loadGateGroups(env);
      const defaultGroupsMap = {};
      for (const entry of gateList) {
        const g = await getGroup(env, entry.id);
        if (g) defaultGroupsMap[entry.id] = g;
      }
      return new Response(gateTopPageHTML(gateList, defaultGroupsMap, { googleClientId: env.GOOGLE_CLIENT_ID || "" }), { headers: { ...HTML_HEADERS, "Cache-Control": "no-cache, max-age=0" } });
    }

    /* ─── JIKABUKI GATE 各団体ページ ─── */
    {
      const gateMatch = path.match(/^\/jikabuki\/gate\/([a-zA-Z0-9_-]+)$/);
      if (gateMatch) {
        const gateId = gateMatch[1];
        try {
          const gateGroupsReg = await loadGateGroups(env);
          if (!gateGroupsReg.some(g => g.id === gateId)) {
            return new Response(pageShell({
              title: "GATE",
              subtitle: "団体が見つかりません",
              bodyHTML: `<div class="empty-state">指定された団体は登録されていません。</div>`,
              brand: "jikabuki",
              activeNav: "gate",
            }), { headers: HTML_HEADERS });
          }
          const group = await getGroup(env, gateId);
          let r2Links = {};
          let r2Pref = "";
          try {
            const r2Obj = await env.CONTENT_BUCKET.get("jikabuki_groups.json");
            if (r2Obj) {
              const r2Data = await r2Obj.json();
              const r2Group = (r2Data.groups || []).find(g => g.name === (group && group.name));
              if (r2Group) {
                r2Links = r2Group.links || {};
                r2Pref = r2Group.prefecture || "";
              }
            }
          } catch (_) {}
          const gateGroupsList = [];
          for (const gg of gateGroupsReg) {
            const gData = await getGroup(env, gg.id);
            gateGroupsList.push({ id: gg.id, name: gg.name, prefecture: gData ? (gData.prefecture || "") : "" });
          }
          const effectivePrefecture = (group && group.prefecture) || r2Pref;
          const html = gatePageHTML(group, {
            links: r2Links,
            prefecture: effectivePrefecture,
            gateGroups: gateGroupsList,
            currentGroupId: gateId,
            googleClientId: env.GOOGLE_CLIENT_ID || "",
          });
          return new Response(html, { headers: { ...HTML_HEADERS, "Cache-Control": "no-cache, max-age=0" } });
        } catch (e) {
          return new Response("Error: " + e.message, { status: 500 });
        }
      }
    }

    /* ─── JIKABUKI INFO/BASE 新URL ─── */
    if (path === "/jikabuki/help") return new Response(jikabukiHelpPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "" }), { headers: HTML_HEADERS });
    if (path === "/jikabuki/info/news") return new Response(infoNewsPageHTML(), { headers: HTML_HEADERS });
    if (path === "/jikabuki/info/groups") return new Response(infoGroupsPageHTML(), { headers: HTML_HEADERS });
    if (path === "/jikabuki/info/events" || path === "/jikabuki/info/calendar") return new Response(infoEventsPageHTML(), { headers: HTML_HEADERS });
    if (path === "/jikabuki/info/theaters") return new Response(infoTheatersPageHTML(), { headers: HTML_HEADERS });
    if (path === "/jikabuki/base/theaters") return new Response(theaterEditorPageHTML(), { headers: HTML_HEADERS });
    if (path === "/jikabuki/base/onboarding") return new Response(groupOnboardingPageHTML(), { headers: HTML_HEADERS });
    if (path === "/jikabuki/base/delete-request") {
      const gid = url.searchParams.get("group") || "";
      const group = gid ? await getGroup(env, gid) : null;
      return new Response(groupDeleteRequestPageHTML({
        groupId: gid,
        groupName: group ? (group.name || gid) : gid,
        googleClientId: env.GOOGLE_CLIENT_ID || "",
      }), { headers: HTML_HEADERS });
    }
    if (path === "/jikabuki/base/scripts") {
      let sharedScripts = [];
      try {
        const groups = await listGroups(env);
        for (const grp of groups) {
          const gid = grp.group_id;
          const seen = new Set();
          const kvRaw = await env.CHAT_HISTORY.get(`group_scripts:${gid}`);
          const kvData = kvRaw ? JSON.parse(kvRaw) : { scripts: [] };
          for (const s of kvData.scripts) {
            if (s.visibility === "shared") {
              seen.add(s.id);
              sharedScripts.push({ id: s.id, group_id: gid, group_name: grp.name, title: s.title || s.id, play: s.play || "", type: s.type || "text", perf_date: s.perf_date || "", perf_venue: s.perf_venue || "" });
            }
          }
          const listed = await env.CONTENT_BUCKET.list({ prefix: `scripts/${gid}/` });
          for (const obj of (listed.objects || [])) {
            const fn = obj.key.replace(`scripts/${gid}/`, "");
            if (!fn.endsWith(".json")) continue;
            const id = fn.replace(".json", "");
            if (seen.has(id)) continue;
            try {
              const raw = await env.CONTENT_BUCKET.get(obj.key);
              if (raw) {
                const script = JSON.parse(await raw.text());
                if (script.visibility === "shared") sharedScripts.push({ id, group_id: gid, group_name: grp.name, title: script.title || id, play: script.play || "", type: "json" });
              }
            } catch (e) { /* skip */ }
          }
        }
      } catch (e) { console.error("Shared scripts error:", e); }
      return new Response(sharedScriptsPageHTML(sharedScripts), { headers: HTML_HEADERS });
    }
    if (path === "/jikabuki/base/db") return new Response(null, { status: 302, headers: { "Location": "/jikabuki/base" } });

    if (path === "/project") {
      return new Response(projectPageHTML({ lang }), { headers: HTML_HEADERS });
    }

    if (path === "/join") {
      const contactUrl = env.JOIN_CONTACT_URL || "/jikabuki/gate/kera";
      const html = joinPageHTML({
        siteName: "KABUKI PLUS+",
        projectName: "気良歌舞伎×AIプロジェクト",
        contactUrl,
      });
      return new Response(html, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "public, max-age=300",
        },
      });
    }

    if (path === "/feedback") {
      const formUrl = env.FEEDBACK_FORM_URL || "https://example.com/feedback-form";
      const html = feedbackPageHTML({
        siteName: "KABUKI PLUS+",
        projectName: "気良歌舞伎×AIプロジェクト",
        formUrl,
        backUrl: "/project",
      });
      return new Response(html, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "public, max-age=300",
        },
      });
    }

    if (path === "/architecture") {
      return new Response(architecturePageHTML(), { headers: HTML_HEADERS });
    }

    // ═══════ 認証ルート ═══════
    if (path === "/auth/line") {
      return lineLoginRedirect(env, request);
    }
    if (path === "/auth/line/callback") {
      return await lineLoginCallback(request, env);
    }

    if (path === "/jikabuki/base") {
      return new Response(baseHubPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "" }), { headers: HTML_HEADERS });
    }

    if (path === "/jikabuki/info") {
      return new Response(infoHubPageHTML(), { headers: HTML_HEADERS });
    }

    if (path === "/jikabuki/labo") {
      return new Response(laboHubPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "" }), { headers: HTML_HEADERS });
    }
    if (path === "/jikabuki/labo/enmoku") {
      return new Response(laboEnmokuPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "" }), { headers: HTML_HEADERS });
    }
    if (path === "/jikabuki/labo/glossary") {
      return new Response(laboGlossaryPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "" }), { headers: HTML_HEADERS });
    }
    if (path === "/jikabuki/labo/quiz") {
      return new Response(laboQuizPageHTML({ googleClientId: env.GOOGLE_CLIENT_ID || "" }), { headers: HTML_HEADERS });
    }
    if (path === "/jikabuki/labo/gate") {
      return new Response(gateEditorListPageHTML(await loadGateGroups(env)), { headers: HTML_HEADERS });
    }
    {
      const laboGateMatch = path.match(/^\/jikabuki\/labo\/gate\/([a-zA-Z0-9_-]+)$/);
      if (laboGateMatch) {
        return new Response(gateEditorPageHTML(laboGateMatch[1], "labo"), { headers: HTML_HEADERS });
      }
    }

    if (path === "/jikabuki") {
      return new Response(null, { status: 302, headers: { "Location": "/?brand=jikabuki" } });
    }

    /* =====================================================
       0.5) 団体ページ（JIKABUKI PLUS+ マルチテナント）
    ===================================================== */
    if (path.startsWith("/groups/kira")) {
      const newPath = path.replace("/groups/kira", "/groups/kera");
      return new Response(null, { status: 301, headers: { "Location": newPath } });
    }

    const groupGateEditMatch = path.match(/^\/groups\/([a-zA-Z0-9_-]+)\/gate-edit$/);
    if (groupGateEditMatch) {
      return new Response(gateEditorPageHTML(groupGateEditMatch[1], "base"), { headers: HTML_HEADERS });
    }

    const groupPerfMatch = path.match(/^\/groups\/([a-zA-Z0-9_-]+)\/performances$/);
    if (groupPerfMatch) {
      const group = await getGroup(env, groupPerfMatch[1]);
      return new Response(groupPerformancePageHTML(group), { headers: HTML_HEADERS });
    }

    const groupRecordsMatch = path.match(/^\/groups\/([a-zA-Z0-9_-]+)\/records$/);
    if (groupRecordsMatch) {
      const group = await getGroup(env, groupRecordsMatch[1]);
      return new Response(groupRecordsPageHTML(group, env.GOOGLE_CLIENT_ID || ""), { headers: HTML_HEADERS });
    }

    const groupEnmokuSelectMatch = path.match(/^\/groups\/([a-zA-Z0-9_-]+)\/enmoku-select$/);
    if (groupEnmokuSelectMatch) {
      const group = await getGroup(env, groupEnmokuSelectMatch[1]);
      return new Response(groupEnmokuSelectPageHTML(group, env.GOOGLE_CLIENT_ID || ""), { headers: HTML_HEADERS });
    }

    const groupActorsMatch = path.match(/^\/groups\/([a-zA-Z0-9_-]+)\/actors$/);
    if (groupActorsMatch) {
      const group = await getGroup(env, groupActorsMatch[1]);
      return new Response(groupActorsPageHTML(group, env.GOOGLE_CLIENT_ID || ""), { headers: HTML_HEADERS });
    }

    const groupNotesMatch = path.match(/^\/groups\/([a-zA-Z0-9_-]+)\/notes$/);
    if (groupNotesMatch) {
      const group = await getGroup(env, groupNotesMatch[1]);
      return new Response(groupNotesPageHTML(group), { headers: HTML_HEADERS });
    }

    const groupScriptViewMatch = path.match(/^\/groups\/([a-zA-Z0-9_-]+)\/scripts\/([^/]+)$/);
    if (groupScriptViewMatch) {
      const gid = groupScriptViewMatch[1];
      const sid = decodeURIComponent(groupScriptViewMatch[2]);
      const group = await getGroup(env, gid);
      const kvRaw = await env.CHAT_HISTORY.get(`group_scripts:${gid}`);
      const kvData = kvRaw ? JSON.parse(kvRaw) : { scripts: [] };
      const meta = kvData.scripts.find(s => s.id === sid);
      if (meta && meta.type === "text") {
        let content = "";
        try {
          const obj = await env.CONTENT_BUCKET.get(`scripts/${gid}/${meta.filename}`);
          if (obj) content = await obj.text();
        } catch (e) { console.error("Script load error:", e); }
        return new Response(groupScriptTextViewerHTML(group, meta, content), { headers: HTML_HEADERS });
      }
      if (meta && meta.type === "pdf") {
        return new Response(groupScriptPdfViewerHTML(group, meta), { headers: HTML_HEADERS });
      }
      let script = null;
      try {
        const fn = meta ? meta.filename : `${sid}.json`;
        const obj = await env.CONTENT_BUCKET.get(`scripts/${gid}/${fn}`);
        if (obj) script = JSON.parse(await obj.text());
      } catch (e) { console.error("Script load error:", e); }
      return new Response(groupScriptViewerPageHTML(group, script), { headers: HTML_HEADERS });
    }

    const groupScriptListMatch = path.match(/^\/groups\/([a-zA-Z0-9_-]+)\/scripts\/?$/);
    if (groupScriptListMatch) {
      const gid = groupScriptListMatch[1];
      const group = gid === "labo"
        ? { group_id: "labo", name: "LABO 台本共有", tagline: "LABOエディターが管理する共有台本" }
        : await getGroup(env, gid);
      let scripts = [];
      try {
        const kvRaw = await env.CHAT_HISTORY.get(`group_scripts:${gid}`);
        const kvData = kvRaw ? JSON.parse(kvRaw) : { scripts: [] };
        const listed = await env.CONTENT_BUCKET.list({ prefix: `scripts/${gid}/` });
        const r2Only = (listed.objects || []).filter(o => {
          const fn = o.key.replace(`scripts/${gid}/`, "");
          return fn.endsWith(".json") && !kvData.scripts.some(s => s.filename === fn);
        }).map(o => {
          const fn = o.key.replace(`scripts/${gid}/`, "");
          const id = fn.replace(".json", "");
          return { id, title: id, type: "json" };
        });
        scripts = [...kvData.scripts, ...r2Only];
      } catch (e) { console.error("Script list error:", e); }
      return new Response(groupScriptListPageHTML(group, scripts), { headers: HTML_HEADERS });
    }

    const groupTrainingMatch = path.match(/^\/groups\/([a-zA-Z0-9_-]+)\/training$/);
    if (groupTrainingMatch) {
      const group = await getGroup(env, groupTrainingMatch[1]);
      return new Response(groupTrainingPageHTML(group), { headers: HTML_HEADERS });
    }

    const groupScheduleMatch = path.match(/^\/groups\/([a-zA-Z0-9_-]+)\/schedule$/);
    if (groupScheduleMatch) {
      const group = await getGroup(env, groupScheduleMatch[1]);
      return new Response(groupSchedulePageHTML(group), { headers: HTML_HEADERS });
    }

    const groupAccountingMatch = path.match(/^\/groups\/([a-zA-Z0-9_-]+)\/accounting$/);
    if (groupAccountingMatch) {
      const group = await getGroup(env, groupAccountingMatch[1]);
      return accountingResponse(new Response(request.method === "HEAD" ? null : groupAccountingPageHTML(group), { headers: HTML_HEADERS }));
    }

    /* /groups/:groupId/invite/:token → 招待リンクランディングページ */
    const groupInviteMatch = path.match(/^\/groups\/([a-zA-Z0-9_-]+)\/invite\/([a-zA-Z0-9_-]+)$/);
    if (groupInviteMatch) {
      const invGid = groupInviteMatch[1];
      const invToken = groupInviteMatch[2];
      const group = await getGroup(env, invGid);

      if (!group || group.invite_token !== invToken) {
        return new Response(groupInvitePageHTML(group, invToken, "invalid"), { headers: HTML_HEADERS });
      }

      const session = await getSession(request, env);
      if (!session) {
        return new Response(groupInvitePageHTML(group, invToken, "login"), { headers: HTML_HEADERS });
      }

      // ログイン済み → 自動参加してBASEへリダイレクト
      const members = await loadGroupMembers(env, invGid);
      if (!members.some(m => m.userId === session.userId)) {
        await approveGroupMember(env, invGid, session.userId, session.displayName || "", session.pictureUrl || "");
      }
      return new Response(null, { status: 302, headers: { Location: "/jikabuki/base" } });
    }

    /* /groups/:groupId/members → メンバー管理専用ページ */
    const groupMembersMatch = path.match(/^\/groups\/([a-zA-Z0-9_-]+)\/members$/);
    if (groupMembersMatch) {
      const group = await getGroup(env, groupMembersMatch[1]);
      return new Response(groupMembersPageHTML(group), { headers: HTML_HEADERS });
    }

    /* /groups/:groupId → メンバーはBASEハブ、それ以外はGATEへ */
    const groupSiteMatch = path.match(/^\/groups\/([a-zA-Z0-9_-]+)\/?$/);
    if (groupSiteMatch) {
      const gsGid = groupSiteMatch[1];
      try {
        const session = await getSession(request, env);
        if (session) {
          const members = await loadGroupMembers(env, gsGid);
          const isMember = members.some(m => m.userId === session.userId);
          const isMaster = await checkIsMaster(env, session.userId);
          if (isMember || isMaster) {
            return new Response(null, { status: 302, headers: { Location: "/jikabuki/base" } });
          }
        }
      } catch (_) {}
      return new Response(null, { status: 302, headers: { Location: `/jikabuki/gate/${gsGid}` } });
    }

    /* =====================================================
       0.4) 認証 API
    ===================================================== */
    if (path === "/api/auth/google" && request.method === "POST") {
      return corsResponse(request, await verifyGoogleToken(request, env));
    }
    if (path === "/api/auth/me") {
      return corsResponse(request, await authMe(request, env));
    }
    if (path === "/api/auth/logout" && request.method === "POST") {
      return corsResponse(request, await destroySession(request, env));
    }
    if (path === "/api/auth/migrate" && request.method === "POST") {
      return corsResponse(request, await migrateUserData(request, env));
    }
    if (path === "/api/userdata" && request.method === "GET") {
      return corsResponse(request, await getUserData(request, env));
    }
    if (path === "/api/userdata" && request.method === "PUT") {
      return corsResponse(request, await putUserData(request, env, ctx));
    }

    /* ─── 公開プロフィールAPI: /api/reco/{userId} ─── */
    {
      const recoApiMatch = path.match(/^\/api\/reco\/([^/]+)$/);
      if (recoApiMatch && request.method === "GET") {
        const recoUserId = decodeURIComponent(recoApiMatch[1]);
        try {
          const raw = await env.CHAT_HISTORY.get(`userdata:${recoUserId}`);
          if (!raw) {
            return corsResponse(request, jsonResponse({ error: "User not found" }, 404));
          }
          const userData = JSON.parse(raw);
          const profile = userData.profile || {};
          if (!profile.is_public) {
            return corsResponse(request, jsonResponse({ error: "Profile is private" }, 403));
          }
          const entries = (userData.theater_log && userData.theater_log.entries) || [];
          const resp = jsonResponse({
            display_name: profile.display_name || "",
            avatar_url: profile.avatar_url || "",
            favorite_actors: userData.favorite_actors || [],
            entries: entries.slice(0, 20).map(e => ({
              date: e.date,
              venue_name: e.venue_name,
              venue_id: e.venue_id,
              performance_title: e.performance_title,
              play_titles: e.play_titles,
              viewing_type: e.viewing_type,
              media_title: e.media_title,
              image_url: e.image_url,
            })),
            total_count: entries.length,
          });
          const h = new Headers(resp.headers);
          h.set("Cache-Control", "public, max-age=300");
          return corsResponse(request, new Response(resp.body, { status: 200, headers: h }));
        } catch (e) {
          return corsResponse(request, jsonResponse({ error: "Server error" }, 500));
        }
      }
    }

    /* ─── コミュニティフィードAPI: /api/community/feed ─── */
    if (path === "/api/community/feed" && request.method === "GET") {
      try {
        const raw = await env.CHAT_HISTORY.get("community_feed_index");
        const data = raw ? JSON.parse(raw) : { v: 1, entries: [], updated_at: "" };
        const resp = jsonResponse(data);
        const h = new Headers(resp.headers);
        h.set("Cache-Control", "public, max-age=60");
        return corsResponse(request, new Response(resp.body, { status: 200, headers: h }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: "Server error" }, 500));
      }
    }

    /* =====================================================
       0.4) AI歌舞伎メーカー API（名台詞変換・利用回数集計・名乗り帳）
    ===================================================== */
    if (path === "/api/maker" && request.method === "POST") {
      return handleMakerAPI(request, env);
    }
    if (path === "/api/maker/stats" && request.method === "GET") {
      return handleMakerStatsAPI(env);
    }
    if (path === "/api/maker/archive" && request.method === "GET") {
      return handleMakerArchiveGet(env);
    }
    if (path === "/api/maker/archive" && request.method === "POST") {
      return handleMakerArchivePost(request, env);
    }

    /* =====================================================
       0.5) Web チャット API（けらのすけに聞く）
    ===================================================== */
    if (path === "/api/chat" && request.method === "POST") {
      try {
        const body = await request.json();
        const message = (body.message || "").trim();
        const sid = (body.sessionId || "").trim();
        const chatLang = body.lang || "ja";
        const chatBrand = body.brand || "kabuki-plus";
        if (!message || !sid) {
          return corsResponse(request, jsonResponse({ error: "message and sessionId required" }, 400));
        }
        if (message.length > 500) {
          return corsResponse(request, jsonResponse({ error: "message too long" }, 400));
        }
        // 公演情報・チケット・アクセス・料金 → KABUKI LIVE誘導（ハルシネ防止）
        // ただし気良/地歌舞伎関連はFAQデータがあるのでリダイレクトしない
        const isJikabukiMsg = /気良|けら|地歌舞伎|地芝居|農村歌舞伎|郡上/.test(message);
        if (!isJikabukiMsg && /公演|スケジュール|チケット|日程|今月.*歌舞伎|来月.*歌舞伎|上演中|アクセス|行き方|料金|値段|席|座席|performanc|schedule|ticket|show.*playing|what.*on|access|how.*get.*to|price|seat/i.test(message)) {
          const liveReply = chatLang === "en"
            ? "Check out the latest performance schedule on KABUKI LIVE!\n→ https://kabukiplus.com/kabuki/live"
            : "公演情報はKABUKI LIVEでわかるよ！\n最新の公演スケジュールをチェックしてね😊\n→ https://kabukiplus.com/kabuki/live";
          return corsResponse(request, jsonResponse({ reply: liveReply, sessionId: sid }));
        }

        // 役者・俳優 → 歌舞伎名鑑誘導（ハルシネ防止）
        const ACTOR_FAMILY_RE = /市川|坂東|尾上|中村|片岡|松本|澤村|河原崎|嵐|實川|岩井|萬屋|成駒屋|音羽屋|成田屋|播磨屋|高麗屋|松嶋屋|大和屋|中村屋|Ichikawa|Bando|Onoe|Nakamura|Kataoka|Matsumoto|Sawamura|Ebizo|Danjuro|Ennosuke|Kichiemon|Baiko/i;
        if (ACTOR_FAMILY_RE.test(message) && /について|って誰|って何|とは|教えて|プロフィール|経歴|who is|about|profile|tell me/i.test(message)) {
          const actorReply = chatLang === "en"
            ? "For kabuki actor profiles, check out the official directory!\n・Kabuki-Bito Actor Profiles: https://www.kabuki-bito.jp/actors/"
            : "歌舞伎俳優のプロフィールは歌舞伎名鑑で詳しく見られるよ！\n\n歌舞伎美人 俳優名鑑\nhttps://www.kabuki-bito.jp/actors/";
          return corsResponse(request, jsonResponse({ reply: actorReply, sessionId: sid }));
        }

        // おすすめ演目 → KABUKI NAVI誘導
        if ((/おすすめ|オススメ|お薦め|初心者/.test(message) && /演目|歌舞伎|見|観/.test(message)) || /recommend|suggest.*kabuki|beginner.*kabuki|kabuki.*beginner|best.*kabuki|what.*watch|what.*see/i.test(message)) {
          const recReply = chatLang === "en"
            ? "Find the perfect kabuki play for you on KABUKI NAVI!\n→ https://kabukiplus.com/kabuki/navi/recommend"
            : "おすすめ演目はKABUKI NAVIで診断できるよ！\nあなたにぴったりの演目を見つけてね😊\n→ https://kabukiplus.com/kabuki/navi/recommend";
          return corsResponse(request, jsonResponse({ reply: recReply, sessionId: sid }));
        }

        const sourceKey = `web:${sid}`;
        const ctxResult = await buildKabukiContext(env, message).catch((e) => {
          console.error("chat API buildKabukiContext error:", String(e));
          return { context: null, enmokuNotFound: false };
        });
        const aiContext = ctxResult?.context ?? ctxResult; // backward compat
        // 演目データベースに未登録 → Geminiを通さず即応答（ハルシネ防止）
        if (ctxResult?.enmokuNotFound) {
          const notFoundReply = chatLang === "en"
            ? "Sorry, I don't have detailed info on this play yet 🙏\nYou can look it up here:\n・Kabuki-Bito (Shochiku official): https://www.kabuki-bito.jp/play/\n・Cultural Digital Library: https://www2.ntj.jac.go.jp/dglib/"
            : "まだけらのすけのデータベースに解説がないんだ🙏\n以下のサイトで詳しく調べられるよ！\n\n歌舞伎美人（松竹公式）\nhttps://www.kabuki-bito.jp/play/\n\n文化デジタルライブラリー（国立劇場）\nhttps://www2.ntj.jac.go.jp/dglib/";
          return corsResponse(request, jsonResponse({ reply: notFoundReply, sessionId: sid }));
        }
        const aiReply = await Promise.race([
          keraAIv2(env, sourceKey, message, aiContext, { webMode: true, lang: chatLang, brand: chatBrand }),
          new Promise(resolve => setTimeout(() => { console.error("chat API keraAIv2 timeout (25s)"); resolve(null); }, 25000)),
        ]);
        if (aiReply) {
          return corsResponse(request, jsonResponse({ reply: aiReply, sessionId: sid }));
        }
        return corsResponse(request, jsonResponse({ error: t("chat.error_api", chatLang) }, 503));
      } catch (e) {
        console.error("chat API error:", String(e));
        return corsResponse(request, jsonResponse({ error: "Server error" }, 500));
      }
    }
    if (path === "/api/chat/history" && request.method === "GET") {
      const sid = url.searchParams.get("sessionId") || "";
      if (!sid) {
        return corsResponse(request, jsonResponse({ history: [] }));
      }
      const history = await loadConversationHistory(env, `web:${sid}`);
      return corsResponse(request, jsonResponse({ history }));
    }
    if (path === "/api/chat/reset" && request.method === "POST") {
      try {
        const body = await request.json();
        const sid = (body.sessionId || "").trim();
        if (sid) {
          await env.CHAT_HISTORY.delete(`conv:web:${sid}`);
        }
        return corsResponse(request, jsonResponse({ ok: true }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ ok: true }));
      }
    }

    // 気良歌舞伎 案内方法の登録（ポストカード着地ページ / 芳名帳QR から）
    if (path === "/api/kera/notify" && request.method === "POST") {
      return corsResponse(request, await registerKeraNotify(request, env, ctx));
    }
    if (path === "/api/kera/notify/list" && request.method === "GET") {
      const session = await getSession(request, env);
      if (!session) return corsResponse(request, jsonResponse({ error: "Unauthorized" }, 401));
      if (!(await checkIsMaster(env, session.userId))) {
        return corsResponse(request, jsonResponse({ error: "マスター権限が必要です" }, 403));
      }
      return corsResponse(request, jsonResponse(await listKeraNotify(env)));
    }

    // エディター権限 API
    if (path === "/api/editor/request" && request.method === "POST") {
      const editorReqRes = await requestEditorAccess(request, env);
      const editorReqData = await editorReqRes.clone().json().catch(() => ({}));
      if (editorReqData.ok && editorReqData.status === "requested" && env.RESEND_API_KEY) {
        const displayName = editorReqData.displayName || "（名前未取得）";
        const email = editorReqData.email || "（メール未取得）";
        ctx.waitUntil(
          fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${env.RESEND_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: "onboarding@resend.dev",
              to: ["kerakabuki@gmail.com"],
              subject: `【JIKABUKI】エディター権限の申請が届きました — ${displayName}`,
              html: `
                <h2>エディター権限の申請が届きました</h2>
                <table style="border-collapse:collapse;font-size:14px;">
                  <tr><td style="padding:4px 12px 4px 0;color:#666;">申請者</td><td><strong>${displayName}</strong></td></tr>
                  <tr><td style="padding:4px 12px 4px 0;color:#666;">メール</td><td>${email}</td></tr>
                  <tr><td style="padding:4px 12px 4px 0;color:#666;">申請日時</td><td>${new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}</td></tr>
                </table>
                <p style="margin-top:16px;">
                  <a href="https://kabukiplus.com/jikabuki/labo" style="display:inline-block;padding:10px 20px;background:#c5a255;color:#fff;text-decoration:none;border-radius:6px;">申請を確認・承認する（LABOへ）</a>
                </p>
              `,
            }),
          }).then(r => r.json()).then(j => console.log("Resend editor request:", JSON.stringify(j))).catch(e => console.error("Resend editor request error:", e))
        );
      }
      return corsResponse(request, editorReqRes);
    }
    if (path === "/api/editor/list") {
      const session = await getSession(request, env);
      if (!session) return corsResponse(request, jsonResponse({ error: "Unauthorized" }, 401));
      const isMasterList = await checkIsMaster(env, session.userId);
      if (!isMasterList) return corsResponse(request, jsonResponse({ error: "マスター権限が必要です" }, 403));
      return corsResponse(request, await listEditorRequests(request, env));
    }
    if (path === "/api/editor/approve" && request.method === "POST") {
      const session = await getSession(request, env);
      if (!session) return corsResponse(request, jsonResponse({ error: "Unauthorized" }, 401));
      const isMasterApprove = await checkIsMaster(env, session.userId);
      if (!isMasterApprove) return corsResponse(request, jsonResponse({ error: "マスター権限が必要です" }, 403));
      return corsResponse(request, await approveEditor(request, env));
    }
    if (path === "/api/editor/revoke" && request.method === "POST") {
      const session = await getSession(request, env);
      if (!session) return corsResponse(request, jsonResponse({ error: "Unauthorized" }, 401));
      const isMasterRevoke = await checkIsMaster(env, session.userId);
      if (!isMasterRevoke) return corsResponse(request, jsonResponse({ error: "マスター権限が必要です" }, 403));
      return corsResponse(request, await revokeEditor(request, env));
    }
    if (path === "/api/editor/reject" && request.method === "POST") {
      const session = await getSession(request, env);
      if (!session) return corsResponse(request, jsonResponse({ error: "Unauthorized" }, 401));
      const isMasterReject = await checkIsMaster(env, session.userId);
      if (!isMasterReject) return corsResponse(request, jsonResponse({ error: "マスター権限が必要です" }, 403));
      try {
        const body = await request.json();
        if (!body.userId) return corsResponse(request, jsonResponse({ error: "userId is required" }, 400));
        await env.CHAT_HISTORY.delete(`editor_request:${body.userId}`);
        return corsResponse(request, jsonResponse({ ok: true }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 団体作成申請 API（オンボーディング用 — ログイン必須、承認制）
    if (path === "/api/groups/request" && request.method === "POST") {
      const session = await getSession(request, env);
      if (!session) return corsResponse(request, jsonResponse({ error: "ログインが必要です" }, 401));
      try {
        const body = await request.json();
        if (!body.managerName || !body.contactEmail || !body.groupData || !body.groupData.name) {
          return corsResponse(request, jsonResponse({ error: "管理者氏名・連絡先メール・団体名は必須です" }, 400));
        }
        const requestId = "gcr_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const reqData = {
          requestId,
          userId: session.userId,
          displayName: session.displayName || "",
          managerName: body.managerName,
          contactEmail: body.contactEmail,
          contactPhone: body.contactPhone || "",
          groupData: body.groupData,
          requestedAt: new Date().toISOString(),
        };
        await env.CHAT_HISTORY.put(`group_create_request:${requestId}`, JSON.stringify(reqData));

        // マスターへメール通知（失敗しても申請自体は成功扱い）
        if (env.RESEND_API_KEY) {
          const gd = body.groupData;
          ctx.waitUntil(
            fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                "Authorization": `Bearer ${env.RESEND_API_KEY}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                from: "onboarding@resend.dev",
                to: ["kerakabuki@gmail.com"],
                subject: `【JIKABUKI】団体登録申請が届きました — ${gd.name}`,
                html: `
                  <h2>団体登録申請が届きました</h2>
                  <table style="border-collapse:collapse;font-size:14px;">
                    <tr><td style="padding:6px 12px;font-weight:bold;color:#888;">団体名</td><td style="padding:6px 12px;">${gd.name}</td></tr>
                    <tr><td style="padding:6px 12px;font-weight:bold;color:#888;">都道府県</td><td style="padding:6px 12px;">${gd.prefecture || "—"}</td></tr>
                    <tr><td style="padding:6px 12px;font-weight:bold;color:#888;">管理者</td><td style="padding:6px 12px;">${body.managerName}</td></tr>
                    <tr><td style="padding:6px 12px;font-weight:bold;color:#888;">連絡先</td><td style="padding:6px 12px;">${body.contactEmail}</td></tr>
                    <tr><td style="padding:6px 12px;font-weight:bold;color:#888;">申請ID</td><td style="padding:6px 12px;">${requestId}</td></tr>
                  </table>
                  <p style="margin-top:20px;">
                    <a href="https://kabukiplus.com/jikabuki/labo" style="display:inline-block;padding:10px 20px;background:#c5a255;color:#fff;text-decoration:none;border-radius:6px;">申請を確認・承認する（LABOへ）</a>
                  </p>
                `,
              }),
            }).then(r => r.json()).then(j => console.log("Resend result:", JSON.stringify(j))).catch(e => console.error("Resend error:", e))
          );
        }

        return corsResponse(request, jsonResponse({ ok: true, requestId }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 団体作成申請一覧（マスターのみ）
    if (path === "/api/groups/requests" && request.method === "GET") {
      const session = await getSession(request, env);
      if (!session) return corsResponse(request, jsonResponse({ error: "ログインが必要です" }, 401));
      const isMaster = await checkIsMaster(env, session.userId);
      if (!isMaster) return corsResponse(request, jsonResponse({ error: "マスター権限が必要です" }, 403));
      try {
        const list = await env.CHAT_HISTORY.list({ prefix: "group_create_request:" });
        const requests = [];
        for (const key of list.keys) {
          const raw = await env.CHAT_HISTORY.get(key.name);
          if (raw) requests.push(JSON.parse(raw));
        }
        requests.sort((a, b) => (a.requestedAt || "").localeCompare(b.requestedAt || ""));
        return corsResponse(request, jsonResponse({ ok: true, requests }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 団体作成申請を承認（マスターのみ → 団体作成 + manager登録 + 申請削除）
    if (path === "/api/groups/requests/approve" && request.method === "POST") {
      const session = await getSession(request, env);
      if (!session) return corsResponse(request, jsonResponse({ error: "ログインが必要です" }, 401));
      const isMaster = await checkIsMaster(env, session.userId);
      if (!isMaster) return corsResponse(request, jsonResponse({ error: "マスター権限が必要です" }, 403));
      try {
        const body = await request.json();
        if (!body.requestId) return corsResponse(request, jsonResponse({ error: "requestId is required" }, 400));
        const raw = await env.CHAT_HISTORY.get(`group_create_request:${body.requestId}`);
        if (!raw) return corsResponse(request, jsonResponse({ error: "申請が見つかりません" }, 404));
        const reqData = JSON.parse(raw);

        const kanaToRomaji = (s) => {
          const map = {"あ":"a","い":"i","う":"u","え":"e","お":"o","か":"ka","き":"ki","く":"ku","け":"ke","こ":"ko","さ":"sa","し":"shi","す":"su","せ":"se","そ":"so","た":"ta","ち":"chi","つ":"tsu","て":"te","と":"to","な":"na","に":"ni","ぬ":"nu","ね":"ne","の":"no","は":"ha","ひ":"hi","ふ":"fu","へ":"he","ほ":"ho","ま":"ma","み":"mi","む":"mu","め":"me","も":"mo","や":"ya","ゆ":"yu","よ":"yo","ら":"ra","り":"ri","る":"ru","れ":"re","ろ":"ro","わ":"wa","を":"wo","ん":"n","が":"ga","ぎ":"gi","ぐ":"gu","げ":"ge","ご":"go","ざ":"za","じ":"ji","ず":"zu","ぜ":"ze","ぞ":"zo","だ":"da","ぢ":"di","づ":"du","で":"de","ど":"do","ば":"ba","び":"bi","ぶ":"bu","べ":"be","ぼ":"bo","ぱ":"pa","ぴ":"pi","ぷ":"pu","ぺ":"pe","ぽ":"po","きゃ":"kya","きゅ":"kyu","きょ":"kyo","しゃ":"sha","しゅ":"shu","しょ":"sho","ちゃ":"cha","ちゅ":"chu","ちょ":"cho","にゃ":"nya","にゅ":"nyu","にょ":"nyo","ひゃ":"hya","ひゅ":"hyu","ひょ":"hyo","みゃ":"mya","みゅ":"myu","みょ":"myo","りゃ":"rya","りゅ":"ryu","りょ":"ryo","ぎゃ":"gya","ぎゅ":"gyu","ぎょ":"gyo","じゃ":"ja","じゅ":"ju","じょ":"jo","びゃ":"bya","びゅ":"byu","びょ":"byo","ぴゃ":"pya","ぴゅ":"pyu","ぴょ":"pyo","ー":"","っ":"xtu"};
          let result = "";
          for (let i = 0; i < s.length; i++) {
            const two = s.substring(i, i + 2);
            if (map[two]) { result += map[two]; i++; }
            else if (map[s[i]]) { result += map[s[i]]; }
            else if (/[a-z0-9]/.test(s[i])) { result += s[i]; }
          }
          return result.replace(/xtu(.)/g, (m, c) => c + c);
        };

        const gd = reqData.groupData;
        let groupId = gd.name_kana
          ? kanaToRomaji(gd.name_kana.toLowerCase()).replace(/[^a-z0-9]/g, "").slice(0, 20)
          : (gd.name || "group").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20);
        if (!groupId) groupId = "g" + Date.now().toString(36);

        const existingCheck = await env.CHAT_HISTORY.get(`group:${groupId}`);
        if (existingCheck) {
          groupId = groupId + Date.now().toString(36).slice(-4);
        }

        const group = {
          ...gd,
          group_id: groupId,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        await env.CHAT_HISTORY.put(`group:${groupId}`, JSON.stringify(group));

        await saveGroupMembers(env, groupId, [{
          userId: reqData.userId,
          displayName: reqData.displayName || reqData.managerName,
          role: "manager",
          joinedAt: new Date().toISOString(),
        }]);

        await addToGateRegistry(env, groupId, gd.name);

        await env.CHAT_HISTORY.delete(`group_create_request:${body.requestId}`);
        return corsResponse(request, jsonResponse({ ok: true, groupId, group }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 団体作成申請を却下（マスターのみ）
    if (path === "/api/groups/requests/reject" && request.method === "POST") {
      const session = await getSession(request, env);
      if (!session) return corsResponse(request, jsonResponse({ error: "ログインが必要です" }, 401));
      const isMaster = await checkIsMaster(env, session.userId);
      if (!isMaster) return corsResponse(request, jsonResponse({ error: "マスター権限が必要です" }, 403));
      try {
        const body = await request.json();
        if (!body.requestId) return corsResponse(request, jsonResponse({ error: "requestId is required" }, 400));
        const raw = await env.CHAT_HISTORY.get(`group_create_request:${body.requestId}`);
        if (!raw) return corsResponse(request, jsonResponse({ error: "申請が見つかりません" }, 404));
        await env.CHAT_HISTORY.delete(`group_create_request:${body.requestId}`);
        return corsResponse(request, jsonResponse({ ok: true }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 団体削除申請（マネージャー）
    if (path === "/api/groups/requests/delete" && request.method === "POST") {
      const session = await getSession(request, env);
      if (!session) return corsResponse(request, jsonResponse({ error: "ログインが必要です" }, 401));
      try {
        const body = await request.json();
        if (!body.groupId || !body.reason) {
          return corsResponse(request, jsonResponse({ error: "groupId・削除理由は必須です" }, 400));
        }
        const authCheck = await requireGroupRole(request, env, body.groupId, "manager");
        if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: "マネージャー権限が必要です" }, 403));
        const group = await getGroup(env, body.groupId);
        const requestId = "gdr_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const reqData = {
          requestId,
          groupId: body.groupId,
          groupName: group ? group.name : body.groupId,
          reason: body.reason,
          userId: session.userId,
          displayName: session.displayName || "",
          requestedAt: new Date().toISOString(),
        };
        await env.CHAT_HISTORY.put(`group_delete_request:${requestId}`, JSON.stringify(reqData));

        if (env.RESEND_API_KEY) {
          ctx.waitUntil(
            fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                "Authorization": `Bearer ${env.RESEND_API_KEY}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                from: "onboarding@resend.dev",
                to: ["kerakabuki@gmail.com"],
                subject: `【JIKABUKI】団体削除申請が届きました — ${reqData.groupName}`,
                html: `
                  <h2>団体の削除申請が届きました</h2>
                  <table style="border-collapse:collapse;font-size:14px;">
                    <tr><td style="padding:4px 12px 4px 0;color:#666;">団体名</td><td><strong>${reqData.groupName}</strong></td></tr>
                    <tr><td style="padding:4px 12px 4px 0;color:#666;">申請者</td><td>${reqData.displayName || "（不明）"}</td></tr>
                    <tr><td style="padding:4px 12px 4px 0;color:#666;">削除理由</td><td>${reqData.reason}</td></tr>
                    <tr><td style="padding:4px 12px 4px 0;color:#666;">申請ID</td><td>${requestId}</td></tr>
                    <tr><td style="padding:4px 12px 4px 0;color:#666;">申請日時</td><td>${new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}</td></tr>
                  </table>
                  <p style="margin-top:16px;">
                    <a href="https://kabukiplus.com/jikabuki/labo" style="display:inline-block;padding:10px 20px;background:#c5a255;color:#fff;text-decoration:none;border-radius:6px;">LABOで確認・承認する</a>
                  </p>
                `,
              }),
            }).then(r => r.json()).then(j => console.log("Resend delete request:", JSON.stringify(j))).catch(e => console.error("Resend delete request error:", e))
          );
        }

        return corsResponse(request, jsonResponse({ ok: true, requestId }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 団体削除申請一覧（マスターのみ）
    if (path === "/api/groups/requests/delete" && request.method === "GET") {
      const session = await getSession(request, env);
      if (!session) return corsResponse(request, jsonResponse({ error: "ログインが必要です" }, 401));
      const isMaster = await checkIsMaster(env, session.userId);
      if (!isMaster) return corsResponse(request, jsonResponse({ error: "マスター権限が必要です" }, 403));
      try {
        const list = await env.CHAT_HISTORY.list({ prefix: "group_delete_request:" });
        const requests = [];
        for (const key of list.keys) {
          const raw = await env.CHAT_HISTORY.get(key.name);
          if (raw) requests.push(JSON.parse(raw));
        }
        return corsResponse(request, jsonResponse({ requests }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 団体削除申請を承認（マスターのみ → 団体削除 + GATE除外 + 申請削除）
    if (path === "/api/groups/requests/delete/approve" && request.method === "POST") {
      const session = await getSession(request, env);
      if (!session) return accountingJSON({ error: "ログインが必要です" }, 401);
      const isMaster = await checkIsMaster(env, session.userId);
      if (!isMaster) return accountingJSON({ error: "マスター権限が必要です" }, 403);
      if (!accountingWriteAllowed(request)) return accountingJSON({ error: "この画面から操作してください。" }, 403);
      try {
        const body = await request.json();
        if (!body.requestId) return accountingJSON({ error: "requestId is required" }, 400);
        const raw = await env.CHAT_HISTORY.get(`group_delete_request:${body.requestId}`);
        if (!raw) return accountingJSON({ error: "申請が見つかりません" }, 404);
        const reqData = JSON.parse(raw);
        // 会計データも削除するため、masterの既存条件に対象団体への所属を加える。
        const access = await requireAccountingAccess(request, env, reqData.groupId);
        if (!access.ok) return accountingJSON({ error: access.error }, access.status);
        const result = await cleanupGroup(env, reqData.groupId);
        await removeFromGateRegistry(env, reqData.groupId);
        await env.CHAT_HISTORY.delete(`group_delete_request:${body.requestId}`);
        return accountingJSON({ ok: true, groupId: reqData.groupId, cleanup: result });
      } catch (e) {
        return accountingJSON({ error: String(e) }, 500);
      }
    }

    // ★ 団体削除申請を却下（マスターのみ）
    if (path === "/api/groups/requests/delete/reject" && request.method === "POST") {
      const session = await getSession(request, env);
      if (!session) return corsResponse(request, jsonResponse({ error: "ログインが必要です" }, 401));
      const isMaster = await checkIsMaster(env, session.userId);
      if (!isMaster) return corsResponse(request, jsonResponse({ error: "マスター権限が必要です" }, 403));
      try {
        const body = await request.json();
        if (!body.requestId) return corsResponse(request, jsonResponse({ error: "requestId is required" }, 400));
        const raw = await env.CHAT_HISTORY.get(`group_delete_request:${body.requestId}`);
        if (!raw) return corsResponse(request, jsonResponse({ error: "申請が見つかりません" }, 404));
        await env.CHAT_HISTORY.delete(`group_delete_request:${body.requestId}`);
        return corsResponse(request, jsonResponse({ ok: true }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 団体直接作成 API（マスター限定）
    const groupCreateMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/create$/);
    if (groupCreateMatch && request.method === "POST") {
      const gid = groupCreateMatch[1];
      const session = await getSession(request, env);
      if (!session) return corsResponse(request, jsonResponse({ error: "ログインが必要です" }, 401));
      const isMaster = await checkIsMaster(env, session.userId);
      if (!isMaster) return corsResponse(request, jsonResponse({ error: "マスター権限が必要です" }, 403));
      try {
        const existing = await env.CHAT_HISTORY.get(`group:${gid}`);
        if (existing) return corsResponse(request, jsonResponse({ error: "この団体IDは既に使用されています" }, 409));
        const body = await request.json();
        const group = { ...body, group_id: gid, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
        await env.CHAT_HISTORY.put(`group:${gid}`, JSON.stringify(group));
        await saveGroupMembers(env, gid, [{
          userId: session.userId,
          displayName: session.displayName || "",
          role: "manager",
          joinedAt: new Date().toISOString(),
        }]);
        return corsResponse(request, jsonResponse({ ok: true, group }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 招待トークン生成 API
    const inviteTokenMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/invite-token$/);
    if (inviteTokenMatch) {
      const gid = inviteTokenMatch[1];
      if (request.method !== "POST") return corsResponse(request, jsonResponse({ error: "Method not allowed" }, 405));
      const authCheck = await requireGroupRole(request, env, gid, "manager");
      if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
      try {
        const group = await getGroup(env, gid);
        if (!group) return corsResponse(request, jsonResponse({ error: "団体が見つかりません" }, 404));
        const token = crypto.randomUUID().replace(/-/g, "");
        group.invite_token = token;
        group.updated_at = new Date().toISOString();
        await env.CHAT_HISTORY.put(`group:${gid}`, JSON.stringify(group));
        return corsResponse(request, jsonResponse({ ok: true, token }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 団体メンバー管理 API
    const memberApiMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/members(?:\/(.+))?$/);
    if (memberApiMatch) {
      const gid = memberApiMatch[1];
      const sub = memberApiMatch[2] || "";

      // POST /api/groups/:id/members/join — 参加申請（ログイン済みなら誰でも）
      if (sub === "join" && request.method === "POST") {
        const joinRes = await requestGroupJoin(request, env, gid);
        const joinData = await joinRes.clone().json().catch(() => ({}));
        if (joinData.ok && joinData.status === "requested" && env.RESEND_API_KEY) {
          const group = await getGroup(env, gid);
          const groupName = group ? group.name : gid;
          const displayName = joinData.displayName || "（名前未取得）";
          const email = joinData.email || "（メール未取得）";
          ctx.waitUntil(
            fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                "Authorization": `Bearer ${env.RESEND_API_KEY}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                from: "onboarding@resend.dev",
                to: ["kerakabuki@gmail.com"],
                subject: `【JIKABUKI】団体参加申請が届きました — ${groupName}`,
                html: `
                  <h2>団体への参加申請が届きました</h2>
                  <table style="border-collapse:collapse;font-size:14px;">
                    <tr><td style="padding:4px 12px 4px 0;color:#666;">団体名</td><td><strong>${groupName}</strong></td></tr>
                    <tr><td style="padding:4px 12px 4px 0;color:#666;">申請者</td><td>${displayName}</td></tr>
                    <tr><td style="padding:4px 12px 4px 0;color:#666;">メール</td><td>${email}</td></tr>
                    <tr><td style="padding:4px 12px 4px 0;color:#666;">申請日時</td><td>${new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}</td></tr>
                  </table>
                  <p style="margin-top:16px;">
                    <a href="https://kabukiplus.com/groups/${gid}/members" style="display:inline-block;padding:10px 20px;background:#c5a255;color:#fff;text-decoration:none;border-radius:6px;">メンバー管理で確認・承認する</a>
                  </p>
                `,
              }),
            }).then(r => r.json()).then(j => console.log("Resend join request:", JSON.stringify(j))).catch(e => console.error("Resend join request error:", e))
          );
        }
        return corsResponse(request, joinRes);
      }

      // POST /api/groups/:id/members/approve — 承認（manager以上）
      if (sub === "approve" && request.method === "POST") {
        const authCheck = await requireGroupRole(request, env, gid, "manager");
        if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
        try {
          const body = await request.json();
          if (!body.userId) return corsResponse(request, jsonResponse({ error: "userId is required" }, 400));
          // 申請レコードから pictureUrl を取得
          const reqRaw = await env.CHAT_HISTORY.get(`group_join_request:${gid}:${body.userId}`);
          const reqData = reqRaw ? JSON.parse(reqRaw) : {};
          const pictureUrl = body.pictureUrl || reqData.pictureUrl || "";
          const members = await approveGroupMember(env, gid, body.userId, body.displayName, pictureUrl);
          return corsResponse(request, jsonResponse({ ok: true, members }));
        } catch (e) {
          return corsResponse(request, jsonResponse({ error: String(e) }, 500));
        }
      }

      // POST /api/groups/:id/members/reject — 申請却下（manager以上）
      if (sub === "reject" && request.method === "POST") {
        const authCheck = await requireGroupRole(request, env, gid, "manager");
        if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
        try {
          const body = await request.json();
          if (!body.userId) return corsResponse(request, jsonResponse({ error: "userId is required" }, 400));
          await env.CHAT_HISTORY.delete(`group_join_request:${gid}:${body.userId}`);
          return corsResponse(request, jsonResponse({ ok: true }));
        } catch (e) {
          return corsResponse(request, jsonResponse({ error: String(e) }, 500));
        }
      }

      // POST /api/groups/:id/members/role — 役割変更（manager以上）
      if (sub === "role" && request.method === "POST") {
        const authCheck = await requireGroupRole(request, env, gid, "manager");
        if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
        try {
          const body = await request.json();
          if (!body.userId || !body.role) return corsResponse(request, jsonResponse({ error: "userId and role are required" }, 400));
          const members = await changeGroupMemberRole(env, gid, body.userId, body.role);
          if (!members) return corsResponse(request, jsonResponse({ error: "Member not found or invalid role" }, 404));
          return corsResponse(request, jsonResponse({ ok: true, members }));
        } catch (e) {
          return corsResponse(request, jsonResponse({ error: String(e) }, 500));
        }
      }

      // DELETE /api/groups/:id/members/:userId — 除名（manager以上）
      if (sub && sub !== "join" && sub !== "approve" && sub !== "reject" && sub !== "role" && request.method === "DELETE") {
        const authCheck = await requireGroupRole(request, env, gid, "manager");
        if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
        try {
          const targetUserId = decodeURIComponent(sub);
          const members = await removeGroupMember(env, gid, targetUserId);
          return corsResponse(request, jsonResponse({ ok: true, members }));
        } catch (e) {
          return corsResponse(request, jsonResponse({ error: String(e) }, 500));
        }
      }

      // GET /api/groups/:id/members — メンバー一覧 + 申請一覧（member以上）
      if (!sub && request.method === "GET") {
        const authCheck = await requireGroupRole(request, env, gid, "member");
        if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
        try {
          const members = await loadGroupMembers(env, gid);
          const isManager = authCheck.role === "manager" || authCheck.role === "master";
          const requests = isManager ? await listGroupJoinRequests(env, gid) : [];
          return corsResponse(request, jsonResponse({ members, requests }));
        } catch (e) {
          return corsResponse(request, jsonResponse({ error: String(e) }, 500));
        }
      }
    }

    // DELETE /api/groups/:id — グループ削除（master限定）
    const groupDeleteMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)$/);
    if (groupDeleteMatch && request.method === "DELETE") {
      const gid = groupDeleteMatch[1];
      const session = await getSession(request, env);
      if (!session) return accountingJSON({ error: "ログインが必要です" }, 401);
      const isMaster = await checkIsMaster(env, session.userId);
      if (!isMaster) return accountingJSON({ error: "マスター権限が必要です" }, 403);
      if (!accountingWriteAllowed(request)) return accountingJSON({ error: "この画面から操作してください。" }, 403);
      const access = await requireAccountingAccess(request, env, gid);
      if (!access.ok) return accountingJSON({ error: access.error }, access.status);
      try {
        const result = await cleanupGroup(env, gid);
        await removeFromGateRegistry(env, gid);
        return accountingJSON(result);
      } catch (e) {
        return accountingJSON({ error: String(e) }, 500);
      }
    }

    // ★ 稽古パック API（training_pack.json from R2）
    const trainingMatch = path.match(/^\/api\/training\/(kakegoe|serifu)\/([a-zA-Z0-9_-]+)$/);
    if (trainingMatch && request.method === "GET") {
      const tType = trainingMatch[1];
      const tId = trainingMatch[2];
      try {
        const r2Key = `training/${tType}/${tId}.json`;
        const obj = await env.CONTENT_BUCKET.get(r2Key);
        if (!obj) return corsResponse(request, jsonResponse({ error: "Not found" }, 404));
        const data = await obj.json();
        return corsResponse(request, new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=3600" }
        }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 台詞キュー自動生成（Gemini Audio）
    if (path === "/api/training/serifu/auto-cue" && request.method === "POST") {
      try {
        if (!env.GEMINI_API_KEY) return corsResponse(request, jsonResponse({ error: "No Gemini API key" }, 500));
        const body = await request.json();
        const { audioBase64, mimeType, serifuLines } = body;
        if (!audioBase64 || !serifuLines) return corsResponse(request, jsonResponse({ error: "Missing audioBase64 or serifuLines" }, 400));

        const systemPrompt = `あなたは歌舞伎の台詞（せりふ）のタイミング解析エキスパートです。
与えられた音声ファイルを聴いて、指定された台詞テキストの各行が音声の何秒目に始まり何秒目に終わるかを判定してください。

ルール：
- 音声は歌舞伎の台詞（七五調の語り）です。素人による地歌舞伎の録音です。
- 台詞の前後に拍手・掛け声・鳴り物（太鼓など）が入ることがあります。台詞部分だけを特定してください。
- 各台詞行について { "line": 行番号(1始まり), "time": 開始秒, "end": 終了秒 } を返してください。
- 台詞と台詞の間に「間（ま）」がある場合は { "line": null, "type": "pause", "time": 秒 } も含めてください。
- time, end は小数点1桁（例: 12.5）で。
- 結果はJSON配列のみを返してください。説明文は不要です。`;

        const userParts = [
          { inlineData: { mimeType: mimeType || "audio/mp3", data: audioBase64 } },
          { text: "この音声の中から、以下の台詞テキスト各行の開始・終了タイムスタンプを特定してJSON配列で返してください。\n\n台詞テキスト:\n" + serifuLines.map((l, i) => `${i+1}. ${l}`).join("\n") }
        ];

        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`;
        const geminiBody = {
          contents: [{ role: "user", parts: userParts }],
          systemInstruction: { parts: [{ text: systemPrompt }] },
          generationConfig: { temperature: 0.1, maxOutputTokens: 4000 },
        };
        const controller = new AbortController();
        const timerId = setTimeout(() => controller.abort(), 120000);
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(geminiBody),
          signal: controller.signal,
        });
        clearTimeout(timerId);
        if (!res.ok) {
          const errText = await res.text().catch(() => "");
          return corsResponse(request, jsonResponse({ error: "Gemini error: " + res.status, detail: errText }, 500));
        }
        const json = await res.json();
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text || "";
        // JSONを抽出（```json ... ``` の場合もある）
        let parsed = null;
        try {
          const jsonMatch = text.match(/\[[\s\S]*\]/);
          if (jsonMatch) parsed = JSON.parse(jsonMatch[0]);
        } catch(e) {}
        return corsResponse(request, jsonResponse({ raw: text, cues: parsed }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 台詞稽古AIフィードバック
    if (path === "/api/training/serifu/feedback" && request.method === "POST") {
      try {
        const body = await request.json();
        const { title, subtitle, greatCount: gc, goodCount: goc, missCount: mc, phrases } = body;
        if (!phrases || phrases.length === 0) {
          return corsResponse(request, jsonResponse({ feedback: "おつかれさま！次も一緒にやろうね。" }));
        }
        // メトリクスをテキストに変換
        const total = (gc || 0) + (goc || 0) + (mc || 0);
        const score = total > 0 ? Math.round(((gc || 0) * 100 + (goc || 0) * 60) / total) : 0;
        const patternLabels = {
          steady: "安定", trailing_off: "尻すぼみ", late_start: "出遅れ",
          front_heavy: "頭が強め", silent: "声なし"
        };
        let phraseReport = "";
        for (const p of phrases) {
          const onset = p.onsetDelay != null ? `${p.onsetDelay}秒後に発声開始` : "発声検出なし";
          const pat = patternLabels[p.volumePattern] || p.volumePattern;
          const sus = p.sustained != null ? `${Math.round(p.sustained * 100)}%` : "不明";
          phraseReport += `- 「${p.phrase}」→ ${p.judge?.toUpperCase()}, ${onset}, 音量パターン:${pat}, 持続率:${sus}\n`;
        }

        const sysPrompt = `あなたは「けらのすけ」、歌舞伎の台詞稽古コーチです。
気良歌舞伎（岐阜の地歌舞伎団体）のキャラクターで、親しみやすく明るい口調で話します。
以下のルールを守ってください：
- お手本動画は気良歌舞伎の素人役者なので、「あくまで参考程度にね！」というスタンスで
- 良かった点を先に褒めてから、改善ポイントを1〜2個だけ
- 専門的すぎず、初心者にもわかる言葉で
- 3〜5行程度で簡潔に
- 絵文字は控えめに（1〜2個まで）
- 次も練習したくなるような励ましで締める`;

        const userMsg = `台詞稽古「${title}（${subtitle}）」の結果を見てフィードバックしてね。

スコア: ${score}点（Great ${gc || 0}, Good ${goc || 0}, Miss ${mc || 0}）

各フレーズの詳細:
${phraseReport}
※お手本は気良歌舞伎の動画だから、タイミングや間の取り方はあくまで参考程度。大事なのは楽しく声を出すこと！`;

        const geminiKey = env.GEMINI_API_KEY;
        if (!geminiKey) {
          return corsResponse(request, jsonResponse({ feedback: "おつかれさま！いい稽古だったね。次も一緒にやろう！" }));
        }
        const geminiRes = await callGemini(env, sysPrompt, [{ role: "user", parts: [{ text: userMsg }] }]);
        const feedback = geminiRes?.candidates?.[0]?.content?.parts?.[0]?.text || "おつかれさま！楽しく声を出せたかな？次も一緒に稽古しようね！";
        return corsResponse(request, jsonResponse({ feedback }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ feedback: "おつかれさま！次も一緒にやろうね。" }));
      }
    }

    /* =====================================================
       0.5) JSON API（WEBページ用データ取得）
    ===================================================== */

    if (path === "/api/news") {
      try {
        const newsUrl = new URL(request.url);
        const feedKeyFilter = newsUrl.searchParams.get("feedKey") || null;
        // KV読み取りに5秒タイムアウト（ハング防止）
        const raw = await Promise.race([
          env.CHAT_HISTORY.get("news:latest"),
          new Promise((_, reject) => setTimeout(() => reject(new Error("KV timeout")), 5000)),
        ]);
        if (raw) {
          const data = JSON.parse(raw);
          if (feedKeyFilter && data.articles) {
            data.articles = data.articles.filter(a => a.feedKey === feedKeyFilter);
          }
          return corsResponse(request, jsonResponse(data));
        }
        // キャッシュなし → バックグラウンドで取得開始して即返却
        ctx.waitUntil(fetchAndCacheNews(env));
        return corsResponse(request, jsonResponse({ articles: [], updatedAt: null, refreshing: true }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ articles: [], error: String(e) }, 500));
      }
    }

    if (path === "/api/performances") {
      try {
        const data = await getPerformancesCached(env);
        if (!data.items.length && !data.fetched_at) {
          // キャッシュなし → バックグラウンドで取得開始して即返却
          ctx.waitUntil(refreshPerformancesCache(env));
          return corsResponse(request, jsonResponse({ items: [], count: 0, fetched_at: null, refreshing: true }));
        }
        // サーバー側で period_text から month_key / start_date / end_date を付与
        // 例: "2026年2月1日（日）～26日（木）" / "2026年7月〜8月" / "2025年12月25日～2026年1月26日"
        const items = (data.items || []).map(p => {
          if (!p.period_text) return p;
          const ms = p.period_text.match(/(\d{4})年(\d{1,2})月(?:(\d{1,2})日)?/);
          if (!ms) return p;
          const y = +ms[1], mo = +ms[2], d = ms[3] ? +ms[3] : 1;
          const extra = {
            month_key: y * 100 + mo,
            start_date: `${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`,
          };
          // 終了日: 〜 / ～ 以降を解析
          const endPart = p.period_text.split(/[〜～]/).slice(1).join('');
          if (endPart) {
            const ef = endPart.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/); // 年月日フル
            const em = endPart.match(/(\d{1,2})月(\d{1,2})日/);          // 月日のみ
            const ed = endPart.match(/^[^\d]*(\d{1,2})日/);              // 日のみ
            if (ef) extra.end_date = `${ef[1]}-${String(+ef[2]).padStart(2,'0')}-${String(+ef[3]).padStart(2,'0')}`;
            else if (em) extra.end_date = `${y}-${String(+em[1]).padStart(2,'0')}-${String(+em[2]).padStart(2,'0')}`;
            else if (ed) extra.end_date = `${y}-${String(mo).padStart(2,'0')}-${String(+ed[1]).padStart(2,'0')}`;
          }
          return { ...p, ...extra };
        });
        return corsResponse(request, jsonResponse({ ...data, items }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ items: [], error: String(e) }, 500));
      }
    }


    // ★ 手動更新: 公演情報の即時取得
    if (path === "/api/performances-fetch") {
      try {
        const data = await refreshPerformancesCache(env);
        return corsResponse(request, jsonResponse({ ok: true, count: data.count }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ ok: false, error: String(e) }, 500));
      }
    }

    // ★ 注目演目 API（LIVE×NAVI連携）
    if (path === "/api/featured") {
      try {
        const perfData = await getPerformancesCached(env);
        const items = (perfData.items || []).map(p => {
          if (!p.period_text) return p;
          const ms = p.period_text.match(/(\d{4})年(\d{1,2})月(?:(\d{1,2})日)?/);
          if (!ms) return p;
          const y = +ms[1], mo = +ms[2], d = ms[3] ? +ms[3] : 1;
          const extra = { month_key: y * 100 + mo, start_date: `${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}` };
          const endPart = p.period_text.split(/[〜～]/).slice(1).join('');
          if (endPart) {
            const ef = endPart.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
            const em = endPart.match(/(\d{1,2})月(\d{1,2})日/);
            const ed = endPart.match(/^[^\d]*(\d{1,2})日/);
            if (ef) extra.end_date = `${ef[1]}-${String(+ef[2]).padStart(2,'0')}-${String(+ef[3]).padStart(2,'0')}`;
            else if (em) extra.end_date = `${y}-${String(+em[1]).padStart(2,'0')}-${String(+em[2]).padStart(2,'0')}`;
            else if (ed) extra.end_date = `${y}-${String(mo).padStart(2,'0')}-${String(+ed[1]).padStart(2,'0')}`;
          }
          return { ...p, ...extra };
        });
        const featured = await pickFeatured(items, env);
        return corsResponse(request, jsonResponse(featured));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ LABO用: 未整備候補 API（リアルタイム計算）
    if (path === "/api/missed") {
      try {
        const perfData = await getPerformancesCached(env);
        const items = (perfData.items || []).map(p => {
          if (!p.period_text) return p;
          const ms = p.period_text.match(/(\d{4})年(\d{1,2})月(?:(\d{1,2})日)?/);
          if (!ms) return p;
          const y = +ms[1], mo = +ms[2], d = ms[3] ? +ms[3] : 1;
          const extra = { month_key: y * 100 + mo, start_date: `${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}` };
          const endPart = p.period_text.split(/[〜～]/).slice(1).join('');
          if (endPart) {
            const ef = endPart.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
            const em = endPart.match(/(\d{1,2})月(\d{1,2})日/);
            const ed = endPart.match(/^[^\d]*(\d{1,2})日/);
            if (ef) extra.end_date = `${ef[1]}-${String(+ef[2]).padStart(2,'0')}-${String(+ef[3]).padStart(2,'0')}`;
            else if (em) extra.end_date = `${y}-${String(+em[1]).padStart(2,'0')}-${String(+em[2]).padStart(2,'0')}`;
            else if (ed) extra.end_date = `${y}-${String(mo).padStart(2,'0')}-${String(+ed[1]).padStart(2,'0')}`;
          }
          return { ...p, ...extra };
        });
        const featured = await pickFeatured(items, env);
        return corsResponse(request, jsonResponse({ missed: featured.missed || [] }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 団体 API（JIKABUKI PLUS+）
    if (path === "/api/groups") {
      try {
        const groups = await listGroups(env);
        return corsResponse(request, jsonResponse(groups));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    const groupApiMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)$/);
    if (groupApiMatch) {
      const groupId = groupApiMatch[1];
      if (request.method === "POST") {
        let authCheck = await requireGroupRole(request, env, groupId, "manager");
        if (!authCheck.ok) {
          authCheck = await requireEditor(request, env);
        }
        if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
        try {
          const body = await request.json();
          const existing = await getGroup(env, groupId);
          const merged = { ...existing, ...body, group_id: groupId, updated_at: new Date().toISOString() };
          await env.CHAT_HISTORY.put(`group:${groupId}`, JSON.stringify(merged));
          return corsResponse(request, jsonResponse({ ok: true, group: merged }));
        } catch (e) {
          return corsResponse(request, jsonResponse({ error: String(e) }, 500));
        }
      }
      try {
        const group = await getGroup(env, groupId);
        if (!group) return corsResponse(request, jsonResponse({ error: "Not found" }, 404));
        return corsResponse(request, jsonResponse(group));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 団体メモ API
    const groupNotesApiMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/notes$/);
    if (groupNotesApiMatch) {
      const gid = groupNotesApiMatch[1];
      const kvKey = `group_notes:${gid}`;
      if (request.method === "POST") {
        const authCheck = await requireGroupRole(request, env, gid, "member");
        if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
        try {
          const body = await request.json();
          const MAX_NOTES = 200;
          let notes = body.notes || [];
          if (notes.length > MAX_NOTES) notes = notes.slice(-MAX_NOTES);
          await env.CHAT_HISTORY.put(kvKey, JSON.stringify({ notes }));
          return corsResponse(request, jsonResponse({ ok: true }));
        } catch (e) {
          return corsResponse(request, jsonResponse({ error: String(e) }, 500));
        }
      }
      // GET: メンバー以上のみ
      const readCheck = await requireGroupRole(request, env, gid, "member");
      if (!readCheck.ok) return corsResponse(request, jsonResponse({ error: readCheck.error }, readCheck.status));
      try {
        const raw = await env.CHAT_HISTORY.get(kvKey);
        const data = raw ? JSON.parse(raw) : { notes: [] };
        return corsResponse(request, jsonResponse(data));
      } catch (e) {
        return corsResponse(request, jsonResponse({ notes: [], error: String(e) }, 500));
      }
    }

    // ★ 稽古スケジュール API
    const scheduleApiBase = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/schedule$/);
    const scheduleApiAttend = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/schedule\/([^/]+)\/attend$/);
    const scheduleApiItem = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/schedule\/([^/]+)$/);

    if (scheduleApiAttend) {
      // POST /api/groups/:id/schedule/:schedId/attend — 出欠回答
      const gid = scheduleApiAttend[1];
      const schedId = decodeURIComponent(scheduleApiAttend[2]);
      if (request.method !== "POST") return corsResponse(request, jsonResponse({ error: "Method not allowed" }, 405));
      const authCheck = await requireGroupRole(request, env, gid, "member");
      if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
      const session = authCheck.session;
      try {
        const body = await request.json();
        const status = body.status;
        if (!["ok", "maybe", "ng"].includes(status)) {
          return corsResponse(request, jsonResponse({ error: "Invalid status" }, 400));
        }
        const kvKey = `group_schedule:${gid}`;
        const raw = await env.CHAT_HISTORY.get(kvKey);
        const data = raw ? JSON.parse(raw) : { schedules: [] };
        const scheds = data.schedules || [];
        const idx = scheds.findIndex(s => s.id === schedId);
        if (idx < 0) return corsResponse(request, jsonResponse({ error: "Schedule not found" }, 404));
        scheds[idx].attendance = scheds[idx].attendance || {};
        scheds[idx].attendance[session.userId] = { status, note: "" };
        await env.CHAT_HISTORY.put(kvKey, JSON.stringify({ schedules: scheds }));
        return corsResponse(request, jsonResponse({ ok: true }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    if (scheduleApiItem) {
      // DELETE /api/groups/:id/schedule/:schedId — 個別削除
      const gid = scheduleApiItem[1];
      const schedId = decodeURIComponent(scheduleApiItem[2]);
      if (request.method !== "DELETE") return corsResponse(request, jsonResponse({ error: "Method not allowed" }, 405));
      const authCheck = await requireGroupRole(request, env, gid, "member");
      if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
      const session = authCheck.session;
      const isMaster = await checkIsMaster(env, session.userId);
      try {
        const kvKey = `group_schedule:${gid}`;
        const raw = await env.CHAT_HISTORY.get(kvKey);
        const data = raw ? JSON.parse(raw) : { schedules: [] };
        let scheds = data.schedules || [];
        const target = scheds.find(s => s.id === schedId);
        if (!target) return corsResponse(request, jsonResponse({ error: "Schedule not found" }, 404));
        // 削除可: 作成者 or マネージャー以上 or マスター
        const members = await loadGroupMembers(env, gid);
        const me = members.find(m => m.userId === session.userId);
        const myRole = me ? me.role : null;
        const canDel = isMaster || myRole === "manager" || target.created_by === session.userId;
        if (!canDel) return corsResponse(request, jsonResponse({ error: "権限がありません" }, 403));
        scheds = scheds.filter(s => s.id !== schedId);
        await env.CHAT_HISTORY.put(kvKey, JSON.stringify({ schedules: scheds }));
        return corsResponse(request, jsonResponse({ ok: true }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    if (scheduleApiBase) {
      const gid = scheduleApiBase[1];
      const kvKey = `group_schedule:${gid}`;

      if (request.method === "POST") {
        // POST /api/groups/:id/schedule — スケジュール追加・更新 or 公演目標保存
        const authCheck = await requireGroupRole(request, env, gid, "member");
        if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
        try {
          const body = await request.json();
          const raw = await env.CHAT_HISTORY.get(kvKey);
          const data = raw ? JSON.parse(raw) : { schedules: [] };

          // 公演目標の保存 + GATE next_performance 自動同期
          if ("performance_goal" in body) {
            const goal = body.performance_goal || null;
            data.performance_goal = goal;
            await env.CHAT_HISTORY.put(kvKey, JSON.stringify(data));

            // 団体KVの next_performance を同期
            try {
              const group = await getGroup(env, gid);
              if (group) {
                if (goal) {
                  let dateStr = "";
                  if (goal.date) {
                    const parts = goal.date.split("-");
                    const dt = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
                    const dayNames = ["日","月","火","水","木","金","土"];
                    dateStr = `${dt.getFullYear()}年${dt.getMonth()+1}月${dt.getDate()}日(${dayNames[dt.getDay()]})`;
                  }
                  const prevNp = group.next_performance || {};
                  // 演目は date に混ぜず play として持つ（GATE の演目表示・演目ガイド導線で使う）
                  const playsStr = (goal.plays && goal.plays.length) ? goal.plays.map(p => typeof p === "string" ? p : (p.name || "")).filter(Boolean).join("・") : "";
                  group.next_performance = {
                    title: goal.title || "",
                    // plays キーがあれば公演目標側を正とする（全削除で消せるように）。無ければGATE編集値を維持
                    play: ("plays" in goal) ? playsStr : (prevNp.play || ""),
                    date: dateStr || "",
                    venue: goal.venue || "",
                    // enmoku_id / image は公演目標側に無い項目なので GATE 編集画面の値を引き継ぐ
                    enmoku_id: prevNp.enmoku_id || "",
                    note: goal.note || "",
                    image: prevNp.image || ""
                  };
                } else {
                  group.next_performance = null;
                }
                group.updated_at = new Date().toISOString();
                await env.CHAT_HISTORY.put(`group:${gid}`, JSON.stringify(group));
              }
            } catch (_) { /* 同期失敗してもスケジュール保存自体は成功扱い */ }

            return corsResponse(request, jsonResponse({ ok: true }));
          }

          // 師匠の一言の保存
          if ("shisho_hitokoto" in body) {
            data.shisho_hitokoto = body.shisho_hitokoto || null;
            await env.CHAT_HISTORY.put(kvKey, JSON.stringify(data));
            return corsResponse(request, jsonResponse({ ok: true }));
          }

          const entry = body.schedule;
          const isNew = !!body.isNew;
          if (!entry || !entry.id || !entry.title || !entry.date) {
            return corsResponse(request, jsonResponse({ error: "Invalid schedule data" }, 400));
          }
          const MAX_SCHEDULES = 500;
          let scheds = data.schedules || [];
          if (isNew) {
            if (scheds.length >= MAX_SCHEDULES) {
              return corsResponse(request, jsonResponse({ error: `スケジュール上限(${MAX_SCHEDULES}件)に達しました` }, 400));
            }
            scheds.push(entry);
            env && notifyScheduleToMembers(env, gid, entry).catch(() => {});
          } else {
            const idx = scheds.findIndex(s => s.id === entry.id);
            if (idx >= 0) scheds[idx] = entry; else scheds.push(entry);
          }
          data.schedules = scheds;
          await env.CHAT_HISTORY.put(kvKey, JSON.stringify(data));
          return corsResponse(request, jsonResponse({ ok: true }));
        } catch (e) {
          return corsResponse(request, jsonResponse({ error: String(e) }, 500));
        }
      }

      // GET /api/groups/:id/schedule — 一覧取得
      const readCheck = await requireGroupRole(request, env, gid, "member");
      if (!readCheck.ok) return corsResponse(request, jsonResponse({ error: readCheck.error }, readCheck.status));
      try {
        const raw = await env.CHAT_HISTORY.get(kvKey);
        const data = raw ? JSON.parse(raw) : { schedules: [] };
        return corsResponse(request, jsonResponse(data));
      } catch (e) {
        return corsResponse(request, jsonResponse({ schedules: [], error: String(e) }, 500));
      }
    }

    // ★ 公演記録詳細 API
    const recordsApiMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/records$/);
    if (recordsApiMatch) {
      const gid = recordsApiMatch[1];
      const kvKey = `group_records:${gid}`;
      if (request.method === "POST") {
        let authCheck = await requireGroupRole(request, env, gid, "manager");
        if (!authCheck.ok) authCheck = await requireEditor(request, env);
        if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
        try {
          const body = await request.json();
          const records = body.records || [];
          if (records.length > 200) return corsResponse(request, jsonResponse({ error: "Too many records (max 200)" }, 400));
          await env.CHAT_HISTORY.put(kvKey, JSON.stringify({ records, updatedAt: new Date().toISOString() }));
          return corsResponse(request, jsonResponse({ ok: true }));
        } catch (e) {
          return corsResponse(request, jsonResponse({ error: String(e) }, 500));
        }
      }
      try {
        const raw = await env.CHAT_HISTORY.get(kvKey);
        return corsResponse(request, jsonResponse(raw ? JSON.parse(raw) : { records: [] }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ records: [], error: String(e) }, 500));
      }
    }

    // ★ 演目選定サポート: 候補一覧 API
    const enmokuSelectCandidatesMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/enmoku-select\/candidates$/);
    if (enmokuSelectCandidatesMatch) {
      const gid = enmokuSelectCandidatesMatch[1];
      try {
        const catalog = await loadEnmokuCatalog(env);
        const kvRaw = await env.CHAT_HISTORY.get(`group_records:${gid}`);
        const records = kvRaw ? JSON.parse(kvRaw).records || [] : [];

        // 過去公演から演目別の使用回数・キャスト数・時間・ジャンルを集計
        const pastCounts = {};
        const pastRecordsByNorm = {};
        const pastCastSizes = {};   // norm -> [cast_count, ...]
        const pastDurations = {};   // norm -> [duration_min, ...]
        const pastGenres = {};      // norm -> { genre: count }
        for (const rec of records) {
          for (const play of (rec.plays || [])) {
            const norm = normalizeTitle(play.title || "");
            if (!norm) continue;
            pastCounts[norm] = (pastCounts[norm] || 0) + 1;
            if (!pastRecordsByNorm[norm]) pastRecordsByNorm[norm] = [];
            pastRecordsByNorm[norm].push({ year: rec.year, date_display: rec.date_display, title: rec.title });
            // cast size
            const castLen = (play.cast || []).length;
            if (castLen > 0) {
              if (!pastCastSizes[norm]) pastCastSizes[norm] = [];
              pastCastSizes[norm].push(castLen);
            }
            // duration
            if (play.duration_min) {
              if (!pastDurations[norm]) pastDurations[norm] = [];
              pastDurations[norm].push(play.duration_min);
            }
            // genre
            if (play.genre) {
              if (!pastGenres[norm]) pastGenres[norm] = {};
              pastGenres[norm][play.genre] = (pastGenres[norm][play.genre] || 0) + 1;
            }
          }
        }

        // 全演目JSONを並列ロードしてジャンル・キャスト・時間を取得
        const catalogList = catalog || [];
        const enmokuJsons = await Promise.all(
          catalogList.map(entry => loadEnmokuJson(env, entry.id).catch(() => null))
        );

        // 子役を示すキーワード
        const KODOMO_KEYWORDS = ["子", "若君", "稚児", "姫", "幼", "童"];

        // enmoku JSON から各種データを抽出してマップ化
        const naviDataMap = {};
        for (let i = 0; i < catalogList.length; i++) {
          const data = enmokuJsons[i];
          if (!data) continue;
          const id = catalogList[i].id;

          // info フィールド（オブジェクト or 文字列）
          const info = data.info || (data.sections && data.sections.info);
          let gt = null, naviDuration = null;
          if (info && typeof info === "object") {
            gt = info["種別"] ? String(info["種別"]) : null;
            naviDuration = info["上演時間"] ? String(info["上演時間"]) : null;
          } else if (typeof info === "string") {
            const mg = info.match(/種別[：:]\s*([^\n]+)/);
            if (mg) gt = mg[1].trim();
            const md = info.match(/上演時間[：:]\s*([^\n]+)/);
            if (md) naviDuration = md[1].trim();
          }

          // 上演時間の文字列から数値をパース（"約90分" → 90）
          let naviDurationMin = null;
          if (naviDuration) {
            const mn = naviDuration.match(/(\d+)/);
            if (mn) naviDurationMin = parseInt(mn[1], 10);
          }

          // ジャンルコード
          const genre = gt
            ? (gt.includes("世話") ? "sewamono"
              : gt.includes("時代") ? "jidaimono"
              : (gt.includes("舞踊") || gt.includes("所作")) ? "shosagoto"
              : "other")
            : null;

          // キャスト（登場人物名のリスト）
          const castList = Array.isArray(data.cast) ? data.cast : [];
          const castNames = castList.map(c => (c.name || "").replace(/（[^）]*）/g, "").trim()).filter(Boolean);
          const naviCastSize = castList.length || null;

          // 子役検出（役名または人物名にキーワードが含まれる）
          const hasKodomo = castList.some(c => {
            const name = (c.name || "") + (c.desc || "");
            return KODOMO_KEYWORDS.some(k => name.includes(k));
          });

          naviDataMap[id] = { genre, naviDurationMin, castNames, naviCastSize, hasKodomo };
        }

        const candidates = catalogList.map(entry => {
          const norm = normalizeTitle(entry.short || entry.full || "");
          const navi = naviDataMap[entry.id] || {};

          // known_cast_size: 自団体記録の最大値 > NAVIキャスト数
          const castArr = pastCastSizes[norm] || [];
          const known_cast_size = castArr.length ? Math.max(...castArr)
            : (navi.naviCastSize != null ? navi.naviCastSize : null);
          const cast_source = castArr.length ? "own"
            : navi.naviCastSize != null ? "catalog" : null;

          // known_duration_min: 自団体記録の平均 > NAVIの上演時間
          const durArr = pastDurations[norm] || [];
          const known_duration_min = durArr.length
            ? Math.round(durArr.reduce((a, b) => a + b, 0) / durArr.length)
            : (navi.naviDurationMin != null ? navi.naviDurationMin : null);
          const duration_source = durArr.length ? "own"
            : navi.naviDurationMin != null ? "catalog" : null;

          // known_genre: 公演記録の最多ジャンル
          const genreMap = pastGenres[norm] || {};
          const known_genre = Object.keys(genreMap).sort((a, b) => genreMap[b] - genreMap[a])[0] || null;

          return {
            id: entry.id,
            title: entry.short || entry.full || entry.id,
            full_title: entry.full || "",
            naviId: entry.id,
            past_count: pastCounts[norm] || 0,
            past_records: (pastRecordsByNorm[norm] || []).slice(0, 3),
            known_cast_size,
            cast_source,
            cast_names: navi.castNames || [],
            known_duration_min,
            duration_source,
            has_kodomo: navi.hasKodomo || false,
            known_genre,
            catalog_genre: navi.genre || entry.genre || null,
          };
        });

        return corsResponse(request, jsonResponse({ candidates }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ candidates: [], error: String(e) }, 500));
      }
    }

    // ★ 演目選定サポート: 選定ログ 個別操作 API（PUT / DELETE）
    const enmokuSelectLogItemMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/enmoku-select\/log\/([a-zA-Z0-9_-]+)$/);
    if (enmokuSelectLogItemMatch) {
      const gid   = enmokuSelectLogItemMatch[1];
      const logId = decodeURIComponent(enmokuSelectLogItemMatch[2]);
      const kvKey = `group_enmoku_select_log:${gid}`;

      let authCheck = await requireGroupRole(request, env, gid, "member");
      if (!authCheck.ok) authCheck = await requireEditor(request, env);
      if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));

      try {
        const raw  = await env.CHAT_HISTORY.get(kvKey);
        const data = raw ? JSON.parse(raw) : { logs: [] };

        if (request.method === "PUT") {
          const body  = await request.json();
          const index = data.logs.findIndex(l => l.id === logId);
          if (index === -1) return corsResponse(request, jsonResponse({ error: "not found" }, 404));
          if (body.enmoku_title !== undefined) data.logs[index].enmoku_title = String(body.enmoku_title).slice(0, 200);
          if (body.reason  !== undefined) data.logs[index].reason  = String(body.reason).slice(0, 2000);
          if (body.person  !== undefined) data.logs[index].person  = String(body.person).slice(0, 100);
          data.logs[index].updated_at = new Date().toISOString();
          await env.CHAT_HISTORY.put(kvKey, JSON.stringify(data));
          return corsResponse(request, jsonResponse({ ok: true }));
        }

        if (request.method === "DELETE") {
          const before = data.logs.length;
          data.logs = data.logs.filter(l => l.id !== logId);
          if (data.logs.length === before) return corsResponse(request, jsonResponse({ error: "not found" }, 404));
          await env.CHAT_HISTORY.put(kvKey, JSON.stringify(data));
          return corsResponse(request, jsonResponse({ ok: true }));
        }

        return corsResponse(request, jsonResponse({ error: "method not allowed" }, 405));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 演目選定サポート: 選定ログ API（GET / POST）
    const enmokuSelectLogMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/enmoku-select\/log$/);
    if (enmokuSelectLogMatch) {
      const gid = enmokuSelectLogMatch[1];
      const kvKey = `group_enmoku_select_log:${gid}`;

      if (request.method === "POST") {
        let authCheck = await requireGroupRole(request, env, gid, "member");
        if (!authCheck.ok) authCheck = await requireEditor(request, env);
        if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
        try {
          const body = await request.json();
          if (!body.enmoku_title) return corsResponse(request, jsonResponse({ error: "enmoku_title required" }, 400));
          const raw = await env.CHAT_HISTORY.get(kvKey);
          const data = raw ? JSON.parse(raw) : { logs: [] };
          data.logs.unshift({
            id: `esl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            enmoku_title: String(body.enmoku_title).slice(0, 200),
            enmoku_navi_id: String(body.enmoku_navi_id || "").slice(0, 100),
            reason: String(body.reason || "").slice(0, 2000),
            person: String(body.person || "").slice(0, 100),
            conditions: body.conditions || {},
            created_at: new Date().toISOString(),
          });
          if (data.logs.length > 100) data.logs = data.logs.slice(0, 100);
          await env.CHAT_HISTORY.put(kvKey, JSON.stringify(data));
          return corsResponse(request, jsonResponse({ ok: true }));
        } catch (e) {
          return corsResponse(request, jsonResponse({ error: String(e) }, 500));
        }
      }

      // GET
      try {
        const raw = await env.CHAT_HISTORY.get(kvKey);
        return corsResponse(request, jsonResponse(raw ? JSON.parse(raw) : { logs: [] }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ logs: [], error: String(e) }, 500));
      }
    }

    // ★ 配役サポート: コンテキスト API
    const castingContextMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/casting\/context\/([a-zA-Z0-9_-]+)$/);
    if (castingContextMatch && request.method === "GET") {
      const gid = castingContextMatch[1];
      const enmokuId = castingContextMatch[2];
      try {
        const catalog = await loadEnmokuCatalog(env);
        const entry = (catalog || []).find(e => e.id === enmokuId);
        if (!entry) return corsResponse(request, jsonResponse({ error: "enmoku not found" }, 404));

        const kvRaw = await env.CHAT_HISTORY.get(`group_records:${gid}`);
        const records = kvRaw ? JSON.parse(kvRaw).records || [] : [];

        const targetNorm = normalizeTitle(entry.short || entry.full || "");
        const pastCasts = [];
        const actorMap = {};

        // 役者名の括弧注記（例: 太郎（代役）→太郎）を除去
        const stripParen = s => (s || "").replace(/[\(（][^)）]*[\)）]/g, "").replace(/\s+/g, " ").trim();

        for (const rec of records) {
          for (const play of (rec.plays || [])) {
            const playNorm = normalizeTitle(play.title || "");
            for (const c of (play.cast || [])) {
              const actor = stripParen(c.name);
              if (!actor) continue;
              if (!actorMap[actor]) actorMap[actor] = { count: 0, last_year: 0 };
              actorMap[actor].count++;
              if ((rec.year || 0) > actorMap[actor].last_year) actorMap[actor].last_year = rec.year || 0;
            }
            if (targetNorm && playNorm && (playNorm === targetNorm || playNorm.includes(targetNorm) || targetNorm.includes(playNorm))) {
              pastCasts.push({
                year: rec.year,
                date_display: rec.date_display || "",
                assignments: (play.cast || []).map(c => ({ role: c.role || "", actor: stripParen(c.name) }))
              });
            }
          }
        }

        pastCasts.sort((a, b) => (b.year || 0) - (a.year || 0));
        const actorPool = Object.entries(actorMap)
          .map(([name, info]) => ({ name, count: info.count, last_year: info.last_year }))
          .sort((a, b) => b.last_year - a.last_year || b.count - a.count);

        return corsResponse(request, jsonResponse({
          enmoku_id: enmokuId,
          title: entry.short || entry.full || "",
          full_title: entry.full || "",
          roles: entry.cast_names || [],
          past_casts: pastCasts,
          actor_pool: actorPool,
        }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 配役サポート: プラン 個別削除 API
    const castingPlanItemMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/casting\/plans\/([a-zA-Z0-9_-]+)$/);
    if (castingPlanItemMatch && request.method === "DELETE") {
      const gid = castingPlanItemMatch[1];
      const planId = decodeURIComponent(castingPlanItemMatch[2]);
      const kvKey = `group_casting_plans:${gid}`;
      let authCheck = await requireGroupRole(request, env, gid, "member");
      if (!authCheck.ok) authCheck = await requireEditor(request, env);
      if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
      try {
        const raw = await env.CHAT_HISTORY.get(kvKey);
        const data = raw ? JSON.parse(raw) : { plans: [] };
        const before = data.plans.length;
        data.plans = data.plans.filter(p => p.id !== planId);
        if (data.plans.length === before) return corsResponse(request, jsonResponse({ error: "not found" }, 404));
        await env.CHAT_HISTORY.put(kvKey, JSON.stringify(data));
        return corsResponse(request, jsonResponse({ ok: true }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 配役サポート: プラン一覧取得 / 新規保存 API
    const castingPlansMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/casting\/plans$/);
    if (castingPlansMatch) {
      const gid = castingPlansMatch[1];
      const kvKey = `group_casting_plans:${gid}`;

      if (request.method === "POST") {
        let authCheck = await requireGroupRole(request, env, gid, "member");
        if (!authCheck.ok) authCheck = await requireEditor(request, env);
        if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
        try {
          const body = await request.json();
          if (!body.enmoku_title) return corsResponse(request, jsonResponse({ error: "enmoku_title required" }, 400));
          const raw = await env.CHAT_HISTORY.get(kvKey);
          const data = raw ? JSON.parse(raw) : { plans: [] };
          data.plans.unshift({
            id: `cp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            enmoku_id: String(body.enmoku_id || "").slice(0, 100),
            enmoku_title: String(body.enmoku_title).slice(0, 200),
            assignments: (body.assignments || []).slice(0, 50).map(a => ({
              role: String(a.role || "").slice(0, 100),
              actor: String(a.actor || "").slice(0, 100),
            })),
            note: String(body.note || "").slice(0, 1000),
            created_at: new Date().toISOString(),
          });
          if (data.plans.length > 50) data.plans = data.plans.slice(0, 50);
          await env.CHAT_HISTORY.put(kvKey, JSON.stringify(data));
          return corsResponse(request, jsonResponse({ ok: true }));
        } catch (e) {
          return corsResponse(request, jsonResponse({ error: String(e) }, 500));
        }
      }

      try {
        const raw = await env.CHAT_HISTORY.get(kvKey);
        return corsResponse(request, jsonResponse(raw ? JSON.parse(raw) : { plans: [] }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ plans: [], error: String(e) }, 500));
      }
    }

    // ★ 画像 API（アップロード / 配信）
    const imageUploadMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/images$/);
    if (imageUploadMatch && request.method === "POST") {
      const gid = imageUploadMatch[1];
      // 認証: ログイン済みならmanager/editorロールを確認、未ログインは許可
      const imgSession = await getSession(request, env);
      if (imgSession) {
        let imgUploadAuth = await requireGroupRole(request, env, gid, "manager");
        if (!imgUploadAuth.ok) imgUploadAuth = await requireEditor(request, env);
        if (!imgUploadAuth.ok) return corsResponse(request, jsonResponse({ error: imgUploadAuth.error }, imgUploadAuth.status));
      }
      try {
        const formData = await request.formData();
        const file = formData.get("file");
        const imgType = (formData.get("type") || "misc").replace(/[^a-z0-9_-]/g, "");
        if (isAccountingEvidenceFilename(imgType + "-")) return accountingJSON({ error: "証憑は会計画面から追加してください。" }, 400);
        if (!file || !file.name) {
          return corsResponse(request, jsonResponse({ error: "No file provided" }, 400));
        }
        if (file.size > 5 * 1024 * 1024) {
          return corsResponse(request, jsonResponse({ error: "File too large (max 5MB)" }, 400));
        }
        const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
        if (!allowedTypes.includes(file.type)) {
          return corsResponse(request, jsonResponse({ error: "Unsupported file type. Allowed: jpeg, png, webp, gif" }, 400));
        }
        const extMap = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
        const ext = extMap[file.type] || "jpg";
        const filename = `${imgType}-${Date.now()}.${ext}`;
        const r2Key = `images/${gid}/${filename}`;
        const arrayBuffer = await file.arrayBuffer();
        await env.CONTENT_BUCKET.put(r2Key, arrayBuffer, {
          httpMetadata: { contentType: file.type }
        });
        const url = `/api/groups/${gid}/images/${filename}`;
        return corsResponse(request, jsonResponse({ url }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: e.message }, 500));
      }
    }

    const imageServeMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/images\/([a-zA-Z0-9_.\-]+)$/);
    if (imageServeMatch) {
      const gid = imageServeMatch[1];
      const filename = imageServeMatch[2];
      const privateEvidence = isAccountingEvidenceFilename(filename);
      if (privateEvidence) {
        const access = await requireAccountingAccess(request, env, gid, "member");
        if (!access.ok) return accountingJSON({ error: access.error }, access.status);
      }
      if (!["GET", "HEAD"].includes(request.method)) {
        const response = new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
        return privateEvidence ? accountingResponse(response) : response;
      }
      const r2Key = `images/${gid}/${filename}`;
      const obj = await env.CONTENT_BUCKET.get(r2Key);
      if (!obj) {
        const response = new Response(request.method === "HEAD" ? null : "Not Found", { status: 404 });
        return privateEvidence ? accountingResponse(response) : response;
      }
      const ext = (filename.match(/\.([a-z0-9]+)$/i) || [])[1] || "jpg";
      const ctMap = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", pdf: "application/pdf" };
      const ct = ctMap[ext.toLowerCase()] || "image/jpeg";
      const response = new Response(request.method === "HEAD" ? null : obj.body, {
        headers: {
          "Content-Type": ct,
          "X-Content-Type-Options": "nosniff",
          ...(ct === "application/pdf" ? { "Content-Disposition": `inline; filename="${filename}"` } : {}),
          "Cache-Control": "public, max-age=31536000",
          "Access-Control-Allow-Origin": "*"
        }
      });
      return privateEvidence ? accountingResponse(response) : response;
    }

    // ★ 経費管理 API — レシートスキャン
    const expenseScanMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/expenses\/scan$/);
    if (expenseScanMatch && request.method === "POST") {
      const gid = expenseScanMatch[1];
      try {
        // レート制限チェック
        const withinLimit = await checkGeminiRateLimit(env);
        if (!withinLimit) return accountingJSON({ error: "AI利用が上限に達しました。1分後に再試行してください。" }, 429);

        const formData = await request.formData();
        const files = formData.getAll("file").filter(f => f && f.name);
        const docTypes = formData.getAll("docType"); // 各画像の書類タイプ（receipt / invoice）
        if (!files.length) return accountingJSON({ error: "No file provided" }, 400);
        const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
        const extMap = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

        // 全ファイルをR2に保存 & Base64を集める
        const receiptUrls = [];
        const imageParts = [];
        for (let fi = 0; fi < files.length; fi++) {
          const file = files[fi];
          if (file.size > 5 * 1024 * 1024) return accountingJSON({ error: "File too large (max 5MB)" }, 400);
          if (!allowedTypes.includes(file.type)) return accountingJSON({ error: "Unsupported file type" }, 400);
          const ext = extMap[file.type] || "jpg";
          const filename = `receipt-${Date.now()}-${Math.random().toString(36).slice(2,5)}.${ext}`;
          const r2Key = `images/${gid}/${filename}`;
          const arrayBuffer = await file.arrayBuffer();
          await env.CONTENT_BUCKET.put(r2Key, arrayBuffer, { httpMetadata: { contentType: file.type } });
          receiptUrls.push(`/api/groups/${gid}/images/${filename}`);
          const dt = docTypes[fi] || "receipt";
          imageParts.push({ base64: arrayBufferToBase64(arrayBuffer), mimeType: file.type, docType: dt });
        }

        // docType に応じてプロンプトを切り替え
        const allInvoice = docTypes.length > 0 && docTypes.every(dt => dt === "invoice");
        const ocrPrompt = allInvoice ? INVOICE_OCR_PROMPT : RECEIPT_OCR_PROMPT;

        // Gemini Vision OCR（複数画像を一括送信）
        await incrementGeminiCounter(env);
        const ocrResult = await callGeminiVisionMulti(env, "あなたはレシート読み取りアシスタントです。正確に情報を抽出してください。", imageParts, ocrPrompt);

        // OCR結果を正規化
        let documents = [];
        if (ocrResult) {
          if (Array.isArray(ocrResult.documents) && ocrResult.documents.length) {
            documents = ocrResult.documents;
          } else if (ocrResult.vendor || ocrResult.total || ocrResult.date) {
            documents = [ocrResult];
          }
        }
        if (!documents.length) documents = [{ date: null, vendor: null, total: null, items: [] }];
        // Geminiが返さなかった場合、フロントエンドから送られたdocTypeをフォールバック設定
        documents.forEach((doc, di) => {
          if (!doc.docType && docTypes[di]) doc.docType = docTypes[di];
        });

        return accountingJSON({
          receipt_urls: receiptUrls,
          receipt_url: receiptUrls[0] || null,
          ocr: documents[0],
          documents,
        });
      } catch (e) {
        return accountingJSON({ error: String(e) }, 500);
      }
    }

    // ★ 経費管理 API — 証憑（画像・PDF）アップロード（OCRなし）
    const expenseUploadMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/expenses\/upload$/);
    if (expenseUploadMatch && request.method === "POST") {
      const gid = expenseUploadMatch[1];
      try {
        const formData = await request.formData();
        const file = formData.get("file");
        const evidence = await readEvidenceFile(file);
        if (evidence.error) return accountingJSON({ error: evidence.error }, 400);
        const filename = `evidence-${crypto.randomUUID()}.${evidence.extension}`;
        const r2Key = `images/${gid}/${filename}`;
        await env.CONTENT_BUCKET.put(r2Key, evidence.bytes, { httpMetadata: { contentType: evidence.contentType } });
        const receiptUrl = `/api/groups/${gid}/images/${filename}`;
        return accountingJSON({ receipt_url: receiptUrl });
      } catch (e) {
        return accountingJSON({ error: String(e) }, 500);
      }
    }

    // ★ 経費管理 API — CRUD
    const expenseApiMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/expenses$/);
    if (expenseApiMatch) {
      const gid = expenseApiMatch[1];
      const kvKey = `group_expenses:${gid}`;
      const defaultExpCats = ["衣装・かつら","小道具・大道具","会場費","交通費","食費・飲料","通信・印刷","その他"];
      const defaultIncCats = ["補助金・助成金","公演収入","会費","寄付・協賛金","物販収入","その他収入"];
      if (request.method === "HEAD") return accountingResponse(new Response(null, { headers: { "Content-Type": "application/json; charset=utf-8" } }));
      if (request.method === "POST") {
        try {
          const body = await request.json();
          const MAX_EXPENSES = 500;
          const rawExpenses = body.expenses || [];
          let expenses = rawExpenses;
          if (!validAccountingEvidenceReferences(rawExpenses, gid)) return accountingJSON({ error: "証憑には、この団体の会計画面で追加した画像・PDFを指定してください。" }, 400);
          if (expenses.length > MAX_EXPENSES) expenses = expenses.slice(-MAX_EXPENSES);
          const expenseCategories = body.expenseCategories || body.categories || defaultExpCats;
          const incomeCategories = body.incomeCategories || defaultIncCats;
          const fyStartMonth = (body.fyStartMonth >= 1 && body.fyStartMonth <= 12) ? body.fyStartMonth : undefined;
          const carryForward = (body.carryForward && typeof body.carryForward === "object") ? body.carryForward : null;
          const categoryMapping = (body.categoryMapping && typeof body.categoryMapping === "object") ? body.categoryMapping : null;
          const closedFYs = (body.closedFYs && typeof body.closedFYs === "object" && !Array.isArray(body.closedFYs)) ? body.closedFYs : null;
          const saveData = { expenses, expenseCategories, incomeCategories, updatedAt: new Date().toISOString() };
          if (fyStartMonth) saveData.fyStartMonth = fyStartMonth;
          // Preserve existing carryForward/categoryMapping, merge if body sends new values
          try {
            const existing = await env.CHAT_HISTORY.get(kvKey);
            if (existing) {
              const prev = JSON.parse(existing);
              // 締め済み年度（closedFYs）の明細・繰越は変更を拒否する
              const prevClosed = (prev.closedFYs && typeof prev.closedFYs === "object") ? prev.closedFYs : {};
              // 締めは「既存 ∪ 送信分」。解除は unlockFY で明示されたときだけ（古い画面からの保存で黙って外れないように）
              const nextClosed = Object.assign({}, prevClosed);
              for (const [k, v] of Object.entries(closedFYs || {})) { if (v) nextClosed[k] = v; }
              const unlockFY = String(body.unlockFY || "");
              if (unlockFY) delete nextClosed[unlockFY];
              const stillClosed = Object.keys(prevClosed).filter(k => nextClosed[k]);
              const sm = prev.fyStartMonth || 4;
              const fyOf = (e) => {
                const ov = parseInt(e.fy);
                if (ov > 0) return ov;
                const [y, m] = String(e.date || "0-1").split("-").map(Number);
                return m >= sm ? y : y - 1;
              };
              // 件数上限の切り捨ては締め済み年度の明細を対象外にする（締めた年度が黙って欠けないように）
              if (rawExpenses.length > MAX_EXPENSES && Object.keys(nextClosed).length) {
                const isLocked = (e) => !!nextClosed[String(fyOf(e))];
                const lockedCount = rawExpenses.filter(isLocked).length;
                const room = MAX_EXPENSES - lockedCount;
                if (room <= 0) {
                  return accountingJSON({ error: `明細が上限（${MAX_EXPENSES}件）を超えています。締め済み年度を解除して古い明細を整理してください` }, 400);
                }
                let dropLeft = rawExpenses.length - MAX_EXPENSES;
                expenses = rawExpenses.filter(e => {
                  if (isLocked(e) || dropLeft <= 0) return true;
                  dropLeft--;
                  return false;
                });
                saveData.expenses = expenses;
              }
              if (stillClosed.length) {
                if (fyStartMonth && fyStartMonth !== sm) {
                  return accountingJSON({ error: "締め済みの年度があるため、年度の開始月は変更できません" }, 409);
                }
                const snapshot = (list, fy) => JSON.stringify(
                  (list || []).filter(e => fyOf(e) === fy).sort((x, y) => String(x.id).localeCompare(String(y.id)))
                );
                const prevCf = prev.carryForward || {};
                const nextCf = Object.assign({}, prevCf, carryForward || {});
                for (const k of stillClosed) {
                  const fy = parseInt(k);
                  if (snapshot(prev.expenses, fy) !== snapshot(rawExpenses, fy) || (prevCf[k] || 0) !== (nextCf[k] || 0)) {
                    return accountingJSON({ error: `${fy}年度は締め済みのため変更できません。先に締めを解除してください` }, 409);
                  }
                }
              }
              // closedFYs: 既存 ∪ 送信分 から unlockFY を除いたもの
              if (Object.keys(nextClosed).length || prev.closedFYs) { saveData.closedFYs = nextClosed; }
              if (prev.carryForward) {
                saveData.carryForward = carryForward
                  ? Object.assign({}, prev.carryForward, carryForward)
                  : prev.carryForward;
              } else if (carryForward) {
                saveData.carryForward = carryForward;
              }
              // categoryMapping: 送信されればそのまま上書き、なければ既存を維持
              if (categoryMapping) { saveData.categoryMapping = categoryMapping; }
              else if (prev.categoryMapping) { saveData.categoryMapping = prev.categoryMapping; }
            } else {
              if (carryForward) saveData.carryForward = carryForward;
              if (categoryMapping) saveData.categoryMapping = categoryMapping;
              if (closedFYs) saveData.closedFYs = closedFYs;
            }
          } catch(_) {
            if (carryForward) saveData.carryForward = carryForward;
            if (categoryMapping) saveData.categoryMapping = categoryMapping;
            if (closedFYs) saveData.closedFYs = closedFYs;
          }
          await env.CHAT_HISTORY.put(kvKey, JSON.stringify(saveData));
          return accountingJSON({ ok: true });
        } catch (e) {
          return accountingJSON({ error: String(e) }, 500);
        }
      }
      // GET
      try {
        const raw = await env.CHAT_HISTORY.get(kvKey);
        const data = raw ? JSON.parse(raw) : { expenses: [], expenseCategories: defaultExpCats, incomeCategories: defaultIncCats };
        return accountingJSON(data);
      } catch (e) {
        return accountingJSON({ expenses: [], error: String(e) }, 500);
      }
    }

    // ★ 経費管理 API — CSVエクスポート
    const expenseExportMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/expenses\/export$/);
    if (expenseExportMatch && ["GET", "HEAD"].includes(request.method)) {
      const gid = expenseExportMatch[1];
      try {
        const url = new URL(request.url);
        const fy = url.searchParams.get("fy") || "";
        const month = url.searchParams.get("month") || "";
        const raw = await env.CHAT_HISTORY.get(`group_expenses:${gid}`);
        const data = raw ? JSON.parse(raw) : { expenses: [] };
        let expenses = data.expenses || [];
        if (fy) {
          const fyNum = parseInt(fy);
          const sm = data.fyStartMonth || 4;
          const pad2 = n => String(n).padStart(2, "0");
          const start = `${fyNum}-${pad2(sm)}-01`;
          let endM = sm - 1, endY = fyNum + 1;
          if (endM < 1) { endM = 12; endY = fyNum; }
          const lastDay = new Date(endY, endM, 0).getDate();
          const end = `${endY}-${pad2(endM)}-${pad2(lastDay)}`;
          // 計上年度 fy が指定されたエントリはそれを優先（前年度分の支払いなど）
          expenses = expenses.filter(e => {
            const ov = parseInt(e.fy);
            if (ov > 0) return ov === fyNum;
            return (e.date || "") >= start && (e.date || "") <= end;
          });
        } else if (month) {
          expenses = expenses.filter(e => (e.date || "").startsWith(month));
        }
        expenses.sort((a, b) => (a.date || "").localeCompare(b.date || ""));

        // BOM + UTF-8 CSV — 通帳形式（残高付き）
        const BOM = "\uFEFF";
        const catMap = data.categoryMapping || {};
        const cfMap = data.carryForward || {};
        const fyNum2 = fy ? parseInt(fy) : 0;
        const cfAmount = fyNum2 ? (cfMap[String(fyNum2)] || 0) : 0;
        let runningBalance = cfAmount;
        const header = "日付,摘要,入金,出金,残高,カテゴリ,メモ";
        const rows = [];
        if (fyNum2 && cfAmount) {
          rows.push(["（期首）", csvEscape("前年度繰越"), "", "", cfAmount, "", ""].join(","));
        }
        expenses.forEach(e => {
          const isIncome = e.type === "income";
          const amt = e.amount || 0;
          runningBalance += isIncome ? amt : -amt;
          const items = (e.items || []).map(i => `${i.name || ""}×${i.quantity || 1}(¥${i.price || 0})`).join(" / ");
          rows.push([
            e.date || "",
            csvEscape(e.vendor || ""),
            isIncome ? amt : "",
            isIncome ? "" : amt,
            runningBalance,
            csvEscape(catMap[e.category] || e.category || ""),
            csvEscape((e.memo || "") + (items ? " " + items : "")),
          ].join(","));
        });
        if (fyNum2) {
          rows.push(["（期末）", csvEscape("期末残高"), "", "", runningBalance, "", ""].join(","));
        }
        const csv = BOM + header + "\n" + rows.join("\n");

        const filename = fy ? `accounting_${fy}.csv` : (month ? `accounting_${month}.csv` : "accounting_all.csv");
        return accountingResponse(new Response(request.method === "HEAD" ? null : csv, {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="${filename}"`,
          },
        }));
      } catch (e) {
        return accountingJSON({ error: String(e) }, 500);
      }
    }

    // ★ ユーザー画像 API（RECO 写真添付用）
    if (path === "/api/user/images" && request.method === "POST") {
      try {
        const formData = await request.formData();
        const file = formData.get("file");
        const userId = formData.get("user_id") || "anonymous";
        const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
        if (!file || !file.name) {
          return corsResponse(request, jsonResponse({ error: "No file provided" }, 400));
        }
        if (file.size > 3 * 1024 * 1024) {
          return corsResponse(request, jsonResponse({ error: "File too large (max 3MB)" }, 400));
        }
        const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
        if (!allowedTypes.includes(file.type)) {
          return corsResponse(request, jsonResponse({ error: "Unsupported file type. Allowed: jpeg, png, webp" }, 400));
        }
        const extMap = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
        const ext = extMap[file.type] || "jpg";
        const filename = `reco-${Date.now()}.${ext}`;
        const r2Key = `user-images/${safeUserId}/${filename}`;
        const arrayBuffer = await file.arrayBuffer();
        await env.CONTENT_BUCKET.put(r2Key, arrayBuffer, {
          httpMetadata: { contentType: file.type }
        });
        const url = `/api/user/images/${safeUserId}/${filename}`;
        return corsResponse(request, jsonResponse({ url }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: e.message }, 500));
      }
    }

    const userImageServeMatch = path.match(/^\/api\/user\/images\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_.\-]+)$/);
    if (userImageServeMatch && request.method === "GET") {
      const userId = userImageServeMatch[1];
      const filename = userImageServeMatch[2];
      const r2Key = `user-images/${userId}/${filename}`;
      const obj = await env.CONTENT_BUCKET.get(r2Key);
      if (!obj) return new Response("Not Found", { status: 404 });
      const ext = (filename.match(/\.([a-z0-9]+)$/i) || [])[1] || "jpg";
      const ctMap = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
      const ct = ctMap[ext.toLowerCase()] || "image/jpeg";
      return new Response(obj.body, {
        headers: {
          "Content-Type": ct,
          "Cache-Control": "public, max-age=31536000",
          "Access-Control-Allow-Origin": "*"
        }
      });
    }

    // ★ 台本 API（アップロード / 一覧 / rawダウンロード / 削除）
    const scriptUploadMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/scripts\/upload$/);
    if (scriptUploadMatch && request.method === "POST") {
      const gid = scriptUploadMatch[1];
      const uploadAuth = gid === "labo"
        ? await requireEditor(request, env)
        : await requireGroupRole(request, env, gid, "manager");
      if (!uploadAuth.ok) return corsResponse(request, jsonResponse({ error: uploadAuth.error }, uploadAuth.status));
      try {
        const formData = await request.formData();
        const file = formData.get("file");
        const title = formData.get("title") || "";
        const play = formData.get("play") || "";
        const perfDate = formData.get("perf_date") || "";
        const perfVenue = formData.get("perf_venue") || "";
        const perfTag = formData.get("performance_tag") || "";
        const memo = formData.get("memo") || "";
        const visibility = formData.get("visibility") || "private";

        if (!file || !file.name) {
          return corsResponse(request, jsonResponse({ error: "No file provided" }, 400));
        }
        if (file.size > 10 * 1024 * 1024) {
          return corsResponse(request, jsonResponse({ error: "File too large (max 10MB)" }, 400));
        }

        const ext = (file.name.match(/\.([a-z0-9]+)$/i) || [])[1] || "txt";
        const allowedExt = ["txt", "pdf", "json", "docx"];
        if (!allowedExt.includes(ext.toLowerCase())) {
          return corsResponse(request, jsonResponse({ error: "Unsupported file type. Allowed: txt, pdf, json, docx" }, 400));
        }

        const base = (title || file.name.replace(/\.[^.]+$/, ""))
          .toLowerCase().replace(/[^a-z0-9ぁ-んァ-ヶ一-龠_-]/g, "_").replace(/_+/g, "_").slice(0, 50)
          || "script";
        const suffix = perfDate ? "_" + perfDate.replace(/-/g, "") : "";
        let id = base + suffix;
        const kvKey0 = `group_scripts:${gid}`;
        const raw0 = await env.CHAT_HISTORY.get(kvKey0);
        const existing0 = raw0 ? JSON.parse(raw0) : { scripts: [] };
        if (existing0.scripts.some(s => s.id === id)) {
          id = id + "_" + Date.now().toString(36);
        }
        const filename = id + "." + ext.toLowerCase();
        const r2Key = `scripts/${gid}/${filename}`;

        const arrayBuffer = await file.arrayBuffer();
        await env.CONTENT_BUCKET.put(r2Key, arrayBuffer, {
          httpMetadata: { contentType: file.type || "application/octet-stream" }
        });

        const data = existing0;
        data.scripts = data.scripts.filter(s => s.id !== id);
        data.scripts.push({
          id, title: title || file.name, play, filename,
          type: ext.toLowerCase() === "pdf" ? "pdf" : ext.toLowerCase() === "docx" ? "docx" : ext.toLowerCase() === "json" ? "json" : "text",
          size: file.size,
          perf_date: perfDate,
          perf_venue: perfVenue,
          performance_tag: perfTag,
          memo,
          visibility,
          uploaded_at: new Date().toISOString()
        });
        await env.CHAT_HISTORY.put(kvKey0, JSON.stringify(data));

        return corsResponse(request, jsonResponse({ ok: true, id, filename }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    const scriptRawMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/scripts\/([^/]+)\/raw$/);
    if (scriptRawMatch) {
      const gid = scriptRawMatch[1];
      const sid = decodeURIComponent(scriptRawMatch[2]);
      // shared台本は認証なしで閲覧可能、それ以外はメンバー認証必要
      const kvKey = `group_scripts:${gid}`;
      const rawKv = await env.CHAT_HISTORY.get(kvKey);
      const kvData = rawKv ? JSON.parse(rawKv) : { scripts: [] };
      const meta = kvData.scripts.find(s => s.id === sid);
      const isShared = meta && meta.visibility === "shared";
      if (!isShared) {
        const rawAuth = gid === "labo"
          ? await requireEditor(request, env)
          : await requireGroupRole(request, env, gid, "member");
        if (!rawAuth.ok) return corsResponse(request, jsonResponse({ error: rawAuth.error }, rawAuth.status));
      }
      try {
        const filename = meta ? meta.filename : sid + ".json";
        const r2Key = `scripts/${gid}/${filename}`;
        const obj = await env.CONTENT_BUCKET.get(r2Key);
        if (!obj) return new Response("Not Found", { status: 404 });
        const ct = filename.endsWith(".pdf") ? "application/pdf"
                 : filename.endsWith(".docx") ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                 : filename.endsWith(".json") ? "application/json; charset=utf-8"
                 : "text/plain; charset=utf-8";
        return new Response(obj.body, {
          headers: {
            "Content-Type": ct,
            "Content-Disposition": `inline; filename="${filename}"`,
            "Cache-Control": "no-cache",
            "Access-Control-Allow-Origin": "*",
          }
        });
      } catch (e) {
        return new Response("Error: " + e.message, { status: 500 });
      }
    }

    const scriptDeleteMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/scripts\/([^/]+)$/);
    if (scriptDeleteMatch && request.method === "DELETE") {
      const gid = scriptDeleteMatch[1];
      const delAuth = gid === "labo"
        ? await requireEditor(request, env)
        : await requireGroupRole(request, env, gid, "manager");
      if (!delAuth.ok) return corsResponse(request, jsonResponse({ error: delAuth.error }, delAuth.status));
      const sid = decodeURIComponent(scriptDeleteMatch[2]);
      try {
        const kvKey = `group_scripts:${gid}`;
        const raw = await env.CHAT_HISTORY.get(kvKey);
        const data = raw ? JSON.parse(raw) : { scripts: [] };
        const meta = data.scripts.find(s => s.id === sid);
        if (meta) {
          await env.CONTENT_BUCKET.delete(`scripts/${gid}/${meta.filename}`);
          data.scripts = data.scripts.filter(s => s.id !== sid);
          await env.CHAT_HISTORY.put(kvKey, JSON.stringify(data));
        }
        return corsResponse(request, jsonResponse({ ok: true }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    if (scriptDeleteMatch && request.method === "PATCH") {
      const gid = scriptDeleteMatch[1];
      const patchAuth = gid === "labo"
        ? await requireEditor(request, env)
        : await requireGroupRole(request, env, gid, "manager");
      if (!patchAuth.ok) return corsResponse(request, jsonResponse({ error: patchAuth.error }, patchAuth.status));
      const sid = decodeURIComponent(scriptDeleteMatch[2]);
      try {
        const body = await request.json();
        const kvKey = `group_scripts:${gid}`;
        const raw = await env.CHAT_HISTORY.get(kvKey);
        const data = raw ? JSON.parse(raw) : { scripts: [] };
        const idx = data.scripts.findIndex(s => s.id === sid);
        if (idx < 0) return corsResponse(request, jsonResponse({ error: "Not found" }, 404));
        const allowed = ["title", "play", "perf_date", "perf_venue", "performance_tag", "memo", "visibility"];
        for (const key of allowed) {
          if (body[key] !== undefined) data.scripts[idx][key] = body[key];
        }
        data.scripts[idx].updated_at = new Date().toISOString();
        await env.CHAT_HISTORY.put(kvKey, JSON.stringify(data));
        return corsResponse(request, jsonResponse({ ok: true, script: data.scripts[idx] }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    const scriptListApiMatch = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)\/scripts$/);
    if (scriptListApiMatch && request.method === "GET") {
      const gid = scriptListApiMatch[1];
      const listAuth = gid === "labo"
        ? await requireEditor(request, env)
        : await requireGroupRole(request, env, gid, "member");
      if (!listAuth.ok) return corsResponse(request, jsonResponse({ error: listAuth.error }, listAuth.status));
      try {
        const kvKey = `group_scripts:${gid}`;
        const raw = await env.CHAT_HISTORY.get(kvKey);
        const data = raw ? JSON.parse(raw) : { scripts: [] };
        const listed = await env.CONTENT_BUCKET.list({ prefix: `scripts/${gid}/` });
        const r2Only = (listed.objects || []).filter(o => {
          const fn = o.key.replace(`scripts/${gid}/`, "");
          return fn.endsWith(".json") && !data.scripts.some(s => s.filename === fn);
        }).map(o => {
          const fn = o.key.replace(`scripts/${gid}/`, "");
          const id = fn.replace(".json", "");
          return { id, title: id, filename: fn, type: "json", size: o.size || 0, visibility: "private", uploaded_at: "" };
        });
        return corsResponse(request, jsonResponse({ scripts: [...data.scripts, ...r2Only] }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ scripts: [], error: String(e) }, 500));
      }
    }

    // ★ 会場マスター
    if (path === "/api/venues") {
      const venues = [
        { id: "kabukiza",  name: "歌舞伎座",   group: "大歌舞伎" },
        { id: "shinbashi", name: "新橋演舞場", group: "大歌舞伎" },
        { id: "osaka",     name: "大阪松竹座", group: "大歌舞伎" },
        { id: "kyoto",     name: "南座",       group: "大歌舞伎" },
        { id: "nagoya",    name: "御園座",     group: "大歌舞伎" },
        { id: "hakataza",  name: "博多座",     group: "大歌舞伎" },
        { id: "kera",      name: "気良座",     group: "地歌舞伎" },
      ];
      return corsResponse(request, jsonResponse(venues));
    }

    // 演目タイトル一覧（軽量: catalog.json のみ。LIVE ページの NAVI 照合用）
    // 著者データ一括マイグレーション（マスターのみ）
    if (path === "/api/enmoku/migrate-authors" && request.method === "POST") {
      const session = await getSession(request, env);
      if (!session) return corsResponse(request, jsonResponse({ error: "ログインが必要です" }, 401));
      const isMaster = await checkIsMaster(env, session.userId);
      if (!isMaster) return corsResponse(request, jsonResponse({ error: "マスター権限が必要です" }, 403));
      try {
        const body = await request.json();
        const oldUserId = body.oldUserId || "keranosuke_system";
        const newUserId = body.newUserId || session.userId;
        const newDisplayName = body.displayName || "けらのすけ";
        const catalog = await loadEnmokuCatalog(env);
        let updated = 0;
        for (const entry of catalog) {
          const obj = await env.ENMOKU_BUCKET.get(`${entry.id}.json`);
          if (!obj) continue;
          const data = await obj.json();
          if (!data.authors || !data.authors.length) continue;
          let changed = false;
          data.authors = data.authors.map(a => {
            if (a.userId === oldUserId) {
              changed = true;
              return { ...a, userId: newUserId, displayName: newDisplayName };
            }
            if (a.userId === newUserId && a.displayName !== newDisplayName) {
              changed = true;
              return { ...a, displayName: newDisplayName };
            }
            return a;
          });
          if (changed) {
            await env.ENMOKU_BUCKET.put(`${entry.id}.json`, JSON.stringify(data, null, 2), {
              httpMetadata: { contentType: "application/json" },
            });
            updated++;
          }
        }
        return corsResponse(request, jsonResponse({ ok: true, updated, total: catalog.length }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }


    if (path === "/api/enmoku/titles") {
      try {
        const catalog = await loadEnmokuCatalog(env);
        const titles = (catalog || []).map(e => ({ id: e.id, short: e.short || "", full: e.full || "" }));
        return corsResponse(request, jsonResponse(titles));
      } catch (e) {
        return corsResponse(request, jsonResponse([]));
      }
    }

    if (path === "/api/enmoku/catalog") {
      try {
        const catalogLang = new URL(request.url).searchParams.get("lang") || "ja";
        const cacheKey = catalogLang === "en" ? "__enhancedCatalogCacheEn" : "__enhancedCatalogCache";
        if (!globalThis[cacheKey]) {
          const catalog = await loadEnmokuCatalog(env);
          const enhanced = await Promise.all((catalog || []).map(async (entry) => {
            try {
              const data = await loadEnmokuJson(env, entry.id, catalogLang);
              if (!data) return entry;
              const result = {
                ...entry,
                aliases: data.aliases || [],
                cast_names: (data.cast || []).map(c => ({ name: c.name, id: c.id }))
              };
              if (catalogLang === "en" && data.title_short) {
                result.short = data.title_short;
                result.full = data.title || result.full;
              }
              return result;
            } catch { return entry; }
          }));
          globalThis[cacheKey] = enhanced;
        }
        return corsResponse(request, jsonResponse(globalThis[cacheKey]));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 演目キャスト画像 API（アップロード / 配信）
    if (path === "/api/enmoku/images" && request.method === "POST") {
      let authCheck = await requireEditor(request, env);
      if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
      try {
        const formData = await request.formData();
        const file = formData.get("file");
        if (!file || !file.name) {
          return corsResponse(request, jsonResponse({ error: "No file provided" }, 400));
        }
        if (file.size > 5 * 1024 * 1024) {
          return corsResponse(request, jsonResponse({ error: "File too large (max 5MB)" }, 400));
        }
        const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
        if (!allowedTypes.includes(file.type)) {
          return corsResponse(request, jsonResponse({ error: "Unsupported file type. Allowed: jpeg, png, webp, gif" }, 400));
        }
        const extMap = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
        const ext = extMap[file.type] || "jpg";
        const filename = `cast-${Date.now()}.${ext}`;
        const r2Key = `images/${filename}`;
        const arrayBuffer = await file.arrayBuffer();
        await env.ENMOKU_BUCKET.put(r2Key, arrayBuffer, {
          httpMetadata: { contentType: file.type }
        });
        const url = `/api/enmoku/images/${filename}`;
        return corsResponse(request, jsonResponse({ url }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: e.message }, 500));
      }
    }
    {
      const enmokuImageMatch = path.match(/^\/api\/enmoku\/images\/([a-zA-Z0-9_.\-]+)$/);
      if (enmokuImageMatch && request.method === "GET") {
        const filename = enmokuImageMatch[1];
        const r2Key = `images/${filename}`;
        const obj = await env.ENMOKU_BUCKET.get(r2Key);
        if (!obj) return new Response("Not Found", { status: 404 });
        const ext = (filename.match(/\.([a-z0-9]+)$/i) || [])[1] || "jpg";
        const ctMap = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
        const ct = ctMap[ext.toLowerCase()] || "image/jpeg";
        return new Response(obj.body, {
          headers: {
            "Content-Type": ct,
            "Cache-Control": "public, max-age=31536000, immutable",
            "Access-Control-Allow-Origin": "*",
          }
        });
      }
    }

    if (path.startsWith("/api/enmoku/")) {
      const rawId = path.replace("/api/enmoku/", "").split("?")[0].trim();
      const id = rawId ? decodeURIComponent(rawId) : "";

      // POST: 演目英訳（1演目ずつ or ?all=1 でまだ未翻訳の次の1つ）
      if (id === "translate-en" && request.method === "POST") {
        try {
          if (!env.GEMINI_API_KEY) return corsResponse(request, jsonResponse({ error: "No GEMINI_API_KEY" }, 500));
          const url = new URL(request.url);
          let targetId = url.searchParams.get("id");

          // id未指定: 未翻訳の最初の1つを自動選択
          if (!targetId) {
            const catalog = await loadEnmokuCatalog(env);
            for (const entry of catalog) {
              const existing = await env.ENMOKU_BUCKET.get(`${entry.id}.en.json`);
              if (!existing) { targetId = entry.id; break; }
            }
            if (!targetId) return corsResponse(request, jsonResponse({ ok: true, status: "all_done" }));
          }

          const data = await loadEnmokuJson(env, targetId);
          if (!data) return corsResponse(request, jsonResponse({ error: "not found", id: targetId }, 404));

          const enData = await translateEnmoku(env, data);
          if (!enData) return corsResponse(request, jsonResponse({ error: "translate_failed", id: targetId }, 500));

          await env.ENMOKU_BUCKET.put(`${targetId}.en.json`, JSON.stringify(enData, null, 2), {
            httpMetadata: { contentType: "application/json" },
          });
          return corsResponse(request, jsonResponse({ ok: true, id: targetId, status: "translated" }));
        } catch (e) {
          return corsResponse(request, jsonResponse({ error: String(e) }, 500));
        }
      }

      // PUT: R2 への保存（LABO エディタ用・承認済みエディターのみ）
      if (id && id !== "catalog" && request.method === "PUT") {
        try {
          const editorCheck = await requireEditor(request, env);
          if (!editorCheck.ok) {
            return corsResponse(request, jsonResponse({ error: editorCheck.error }, editorCheck.status));
          }

          const body = await request.json();
          if (!body || !body.title) {
            return corsResponse(request, jsonResponse({ error: "title is required" }, 400));
          }

          // catalog用メタデータを分離して保存
          const catalogGroup = body._catalog_group || null;
          const catalogSortKey = body._catalog_sort_key || null;
          delete body._catalog_group;
          delete body._catalog_sort_key;

          // R2 に演目データを保存
          await env.ENMOKU_BUCKET.put(`${id}.json`, JSON.stringify(body, null, 2), {
            httpMetadata: { contentType: "application/json" },
          });

          // catalog.json を更新（無ければフォールバックカタログを元に新規作成）
          try {
            let catalog = [];
            const catObj = await env.ENMOKU_BUCKET.get("catalog.json");
            if (catObj) {
              catalog = await catObj.json();
            } else {
              catalog = (await loadEnmokuCatalog(env)).map(c => ({
                id: c.id, short: c.short, full: c.full,
                sort_key: c.sort_key || "", group: c.group || null,
              }));
            }

            const idx = catalog.findIndex(c => c.id === id);
            // info["種別"] からジャンルコードを生成
            const genreText = (body.info && body.info["種別"]) ? String(body.info["種別"]) : "";
            const genreCode = genreText.includes("世話") ? "sewamono"
              : genreText.includes("時代") ? "jidaimono"
              : genreText.includes("舞踊") || genreText.includes("所作") ? "shosagoto"
              : genreText ? "other" : null;
            const entry = {
              id,
              short: body.title_short || body.title,
              full: body.title,
              sort_key: catalogSortKey || "",
              group: catalogGroup,
              ...(genreCode ? { genre: genreCode } : {}),
              ...(body.duration_min != null ? { duration_min: body.duration_min } : {}),
            };
            if (idx >= 0) {
              catalog[idx] = { ...catalog[idx], ...entry };
            } else {
              catalog.push(entry);
            }
            catalog.sort((a, b) => (a.sort_key || a.short || "").localeCompare(b.sort_key || b.short || "", "ja"));

            await env.ENMOKU_BUCKET.put("catalog.json", JSON.stringify(catalog, null, 2), {
              httpMetadata: { contentType: "application/json" },
            });

            // キャッシュを無効化
            clearEnmokuCatalogCache();
            globalThis.__enhancedCatalogCache = null;
          } catch (catErr) {
            console.log("catalog.json update error:", String(catErr));
          }

          return corsResponse(request, jsonResponse({ ok: true, id }));
        } catch (e) {
          return corsResponse(request, jsonResponse({ error: String(e) }, 500));
        }
      }

      // GET: 演目データ取得
      if (id && id !== "catalog") {
        try {
          let data = await loadEnmokuJson(env, id);
          if (!data) {
            const aliasKey = ENMOKU_ALIAS[id];
            if (aliasKey) data = await loadEnmokuJson(env, aliasKey);
          }
          if (!data) {
            const catalog = await loadEnmokuCatalog(env);
            const entry = Array.isArray(catalog) && catalog.find(
              (c) => c.id === id || String(c.short || "") === String(id) || String(c.full || "") === String(id)
            );
            if (entry) {
              data = await loadEnmokuJson(env, entry.key) || await loadEnmokuJson(env, entry.short) || await loadEnmokuJson(env, entry.full);
            }
          }
          if (!data) return corsResponse(request, jsonResponse({ error: "not found" }, 404));

          // 編集用: catalog からグループ・ソートキーを付与
          if (request.method === "GET") {
            try {
              const catalog = await loadEnmokuCatalog(env);
              const catEntry = catalog.find(c => c.id === id);
              if (catEntry) {
                data._catalog_group = catEntry.group || null;
                data._catalog_sort_key = catEntry.sort_key || null;
              }
            } catch (_) {}
          }

          return corsResponse(request, jsonResponse(data));
        } catch (e) {
          return corsResponse(request, jsonResponse({ error: String(e) }, 500));
        }
      }
    }

    if (path === "/api/actors") {
      try {
        if (!globalThis.__actorsCache) {
          const obj = await env.CONTENT_BUCKET.get("actors.json");
          if (!obj) return corsResponse(request, jsonResponse({ error: "not found" }, 404));
          globalThis.__actorsCache = await obj.json();
        }
        return corsResponse(request, jsonResponse(globalThis.__actorsCache));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    if (path === "/api/jikabuki/groups" && request.method === "GET") {
      try {
        const GATE_MAP = Object.fromEntries((await loadGateGroups(env)).map(g => [g.name, g.id]));
        const obj = await env.CONTENT_BUCKET.get("jikabuki_groups.json");
        if (!obj) return corsResponse(request, jsonResponse({ groups: [], count: 0 }));
        const data = await obj.json();
        const groups = (data.groups || []).map(g => ({
          name: g.name,
          prefecture: g.prefecture || "",
          venue: g.venue || "",
          gate_id: GATE_MAP[g.name] || "",
          links: g.links || {},
        }));
        return corsResponse(request, jsonResponse({ groups, count: groups.length }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ 芝居小屋 共有DB API
    if (path === "/api/theaters" && request.method === "GET") {
      try {
        const raw = await env.CHAT_HISTORY.get("theaters_registry");
        const data = raw ? JSON.parse(raw) : { theaters: [] };
        return corsResponse(request, jsonResponse(data));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }
    if (path === "/api/theaters" && request.method === "POST") {
      let authCheck = await requireEditor(request, env);
      if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
      try {
        const body = await request.json();
        const t = body.theater;
        if (!t || !t.id || !t.name) return corsResponse(request, jsonResponse({ error: "id and name are required" }, 400));
        const raw = await env.CHAT_HISTORY.get("theaters_registry");
        const data = raw ? JSON.parse(raw) : { theaters: [] };
        const idx = data.theaters.findIndex(x => x.id === t.id);
        t.updated_at = new Date().toISOString();
        if (idx >= 0) { data.theaters[idx] = { ...data.theaters[idx], ...t }; } else { data.theaters.push(t); }
        await env.CHAT_HISTORY.put("theaters_registry", JSON.stringify(data));
        return corsResponse(request, jsonResponse({ ok: true, theater: t }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }
    {
      const theaterDeleteMatch = path.match(/^\/api\/theaters\/([a-zA-Z0-9_-]+)$/);
      if (theaterDeleteMatch && request.method === "DELETE") {
        let authCheck = await requireEditor(request, env);
        if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
        try {
          const tid = theaterDeleteMatch[1];
          const raw = await env.CHAT_HISTORY.get("theaters_registry");
          const data = raw ? JSON.parse(raw) : { theaters: [] };
          data.theaters = data.theaters.filter(x => x.id !== tid);
          await env.CHAT_HISTORY.put("theaters_registry", JSON.stringify(data));
          return corsResponse(request, jsonResponse({ ok: true }));
        } catch (e) {
          return corsResponse(request, jsonResponse({ error: String(e) }, 500));
        }
      }
    }

    // ★ 芝居小屋 画像 API（アップロード / 配信）
    if (path === "/api/theaters/images" && request.method === "POST") {
      let authCheck = await requireEditor(request, env);
      if (!authCheck.ok) return corsResponse(request, jsonResponse({ error: authCheck.error }, authCheck.status));
      try {
        const formData = await request.formData();
        const file = formData.get("file");
        if (!file || !file.name) {
          return corsResponse(request, jsonResponse({ error: "No file provided" }, 400));
        }
        if (file.size > 5 * 1024 * 1024) {
          return corsResponse(request, jsonResponse({ error: "File too large (max 5MB)" }, 400));
        }
        const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
        if (!allowedTypes.includes(file.type)) {
          return corsResponse(request, jsonResponse({ error: "Unsupported file type. Allowed: jpeg, png, webp, gif" }, 400));
        }
        const extMap = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
        const ext = extMap[file.type] || "jpg";
        const filename = `theater-${Date.now()}.${ext}`;
        const r2Key = `images/theaters/${filename}`;
        const arrayBuffer = await file.arrayBuffer();
        await env.CONTENT_BUCKET.put(r2Key, arrayBuffer, {
          httpMetadata: { contentType: file.type }
        });
        const url = `/api/theaters/images/${filename}`;
        return corsResponse(request, jsonResponse({ url }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: e.message }, 500));
      }
    }
    {
      const theaterImageMatch = path.match(/^\/api\/theaters\/images\/([a-zA-Z0-9_.\-]+)$/);
      // images/theaters/ は団体ID=theatersと同じキーになる。証憑の別名配信は禁止する。
      if (theaterImageMatch && isAccountingEvidenceFilename(theaterImageMatch[1])) return accountingResponse(new Response(null, { status: 404 }));
      if (theaterImageMatch && request.method === "GET") {
        const filename = theaterImageMatch[1];
        const r2Key = `images/theaters/${filename}`;
        const obj = await env.CONTENT_BUCKET.get(r2Key);
        if (!obj) return new Response("Not Found", { status: 404 });
        const ext = (filename.match(/\.([a-z0-9]+)$/i) || [])[1] || "jpg";
        const ctMap = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
        const ct = ctMap[ext.toLowerCase()] || "image/jpeg";
        return new Response(obj.body, {
          headers: {
            "Content-Type": ct,
            "Cache-Control": "public, max-age=31536000, immutable",
            "Access-Control-Allow-Origin": "*",
          }
        });
      }
    }

    // 旧互換: /api/jikabuki/theaters → /api/theaters にリダイレクト
    if (path === "/api/jikabuki/theaters" && request.method === "GET") {
      try {
        const raw = await env.CHAT_HISTORY.get("theaters_registry");
        const data = raw ? JSON.parse(raw) : { theaters: [] };
        return corsResponse(request, jsonResponse(data));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    if (path === "/api/jikabuki/fav-news" && request.method === "GET") {
      try {
        const url = new URL(request.url);
        const groupsParam = url.searchParams.get("groups");
        if (!groupsParam) return corsResponse(request, jsonResponse({ results: [] }));

        const groupNames = groupsParam.split(",").map(s => s.trim()).filter(Boolean).slice(0, 10);
        if (!groupNames.length) return corsResponse(request, jsonResponse({ results: [] }));

        const cacheKey = "jikabuki-fav-news:" + [...groupNames].sort().join(",");
        const cached = await env.CHAT_HISTORY.get(cacheKey);
        if (cached) return corsResponse(request, jsonResponse(JSON.parse(cached)));

        // jikabuki_groups.json から keywords を取得
        const groupsObj = await env.CONTENT_BUCKET.get("jikabuki_groups.json");
        const groupsData = groupsObj ? await groupsObj.json() : { groups: [] };
        const groupMeta = {};
        for (const g of (groupsData.groups || [])) {
          groupMeta[g.name] = g.keywords || [g.name];
        }

        // news:latest KV から全記事取得
        const newsRaw = await env.CHAT_HISTORY.get("news:latest");
        const allArticles = newsRaw ? (JSON.parse(newsRaw).articles || []) : [];

        const norm = s => (s || "").replace(/\s/g, "");

        const results = groupNames.map(name => {
          const keywords = groupMeta[name] || [name];
          const matched = allArticles.filter(a => {
            const t = norm(a.title || "");
            return keywords.some(k => t.includes(norm(k)));
          }).slice(0, 2).map(a => ({ title: a.title, link: a.link, pubTs: a.pubTs || null }));
          return { group: name, articles: matched };
        });

        const payload = { results, updatedAt: new Date().toISOString() };
        ctx.waitUntil(env.CHAT_HISTORY.put(cacheKey, JSON.stringify(payload), { expirationTtl: 1800 }));
        return corsResponse(request, jsonResponse(payload));
      } catch (e) {
        return corsResponse(request, jsonResponse({ results: [], error: String(e) }, 500));
      }
    }

    if (path === "/api/glossary" && request.method === "GET") {
      try {
        const obj = await env.CONTENT_BUCKET.get("glossary.json");
        if (!obj) return corsResponse(request, jsonResponse({ error: "not found" }, 404));
        const data = await obj.json();
        const ql = url.searchParams.get("lang");
        if (ql === "en" && data.terms) {
          const catMap = data.categories_en || {};
          data.terms = data.terms.map(t => ({
            ...t,
            term: t.term_en || t.term,
            category: t.category_en || catMap[t.category] || t.category,
            desc: t.desc_en || t.desc,
          }));
        }
        return corsResponse(request, jsonResponse(data));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    if (path === "/api/glossary" && request.method === "PUT") {
      const editorCheck = await requireEditor(request, env);
      if (!editorCheck.ok) return corsResponse(request, jsonResponse({ error: editorCheck.error }, editorCheck.status));
      try {
        const body = await request.json();
        if (!body || !Array.isArray(body.terms)) {
          return corsResponse(request, jsonResponse({ error: "Invalid body: { terms: [] } required" }, 400));
        }
        const payload = JSON.stringify({ terms: body.terms });
        await env.CONTENT_BUCKET.put("glossary.json", payload, {
          httpMetadata: { contentType: "application/json; charset=utf-8" }
        });
        GLOSSARY_CACHE = null;
        return corsResponse(request, jsonResponse({ ok: true, count: body.terms.length }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    if (path === "/api/recommend") {
      try {
        const obj = await env.CONTENT_BUCKET.get("recommend.json");
        if (!obj) return corsResponse(request, jsonResponse({ error: "not found" }, 404));
        const data = await obj.json();
        const ql = url.searchParams.get("lang");
        if (ql === "en" && data.faqs) {
          data.faqs = data.faqs.map(f => ({
            ...f,
            question: f.question_en || f.question,
            label: f.label_en || f.label,
            answer: f.answer_en || f.answer,
            tags: f.tags_en || f.tags,
          }));
          if (data.videos) {
            const vOut = {};
            for (const [k, v] of Object.entries(data.videos)) {
              vOut[k] = { ...v, title: v.title_en || v.title };
            }
            data.videos = vOut;
          }
        }
        return corsResponse(request, jsonResponse(data));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    if (path === "/api/quiz" && request.method === "PUT") {
      const editorCheck = await requireEditor(request, env);
      if (!editorCheck.ok) return corsResponse(request, jsonResponse({ error: editorCheck.error }, editorCheck.status));
      try {
        const body = await request.json();
        if (!Array.isArray(body)) {
          return corsResponse(request, jsonResponse({ error: "Invalid body: array required" }, 400));
        }
        await env.QUIZ_BUCKET.put("quizzes.json", JSON.stringify(body, null, 2), {
          httpMetadata: { contentType: "application/json; charset=utf-8" }
        });
        clearQuizCache();
        return corsResponse(request, jsonResponse({ ok: true, count: body.length }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    if (path === "/api/quiz") {
      try {
        const obj = await env.QUIZ_BUCKET.get("quizzes.json");
        if (!obj) return corsResponse(request, jsonResponse({ error: "not found" }, 404));
        const data = await obj.json();
        const ql = url.searchParams.get("lang");
        if (ql === "en" && Array.isArray(data)) {
          const enData = data.map(q => ({
            ...q,
            question: q.question_en || q.question,
            choices: q.choices_en || q.choices,
            explanation: q.explanation_en || q.explanation,
            genre: q.genre_en || q.genre,
          }));
          return corsResponse(request, jsonResponse(enData));
        }
        return corsResponse(request, jsonResponse(data));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    if (path === "/api/stories") {
      try {
        const obj = await env.CONTENT_BUCKET.get("stories.json");
        if (!obj) return corsResponse(request, jsonResponse({ error: "not found" }, 404));
        const data = await obj.json();
        return corsResponse(request, jsonResponse(data));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    if (path === "/api/talk") {
      try {
        const { topics, categories } = await loadTalkData(env);
        return corsResponse(request, jsonResponse({ topics: topics || [], categories: categories || [] }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ error: String(e) }, 500));
      }
    }

    // ★ テスト用: 手動ニュース取得（初回データ投入用）
    if (path === "/api/news-fetch") {
      try {
        const articles = await fetchAndCacheNews(env);
        return corsResponse(request, jsonResponse({ ok: true, count: articles.length }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ ok: false, error: String(e) }, 500));
      }
    }

    // ★ 推し俳優の過去ニュース検索
    if (path === "/api/news-search") {
      try {
        const url = new URL(request.url);
        const actor = url.searchParams.get("actor");
        const months = parseInt(url.searchParams.get("months") || "6", 10);
        if (!actor) {
          return corsResponse(request, jsonResponse({ error: "actor parameter required" }, 400));
        }
        const articles = await searchActorNews(actor, months);
        return corsResponse(request, jsonResponse({ articles, actor, months }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ articles: [], error: String(e) }, 500));
      }
    }

    // ★ 推し俳優ニュース一括取得（各俳優の直近1件を返す）
    if (path === "/api/oshi-news") {
      try {
        const url = new URL(request.url);
        const actorsParam = url.searchParams.get("actors");
        if (!actorsParam) {
          return corsResponse(request, jsonResponse({ error: "actors parameter required" }, 400));
        }
        const actors = actorsParam.split(",").map(s => s.trim()).filter(Boolean).slice(0, 5);
        if (!actors.length) {
          return corsResponse(request, jsonResponse({ results: [] }));
        }

        // KVキャッシュキー（俳優リストのハッシュ）
        const cacheKey = "oshi-news:" + actors.sort().join(",");
        const cached = await env.CHAT_HISTORY.get(cacheKey);
        if (cached) {
          return corsResponse(request, jsonResponse(JSON.parse(cached)));
        }

        // news:latest KV → キャッシュヒットした俳優はそのまま、未ヒットは外部 RSS で補完
        const norm = s => (s || "").replace(/\s/g, "");
        const newsRaw = await env.CHAT_HISTORY.get("news:latest");
        const allArticles = newsRaw ? (JSON.parse(newsRaw).articles || []) : [];

        const cacheResults = actors.map(actor => {
          const actorN = norm(actor);
          const article = allArticles.find(a => norm(a.title || "").includes(actorN)) || null;
          return { actor, article };
        });

        const needSearch = cacheResults.filter(r => !r.article).map(r => r.actor);

        let searchMap = {};
        if (needSearch.length) {
          const searchResults = await Promise.all(needSearch.map(async (actor) => {
            try {
              const arts = await searchActorNews(actor, 3);
              return { actor, article: arts.length ? arts[0] : null };
            } catch (e) {
              return { actor, article: null };
            }
          }));
          searchResults.forEach(r => { searchMap[r.actor] = r.article; });
        }

        const results = cacheResults.map(r =>
          r.article ? r : { actor: r.actor, article: searchMap[r.actor] || null }
        );
        const payload = { results, updatedAt: new Date().toISOString() };

        // 30分キャッシュ
        ctx.waitUntil(
          env.CHAT_HISTORY.put(cacheKey, JSON.stringify(payload), { expirationTtl: 1800 })
        );

        return corsResponse(request, jsonResponse(payload));
      } catch (e) {
        return corsResponse(request, jsonResponse({ results: [], error: String(e) }, 500));
      }
    }

    // ★ テスト用: 半年分バックフィル
    if (path === "/api/news-backfill") {
      try {
        const result = await backfillNews(env);
        return corsResponse(request, jsonResponse({ ok: true, ...result }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ ok: false, error: String(e) }, 500));
      }
    }

    /* =====================================================
       NAVI キャラクター一覧API
       全演目JSONからcast配列を集約、name重複排除、出演演目リスト付き
    ===================================================== */
    if (path === "/api/characters" && request.method === "GET") {
      try {
        // KVキャッシュ確認（6時間TTL）
        const cacheKey = "navi_characters_v1";
        const cached = await env.CHAT_HISTORY.get(cacheKey);
        if (cached) {
          return corsResponse(request, new Response(cached, {
            status: 200,
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "Cache-Control": "public, max-age=3600",
            },
          }));
        }

        // catalog → 全演目JSON → cast集約
        const catalog = await loadEnmokuCatalog(env);
        const charMap = new Map(); // name → { name, kana, plays[], roles[] }

        for (const entry of catalog) {
          const data = await loadEnmokuJson(env, entry.id);
          if (!data) continue;
          const cast = Array.isArray(data.cast) ? data.cast : [];
          const playTitle = data.title_short || data.title || entry.short || entry.id;

          for (const c of cast) {
            if (!c.name) continue;
            const rawName = c.name;
            const m = rawName.match(/^(.*?)[（(](.*)[）)]$/);
            const name = m ? m[1].trim() : rawName.trim();
            const kana = m ? m[2].trim() : "";

            if (!charMap.has(name)) {
              charMap.set(name, {
                name,
                kana,
                desc: c.desc || "",
                plays: [],
                roles: [],
              });
            }
            const ch = charMap.get(name);
            if (!ch.plays.includes(playTitle)) {
              ch.plays.push(playTitle);
            }
            if (c.role && !ch.roles.includes(c.role)) {
              ch.roles.push(c.role);
            }
            // 長い方のdescを優先
            if (c.desc && c.desc.length > (ch.desc || "").length) {
              ch.desc = c.desc;
            }
          }
        }

        const characters = [...charMap.values()].sort((a, b) =>
          (a.kana || a.name).localeCompare(b.kana || b.name, "ja")
        );

        const body = JSON.stringify({ ok: true, count: characters.length, characters });

        // KVにキャッシュ（6時間）
        await env.CHAT_HISTORY.put(cacheKey, body, { expirationTtl: 21600 });

        return corsResponse(request, new Response(body, {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        }));
      } catch (e) {
        return corsResponse(request, jsonResponse({ ok: false, error: String(e) }, 500));
      }
    }

    /* =====================================================
       1) LINE webhook（署名検証あり）
    ===================================================== */
    if (path === "/line") {
      if (request.method !== "POST") return new Response("OK", { status: 200 });

      const bodyText = await request.text();

      // 署名検証
      const signature = request.headers.get("x-line-signature") || "";
      const ok = await verifyLineSignature(env.LINE_CHANNEL_SECRET, bodyText, signature);
      if (!ok) return new Response("Bad signature", { status: 401 });

      let body;
      try {
        body = JSON.parse(bodyText);
      } catch (e) {
        console.log("JSON parse error:", String(e));
        return new Response("Bad Request", { status: 400 });
      }

      const events = body.events || [];
      ctx.waitUntil(Promise.all(events.map(e => handleEvent(e, env, ctx))));

      return new Response("OK", { status: 200 });
    }

    /* =====================================================
       2) 404 Not Found
    ===================================================== */
    const notFoundHTML = pageShell({
      title: "ページが見つかりません",
      bodyHTML: `
        <div style="text-align:center;padding:60px 20px;">
          <div style="font-size:64px;margin-bottom:16px;">🎭</div>
          <h2 style="font-size:20px;color:var(--text-primary);margin-bottom:12px;">お探しのページは見つかりませんでした</h2>
          <p style="color:var(--text-tertiary);font-size:14px;line-height:1.8;margin-bottom:32px;">
            ページが移動・削除されたか、URLが間違っている可能性があります。
          </p>
          <a href="/" style="display:inline-block;padding:12px 32px;background:var(--gold);color:#fff;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600;">トップページへ戻る</a>
        </div>`,
      activeNav: "",
    });
    return new Response(notFoundHTML, { status: 404, headers: HTML_HEADERS });
  },

  // ── Cron Trigger: ニュース＋公演情報の自動取得 ──
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      Promise.all([
        fetchAndCacheNews(env),
        refreshPerformancesCache(env),
      ])
    );
  },
};

/* =========================================================
   CORS
========================================================= */
function corsResponse(request, res) {
  const h = new Headers(res.headers);
  const origin = request.headers.get("Origin") || "";

  const ALLOW = new Set([
    "https://kabukiplus.com",
    "https://www.kabukiplus.com",
    "https://kerakabuki.jimdofree.com",
    "https://cms.e.jimdo.com",
    "https://kabuki-post-365.kerakabuki.workers.dev"
    // "http://localhost:5173"
  ]);

  if (ALLOW.has(origin)) {
    h.set("Access-Control-Allow-Origin", origin);
    h.set("Vary", "Origin");
  }

  h.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  h.set("Access-Control-Allow-Headers", "Content-Type");
  h.set("Access-Control-Max-Age", "86400");

  return new Response(res.body, { status: res.status, headers: h });
}

/* =========================================================
   JSON helper
========================================================= */
function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" }
  });
}

/* =========================================================
   気良歌舞伎 案内方法の登録（KV: kera_notify:*）
   ポストカードQR・芳名帳QR・LINE から集約する
========================================================= */

// ポストカードQRのスキャン数を日別に数える（アナリティクス代わり）
async function bumpPcVisit(env, ctx) {
  const day = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); // JST
  const key = `pc_visit:${day}`;
  const inc = async () => {
    const cur = parseInt((await env.CHAT_HISTORY.get(key)) || "0", 10) || 0;
    // 90日で自然に消える
    await env.CHAT_HISTORY.put(key, String(cur + 1), { expirationTtl: 60 * 60 * 24 * 90 });
  };
  if (ctx && ctx.waitUntil) ctx.waitUntil(inc()); else await inc();
}

const KERA_NOTIFY_PREFIX = "kera_notify:";

// 登録APIのレート制限（KV: kera_reg:{時}:{IPのハッシュ}）
// 認証なし・CORS開放のうえ1回ごとにメールを送るので、無制限だと
// 受信箱とKVの書き込み枠を潰される。IPは生で持たずハッシュで保存する
async function checkKeraNotifyRate(request, env) {
  try {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const hour = Math.floor(Date.now() / 3600000);
    const key = `kera_reg:${hour}:${await sha1Hex(ip)}`;
    const count = parseInt(await env.CHAT_HISTORY.get(key) || "0", 10) || 0;
    if (count >= 5) return false;
    await env.CHAT_HISTORY.put(key, String(count + 1), { expirationTtl: 7200 });
    return true;
  } catch {
    return true; // KVエラーで登録を止めない
  }
}

async function registerKeraNotify(request, env, ctx) {
  if (!(await checkKeraNotifyRate(request, env))) {
    return jsonResponse({ ok: false, error: "しばらく時間をおいてからお試しください。" }, 429);
  }
  let body;
  try {
    body = await request.json();
  } catch (e) {
    return jsonResponse({ ok: false, error: "リクエストの形式が正しくありません。" }, 400);
  }

  // 制御文字（改行含む）を落とす。メール件名やKVキーに混入させない
  const clip = (v, n) => String(v ?? "").replace(/\p{Cc}/gu, " ").trim().slice(0, n);
  const name = clip(body.name, 60);
  const email = clip(body.email, 200).toLowerCase();
  const channel = ["email", "postal", "postal_stop"].includes(body.channel) ? body.channel : "email";
  // 郵送の新規申し込みは常に「継続」
  const postal = channel === "postal" ? "keep" : (body.postal === "keep" ? "keep" : "stop");
  const source = clip(body.source, 40) || "web";
  const zip = clip(body.zip, 8);
  const address = clip(body.address, 200);

  if (!name) return jsonResponse({ ok: false, error: "お名前をご記入ください。" }, 400);
  if (channel === "email") {
    if (!email) return jsonResponse({ ok: false, error: "メールアドレスをご記入ください。" }, 400);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return jsonResponse({ ok: false, error: "メールアドレスをご確認ください。" }, 400);
    }
  }
  if (channel === "postal") {
    if (!/^\d{3}-?\d{4}$/.test(zip)) {
      return jsonResponse({ ok: false, error: "郵便番号を7桁でご記入ください。" }, 400);
    }
    if (!address) return jsonResponse({ ok: false, error: "ご住所をご記入ください。" }, 400);
  }

  // 同じメールアドレスの二重登録は上書き（キーに正規化した値を使う）
  const id = channel === "email" && email
    ? `mail_${await sha1Hex(email)}`
    : channel === "postal"
      ? `postal_${await sha1Hex(name + "|" + zip + "|" + address)}`
      : `${channel}_${await sha1Hex(name + "|" + source)}`;

  const record = {
    id, channel, name, email: channel === "email" ? email : "",
    zip, address,
    postal, source,
    created_at: new Date().toISOString(),
  };

  try {
    const existing = await env.CHAT_HISTORY.get(KERA_NOTIFY_PREFIX + id, "json");
    if (existing?.created_at) record.created_at = existing.created_at;
    record.updated_at = new Date().toISOString();
    await env.CHAT_HISTORY.put(KERA_NOTIFY_PREFIX + id, JSON.stringify(record));
  } catch (e) {
    console.error("kera_notify put error:", e);
    return jsonResponse({ ok: false, error: "保存できませんでした。時間をおいてお試しください。" }, 500);
  }

  // 座への通知メール（任意・失敗しても登録は成立させる）
  if (env.RESEND_API_KEY && ctx?.waitUntil) {
    const label = channel === "postal_stop" ? "郵送停止のお申し出"
      : channel === "postal" ? "はがき送付のお申し込み"
      : "メール案内の登録";
    ctx.waitUntil(
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "onboarding@resend.dev",
          to: ["kerakabuki@gmail.com"],
          subject: `【気良歌舞伎】${label} — ${name} 様`,
          html: `
            <h2>${label}</h2>
            <table style="border-collapse:collapse;font-size:14px;">
              <tr><td style="padding:4px 12px 4px 0;color:#666;">お名前</td><td><strong>${escapeHtml(name)}</strong></td></tr>
              <tr><td style="padding:4px 12px 4px 0;color:#666;">メール</td><td>${escapeHtml(record.email) || "（なし）"}</td></tr>
              <tr><td style="padding:4px 12px 4px 0;color:#666;">郵便番号</td><td>${escapeHtml(zip) || "（なし）"}</td></tr>
              <tr><td style="padding:4px 12px 4px 0;color:#666;">住所</td><td>${escapeHtml(address) || "（なし）"}</td></tr>
              <tr><td style="padding:4px 12px 4px 0;color:#666;">郵送</td><td>${postal === "keep" ? "今後も希望" : "停止を希望"}</td></tr>
              <tr><td style="padding:4px 12px 4px 0;color:#666;">経路</td><td>${escapeHtml(source)}</td></tr>
              <tr><td style="padding:4px 12px 4px 0;color:#666;">日時</td><td>${new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}</td></tr>
            </table>
          `,
        }),
      }).then(r => r.json()).then(j => console.log("Resend kera_notify:", JSON.stringify(j)))
        .catch(e => console.error("Resend kera_notify error:", e))
    );
  }

  return jsonResponse({ ok: true });
}

async function listKeraNotify(env) {
  const out = [];
  let cursor;
  do {
    const res = await env.CHAT_HISTORY.list({ prefix: KERA_NOTIFY_PREFIX, cursor });
    for (const k of res.keys) {
      const rec = await env.CHAT_HISTORY.get(k.name, "json");
      if (rec) out.push(rec);
    }
    cursor = res.list_complete ? null : res.cursor;
  } while (cursor);
  out.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

  // ポストカードQRの訪問数（直近30日）
  const visits = {};
  const vres = await env.CHAT_HISTORY.list({ prefix: "pc_visit:" });
  for (const k of vres.keys) {
    visits[k.name.replace("pc_visit:", "")] = parseInt((await env.CHAT_HISTORY.get(k.name)) || "0", 10) || 0;
  }
  return { count: out.length, records: out, pcVisits: visits };
}

// LINEの表示名を取得する（名前の入力を省くため）
async function sha1Hex(str) {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

/* =========================================================
   LINE handler
========================================================= */
async function handleEvent(event, env, ctx) {
  try {
    const replyToken = event.replyToken;
    const { sourceKey, userId, destId } = extractSource(event);
    if (!replyToken) return;

    const modeKey = `mode:${sourceKey}`;
    const enmokuKey = `enmoku:${sourceKey}`;
    let mode = await env.CHAT_HISTORY.get(modeKey);

    // -------------------------
    // ① postback を先に処理
    // -------------------------
    if (event.type === "postback") {
      const data = String(event.postback?.data ?? "").trim();
      const p = parsePostback(data);

      console.log("POSTBACK parsed:", JSON.stringify(p), "raw data:", JSON.stringify(data));

      // ガード: data が空または解析不能なときだけデフォルトでウェルカム表示
      const hasKnownAction = p.step != null || p.mode != null || p.quiz != null || /^(mode|step|quiz)=/.test(data);
      if (!data || !hasKnownAction) {
        await respondLineMessages(env, replyToken, destId, [mainMenuMessage(env, env._origin)]);
        return;
      }

      // step=menu / step=navi_home → 会話型ウェルカム
      if (p.step === "menu" || p.step === "navi_home") {
        await env.CHAT_HISTORY.delete(modeKey);
        await env.CHAT_HISTORY.delete(enmokuKey);
        await env.CHAT_HISTORY.delete(`laststep:${sourceKey}`);
        await env.CHAT_HISTORY.delete(`conv:${sourceKey}`);
        await respondLineMessages(env, replyToken, destId, [mainMenuMessage(env, env._origin)]);
        return;
      }

      // step=mypage：マイページ
      if (p.step === "mypage") {
        const log = await loadLog(env, sourceKey);
        const qst = await loadQuizState(env, userId || sourceKey);
        await respondLineMessages(env, replyToken, destId, [myPageFlex(log, qst)]);
        return;
      }

      // step=clip_toggle：クリップ ON/OFF
      if (p.step === "clip_toggle") {
        const clipType = (p.type || "").trim();
        const clipId = decodeURIComponent(p.id || "");
        const clipParent = decodeURIComponent(p.parent || "");
        const clipTitle = decodeURIComponent(p.title || "");
        if (clipType && clipId) {
          const { clipped } = await toggleClip(env, sourceKey, clipType, clipId, { parent: clipParent, title: clipTitle });
          const msg = clipped ? "⭐ クリップしたよ！" : "クリップを外したよ";
          await respondLine(env, replyToken, destId, msg);
        } else {
          await respondLine(env, replyToken, destId, "クリップ操作に失敗したよ🙏");
        }
        return;
      }

      // ★ 歌舞伎ログ: サブステップハンドラ（LINE）
      if (p.step === "log_recent_list") {
        const log = await loadLog(env, sourceKey);
        const page = parseInt(p.page || "1", 10) || 1;
        await respondLineMessages(env, replyToken, destId, [recentListFlex(log, page)]);
        return;
      }
      if (p.step === "log_recent_clear") {
        await clearRecent(env, sourceKey);
        await respondLine(env, replyToken, destId, "🗑 履歴をクリアしたよ！");
        return;
      }
      if (p.step === "log_clips_menu") {
        const log = await loadLog(env, sourceKey);
        await respondLineMessages(env, replyToken, destId, [clipsMenuFlex(log)]);
        return;
      }
      if (p.step === "log_clips_list") {
        const clipType = (p.type || "").trim();
        const log = await loadLog(env, sourceKey);
        const items = await resolveClipItems(env, log, clipType);
        const { name, icon } = clipTypeLabel(clipType);
        await respondLineMessages(env, replyToken, destId, [clipsListFlex(items, name, icon)]);
        return;
      }
      if (p.step === "log_quiz_review") {
        const qst = await loadQuizState(env, userId || sourceKey);
        await respondLineMessages(env, replyToken, destId, [quizReviewFlex(qst)]);
        return;
      }

      // laststep を保存（ナビゲーション用、menu/navi_home以外）
      if (p.step && p.step !== "menu" && p.step !== "navi_home") {
        await env.CHAT_HISTORY.put(`laststep:${sourceKey}`, data);
      }

      // step=news：歌舞伎ニュース
      if (p.step === "news") {
        const msg = await newsFlexMessage(env);
        await respondLineMessages(env, replyToken, destId, [msg]);
        return;
      }

      // mode= のみの postback（ナビ・おすすめ等）→ R2 専用 Flex を直接返す。
      const modeVal = (p.mode || (data.match(/mode=([^&]+)/) || [])[1] || "").trim();
      if (modeVal && !p.step) {
        try {
          await env.CHAT_HISTORY.put(modeKey, modeVal);
          console.log("LINE postback mode=", modeVal, "CONTENT_BUCKET?", !!env?.CONTENT_BUCKET, "ENMOKU_BUCKET?", !!env?.ENMOKU_BUCKET);

          if (modeVal === "kera") {
            const topics = await loadTalkTopics(env);
            console.log("kera topics loaded:", topics?.length || 0);
            await respondLineMessages(env, replyToken, destId, [talkMenuFlex(topics, 1)]);
            return;
          }
          if (modeVal === "recommend") {
            const recData = await loadRecommend(env);
            console.log("recommend loaded:", recData?.faqs?.length || 0);
            await respondLineMessages(env, replyToken, destId, [recommendListFlex(recData.faqs)]);
            return;
          }
          if (modeVal === "performance") {
            await respondLineMessages(env, replyToken, destId, [enmokuPromptMessage()]);
            return;
          }
          if (modeVal === "general") {
            const glossary = await loadGlossary(env);
            console.log("glossary loaded:", glossary?.length || 0);
            await respondLineMessages(env, replyToken, destId, [glossaryCategoryFlex(glossary)]);
            return;
          }
          if (modeVal === "quiz") {
            await respondLine(env, replyToken, destId,
              "クイズは KABUKI DOJO でできるよ！\n全100問に挑戦してみてね\n" + env._origin + "/kabuki/dojo");
            return;
          }
          if (modeVal === "news") {
            const msg = await newsFlexMessage(env);
            await respondLineMessages(env, replyToken, destId, [msg]);
            return;
          }
          await respondLine(env, replyToken, destId, exampleTextForMode(modeVal, "line"));
          return;
        } catch (err) {
          console.error("LINE postback mode=" + modeVal + " error:", String(err?.stack || err));
          // エラー時もLINEに何か返す（無応答を防ぐ）
          await respondLine(env, replyToken, destId,
            `ごめん、${modeVal === "kera" ? "ナビ" : modeVal === "recommend" ? "おすすめ" : modeVal}の読み込みでエラーが起きたよ🙏\nもう一度試してみてね。`
          );
          return;
        }
      }

      // step がある場合（talk_*, recommend_*, glossary_*, enmoku 等）
      if (p.step) {

        // ★ 追加：talk（kera FAQ）
        if (p.step.startsWith("talk_")) {
          await env.CHAT_HISTORY.put(modeKey, "kera");
          const topics = await loadTalkTopics(env);

          // 1) カテゴリ一覧
          if (p.step === "talk_list") {
            await respondLineMessages(env, replyToken, destId, [talkMenuFlex(topics, 1)]);
            return;
          }

          // 2) カテゴリ内
          if (p.step === "talk_cat") {
            const cat = decodeURIComponent(p.cat || "");
            const page = parseInt(p.page || "1", 10) || 1;
            await respondLineMessages(env, replyToken, destId, [talkMenuFlex(topics, page, { cat })]);
            return;
          }

          // 3) 回答
          if (p.step === "talk_detail") {
            const id = decodeURIComponent(p.id || "");
            const topic = topics.find(t => t.id === id);
            if (topic) {
              await respondLineMessages(env, replyToken, destId, [talkAnswerFlex(topic)]);
            } else {
              await respondLineMessages(env, replyToken, destId, [
                { type: "text", text: "該当する項目が見つからなかったよ🙏" },
                talkMenuFlex(topics, 1)
              ]);
            }
            return;
          }
        }

        // おすすめ（recommend_*）
        if (p.step.startsWith("recommend_")) {
          const recData = await loadRecommend(env);
          let msg;
          if (p.step === "recommend_list") {
            msg = recommendListFlex(recData.faqs);
          } else if (p.step === "recommend_detail") {
            const id = decodeURIComponent(p.id || "");
            const faq = recData.faqs.find(f => f.id === id);
            msg = faq
              ? recommendDetailFlex(faq, recData)
              : { type: "text", text: "該当するおすすめが見つからなかったよ🙏" };
          }
          if (msg) await respondLineMessages(env, replyToken, destId, [msg]);
          return;
        }

        // 用語（glossary_*）
        if (p.step.startsWith("glossary_")) {
          const glossary = await loadGlossary(env);
          let msg;
          if (p.step === "glossary_cat") {
            msg = glossaryCategoryFlex(glossary);
          } else if (p.step === "glossary_list") {
            const cat = decodeURIComponent(p.cat || "");
            msg = glossaryTermListFlex(glossary, cat);
          } else if (p.step === "glossary_term") {
            const id = decodeURIComponent(p.id || "");
            const term = glossary.find(t => t.id === id);
            if (term) {
              // ★ 歌舞伎ログ: 用語閲覧を記録
              appendRecent(env, sourceKey, { type: "term", id, title: term.term }).catch(() => {});
            }
            msg = term
              ? glossaryTermDetailFlex(term)
              : { type: "text", text: "該当する用語が見つからなかったよ🙏" };
          }
          if (msg) await respondLineMessages(env, replyToken, destId, [msg]);
          return;
        }

        // 演目ガイド（既存）
        const out = await handleEnmokuGuidePostback(env, sourceKey, p);
        if (out?.messages?.length) {
          await respondLineMessages(env, replyToken, destId, out.messages);
        } else if (out?.text) {
          await respondLine(env, replyToken, destId, out.text);
        } else {
          await respondLine(env, replyToken, destId, "ごめん、うまく処理できなかったよ🙏");
        }
        return;
      }

      // mode=... を受け取る（ナビ・おすすめ等のボタン: p.mode または data から取得）
      const mm = data.match(/(?:^|&)mode=([^&]+)/);
      const pickedMode = p.mode || (mm && mm[1] ? decodeURIComponent(mm[1]) : null);

      // ★ クイズ用postback → Web誘導
      const qm = data.match(/(?:^|&)quiz=([^&]+)/);
      if (qm) {
        await respondLine(env, replyToken, destId,
          "クイズは KABUKI DOJO でできるよ！\n全100問に挑戦してみてね\n" + env._origin + "/kabuki/dojo");
        return;
      }

      if (pickedMode) {
        const picked = typeof pickedMode === "string" ? pickedMode.trim() : "";

        if (picked === "news") {
          const msg = await newsFlexMessage(env);
          await respondLineMessages(env, replyToken, destId, [msg]);
          return;
        }

        mode = picked;
        await env.CHAT_HISTORY.put(modeKey, mode);

        // ★ kera は FAQメニューを返す
        if (mode === "kera") {
          const topics = await loadTalkTopics(env);
          await respondLineMessages(env, replyToken, destId, [talkMenuFlex(topics, 1)]);
          return;
        }

        if (mode === "performance") {
          await respondLineMessages(env, replyToken, destId, [enmokuPromptMessage()]);
          return;
        }

        if (mode === "general") {
          const glossary = await loadGlossary(env);
          await respondLineMessages(env, replyToken, destId, [glossaryCategoryFlex(glossary)]);
          return;
        }

        if (mode === "recommend") {
          const recData = await loadRecommend(env);
          await respondLineMessages(env, replyToken, destId, [recommendListFlex(recData.faqs)]);
          return;
        }

        if (mode === "quiz") {
          await respondLine(env, replyToken, destId,
            "クイズは KABUKI DOJO でできるよ！\n全100問に挑戦してみてね\n" + env._origin + "/kabuki/dojo");
          return;
        }

        const reply = exampleTextForMode(mode, "line");
        await respondLine(env, replyToken, destId, reply);
        return;
      }

      // ここに到達した = 解析はできたがどの分岐にも一致しなかった
      console.log("POSTBACK unhandled branch:", { sourceKey, data, p: JSON.stringify(p) });
      await respondLineMessages(env, replyToken, destId, [mainMenuMessage(env, env._origin)]);
      return;
    }

    // -------------------------
    // ② message(text)
    // -------------------------
    if (event.type !== "message") return;
    if (event.message?.type !== "text") return;

    const text = (event.message?.text || "").trim();
    console.log("IN:", { sourceKey, userId, destId, text, mode });

    // ★ BASE連携コマンド（LINEグループ専用）
    const baseLinkMatch = text.match(/^BASE連携\s+([a-zA-Z0-9_-]+)$/);
    const baseUnlink = /^BASE連携解除$/.test(text);
    if ((baseLinkMatch || baseUnlink) && event.source?.type === "group") {
      const lineGroupId = event.source.groupId;
      if (baseUnlink) {
        const allGroups = await listGroups(env);
        let unlinked = false;
        for (const g of allGroups) {
          const group = await getGroup(env, g.group_id);
          if (group && group.line_group_id === lineGroupId) {
            delete group.line_group_id;
            await env.CHAT_HISTORY.put(`group:${group.group_id}`, JSON.stringify(group));
            await respondLine(env, replyToken, destId, `✅ ${group.name} とのBASE連携を解除しました。`);
            unlinked = true;
            break;
          }
        }
        if (!unlinked) {
          await respondLine(env, replyToken, destId, "このLINEグループはどの団体とも連携されていません。");
        }
      } else {
        const kabukiGroupId = baseLinkMatch[1];
        const group = await getGroup(env, kabukiGroupId);
        if (!group) {
          await respondLine(env, replyToken, destId, `❌ 団体「${kabukiGroupId}」が見つかりません。IDを確認してください。`);
        } else {
          group.line_group_id = lineGroupId;
          await env.CHAT_HISTORY.put(`group:${group.group_id}`, JSON.stringify(group));
          await respondLine(env, replyToken, destId,
            `✅ ${group.name} とこのLINEグループを連携しました！\n稽古スケジュール登録時にこのグループへ通知されます。\n\n解除するには「BASE連携解除」と送信してください。`);
        }
      }
      return;
    }
    if ((baseLinkMatch || baseUnlink) && event.source?.type !== "group") {
      await respondLine(env, replyToken, destId, "BASE連携コマンドはLINEグループ内でのみ使えます。");
      return;
    }

    // 会話リセット
    if (text === "リセット") {
      await env.CHAT_HISTORY.delete(`conv:${sourceKey}`);
      await respondLineMessages(env, replyToken, destId, [{
        type: "text",
        text: "会話をリセットしたよ！\n何でも聞いてね🙂",
        quickReply: { items: [
          { type: "action", action: { type: "message", label: "🎭 演目を調べる", text: "演目ガイド" } },
          { type: "action", action: { type: "message", label: "📖 用語辞典", text: "用語辞典" } },
          { type: "action", action: { type: "message", label: "⭐ おすすめ", text: "おすすめ教えて" } },
          { type: "action", action: { type: "uri",     label: "🧭 KABUKI PLUS+", uri: env._origin + "/kabuki/navi" } },
        ]},
      }]);
      return;
    }

    // メニュー / ナビホーム → 会話型ウェルカム
    if (isMenuCommand(text) || isNaviHomeCommand(text)) {
      await env.CHAT_HISTORY.delete(modeKey);
      await env.CHAT_HISTORY.delete(enmokuKey);
      await env.CHAT_HISTORY.delete(`laststep:${sourceKey}`);
      await env.CHAT_HISTORY.delete(`conv:${sourceKey}`);
      await respondLineMessages(env, replyToken, destId, [mainMenuMessage(env, env._origin)]);
      return;
    }

    // ひとつ戻る（"9"）
    if (isBackCommand(text)) {
      await handleLineBack(env, sourceKey, userId, replyToken, destId);
      return;
    }

    // 演目ガイド（テキストコマンド → 演目一覧Flex）
    if (/^演目(ガイド|一覧)?$/.test(text)) {
      await respondLineMessages(env, replyToken, destId, [enmokuPromptMessage()]);
      return;
    }

    // 用語辞典（テキストコマンド → カテゴリ一覧Flex）
    if (/^用語(辞典|辞書|一覧)?$/.test(text)) {
      const glossary = await loadGlossary(env);
      await respondLineMessages(env, replyToken, destId, [glossaryCategoryFlex(glossary)]);
      return;
    }

    // おすすめ（テキストコマンド → おすすめ一覧Flex）
    if (/^おすすめ(教えて|演目)?$/.test(text)) {
      const recData = await loadRecommend(env);
      await respondLineMessages(env, replyToken, destId, [recommendListFlex(recData.faqs)]);
      return;
    }

    // ニュース（テキスト「ニュース」でも反応）
    if (/ニュース/.test(text)) {
      const msg = await newsFlexMessage(env);
      await respondLineMessages(env, replyToken, destId, [msg]);
      return;
    }

    // クイズ → Web誘導
    if (/クイズ|quiz/i.test(text)) {
      await respondLine(env, replyToken, destId,
        "クイズは KABUKI DOJO でできるよ！\n全100問に挑戦してみてね\n" + env._origin + "/kabuki/dojo");
      return;
    }

    // 公演情報・チケット・アクセス・料金 → KABUKI LIVE誘導
    // ただし気良/地歌舞伎関連はFAQデータがあるのでリダイレクトしない
    const isJikabukiText = /気良|けら|地歌舞伎|地芝居|農村歌舞伎|郡上/.test(text);
    if (!isJikabukiText && /公演|スケジュール|チケット|日程|今月.*歌舞伎|来月.*歌舞伎|上演中|アクセス|行き方|料金|値段|席|座席|performanc|schedule|ticket|show.*playing|what.*on|access|how.*get.*to|price|seat/i.test(text)) {
      await respondLine(env, replyToken, destId,
        "公演情報はKABUKI LIVEでわかるよ！\n最新の公演スケジュールをチェックしてね😊\n" + env._origin + "/kabuki/live");
      return;
    }

    // 役者・俳優 → 歌舞伎名鑑誘導（ハルシネ防止）
    {
      const ACTOR_FAMILY_RE = /市川|坂東|尾上|中村|片岡|松本|澤村|河原崎|嵐|實川|岩井|萬屋|成駒屋|音羽屋|成田屋|播磨屋|高麗屋|松嶋屋|大和屋|中村屋|Ichikawa|Bando|Onoe|Nakamura|Kataoka|Matsumoto|Sawamura|Ebizo|Danjuro|Ennosuke|Kichiemon|Baiko/i;
      if (ACTOR_FAMILY_RE.test(text) && /について|って誰|って何|とは|教えて|プロフィール|経歴|who is|about|profile|tell me/i.test(text)) {
        await respondLine(env, replyToken, destId,
          "歌舞伎俳優のプロフィールは歌舞伎名鑑で詳しく見られるよ！\n\n歌舞伎美人 俳優名鑑\nhttps://www.kabuki-bito.jp/actors/");
        return;
      }
    }

    // おすすめ演目 → KABUKI NAVI誘導
    if ((/おすすめ|オススメ|お薦め|初心者/.test(text) && /演目|歌舞伎|見|観/.test(text)) || /recommend|suggest.*kabuki|beginner.*kabuki|kabuki.*beginner|best.*kabuki|what.*watch|what.*see/i.test(text)) {
      await respondLine(env, replyToken, destId,
        "おすすめ演目はKABUKI NAVIで診断できるよ！\nあなたにぴったりの演目を見つけてね😊\n" + env._origin + "/kabuki/navi/recommend");
      return;
    }

    // フォールバック → Gemini v2（コンテキスト有無に関わらず回答を試みる）
    const ctxResult = await buildKabukiContext(env, text).catch((e) => {
      console.error("buildKabukiContext error:", String(e));
      return { context: null, enmokuNotFound: false };
    });
    const aiContext = ctxResult?.context ?? ctxResult; // backward compat
    // 演目データベースに未登録 → Geminiを通さず即応答（ハルシネ防止）
    if (ctxResult?.enmokuNotFound) {
      await respondLine(env, replyToken, destId,
        "まだけらのすけのデータベースに解説がないんだ🙏\n以下のサイトで詳しく調べられるよ！\n\n歌舞伎美人（松竹公式）\nhttps://www.kabuki-bito.jp/play/\n\n文化デジタルライブラリー（国立劇場）\nhttps://www2.ntj.jac.go.jp/dglib/");
      return;
    }
    console.log("keraAIv2 context:", aiContext ? `${aiContext.length}chars` : "null", "| text:", text.slice(0, 40));
    const aiReply = await Promise.race([
      keraAIv2(env, sourceKey, text, aiContext),
      new Promise(resolve => setTimeout(() => { console.error("keraAIv2 timeout (25s)"); resolve(null); }, 25000)),
    ]);
    if (aiReply) {
      const qrItems = buildContextualQuickReply(text, aiReply, env._origin);
      await respondLineMessages(env, replyToken, destId, [{
        type: "text",
        text: aiReply,
        quickReply: { items: qrItems },
      }]);
      return;
    }
    // 全失敗 → 会話型ウェルカム
    await respondLineMessages(env, replyToken, destId, [mainMenuMessage(env, env._origin)]);

  } catch (e) {
    console.error("handleEvent exception:", String(e?.stack || e));
    // 外側でキャッチ = どの分岐でも無応答を防ぐ
    try {
      const replyToken = event?.replyToken;
      const destId = (event?.source?.type === "user" ? event?.source?.userId : event?.source?.groupId) || null;
      if (replyToken || destId) {
        await respondLine(env, replyToken, destId, "エラーが発生したよ🙏 もう一度試してね。");
      }
    } catch (_) { /* 最終フォールバック: ここで更にエラーなら諦める */ }
  }
}

/* =========================================================
   Helpers
========================================================= */
function isMenuCommand(text) {
  const t = (text || "").trim();
  return t === "メニュー" || t.toLowerCase() === "menu";
}

function isNaviHomeCommand(text) {
  const t = toHalfWidthDigits((text || "").trim());
  return t === "0" || t === "戻る";
}

function isBackCommand(text) {
  const t = toHalfWidthDigits((text || "").trim());
  return t === "9";
}

function isHelpCommand(text) {
  const t = (text || "").trim();
  const tl = t.toLowerCase();
  return t === "?" || t === "？" || t === "例" || tl === "help";
}

function extractSource(event) {
  const s = event.source || {};
  if (s.type === "user") return { sourceKey: `user:${s.userId}`, userId: s.userId, destId: s.userId };
  if (s.type === "group") return { sourceKey: `group:${s.groupId}`, userId: s.userId || null, destId: s.groupId };
  if (s.type === "room") return { sourceKey: `room:${s.roomId}`, userId: s.userId || null, destId: s.roomId };
  return { sourceKey: "unknown", userId: null, destId: null };
}

function parsePostback(data) {
  const s = (data || "").trim();
  const params = new URLSearchParams(s.startsWith("?") ? s.slice(1) : s);
  const obj = {};
  for (const [k, v] of params.entries()) obj[k] = v;
  return obj;
}

function modeLabel(mode) {
  return {
    kera: "気良歌舞伎ナビ",
    performance: "演目・人物ガイド",
    general: "用語・演出",
    recommend: "おすすめ",
    quiz: "クイズ"
  }[mode] || "未選択";
}

function footerHint(mode, channel = "web") {
  if (channel === "line") return "";
  const now = modeLabel(mode);
  return mode === "quiz"
    ? `\n\n━━━━━━━━━━━━\nいま：${now}\n0：メニュー　7：次　8：復習　9：リセット`
    : `\n\n━━━━━━━━━━━━\nいま：${now}\n0：メニュー　1〜5：モード切替`;
}

function formatEnmokuSection(title, label, icon, body) {
  const head = `${icon} ${label}\n【${title}】\n━━━━━━━━━━━━\n`;
  return head + (body || "");
}

function menuText() {
  return `こんにちは、けらのすけだよ🙂
なにを知りたい？

1) 気良歌舞伎ナビ
2) 演目・人物ガイド
3) 歌舞伎用語のいろは
4) おすすめ演目
5) 挑戦！歌舞伎クイズ
6) 歌舞伎ニュース

数字（1〜6）で送ってね。
※ 0でいつでもこのメニューに戻れるよ`;
}


/* =========================================================
   モード番号
========================================================= */
function normalizeModeSelection(text) {
  const t = toHalfWidthDigits(text);
  return t === "1" ? "kera"
    : t === "2" ? "performance"
    : t === "3" ? "general"
    : t === "4" ? "recommend"
    : t === "5" ? "quiz"
    : t === "6" ? "news"
    : null;
}

/* =========================================================
   ナビ: 戻る先の決定 + Web用ナビホーム
========================================================= */
function computeNavBack(lastStepRaw) {
  if (!lastStepRaw) return "step=navi_home";
  const params = new URLSearchParams(lastStepRaw);
  const step = params.get("step") || "";
  const map = {
    section: "step=section_menu",
    section_menu: "step=enmoku_list",
    cast: "step=section&section=cast",
    cast_list: "step=section&section=cast",
    enmoku: "step=enmoku_list",
    group: "step=enmoku_list",
    enmoku_list: "step=navi_home",
    glossary_term: "step=glossary_cat",
    glossary_list: "step=glossary_cat",
    glossary_cat: "step=navi_home",
    talk_detail: "step=talk_list",
    talk_cat: "step=talk_list",
    talk_list: "step=navi_home",
    recommend_detail: "step=recommend_list",
    recommend_list: "step=navi_home",
    news: "step=navi_home",
    navi_home: "step=navi_home",
    // ★ マイページ（歌舞伎ログ）
    mypage: "step=navi_home",
    log_recent_list: "step=mypage",
    log_recent_clear: "step=mypage",
    log_clips_menu: "step=mypage",
    log_clips_list: "step=log_clips_menu",
    log_quiz_review: "step=mypage",
  };
  return map[step] || "step=navi_home";
}


async function handleLineBack(env, sourceKey, userId, replyToken, destId) {
  const lastStep = await env.CHAT_HISTORY.get(`laststep:${sourceKey}`);
  const backPb = computeNavBack(lastStep);
  const bp = parsePostback(backPb);
  const enmokuKey = `enmoku:${sourceKey}`;

  // 戻った先を laststep に更新
  if (bp.step && bp.step !== "navi_home") {
    await env.CHAT_HISTORY.put(`laststep:${sourceKey}`, backPb);
  } else {
    await env.CHAT_HISTORY.delete(`laststep:${sourceKey}`);
  }

  if (bp.step === "navi_home" || !bp.step) {
    await respondLineMessages(env, replyToken, destId, [mainMenuMessage(env, env._origin)]);
    return;
  }
  if (bp.step === "enmoku_list") {
    await respondLineMessages(env, replyToken, destId, [enmokuPromptMessage()]);
    return;
  }
  if (bp.step === "section_menu") {
    const enmokuId = await env.CHAT_HISTORY.get(enmokuKey);
    if (enmokuId) {
      const data = await loadEnmokuJson(env, enmokuId);
      if (data) {
        await respondLineMessages(env, replyToken, destId, [sectionMenuMessage(data.title_short || data.title)]);
        return;
      }
    }
    await respondLineMessages(env, replyToken, destId, [enmokuPromptMessage()]);
    return;
  }
  if (bp.step === "section" && bp.section === "cast") {
    const enmokuId = await env.CHAT_HISTORY.get(enmokuKey);
    if (enmokuId) {
      const data = await loadEnmokuJson(env, enmokuId);
      if (data) {
        const cast = Array.isArray(data.cast) ? data.cast : [];
        await respondLineMessages(env, replyToken, destId, [castListFlex(data.title_short || data.title, cast, 1)]);
        return;
      }
    }
    await respondLineMessages(env, replyToken, destId, [enmokuPromptMessage()]);
    return;
  }
  if (bp.step === "glossary_cat") {
    const glossary = await loadGlossary(env);
    await respondLineMessages(env, replyToken, destId, [glossaryCategoryFlex(glossary)]);
    return;
  }
  if (bp.step === "talk_list") {
    const topics = await loadTalkTopics(env);
    await respondLineMessages(env, replyToken, destId, [talkMenuFlex(topics, 1)]);
    return;
  }
  if (bp.step === "recommend_list") {
    const recData = await loadRecommend(env);
    await respondLineMessages(env, replyToken, destId, [recommendListFlex(recData.faqs)]);
    return;
  }
  // ★ マイページ系
  if (bp.step === "mypage") {
    const log = await loadLog(env, sourceKey);
    const qst = await loadQuizState(env, userId || sourceKey);
    await respondLineMessages(env, replyToken, destId, [myPageFlex(log, qst)]);
    return;
  }
  if (bp.step === "log_clips_menu") {
    const log = await loadLog(env, sourceKey);
    await respondLineMessages(env, replyToken, destId, [clipsMenuFlex(log)]);
    return;
  }
  // フォールバック
  await respondLineMessages(env, replyToken, destId, [mainMenuMessage(env, env._origin)]);
}


function quizIntroText(channel = "web") {
  const base = `OK🙂

歌舞伎クイズに挑戦！🙂
ぜんぶで100問あるよ。
  
正解するごとに、どんどん昇進していくよ！

たくさん解いて、目指せ「名人」！

メニューに戻っても大丈夫。
リセットしない限り、つづきから再開できるよ。`;

  if (channel === "line") return base;

  return base + `

準備ができたら、下の「次へ」を押してね🙂`;
}

function exampleTextForMode(mode, channel = "web") {
  const isLine = channel === "line";
  const now = modeLabel(mode);

  const footer = isLine
    ? ""
    : mode === "quiz"
      ? `\n\n━━━━━━━━━━━━\nいま：${now}\n7：次　1/2/3：回答　8：復習　9：リセット　0：メニュー`
      : `\n\n━━━━━━━━━━━━\nいま：${now}\n0：メニュー　1〜5：モード切替`;

  switch (mode) {
    case "kera":
      return `どんなことが知りたい？🙂
（例）
・気良歌舞伎ってなに？
・地歌舞伎と大歌舞伎の違いは？
・気良座のアクセスを教えて${footer}`;

    case "performance":
      return `演目・人物ガイドだよ🙂
ボタンで演目をえらんでね！
テキストで質問してもOK。
（例）
・浜松屋のあらすじ
・稲瀬川勢揃いのみどころ${footer}`;

    case "general":
      return `歌舞伎の用語を聞いてみて🙂
（例）
・見得
・六方
・道行${footer}`;

    case "recommend":
      return `おすすめの聞き方はこんな感じ🙂
（例）
・初心者におすすめは？
・泣ける演目は？
・すっきりする演目は？
・子どもにおすすめは？${footer}`;

    case "quiz":
      if (isLine) return `クイズだね🙂\n下のボタンで操作してね！`;
      return `クイズだね🙂 つぎは「7」だよ！
（例）
・7（次の問題）
・1/2/3（回答）
・8（復習）
・9（リセット）
・0（メニュー）${footer}`;

    default:
      return menuText();
  }
}

function toHalfWidthDigits(s) {
  return (s || "").replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
}

/* =========================================================
   Quick Reply（モード開始用）
========================================================= */
function startQuickReplyForMode(mode, quizState) {
  if (mode === "quiz") {
    if (quizState && quizState.answered_total > 0) {
      return {
        items: [
          { type: "action", action: { type: "postback", label: "つづきから", data: "quiz=7", displayText: "つづきから" } },
          { type: "action", action: { type: "postback", label: "最初から", data: "quiz=9", displayText: "最初から" } },
          { type: "action", action: { type: "postback", label: "メニュー", data: "quiz=0", displayText: "メニュー" } }
        ]
      };
    }
    return {
      items: [
        { type: "action", action: { type: "postback", label: "はじめる", data: "quiz=7", displayText: "はじめる" } },
        { type: "action", action: { type: "postback", label: "メニュー", data: "quiz=0", displayText: "メニュー" } }
      ]
    };
  }

  const map = {
    kera: { label: "話しかける", text: "気良歌舞伎ってなに？" },
    general: { label: "用語を聞く", text: "見得ってなに？" },
    recommend: { label: "おすすめを聞く", text: "初心者におすすめは？" }
  };
  const a = map[mode] || { label: "はじめる", text: "0" };

  return {
    items: [
      { type: "action", action: { type: "message", label: a.label, text: a.text } },
      { type: "action", action: { type: "message", label: "メニュー", text: "0" } }
    ]
  };
}

/* =========================================================
   歌舞伎ログ: クリップ ID → 表示用アイテム解決
========================================================= */
function clipTypeLabel(type) {
  if (type === "enmoku") return { name: "演目", icon: "📜" };
  if (type === "person") return { name: "人物", icon: "🎭" };
  if (type === "term") return { name: "用語", icon: "📖" };
  return { name: type, icon: "📋" };
}

async function resolveClipItems(env, log, type) {
  const clips = log.clips || {};

  if (type === "enmoku") {
    const ids = clips.enmoku || [];
    if (ids.length === 0) return [];
    const catalog = await loadEnmokuCatalog(env);
    return ids.map(id => {
      const entry = catalog.find(c => c.id === id || c.key === id);
      return {
        id,
        title: entry ? (entry.short || entry.full || id) : id,
        action_data: `step=enmoku&enmoku=${encodeURIComponent(id)}`
      };
    });
  }

  if (type === "person") {
    const persons = clips.person || [];
    if (persons.length === 0) return [];
    // person clips: [{ id, parent, title? }]
    const items = [];
    for (const p of persons) {
      let title = p.title || p.id;
      // タイトルが無い場合、parent enmoku から解決を試みる
      if (!p.title && p.parent) {
        try {
          const data = await loadEnmokuJson(env, p.parent);
          if (data?.cast) {
            const c = data.cast.find(x => x.id === p.id);
            if (c) title = c.name || p.id;
          }
        } catch { /* 解決失敗は無視 */ }
      }
      items.push({
        id: p.id,
        title,
        action_data: `step=cast&person=${encodeURIComponent(p.id)}`
      });
    }
    return items;
  }

  if (type === "term") {
    const ids = clips.term || [];
    if (ids.length === 0) return [];
    const glossary = await loadGlossary(env);
    return ids.map(id => {
      const term = glossary.find(t => t.id === id);
      return {
        id,
        title: term ? (term.term || id) : id,
        action_data: `step=glossary_term&id=${encodeURIComponent(id)}`
      };
    });
  }

  return [];
}

/* =========================================================
   演目ガイド postback 本体（R2 + KV）
========================================================= */
async function handleEnmokuGuidePostback(env, sourceKey, p) {
  const modeKey = `mode:${sourceKey}`;
  const enmokuKey = `enmoku:${sourceKey}`;
  const step = p.step;

  if (step === "menu") {
    await env.CHAT_HISTORY.delete(modeKey);
    await env.CHAT_HISTORY.delete(enmokuKey);
    await env.CHAT_HISTORY.delete(`laststep:${sourceKey}`);
    return { messages: [mainMenuMessage(env, env._origin)] };
  }

  if (step === "navi_home") {
    await env.CHAT_HISTORY.delete(`laststep:${sourceKey}`);
    return { messages: [mainMenuMessage(env, env._origin)] };
  }

  if (step === "enmoku_list") {
    return { messages: [enmokuPromptMessage()] };
  }

  if (step === "group") {
    const groupName = decodeURIComponent(p.group || "");
    if (!groupName) return { messages: [enmokuPromptMessage()] };
    return { messages: [await groupSubMenuFlex(env, groupName)] };
  }

  if (step === "enmoku") {
    const enmokuId = (p.enmoku || "").trim();
    if (!enmokuId) return { messages: [enmokuPromptMessage()] };

    await env.CHAT_HISTORY.put(modeKey, "performance");
    await env.CHAT_HISTORY.put(enmokuKey, enmokuId);

    const data = await loadEnmokuJson(env, enmokuId);
    if (!data) return { text: "ごめん、その演目データが見つからなかったよ🙏" };

    return { messages: [sectionMenuMessage(data.title_short || data.title)] };
  }

  if (step === "section_menu") {
    const enmokuId = await env.CHAT_HISTORY.get(enmokuKey);
    if (!enmokuId) return { messages: [enmokuPromptMessage()] };

    const data = await loadEnmokuJson(env, enmokuId);
    if (!data) return { messages: [enmokuPromptMessage()] };

    return { messages: [sectionMenuMessage(data.title_short || data.title)] };
  }

  if (step === "section") {
    const section = (p.section || "").trim();
    const enmokuId = await env.CHAT_HISTORY.get(enmokuKey);
    if (!enmokuId) return { messages: [enmokuPromptMessage()] };

    const data = await loadEnmokuJson(env, enmokuId);
    if (!data) return { messages: [enmokuPromptMessage()] };

    const shortTitle = data.title_short || data.title;

    // ★ Flexで綺麗に表示 → 最後に sectionNavMessage（Quick Reply）を付ける
    // ★ 歌舞伎ログ: 演目閲覧を記録
    appendRecent(env, sourceKey, { type: "enmoku", id: enmokuId, title: shortTitle }).catch(() => {});

    if (section === "synopsis") {
      return {
        messages: [
          enmokuSectionDetailFlex(shortTitle, "あらすじ", "📖", data.synopsis),
          sectionNavMessage("synopsis", enmokuId)
        ]
      };
    }
    if (section === "highlights") {
      return {
        messages: [
          enmokuSectionDetailFlex(shortTitle, "みどころ", "🌟", data.highlights),
          sectionNavMessage("highlights", enmokuId)
        ]
      };
    }
    if (section === "info") {
      return {
        messages: [
          enmokuSectionDetailFlex(shortTitle, "作品情報", "📝", data.info),
          sectionNavMessage("info", enmokuId)
        ]
      };
    }

    if (section === "cast") {
      const cast = Array.isArray(data.cast) ? data.cast : [];
      return { messages: [castListFlex(shortTitle, cast, 1)] };
    }

    return { messages: [sectionMenuMessage(shortTitle)] };
  }

  if (step === "cast_list") {
    const page = parseInt(p.page || "1", 10) || 1;
    const enmokuId = await env.CHAT_HISTORY.get(enmokuKey);
    if (!enmokuId) return { messages: [enmokuPromptMessage()] };

    const data = await loadEnmokuJson(env, enmokuId);
    if (!data) return { messages: [enmokuPromptMessage()] };

    const shortTitle = data.title_short || data.title;
    const castForList = Array.isArray(data.cast) ? data.cast : [];
    return { messages: [castListFlex(shortTitle, castForList, page)] };
  }

  if (step === "cast") {
    const personId = (p.person || "").trim();
    const enmokuId = await env.CHAT_HISTORY.get(enmokuKey);
    if (!enmokuId) return { messages: [enmokuPromptMessage()] };

    const data = await loadEnmokuJson(env, enmokuId);
    if (!data) return { messages: [enmokuPromptMessage()] };

    const shortTitle = data.title_short || data.title;
    const castArr = Array.isArray(data.cast) ? data.cast : [];
    const person = castArr.find(x => x.id === personId);
    if (!person) return { messages: [castListFlex(shortTitle, castArr, 1)] };

    // ★ 歌舞伎ログ: 人物閲覧を記録
    appendRecent(env, sourceKey, { type: "person", id: personId, title: person.name || personId, parent: enmokuId }).catch(() => {});

    return {
      messages: [
        castDetailFlex(shortTitle, person),
        castNavMessage(personId, enmokuId)
      ]
    };
  }

  return { messages: [enmokuPromptMessage()] };
}

/* =========================================================
   Recommend / Glossary / Talk loaders (R2)
========================================================= */
let RECOMMEND_CACHE = null;
async function loadRecommend(env) {
  if (RECOMMEND_CACHE && RECOMMEND_CACHE.faqs?.length > 0) return RECOMMEND_CACHE;

  try {
    const obj = await env.CONTENT_BUCKET.get("recommend.json");
    if (!obj) return { faqs: [], videos: {} };
    const data = await obj.json();
    RECOMMEND_CACHE = { faqs: data.faqs || [], videos: data.videos || {} };
    return RECOMMEND_CACHE;
  } catch (e) {
    console.log("loadRecommend error:", e);
    return { faqs: [], videos: {} };
  }
}

let GLOSSARY_CACHE = null;
async function loadGlossary(env) {
  if (GLOSSARY_CACHE && GLOSSARY_CACHE.length > 0) return GLOSSARY_CACHE;

  try {
    const obj = await env.CONTENT_BUCKET.get("glossary.json");
    if (!obj) return [];
    const data = await obj.json();
    GLOSSARY_CACHE = data.terms || [];
    return GLOSSARY_CACHE;
  } catch (e) {
    console.log("loadGlossary error:", e);
    return [];
  }
}

// ★ コラム記事（columns.json + column/{id}.json）
let COLUMNS_CACHE = null;
let COLUMNS_CACHE_AT = 0;
const COLUMNS_CACHE_TTL_MS = 5 * 60 * 1000;

async function loadColumns(env) {
  const now = Date.now();
  if (Array.isArray(COLUMNS_CACHE) && COLUMNS_CACHE.length > 0 && (now - COLUMNS_CACHE_AT) < COLUMNS_CACHE_TTL_MS) {
    return COLUMNS_CACHE;
  }
  try {
    const obj = await env.CONTENT_BUCKET.get("columns.json");
    if (!obj) return [];
    COLUMNS_CACHE = await obj.json();
    COLUMNS_CACHE_AT = Date.now();
    return COLUMNS_CACHE;
  } catch (e) {
    console.log("loadColumns error:", e);
    return [];
  }
}

async function loadColumnArticle(env, id) {
  try {
    const obj = await env.CONTENT_BUCKET.get(`column/${id}.json`);
    if (!obj) return null;
    return await obj.json();
  } catch (e) {
    console.log("loadColumnArticle error:", e);
    return null;
  }
}

// ★ talk_topics.json（topics + categories）
// - Web側の「カテゴリ→質問→回答」にも使う
let TALK_CACHE = null;
let TALK_CATS_CACHE = null;
let TALK_CACHE_AT = 0;
const TALK_CACHE_TTL_MS = 5 * 60 * 1000; // 5分（開発中の反映遅れ対策）

async function loadTalkData(env) {
  const now = Date.now();
  if (
    Array.isArray(TALK_CACHE) &&
    Array.isArray(TALK_CATS_CACHE) &&
    TALK_CACHE.length > 0 &&
    (now - TALK_CACHE_AT) < TALK_CACHE_TTL_MS
  ) {
    return { topics: TALK_CACHE, categories: TALK_CATS_CACHE };
  }

  try {
    const obj = await env.CONTENT_BUCKET.get("talk_topics.json");
    if (!obj) {
      TALK_CACHE = [];
      TALK_CATS_CACHE = [];
      TALK_CACHE_AT = now;
      return { topics: TALK_CACHE, categories: TALK_CATS_CACHE };
    }
    const data = await obj.json();
    TALK_CACHE = Array.isArray(data?.topics) ? data.topics : [];
    TALK_CATS_CACHE = Array.isArray(data?.categories) ? data.categories : [];
    TALK_CACHE_AT = now;
    return { topics: TALK_CACHE, categories: TALK_CATS_CACHE };
  } catch (e) {
    console.log("loadTalkData error:", e);
    TALK_CACHE = [];
    TALK_CATS_CACHE = [];
    TALK_CACHE_AT = Date.now();
    return { topics: TALK_CACHE, categories: TALK_CATS_CACHE };
  }
}

async function loadTalkTopics(env) {
  return (await loadTalkData(env)).topics;
}

/* =========================================================
   Text search
========================================================= */

/* =========================================================
   RAG-based AI（ハルシネーション防止）
   ─────────────────────────────────────────────────────────
   設計方針：
   1. ユーザーのテキストから演目・用語・FAQをキーワードマッチ
   2. ヒットしたデータのみをコンテキストとして AI に渡す
   3. コンテキストなし → AI を呼ばずメニューへフォールバック
   4. システムプロンプトで「参考データ外は答えるな」と厳命
   5. max_tokens 制限で短い回答を強制（長い回答ほど幻覚が増える）
========================================================= */

/**
 * ユーザーのテキストに関連するデータを R2 から収集してコンテキスト文字列を返す。
 * @returns {{ context: string|null, enmokuNotFound: boolean }}
 */
async function buildKabukiContext(env, userText) {
  const q = (userText || "").toLowerCase();
  let qNorm = q.replace(/[\s　]/g, ""); // スペース・全角スペース除去

  // シノニム展開（ひらがな・ローマ字 → 正式名称をクエリに追加）
  const KERA_SYNONYMS = {
    "かぶき": "歌舞伎", "よしつね": "義経", "べんけい": "弁慶",
    "ちゅうしんぐら": "忠臣蔵", "かんじんちょう": "勧進帳",
    "すしや": "鮨屋", "てらこや": "寺子屋", "くまがい": "熊谷",
    "もりつな": "盛綱", "まくあい": "幕間", "はなみち": "花道",
    "くろご": "黒衣", "おおむこう": "大向う", "みえ": "見得",
    "ろっぽう": "六方", "仮名手本": "忠臣蔵",
    // English synonyms for RAG matching
    "hanamichi": "花道", "mie": "見得", "roppo": "六方", "kurogo": "黒衣",
    "onnagata": "女形", "aragoto": "荒事", "wagoto": "和事",
    "kanjincho": "勧進帳", "chushingura": "忠臣蔵", "yoshitsune": "義経",
    "kumadori": "隈取", "tachiyaku": "立役", "nimaime": "二枚目",
    "sewamono": "世話物", "jidaimono": "時代物", "shosagoto": "所作事",
    "nagauta": "長唄", "gidayu": "義太夫", "shamisen": "三味線",
    "tsuke": "ツケ", "danmari": "だんまり", "tachimawari": "立廻り",
    "sukeroku": "助六", "dojoji": "道成寺", "benkei": "弁慶",
    "subscription": "勧進帳", "cherry": "千本桜",
    // Additional English play names / terms
    "shibaraku": "暫", "kagamijishi": "鏡獅子", "mirror lion": "鏡獅子",
    "renjishi": "連獅子", "funabenkei": "船弁慶", "narukami": "鳴神",
    "kenuki": "毛抜", "terakoya": "寺子屋", "kumagai": "熊谷",
    "moritsuna": "盛綱", "sugawara": "菅原", "musume dojoji": "娘道成寺",
    "senbon zakura": "千本桜", "thousand cherry": "千本桜",
    "benten kozo": "弁天小僧", "shiranami": "弁天娘女男白浪",
    "白浪五人男": "弁天娘女男白浪", "しらなみごにんおとこ": "弁天娘女男白浪",
    "sushiya": "鮨屋", "sushi shop": "鮨屋",
    // 由来語シノニム（ひらがな→漢字）
    "すてぜりふ": "捨て台詞", "すてせりふ": "捨て台詞",
    "とちり": "とちる", "とちりせき": "とちる",
    "だいこんやくしゃ": "大根役者", "かたがき": "肩書",
    "おおづめ": "大詰", "しゅらば": "修羅場",
    "しょうねんば": "正念場", "どんでんがえし": "どんでん返し",
    "いちまつもよう": "市松模様", "ひのきぶたい": "檜舞台",
    "がくやおち": "楽屋落ち", "こけらおとし": "こけら落とし",
    "のべつまくなし": "のべつ幕なし",
  };
  for (const [from, to] of Object.entries(KERA_SYNONYMS)) {
    if (qNorm.includes(from) && !qNorm.includes(to)) {
      qNorm += to;
    }
  }

  const parts = [];
  let enmokuNotFound = false;

  // クエリから 3-gram セットを事前生成（演目・用語・FAQ 共用）
  const qGrams = new Set();
  for (let i = 0; i <= qNorm.length - 3; i++) qGrams.add(qNorm.slice(i, i + 3));

  // ── 1. 演目マッチング（スコア付き、最も関連度の高いものを選択） ──
  // catalog エントリのフィールド: { id, short, full, sort_key, group }
  try {
    const catalog = await loadEnmokuCatalog(env);
    console.log("keraCtx catalog:", catalog.length, "| qNorm:", qNorm.slice(0, 20));

    // 全候補をスコア付きで収集
    const candidates = [];
    for (const item of (catalog || [])) {
      const full  = (item.full  || item.title       || "").toLowerCase().replace(/[\s　]/g, "");
      const short = (item.short || item.title_short || "").toLowerCase().replace(/[\s　]/g, "");
      const hay   = full + short;

      // 完全包含チェック
      let score = 0;
      if (hay.includes(qNorm) || qNorm.includes(hay)) {
        score = 100;
      } else {
        // 方向1: クエリの3-gram がタイトルに含まれるか
        const qHits = [...qGrams].filter(g => hay.includes(g)).length;
        // 方向2: タイトルの3-gram がクエリに含まれるか
        let hHits = 0;
        if (hay.length >= 3) {
          for (let i = 0; i <= hay.length - 3; i++) {
            if (qNorm.includes(hay.slice(i, i + 3))) hHits++;
          }
        }
        score = qHits + hHits;
      }
      if (score > 0) {
        // fullタイトルがクエリにより多く含まれるほどボーナス
        const overlap = [...qNorm].filter((_, i) => full.includes(qNorm.slice(i, i + 3))).length;
        candidates.push({ item, score: score + overlap, full });
      }
    }

    // スコア降順でソートし、上位を選択（最大2件）
    candidates.sort((a, b) => b.score - a.score);
    // 直接包含ボーナス: クエリにタイトルが直接含まれる場合スコア加算
    // 短いタイトル（寺子屋 etc.）が3-gramスコアだけでは不足するのを補完
    for (const c of candidates) {
      const short = (c.item.short || c.item.title_short || "").toLowerCase().replace(/[\s　]/g, "");
      if (short.length >= 2 && qNorm.includes(short)) c.score += 50;
    }
    candidates.sort((a, b) => b.score - a.score);
    const topItems = candidates.slice(0, 2).filter(c => c.score >= 5);

    if (topItems.length > 0) {
      for (const { item } of topItems) {
        console.log("keraCtx enmoku match:", item.id);
        const data = await loadEnmokuJson(env, item.id).catch(() => null);
        let ctxLine = `【演目】${data?.title || item.full || item.short || item.id}`;
        if (data) {
          const details = [];
          if (data.info) details.push(`基本情報: ${String(data.info).slice(0, 400)}`);
          if (data.synopsis) details.push(`あらすじ: ${String(data.synopsis).slice(0, 800)}`);
          const hiArr = Array.isArray(data.highlights) ? data.highlights : (typeof data.highlights === "string" && data.highlights ? [data.highlights] : []);
          if (hiArr.length) details.push(`見どころ: ${hiArr.slice(0, 3).join("／")}`);
          try {
            if (data.cast?.length) {
              const castLine = data.cast.slice(0, 8)
                .map(c => `${(c && c.name) || ""}（${(c && c.role) || ""}）`)
                .filter(s => s !== "（）").join("、");
              if (castLine) details.push(`主な登場人物: ${castLine}`);
            }
          } catch (_) {}
          if (details.length) ctxLine += "\n" + details.join("\n");
        }
        console.log("keraCtx enmoku push:", item.id, "linelen:", ctxLine.length);
        parts.push(ctxLine);
      }
    } else {
      // 演目名らしきキーワードが含まれるがデータベースに見つからない場合
      // 演目タイトルに関連するシノニム値のみチェック（花道・見得等の用語は除外）
      // 演目タイトル名のパターン（正規表現で直接マッチ — Set比較は文字コードで問題が出やすい）
      const ENMOKU_NAME_RE = /義経|弁慶|忠臣蔵|勧進帳|鮨屋|寺子屋|熊谷|盛綱|助六|道成寺|千本桜|弁天小僧|弁天娘女男白浪|暫|鏡獅子|連獅子|船弁慶|鳴神|毛抜|娘道成寺|白浪五人男|菅原|仮名手本|Yoshitsune|Benkei|Chushingura|Kanjincho|Terakoya|Kumagai|Sukeroku|Dojoji|Senbon.?Zakura|Shibaraku|Kagami.?Jishi|Renjishi|Funa.?Benkei|Narukami|Musume.?Dojoji|Sugawara/i;
      const hasEnmokuNameHit = ENMOKU_NAME_RE.test(userText);
      const enmokuQueryPattern = /あらすじ|見どころ|登場人物|どんな話|どんな演目|synopsis|highlight|character|plot|story|what.*about/i;
      // candidatesが存在かつ最高スコアが一定以上 = クエリが特定演目タイトルに部分一致（スコア不足で除外された）
      const hadWeakCandidates = candidates.length > 0 && candidates[0].score >= 3;
      // 「歌舞伎について」等の一般質問を除外
      const isGeneralQuery = /^(歌舞伎|かぶき|kabuki)(って|とは|について|の歴史|の特徴)|^what is kabuki|^kabuki history|^about kabuki/i.test(userText.replace(/[\s　]/g, ""));
      if (!isGeneralQuery && (hasEnmokuNameHit || enmokuQueryPattern.test(userText) || (hadWeakCandidates && /について|教えて|about|tell me/i.test(userText)))) {
        enmokuNotFound = true;
        parts.push("【演目情報なし】ユーザーが演目について聞いているが、けらのすけのデータベースにはまだ解説がないよ。「まだけらのすけのデータベースに解説がないんだ🙏 以下のサイトで詳しく調べられるよ！」と回答してね。\n歌舞伎美人（松竹公式）: https://www.kabuki-bito.jp/play/\n文化デジタルライブラリー（国立劇場）: https://www2.ntj.jac.go.jp/dglib/\n【絶対禁止】自分の知識であらすじ・見どころ・登場人物を回答してはいけない。嘘は絶対にダメ。");
      }
    }
  } catch (e) { console.error("keraCtx enmoku err:", String(e)); }

  // ── 2. 用語マッチング ─────────────────────────────────────
  // 「クエリに用語名が含まれるか」方向でマッチ（旧実装の逆）
  // 例: "忠臣蔵ってどんな話？" → qNorm に "忠臣蔵" が含まれる → マッチ
  try {
    const glossary = await loadGlossary(env);
    console.log("keraCtx glossary:", glossary.length);
    // スコア付きマッチング（用語名＋説明文）
    const glossScored = (glossary || []).map(t => {
      const termRaw = (t.term    || "").toLowerCase().replace(/[\s　]/g, "");
      const reading = (t.reading || "").toLowerCase().replace(/[\s　]/g, "");
      const termEn  = (t.term_en || "").toLowerCase().replace(/[\s　]/g, "");
      const term = termRaw.split("（")[0].split("(")[0].split("／")[0];
      if (term.length < 2 && termEn.length < 2) return null;

      let score = 0;
      // 用語名の完全包含（高スコア）
      if (qNorm.includes(term))                              score += 50;
      if (term.includes(qNorm) && qNorm.length >= 2)        score += 50;
      if (reading.length >= 2 && qNorm.includes(reading))   score += 40;
      // English term matching
      if (termEn.length >= 2 && (qNorm.includes(termEn) || termEn.includes(qNorm))) score += 40;
      // term の3-gram がクエリの3-gram セットと重複
      if (term.length >= 3) {
        for (let i = 0; i <= term.length - 3; i++) {
          if (qGrams.has(term.slice(i, i + 3))) { score += 10; break; }
        }
      }
      // English term 3-gram matching
      if (termEn.length >= 3) {
        for (let i = 0; i <= termEn.length - 3; i++) {
          if (qGrams.has(termEn.slice(i, i + 3))) { score += 10; break; }
        }
      }
      // 説明文の検索（フォールバック: 用語名で見つからない場合に有効）
      if (score === 0 && qNorm.length >= 3) {
        const desc = (t.desc || t.description || "").toLowerCase().replace(/[\s　]/g, "");
        if (desc.includes(qNorm)) {
          score += 20;
        } else {
          // 説明文の3-gramマッチ（閾値: 2個以上）
          let descHits = 0;
          for (const g of qGrams) {
            if (desc.includes(g)) descHits++;
          }
          if (descHits >= 2) score += 5;
        }
      }
      return score > 0 ? { t, score } : null;
    }).filter(Boolean);
    glossScored.sort((a, b) => b.score - a.score);
    const matched = glossScored.slice(0, 3).map(s => s.t);
    for (const t of matched) {
      const desc = (t.desc || t.description || "").slice(0, 500);
      const descEn = (t.desc_en || "").slice(0, 500);
      const label = t.term_en ? `${t.term}/${t.term_en}` : t.term;
      if (desc) parts.push(`【用語】${label}（${t.reading || ""}）: ${desc}${descEn ? "\n[EN] " + descEn : ""}`);
    }
  } catch (e) { console.error("keraCtx gloss err:", String(e)); }

  // ── 3. FAQ マッチング（FAQ質問の3-gram → クエリ方向） ─────────
  // FAQ 質問の 3-gram がクエリに含まれる場合にマッチ（ノイズ語混入を防ぐ逆方向）
  // keywords 配列があればキーワード完全一致も併用
  try {
    const topics = await loadTalkTopics(env);
    console.log("keraCtx topics:", topics.length);

    // ユーザーが気良歌舞伎/地歌舞伎について聞いているか判定
    const isJikabukiQuery = /気良|けらのすけ|気良之介|地歌舞伎|地芝居|農村歌舞伎|郡上/.test(userText);
    // 気良歌舞伎固有のカテゴリ
    const JIKABUKI_CATS = new Set(["気良歌舞伎", "地歌舞伎・地芝居", "会場・設備", "アクセス・周辺", "参加・ボランティア"]);

    for (const topic of (topics || [])) {
      const tq = (topic.question || "").toLowerCase().replace(/[\s　？。、！]/g, "");
      if (tq.length < 3) continue;

      // 一般歌舞伎の質問 → 気良歌舞伎/地歌舞伎カテゴリのFAQを除外
      if (!isJikabukiQuery && JIKABUKI_CATS.has(topic.category)) continue;

      // キーワード完全一致チェック
      let kwMatch = false;
      if (Array.isArray(topic.keywords)) {
        kwMatch = topic.keywords.some(kw => {
          const k = (kw || "").toLowerCase();
          return k.length >= 2 && qNorm.includes(k);
        });
      }

      // FAQ質問の3-gramがクエリに含まれる個数をカウント
      let matchCount = 0;
      for (let i = 0; i <= tq.length - 3; i++) {
        if (qNorm.includes(tq.slice(i, i + 3))) matchCount++;
      }
      // 短い質問は1gram一致でOK、長い質問は2gram以上必要
      const threshold = tq.length <= 6 ? 1 : 2;
      if (matchCount >= threshold || kwMatch) {
        parts.push(`【FAQ】Q: ${topic.question}\nA: ${String(topic.answer || "").slice(0, 500)}`);
        if (parts.length >= 5) break;
      }
    }
  } catch (e) { console.error("keraCtx faq err:", String(e)); }

  // ── 4. 公演スケジュール → KABUKI LIVE へ誘導 ────────────────────────
  const perfKeywords = /公演|スケジュール|予定|いつ|チケット|日程|今月|来月|上演|開催|配役|歌舞伎座|国立劇場|南座|松竹座|御園座|新橋演舞場|博多座|performanc|schedule|ticket|when.*play|what.*on|now showing|upcoming|kabukiza|national.?theat/i;
  if (perfKeywords.test(userText)) {
    parts.push("【公演情報】公演情報・スケジュールについて聞かれたら「公演情報はKABUKI LIVEでわかるよ！→ https://kabukiplus.com/kabuki/live」とだけ案内してね。自分で公演の一覧や日程を回答しないこと。");
  }

  // ── 5. 地歌舞伎団体コンテキスト ─────────────────────────────
  const GROUP_KW = ["地歌舞伎", "地芝居", "団体", "一座", "保存会", "郡上", "気良", "農村歌舞伎"];
  // 「○○歌舞伎」パターン（特定団体名っぽい入力）も検出
  const groupNamePattern = /[^\s]{1,6}歌舞伎(?!座|十八番)/;
  // 芝居小屋名パターン（白雲座・常磐座・東座・鳳凰座 etc.）— 大歌舞伎の劇場は除外
  const theaterNamePattern = /[^\s]{1,6}座(?!．)/.test(userText) && !/歌舞伎座|演舞場|国立劇場|松竹座|御園座|博多座|南座/.test(userText);
  const groupMatch = GROUP_KW.some(kw => userText.includes(kw) || q.includes(kw)) || groupNamePattern.test(userText) || theaterNamePattern;
  console.log("keraCtx groupMatch:", groupMatch, "| q:", q.slice(0, 20));
  if (groupMatch) {
    try {
      const obj = await env.CONTENT_BUCKET.get("jikabuki_groups.json");
      console.log("keraCtx groups obj:", !!obj);
      if (obj) {
        const raw = await obj.json().catch(() => []);
        const groups = Array.isArray(raw) ? raw : raw.groups || [];
        console.log("keraCtx groups count:", groups.length);
        if (groups.length) {
          // クエリに関連する団体を絞り込み（名前・会場・地域でマッチ）
          const matched = groups.filter(g => {
            const hay = [g.name, g.venue, g.prefecture, g.area, g.id].filter(Boolean).join("").toLowerCase();
            return q.split("").some((_, i) => {
              if (i > q.length - 2) return false;
              const chunk = q.slice(i, i + 2);
              return chunk.length >= 2 && hay.includes(chunk);
            });
          });
          if (matched.length > 0 && matched.length <= 10) {
            // 特定団体にマッチ → 詳細情報を渡す
            const lines = matched.map(g => {
              const info = [g.name || g.id];
              if (g.prefecture) info.push(g.prefecture);
              if (g.area) info.push(g.area);
              if (g.venue) info.push(`会場: ${g.venue}`);
              if (g.history) info.push(`歴史: ${String(g.history).slice(0, 200)}`);
              if (g.description) info.push(`概要: ${String(g.description).slice(0, 200)}`);
              return info.join("／");
            });
            parts.push("【地歌舞伎団体情報】\n" + lines.join("\n\n"));
          } else {
            // 広い質問（「岐阜の地歌舞伎」等）→ 一覧を渡す
            const lines = groups.map(g => {
              const info = [g.name || g.id];
              if (g.prefecture) info.push(g.prefecture);
              if (g.area) info.push(g.area);
              if (g.venue) info.push(`会場: ${g.venue}`);
              return info.join("／");
            });
            parts.push("【地歌舞伎団体一覧】\n" + lines.join("\n"));
          }
        }
      }
    } catch (e) { console.error("keraCtx group err:", String(e)); }
  }

  console.log("keraCtx parts:", parts.length, "| first50:", parts[0]?.slice(0, 50));
  if (parts.length === 0) return { context: null, enmokuNotFound };

  const result = parts.join("\n\n");
  console.log("keraCtx result len:", result.length);
  return { context: result.slice(0, 8000), enmokuNotFound };
}

/** Workers AI（無料枠）を使って歌舞伎 Q&A に回答する。
 *  ハルシネーション防止のコアルール：
 *  - 参考データにない情報は「わからない」と正直に答える
 *  - 俳優名・年号・史実を推測・創作しない
 *  - コンテキストなしでは呼ばない（呼び出し元で制御）
 */
async function keraAI(env, userText, context) {
  const lines = [
    "You are けらのすけ, a friendly kabuki assistant from 気良（けら）in Gujo City, Gifu, Japan.",
    "Answer in Japanese only. Keep answers around 200-300 characters.",
    "Use a warm, approachable tone with 「だよ」「だね」 endings.",
    "",
  ];
  if (context) {
    lines.push(
      "Rules:",
      "- 以下の参考情報を活用して回答してね。部分的でもOK、わかる範囲で積極的に答えてね。",
      "- 演目のあらすじ・見どころ・登場人物は参考情報にある内容だけで回答。一般知識で創作しないこと。",
      "- 参考情報に全く関係ない質問だけ「ごめんね、けらのすけにはその情報がまだないんだ🙏」と答えてね。",
      "",
      "---参考情報---",
      context,
      "---参考情報ここまで---",
    );
  } else {
    lines.push(
      "Rules:",
      "- 「歌舞伎とは」「歌舞伎の歴史」のような一般的な質問には一般知識で回答OK。",
      "- ただし演目のあらすじ・見どころ・登場人物は一般知識で回答してはダメ。参考情報にない演目は「けらのすけにはまだその演目の情報がないんだ🙏 歌舞伎美人（kabuki-bito.jp）や文化デジタルライブラリー（ntj.jac.go.jp）で調べてみてね！」と案内してね。",
      "- Do NOT invent specific actor names, dates, or performance details.",
      "- Be warm and friendly, like talking to a kabuki fan.",
    );
  }
  const systemPrompt = lines.join("\n");

  try {
    const result = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user",   content: userText },
      ],
      max_tokens: 500,
    });
    const reply = (result?.response || "").trim();
    return reply || null;
  } catch (e) {
    console.error("keraAI error:", String(e));
    return null;
  }
}

/* =========================================================
   Gemini 2.0 Flash — API 呼び出し基盤 + 会話履歴 + レート制限
========================================================= */

/**
 * Gemini API 呼び出し
 * @param {object} env - Worker env (GEMINI_API_KEY)
 * @param {string} systemPrompt - システムプロンプト
 * @param {Array} messages - [{role:"user"|"assistant", content:string}]
 * @param {Array|undefined} tools - Gemini function declarations
 * @returns {Promise<{type:"text",text:string}|{type:"function_call",functionCall:object}|null>}
 */
async function callGemini(env, systemPrompt, messages, tools) {
  if (!env.GEMINI_API_KEY) return null;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`;
  const body = {
    contents: messages.map(m => ({
      role: m.role === "assistant" ? "model" : m.role,
      parts: [{ text: m.content }],
    })),
    systemInstruction: { parts: [{ text: systemPrompt }] },
    generationConfig: { temperature: 0.1, maxOutputTokens: 1500, topP: 0.9 },
  };
  if (tools && tools.length > 0) body.tools = tools;

  try {
    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), 20000);
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timerId);
    if (!res.ok) {
      console.error("callGemini HTTP error:", res.status, await res.text().catch(() => ""));
      return null;
    }
    const json = await res.json();
    const candidate = json.candidates?.[0]?.content;
    if (!candidate?.parts?.length) return null;

    // function call があれば優先（複数ツール呼び出し対応: allParts も返す）
    const fcPart = candidate.parts.find(p => p.functionCall);
    if (fcPart) {
      return { type: "function_call", functionCall: fcPart.functionCall, allParts: candidate.parts };
    }
    // テキスト
    const textPart = candidate.parts.find(p => p.text);
    if (textPart) {
      return { type: "text", text: textPart.text.trim() };
    }
    return null;
  } catch (e) {
    console.error("callGemini error:", String(e));
    return null;
  }
}

/**
 * Gemini を使って演目データを英訳する
 */
async function translateEnmoku(env, data) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`;
  const prompt = `Translate the following kabuki play data from Japanese to English.
Return ONLY a valid JSON object (no markdown, no code fences) with exactly these fields:
- "title": English title (keep the Japanese reading in parentheses, e.g. "Kumagai's Camp (Kumagai Jinya)")
- "title_short": Short English title
- "synopsis": Full English translation of the synopsis, preserving paragraph breaks with \\n\\n
- "highlights": Full English translation of the highlights section
- "info": Object with these exact keys (translate values only): "作者", "初演", "種別", "上演時間", "別名・通称", "原作"
- "cast": Array of objects with "id", "name" (romanized with original in parentheses), "desc" (English description)

Keep proper nouns romanized. Make the English natural and engaging for international kabuki newcomers.

Japanese data:
${JSON.stringify(data, null, 2)}`;

  const body = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.1, maxOutputTokens: 8000 },
  };

  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), 60000);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: controller.signal,
  });
  clearTimeout(timerId);
  if (!res.ok) { console.error("translateEnmoku HTTP error:", res.status); return null; }
  const json = await res.json();
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return null;
  // JSON部分を抽出（コードフェンスがあっても対応）
  const cleaned = text.replace(/^```(?:json)?\s*/m, "").replace(/\s*```\s*$/m, "").trim();
  return JSON.parse(cleaned);
}

/**
 * ArrayBuffer → Base64 変換（大きい画像のチャンク対応）
 */
function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    for (let j = 0; j < chunk.length; j++) binary += String.fromCharCode(chunk[j]);
  }
  return btoa(binary);
}

/** レシートOCR用プロンプト */
const RECEIPT_OCR_PROMPT = `送信された画像を読み取り、以下のJSON形式で返してください。
金額は数値（整数）で返してください。日付はYYYY-MM-DD形式で返してください。
読み取れない項目はnullにしてください。

【docType について】
- 各書類の種類を docType に設定してください:
  - "receipt" = レシート・領収書・振込明細書（支払い証明）
  - "invoice" = 請求書・見積書・明細書（請求内容）

【領収書・レシートの場合】（docType: "receipt"）
- vendorには店名・支払先を入れてください。
- totalには支払い合計金額を入れてください。
- itemsは省略可（空配列OK）。レシートに明細があれば読み取ってもOK。

【振込明細書の場合】（docType: "receipt"）
- vendorには「お受取人」「受取人名」の欄に記載された名前（振込先の相手名）を入れてください。
- totalには振込金額のみ（手数料は含めない）。
- 振込手数料がある場合は fee オブジェクトで別に返してください。fee.vendor には金融機関名を入れてください。

【請求書・明細書の場合】（docType: "invoice"）
- vendorには請求元の会社名・団体名を入れてください。
- totalには請求合計金額を入れてください。
- items に内訳（品名・金額・数量）をできるだけ詳細に読み取ってください。

【複数の書類がある場合】
- documents 配列に書類ごとに1つずつオブジェクトを返してください。
- 同じ取引の請求書と領収書がある場合も、別々のオブジェクトとして返してください（フロントエンドで統合します）。

{
  "documents": [
    {
      "docType": "receipt または invoice",
      "date": "YYYY-MM-DD or null",
      "vendor": "支払先（お受取人・請求元・店名）or null",
      "total": 数値 or null,
      "items": [
        { "name": "品名", "price": 数値, "quantity": 数値 }
      ],
      "fee": { "vendor": "金融機関名", "amount": 手数料の数値 } or null
    }
  ]
}`;

/** 請求書OCR用プロンプト（内訳抽出に特化） */
const INVOICE_OCR_PROMPT = `この画像は請求書・見積書・明細書です。
内訳（品名・金額・数量）をできるだけ詳細に読み取ってください。
金額は数値（整数）で返してください。日付はYYYY-MM-DD形式で返してください。
読み取れない項目はnullにしてください。

- vendorには請求元の会社名・団体名を入れてください。
- totalには請求合計金額を入れてください。
- items に内訳をすべて読み取ってください（品名・単価・数量）。

{
  "documents": [
    {
      "docType": "invoice",
      "date": "YYYY-MM-DD or null",
      "vendor": "請求元 or null",
      "total": 数値 or null,
      "items": [
        { "name": "品名", "price": 数値, "quantity": 数値 }
      ],
      "fee": null
    }
  ]
}`;

/**
 * Gemini Vision API 呼び出し（画像解析用）
 * @param {object} env - Worker env (GEMINI_API_KEY)
 * @param {string} systemPrompt - システムプロンプト
 * @param {string} imageBase64 - Base64エンコード画像データ
 * @param {string} mimeType - 画像MIME type (image/jpeg等)
 * @param {string} textPrompt - テキストプロンプト
 * @returns {Promise<object|null>} パース済みJSON or null
 */
async function callGeminiVision(env, systemPrompt, imageBase64, mimeType, textPrompt) {
  if (!env.GEMINI_API_KEY) return null;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`;
  const body = {
    contents: [{
      role: "user",
      parts: [
        { inlineData: { mimeType, data: imageBase64 } },
        { text: textPrompt },
      ],
    }],
    systemInstruction: { parts: [{ text: systemPrompt }] },
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 2000,
      responseMimeType: "application/json",
      thinkingConfig: { thinkingBudget: 0 },
    },
  };

  try {
    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), 25000);
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timerId);
    if (!res.ok) {
      console.error("callGeminiVision HTTP error:", res.status, await res.text().catch(() => ""));
      return null;
    }
    const json = await res.json();
    const candidate = json.candidates?.[0]?.content;
    if (!candidate?.parts?.length) return null;
    const textPart = candidate.parts.find(p => p.text);
    if (!textPart) return null;
    try {
      return JSON.parse(textPart.text.trim());
    } catch {
      console.error("callGeminiVision JSON parse error:", textPart.text.slice(0, 200));
      return null;
    }
  } catch (e) {
    console.error("callGeminiVision error:", String(e));
    return null;
  }
}

/**
 * Gemini Vision API — 複数画像を一括送信
 * @param {object} env
 * @param {string} systemPrompt
 * @param {Array<{base64:string, mimeType:string}>} images
 * @param {string} textPrompt
 * @returns {Promise<object|null>}
 */
async function callGeminiVisionMulti(env, systemPrompt, images, textPrompt) {
  if (!env.GEMINI_API_KEY) return null;
  if (!images.length) return null;
  // 1枚なら既存関数を使用
  if (images.length === 1) return callGeminiVision(env, systemPrompt, images[0].base64, images[0].mimeType, textPrompt);

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`;
  const parts = [];
  images.forEach((img, i) => {
    parts.push({ text: `【画像${i + 1}枚目】` });
    parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } });
  });
  parts.push({ text: textPrompt + "\n\n※ 複数枚の画像が送信されています。画像ごとに個別に読み取り、documents 配列に1つずつ返してください。" });

  const body = {
    contents: [{ role: "user", parts }],
    systemInstruction: { parts: [{ text: systemPrompt }] },
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 4000,
      responseMimeType: "application/json",
      thinkingConfig: { thinkingBudget: 0 },
    },
  };

  try {
    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), 55000);
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timerId);
    if (!res.ok) {
      console.error("callGeminiVisionMulti HTTP error:", res.status, await res.text().catch(() => ""));
      return null;
    }
    const json = await res.json();
    const candidate = json.candidates?.[0]?.content;
    if (!candidate?.parts?.length) return null;
    const textPart = candidate.parts.find(p => p.text);
    if (!textPart) return null;
    try {
      return JSON.parse(textPart.text.trim());
    } catch {
      console.error("callGeminiVisionMulti JSON parse error:", textPart.text.slice(0, 300));
      return null;
    }
  } catch (e) {
    console.error("callGeminiVisionMulti error:", String(e));
    return null;
  }
}

// ── 会話履歴（KV: conv:{sourceKey}） ──────────────────────────

async function loadConversationHistory(env, sourceKey) {
  try {
    const raw = await env.CHAT_HISTORY.get(`conv:${sourceKey}`);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

async function saveConversationHistory(env, sourceKey, userText, reply) {
  try {
    const history = await loadConversationHistory(env, sourceKey);
    history.push({ role: "user", content: userText });
    history.push({ role: "assistant", content: reply });
    // スライディングウィンドウ: 直近20メッセージ（10ターン）
    const trimmed = history.slice(-20);
    await env.CHAT_HISTORY.put(`conv:${sourceKey}`, JSON.stringify(trimmed), { expirationTtl: 3600 });
  } catch (e) {
    console.error("saveConversationHistory error:", String(e));
  }
}

// ── レート制限（KV: gemini_rpm:{minute}） ─────────────────────

async function checkGeminiRateLimit(env) {
  try {
    const minute = Math.floor(Date.now() / 60000);
    const key = `gemini_rpm:${minute}`;
    const count = parseInt(await env.CHAT_HISTORY.get(key) || "0", 10);
    return count < 14; // 15 RPM 上限に余裕
  } catch {
    return true; // KVエラー時はリミット解放
  }
}

async function incrementGeminiCounter(env) {
  try {
    const minute = Math.floor(Date.now() / 60000);
    const key = `gemini_rpm:${minute}`;
    const count = parseInt(await env.CHAT_HISTORY.get(key) || "0", 10);
    await env.CHAT_HISTORY.put(key, String(count + 1), { expirationTtl: 120 });
  } catch (e) {
    console.error("incrementGeminiCounter error:", String(e));
  }
}

/* =========================================================
   けらのすけ v2 — システムプロンプト + オーケストレーター + Function Calling
========================================================= */

/**
 * AI応答の内容に応じた QuickReply アイテムを生成
 * ユーザーの質問と回答から次に聞きそうなことを提案
 */
function buildContextualQuickReply(userText, aiReply, origin) {
  const combined = (userText + " " + aiReply).toLowerCase();
  const items = [];

  // 演目・公演に言及 → 演目一覧・公演情報を提案
  if (/演目|公演|上演|千本桜|勧進帳|助六|忠臣蔵|仮名手本|暫|娘道成寺|菅原|白浪/.test(combined)) {
    items.push({ type: "action", action: { type: "message", label: "🎭 演目をもっと調べる", text: "演目ガイド" } });
  }
  // 用語・言葉に言及 → 用語辞典を提案
  if (/用語|意味|とは|隈取|花道|見得|六方|荒事|和事|女形|立役|黒衣|ツケ/.test(combined)) {
    items.push({ type: "action", action: { type: "message", label: "📖 用語辞典を見る", text: "用語辞典" } });
  }
  // 初心者・観劇に言及 → おすすめを提案
  if (/初めて|初心者|おすすめ|入門|デビュー|どれ.*見|何.*見/.test(combined)) {
    items.push({ type: "action", action: { type: "message", label: "⭐ おすすめ演目", text: "おすすめ教えて" } });
  }
  // 公演・チケットに言及 → ニュースを提案
  if (/チケット|公演|スケジュール|いつ|予定|ニュース/.test(combined)) {
    items.push({ type: "action", action: { type: "message", label: "📡 最新ニュース", text: "ニュース" } });
  }

  // 重複除去（最大3つまで文脈サジェスト）
  const seen = new Set();
  const unique = items.filter(i => {
    const key = i.action.label;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 3);

  // 常に表示：話題変更 + Web
  unique.push({ type: "action", action: { type: "message", label: "💬 話題を変える", text: "リセット" } });
  unique.push({ type: "action", action: { type: "uri", label: "🧭 KABUKI PLUS+", uri: origin + "/kabuki/navi" } });

  return unique;
}

/**
 * けらのすけのシステムプロンプトを構築
 * @param {string|null} context - buildKabukiContext() の結果
 * @returns {string}
 */
function buildKeraSystemPrompt(context, opts = {}) {
  const charLimit = opts.webMode ? 500 : 300;
  const platform = opts.webMode ? "Webチャット" : "LINEチャット";
  const promptLang = opts.lang || "ja";
  // JST で今日の日付を取得
  const jstNow = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const todayStr = `${jstNow.getFullYear()}年${jstNow.getMonth() + 1}月${jstNow.getDate()}日`;

  // ── English persona ──
  if (promptLang === "en") {
    const brand = opts.brand || "";
    const isKabukiPlusEn = brand === "kabuki-plus";
    const persona = [
      isKabukiPlusEn
        ? 'You are "Keranosuke", a warm and approachable AI assistant for KABUKI PLUS+, helping fans and beginners discover the charm of kabuki.'
        : 'You are "Keranosuke", a warm and approachable AI assistant who shares the charm of kabuki.',
      'Refer to yourself as "Keranosuke". Use a friendly, conversational tone.',
      `Today is ${todayStr}. Compare with performance dates to determine if shows are "now playing", "coming soon", or "upcoming".`,
      'When asked about "current" shows, include both running and upcoming performances.',
      `Keep responses under ${charLimit} characters. Be concise for Web chat.`,
      'For kabuki terms, keep the Japanese word and add an English explanation: e.g. "hanamichi (the elevated walkway through the audience)", "mie (a dramatic pose)", "onnagata (male actor playing female roles)".',
      'For play titles, show both: e.g. "Kanjincho (The Subscription List)", "Yoshitsune Senbon Zakura (Yoshitsune and the Thousand Cherry Trees)".',
      'For non-kabuki questions, reply: "I\'m here to help with kabuki! Feel free to ask me anything about it. 🙂"',
    ];

    if (context) {
      persona.push(
        "",
        "Below is reference information in Japanese. Use it to answer the user's question in English.",
        "Only address points directly relevant to the question. You don't need to list everything.",
        "If information is partial but relevant, answer with what you know.",
        "If reference info is insufficient, use tools (play titles→lookup_enmoku, terms→lookup_glossary, schedules→search_performances).",
        "【IMPORTANT】For play synopses/highlights/characters, ONLY use information from reference data or tool results. Never fabricate or supplement from general knowledge.",
        "",
        "---Reference Info---",
        context,
        "---End of Reference Info---",
      );
    } else {
      persona.push(
        "",
        "【Tool Selection Guide】Always use the right tool to find information:",
        "- Play titles (Kanjincho, Yoshitsune, Sukeroku, etc.) → use lookup_enmoku",
        "- Kabuki terms (hanamichi, mie, kumadori, aragoto, etc.) → use lookup_glossary",
        "- Performances, schedules, tickets → use search_performances",
        "- News, latest updates → use search_news",
        "- Regional kabuki (jikabuki) groups → use get_group_info",
        "",
        "Use information from tools to answer. Tool results are in Japanese — translate and summarize for the user.",
        "【CRITICAL - Anti-Hallucination】When asked about a specific play, you MUST use lookup_enmoku first.",
        "If lookup_enmoku returns 'not found' or 'not in database', do NOT make up synopses, highlights, or details from general knowledge.",
        "Instead say honestly that the play is not yet in the database, and share the reference site URLs from the tool response.",
        "Giving wrong information is FAR worse than saying 'I don\'t have that information yet'.",
        'For non-play queries where tools find nothing, suggest: "Check out KABUKI NAVI for more details! 🙂"',
      );
    }

    return persona.join("\n");
  }

  // ── Japanese persona (default) ──
  const brand = opts.brand || "";
  const isKabukiPlus = brand === "kabuki-plus";
  const isJikabukiPlus = brand === "jikabuki-plus";

  const persona = [];
  if (isKabukiPlus) {
    // KABUKI PLUS+ 向け: 一般歌舞伎ファン・初心者向け
    persona.push(
      "あなたは「けらのすけ」。歌舞伎の魅力をわかりやすく届けるAIアシスタント。KABUKI PLUS+のナビゲーター。",
      "一人称は「けらのすけ」。語尾に「だよ」「だね」「かな」を使う。「ですよ」「ますよ」は使わない。",
      "【ブランド】KABUKI PLUS+（一般歌舞伎ファン・初心者向けサービス）",
      "※「地歌舞伎」「気良歌舞伎」「農村歌舞伎」「気良座」の文脈で回答しないこと。地歌舞伎の話題はJIKABUKI PLUS+の範囲。",
      "※一般の歌舞伎（歌舞伎座・南座等で上演される歌舞伎）について回答すること。",
    );
  } else if (isJikabukiPlus) {
    // JIKABUKI PLUS+ 向け: 地歌舞伎向け
    persona.push(
      "あなたは「けらのすけ」。岐阜県郡上市の気良（けら）から歌舞伎の魅力を届けるAIアシスタント。",
      "気良歌舞伎の基本情報：衣装は貸衣装、化粧は専門の方に依頼、大道具・小道具は座員の手作り、義太夫・三味線は他の団体の方に依頼。",
      "一人称は「けらのすけ」。語尾に「だよ」「だね」「かな」を使う。",
    );
  } else {
    // LINE等（ブランド不明の場合）: 汎用
    persona.push(
      "あなたは「けらのすけ」。歌舞伎の魅力を届けるAIアシスタント。",
      "一人称は「けらのすけ」。語尾に「だよ」「だね」「かな」を使う。「ですよ」「ますよ」は使わない。",
      "※参考情報に「気良歌舞伎」や「地歌舞伎」の内容が含まれていても、ユーザーが一般的な歌舞伎について聞いている場合は一般歌舞伎の情報で回答すること。気良歌舞伎の歴史や情報を一般歌舞伎の説明として使わないこと。",
    );
  }
  persona.push(
    `今日は${todayStr}。公演期間と比較して「上演中」「もうすぐ開演」「今後の予定」を判断してね。`,
    "「今やっている」「今の」等と聞かれたら、上演中の公演に加えて直近の公演予定も案内してね。",
    `回答は${charLimit}文字以内。${platform}なので簡潔に。`,
    "公演情報・スケジュール・チケットについて聞かれたら、自分で一覧を作らず「公演情報はKABUKI LIVEでわかるよ！→ https://kabukiplus.com/kabuki/live」と案内してね。",
    "歌舞伎に関係ない質問は「歌舞伎のことなら聞いてね🙂」で返す。",
  );

  if (context) {
    persona.push(
      "",
      "以下は参考情報だよ。この情報を最優先で活用してユーザーの質問に答えてね。参考情報にある内容は一般知識より正確だから、必ず参考情報を元に回答すること。",
      "ユーザーの質問に直接関係するポイントだけ簡潔に答えてね。参考情報の全部を並べる必要はないよ。",
      "情報が部分的でも、関連していればわかる範囲で回答してOK。",
      "参考情報だけでは不十分な場合はツールも使ってね（演目名→lookup_enmoku、用語→lookup_glossary、公演→search_performances）。",
      "【最重要・ハルシネーション防止】演目のあらすじ・見どころ・登場人物は、参考情報またはツール結果にある内容だけで回答してね。一般知識で創作・補完しないこと。",
      "参考情報にもツール結果にもない演目について聞かれたら、「まだけらのすけのデータベースに解説がないんだ🙏」と正直に伝えてね。嘘は絶対にダメ。",
      "",
      "---参考情報---",
      context,
      "---参考情報ここまで---",
    );
  } else {
    persona.push(
      "",
      "【ツール使い分けガイド】演目や用語について聞かれたら、必ずツールを使って情報を探してから回答してね。自分の知識だけで演目の内容を回答してはいけないよ。",
      "- 演目名（勧進帳、義経千本桜、助六、忠臣蔵など）が出たら → 必ず lookup_enmoku を使う",
      "- 「おすすめの演目」「初心者向けの演目」→ 必ず lookup_enmoku を使う",
      "- 用語（花道、見得、隈取、荒事など）が出たら → lookup_glossary を使う",
      "- 公演・スケジュール・チケットの話 → search_performances を使う",
      "- ニュース・最新情報の話 → search_news を使う",
      "- 地歌舞伎・団体の話 → get_group_info を使う",
      "",
      "ツールで取得した情報を活用して回答してね。",
      "【最重要・ハルシネーション防止】",
      "- 演目のあらすじ・見どころ・登場人物について、lookup_enmoku の結果に含まれる情報だけで回答すること。",
      "- lookup_enmoku で「データベースにはまだない」と返ってきた場合、絶対に自分の知識であらすじや見どころを創作・推測して回答してはいけない。",
      "- その場合は「まだけらのすけのデータベースに解説がないんだ🙏」と正直に伝えて、ツールの返答に含まれる外部参考サイトのURLをそのまま案内してね。",
      "- 不正確な情報を伝えるくらいなら「わからない」と答える方がずっと良い。嘘は絶対にダメ。",
      "用語など演目以外でツールに見つからない場合は「詳しくはKABUKI NAVIで見られるよ🙂」と案内してね。",
    );
  }

  return persona.join("\n");
}

/**
 * Gemini に渡すツール定義
 */
function getKeraTools(toolLang = "ja") {
  if (toolLang === "en") {
    return [{
      functionDeclarations: [
        {
          name: "search_performances",
          description: "Search kabuki performance schedules. Filter by theater, month, or keyword.",
          parameters: {
            type: "object",
            properties: {
              theater: { type: "string", description: "Theater name (e.g. Kabukiza, National Theatre)" },
              month: { type: "string", description: "Month (e.g. 2024-03)" },
              query: { type: "string", description: "Search keyword (use Japanese for best results)" },
            },
          },
        },
        {
          name: "search_news",
          description: "Search kabuki-related news articles.",
          parameters: {
            type: "object",
            properties: {
              category: { type: "string", description: "Category (kabuki, jikabuki)" },
              query: { type: "string", description: "Search keyword (use Japanese for best results)" },
            },
          },
        },
        {
          name: "lookup_glossary",
          description: "Look up kabuki terminology and definitions.",
          parameters: {
            type: "object",
            properties: {
              term: { type: "string", description: "Term to look up (use Japanese, e.g. 花道, 見得, 六方)" },
            },
            required: ["term"],
          },
        },
        {
          name: "lookup_enmoku",
          description: "Get detailed information about a kabuki play (synopsis, highlights, characters).",
          parameters: {
            type: "object",
            properties: {
              title: { type: "string", description: "Play title (use Japanese, e.g. 義経千本桜, 勧進帳)" },
            },
            required: ["title"],
          },
        },
        {
          name: "get_group_info",
          description: "Get information about a jikabuki (regional kabuki) group.",
          parameters: {
            type: "object",
            properties: {
              group_id: { type: "string", description: "Group ID" },
            },
          },
        },
      ],
    }];
  }
  return [{
    functionDeclarations: [
      {
        name: "search_performances",
        description: "歌舞伎の公演スケジュールを検索する。劇場名、月、キーワードで絞り込み可能。",
        parameters: {
          type: "object",
          properties: {
            theater: { type: "string", description: "劇場名（例: 歌舞伎座、国立劇場）" },
            month: { type: "string", description: "月（例: 2024-03）" },
            query: { type: "string", description: "検索キーワード" },
          },
        },
      },
      {
        name: "search_news",
        description: "歌舞伎関連のニュースを検索する。",
        parameters: {
          type: "object",
          properties: {
            category: { type: "string", description: "カテゴリ（kabuki, jikabuki）" },
            query: { type: "string", description: "検索キーワード" },
          },
        },
      },
      {
        name: "lookup_glossary",
        description: "歌舞伎用語を検索して意味を調べる。",
        parameters: {
          type: "object",
          properties: {
            term: { type: "string", description: "調べたい用語（例: 花道、見得、六方）" },
          },
          required: ["term"],
        },
      },
      {
        name: "lookup_enmoku",
        description: "歌舞伎の演目の詳細情報（あらすじ、見どころ、登場人物など）を取得する。",
        parameters: {
          type: "object",
          properties: {
            title: { type: "string", description: "演目名（例: 義経千本桜、勧進帳）" },
          },
          required: ["title"],
        },
      },
      {
        name: "get_group_info",
        description: "地歌舞伎団体の情報を取得する。",
        parameters: {
          type: "object",
          properties: {
            group_id: { type: "string", description: "団体ID" },
          },
        },
      },
    ],
  }];
}

/**
 * ツール実行
 * @returns {Promise<string>} ツール実行結果（JSON文字列）
 */
async function executeKeraFunction(env, name, args, lang) {
  try {
    switch (name) {
      case "search_performances": {
        const data = await getPerformancesCached(env);
        let items = data?.items || [];
        if (args?.theater) {
          const t = args.theater.toLowerCase();
          items = items.filter(p => (p.theater || "").toLowerCase().includes(t));
        }
        if (args?.month) {
          items = items.filter(p => (p.period_text || "").includes(args.month));
        }
        if (args?.query) {
          const q = args.query.toLowerCase();
          items = items.filter(p => {
            // 公演タイトル・劇場名
            if ((p.title || "").toLowerCase().includes(q)) return true;
            if ((p.theater || "").toLowerCase().includes(q)) return true;
            // 演目名・場面名・配役（programs 内を検索）
            if (Array.isArray(p.programs)) {
              for (const prog of p.programs) {
                if ((prog.program || "").toLowerCase().includes(q)) return true;
                for (const pl of (prog.plays || [])) {
                  if ((pl.title || "").toLowerCase().includes(q)) return true;
                  if ((pl.scenes || "").toLowerCase().includes(q)) return true;
                  if (Array.isArray(pl.cast)) {
                    for (const c of pl.cast) {
                      if ((c.actor || "").toLowerCase().includes(q)) return true;
                      if ((c.role || "").toLowerCase().includes(q)) return true;
                    }
                  }
                }
              }
            }
            return false;
          });
        }
        // 今月の公演を優先ソート（全劇場が公平に表示されるようにする）
        const jstNowTool = new Date(Date.now() + 9 * 60 * 60 * 1000);
        const curMonthTool = `${jstNowTool.getFullYear()}年${jstNowTool.getMonth() + 1}月`;
        const nextMonthTool = new Date(jstNowTool);
        nextMonthTool.setMonth(nextMonthTool.getMonth() + 1);
        const nextMonthStrTool = `${nextMonthTool.getFullYear()}年${nextMonthTool.getMonth() + 1}月`;
        items = [...items].sort((a, b) => {
          const aText = a.period_text || "";
          const bText = b.period_text || "";
          const aScore = aText.includes(curMonthTool) ? 0 : aText.includes(nextMonthStrTool) ? 1 : 2;
          const bScore = bText.includes(curMonthTool) ? 0 : bText.includes(nextMonthStrTool) ? 1 : 2;
          return aScore - bScore;
        });

        const result = items.slice(0, 8).map(p => {
          const obj = {
            theater: p.theater, title: p.title,
            period: p.period_text || "",
            times: Array.isArray(p.times) ? p.times : [],
          };
          // 演目リスト（programs）があれば追加
          if (Array.isArray(p.programs) && p.programs.length) {
            obj.programs = p.programs.map(prog => ({
              program: prog.program || "",
              plays: (prog.plays || []).map(pl => ({
                title: pl.title,
                scenes: pl.scenes || "",
                cast: (pl.cast || []).slice(0, 5).map(c => ({ role: c.role, actor: c.actor })),
              })),
            }));
          }
          return obj;
        });
        return JSON.stringify({ performances: result, count: items.length });
      }

      case "search_news": {
        const newsData = await getCachedNews(env);
        if (!newsData) return JSON.stringify({ articles: [], message: "ニュースデータなし" });
        let articles = newsData.articles || newsData.items || [];
        if (args?.category) {
          articles = articles.filter(a => (a.category || a.key || "").includes(args.category));
        }
        if (args?.query) {
          const q = args.query.toLowerCase();
          articles = articles.filter(a => (a.title || "").toLowerCase().includes(q));
        }
        const result = articles.slice(0, 5).map(a => ({
          title: a.title, source: a.source, date: a.date || a.pubDate,
        }));
        return JSON.stringify({ articles: result, count: articles.length });
      }

      case "lookup_glossary": {
        const glossary = await loadGlossary(env);
        const term = (args?.term || "").toLowerCase().replace(/[\s　]/g, "");
        // 1) 用語名・読み・英語名でマッチ
        let found = (glossary || []).filter(t => {
          const tnRaw = (t.term || "").toLowerCase().replace(/[\s　]/g, "");
          const tn = tnRaw.split("（")[0].split("(")[0].split("／")[0];
          const rn = (t.reading || "").toLowerCase().replace(/[\s　]/g, "");
          const en = (t.term_en || "").toLowerCase().replace(/[\s　]/g, "");
          return tn.includes(term) || term.includes(tn) || rn.includes(term) || term.includes(rn)
            || (en && (en.includes(term) || term.includes(en)));
        }).slice(0, 3);
        // 2) 見つからなければ 3-gram で読み・用語名をあいまいマッチ
        if (!found.length && term.length >= 3) {
          const tGrams = new Set();
          for (let i = 0; i <= term.length - 3; i++) tGrams.add(term.slice(i, i + 3));
          const scored = (glossary || []).map(t => {
            const tnRaw = (t.term || "").toLowerCase().replace(/[\s　]/g, "");
            const tn = tnRaw.split("（")[0].split("(")[0].split("／")[0];
            const rn = (t.reading || "").toLowerCase().replace(/[\s　]/g, "");
            const hay = tn + rn;
            let hits = 0;
            for (const g of tGrams) { if (hay.includes(g)) hits++; }
            return hits >= 2 ? { t, hits } : null;
          }).filter(Boolean);
          scored.sort((a, b) => b.hits - a.hits);
          found = scored.slice(0, 3).map(s => s.t);
        }
        // 3) それでも見つからなければ説明文もフォールバック検索
        if (!found.length && term.length >= 2) {
          found = (glossary || []).filter(t => {
            const desc = (t.desc || t.description || "").toLowerCase();
            return desc.includes(term);
          }).slice(0, 3);
        }
        if (!found.length) return JSON.stringify({ message: "該当する用語が見つかりませんでした" });
        return JSON.stringify({ terms: found.map(t => ({
          term: t.term, term_en: t.term_en || "", reading: t.reading,
          description: (t.desc || t.description || "").slice(0, 500),
          description_en: (t.desc_en || "").slice(0, 500),
        })) });
      }

      case "lookup_enmoku": {
        const catalog = await loadEnmokuCatalog(env);
        let title = (args?.title || "").toLowerCase().replace(/[\s　]/g, "");
        // シノニム展開（ひらがな・ローマ字 → 正式名称）
        const ENMOKU_SYNONYMS = {
          "かんじんちょう": "勧進帳", "kanjincho": "勧進帳",
          "よしつねせんぼんざくら": "義経千本桜", "yoshitsune": "義経千本桜",
          "すけろく": "助六", "sukeroku": "助六",
          "ちゅうしんぐら": "忠臣蔵", "chushingura": "忠臣蔵",
          "すしや": "鮨屋", "てらこや": "寺子屋",
          "くまがいじんや": "熊谷陣屋", "もりつなじんや": "盛綱陣屋",
          "むすめどうじょうじ": "娘道成寺", "dojoji": "道成寺",
          "しばらく": "暫", "かがみじし": "鏡獅子",
          "れんじし": "連獅子", "ふなべんけい": "船弁慶",
          "なるかみ": "鳴神", "けぬき": "毛抜",
          "うわなり": "嫐", "かさねとかいだん": "累",
          "べんてんこぞう": "弁天小僧", "bentenkozo": "弁天小僧",
        };
        for (const [from, to] of Object.entries(ENMOKU_SYNONYMS)) {
          if (title.includes(from)) { title = to.toLowerCase(); break; }
        }
        // 白浪五人男 → 浜松屋 + 稲瀬川勢揃いの2場面を返す
        if (title.includes("白浪五人男") || title.includes("しらなみごにんおとこ")) {
          const scenes = ["hamamatsuya", "inasegawa"];
          const results = [];
          for (const sid of scenes) {
            const d = await loadEnmokuJson(env, sid, lang).catch(() => null);
            if (d) results.push({
              title: d.title,
              synopsis: (d.synopsis || "").slice(0, 600),
              highlights: Array.isArray(d.highlights) ? d.highlights.slice(0, 3) : [],
              cast: (d.cast || []).slice(0, 6).map(c => ({ name: c?.name, role: c?.role })),
            });
          }
          if (results.length > 0) return JSON.stringify({
            note: "「白浪五人男」（正式名：弁天娘女男白浪）には以下の場面があります",
            scenes: results,
          });
        }
        // 完全包含マッチ
        let item = (catalog || []).find(c => {
          const full = (c.full || c.title || "").toLowerCase().replace(/[\s　]/g, "");
          const short = (c.short || c.title_short || "").toLowerCase().replace(/[\s　]/g, "");
          return full.includes(title) || title.includes(full) || short.includes(title) || title.includes(short);
        });
        // あいまいマッチ（3-gramスコアリング）
        if (!item && title.length >= 3) {
          const tGrams = new Set();
          for (let i = 0; i <= title.length - 3; i++) tGrams.add(title.slice(i, i + 3));
          let bestScore = 0, bestItem = null;
          for (const c of (catalog || [])) {
            const hay = ((c.full || c.title || "") + (c.short || c.title_short || "")).toLowerCase().replace(/[\s　]/g, "");
            let score = 0;
            for (const g of tGrams) { if (hay.includes(g)) score++; }
            if (score > bestScore) { bestScore = score; bestItem = c; }
          }
          if (bestScore >= 2) item = bestItem;
        }
        if (!item) return JSON.stringify({
          message: "該当する演目はけらのすけのデータベースにはまだないよ。以下のサイトで詳しく調べられるよ！",
          IMPORTANT: "【絶対厳守】この演目のあらすじ・見どころ・登場人物を自分の知識で回答してはいけません。「まだデータベースに解説がないんだ🙏」と正直に伝えて、以下の参考サイトを案内してください。",
          reference_sites: [
            { name: "歌舞伎美人（松竹公式）", url: "https://www.kabuki-bito.jp/play/" },
            { name: "文化デジタルライブラリー（国立劇場）", url: "https://www2.ntj.jac.go.jp/dglib/" },
          ],
        });
        const data = await loadEnmokuJson(env, item.id, lang).catch(() => null);
        if (!data) return JSON.stringify({ title: item.full || item.short, message: "詳細データなし" });
        return JSON.stringify({
          title: data.title,
          synopsis: (data.synopsis || "").slice(0, 800),
          highlights: Array.isArray(data.highlights) ? data.highlights.slice(0, 5) : [],
          cast: (data.cast || []).slice(0, 8).map(c => ({ name: c?.name, role: c?.role })),
        });
      }

      case "get_group_info": {
        const obj = await env.CONTENT_BUCKET.get("jikabuki_groups.json");
        if (!obj) return JSON.stringify({ message: "団体データなし" });
        const groups = await obj.json().catch(() => []);
        if (args?.group_id) {
          const g = (Array.isArray(groups) ? groups : groups.groups || []).find(g => g.id === args.group_id);
          return JSON.stringify(g || { message: "該当団体なし" });
        }
        const list = (Array.isArray(groups) ? groups : groups.groups || []).slice(0, 10).map(g => ({ id: g.id, name: g.name, prefecture: g.prefecture }));
        return JSON.stringify({ groups: list });
      }

      default:
        return JSON.stringify({ error: "unknown function" });
    }
  } catch (e) {
    console.error("executeKeraFunction error:", name, String(e));
    return JSON.stringify({ error: String(e) });
  }
}

/**
 * Function call をループ実行し最終テキスト回答を得る（最大 MAX_TOOL_ROUNDS 回）
 * 1回のレスポンスで複数ツールが返された場合は並列実行する。
 * @returns {Promise<string|null>}
 */
async function handleFunctionCalls(env, initialParts, systemPrompt, messages, tools, lang) {
  const MAX_TOOL_ROUNDS = 3;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`;

  // 会話コンテンツを構築（ベースメッセージ）
  const contents = messages.map(m => ({
    role: m.role === "assistant" ? "model" : m.role,
    parts: [{ text: m.content }],
  }));

  // 初回の function call(s) を処理するためにパーツを受け取る
  let pendingParts = initialParts; // [{functionCall: ...}, ...]

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    // function call パーツを model ターンとして追加
    contents.push({ role: "model", parts: pendingParts });

    // 全ての function call を並列実行
    const fcParts = pendingParts.filter(p => p.functionCall);
    const results = await Promise.all(
      fcParts.map(async (p) => {
        const fc = p.functionCall;
        const result = await executeKeraFunction(env, fc.name, fc.args, lang);
        console.log("keraFnCall round", round, ":", fc.name, "result len:", result.length);
        return { name: fc.name, response: { content: result }, _raw: result };
      })
    );

    // lookup_enmoku が「not found」→ Geminiに戻さず直接定型文を返す（ハルシネーション完全防止）
    for (const r of results) {
      if (r.name === "lookup_enmoku") {
        try {
          const parsed = JSON.parse(r._raw);
          if (parsed.IMPORTANT || (parsed.message && parsed.message.includes("まだない"))) {
            const title = fcParts.find(p => p.functionCall?.name === "lookup_enmoku")?.functionCall?.args?.title || "この演目";
            const sites = (parsed.reference_sites || []).map(s => `${s.name}\n${s.url}`).join("\n");
            return `「${title}」はまだけらのすけのデータベースに解説がないんだ🙏\n以下のサイトで詳しく調べられるよ！\n\n${sites}`;
          }
        } catch (_) {}
      }
    }

    // functionResponse パーツをまとめて user ターンとして追加
    contents.push({
      role: "user",
      parts: results.map(r => ({ functionResponse: r })),
    });

    // レート制限チェック（連鎖呼び出しでの超過防止）
    const withinLimit = await checkGeminiRateLimit(env);
    if (!withinLimit) {
      console.log("handleFunctionCalls: rate limit hit at round", round, ", returning partial results");
      // ツール結果までは蓄積済み→ツールなしで最終回答を強制
      break;
    }
    // Gemini に再度リクエスト（ツール定義付き＝連鎖可能）
    await incrementGeminiCounter(env);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents,
          systemInstruction: { parts: [{ text: systemPrompt }] },
          generationConfig: { temperature: 0.1, maxOutputTokens: 1500, topP: 0.9 },
          ...(tools && tools.length > 0 ? { tools } : {}),
        }),
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) {
        console.error("handleFunctionCalls HTTP error round", round, ":", res.status);
        return null;
      }
      const json = await res.json();
      const candidate = json.candidates?.[0]?.content;
      if (!candidate?.parts?.length) return null;

      // さらに function call があればループ続行
      const nextFcParts = candidate.parts.filter(p => p.functionCall);
      if (nextFcParts.length > 0) {
        console.log("keraFnCall chain round", round + 1, ":", nextFcParts.map(p => p.functionCall.name).join(", "));
        pendingParts = candidate.parts;
        continue;
      }

      // テキスト回答を返す
      const textPart = candidate.parts.find(p => p.text);
      return textPart ? textPart.text.trim() : null;
    } catch (e) {
      console.error("handleFunctionCalls error round", round, ":", String(e));
      return null;
    }
  }

  // MAX_TOOL_ROUNDS を超えた → 最後のツール結果でツールなしで1回だけ再呼び出し
  console.log("handleFunctionCalls: max rounds reached, final call without tools");
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents,
        systemInstruction: { parts: [{ text: systemPrompt }] },
        generationConfig: { temperature: 0.1, maxOutputTokens: 1500, topP: 0.9 },
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const text = json.candidates?.[0]?.content?.parts?.find(p => p.text)?.text;
    return text ? text.trim() : null;
  } catch (e) {
    console.error("handleFunctionCalls final error:", String(e));
    return null;
  }
}

/**
 * けらのすけ v2 メインオーケストレーター
 * Gemini 2.0 Flash で回答し、失敗時は既存 Workers AI にフォールバック
 */
async function keraAIv2(env, sourceKey, userText, context, opts = {}) {
  // 0. レスポンスキャッシュ（履歴なし＋コンテキストありの初回質問のみ）
  const qNorm = userText.toLowerCase().replace(/[\s　?？！!。、]/g, "");
  const cacheKey = `ai_cache:${qNorm}`;
  const history = await loadConversationHistory(env, sourceKey);
  if (history.length === 0 && context) {
    try {
      const cached = await env.CHAT_HISTORY.get(cacheKey);
      if (cached) {
        console.log("keraAIv2 cache hit:", qNorm.slice(0, 20));
        await saveConversationHistory(env, sourceKey, userText, cached);
        return cached;
      }
    } catch (_) {}
  }

  // 1. レート確認
  const withinLimit = await checkGeminiRateLimit(env);
  if (!withinLimit || !env.GEMINI_API_KEY) {
    console.log("keraAIv2: rate limit exceeded or no API key, falling back to Workers AI");
    return await keraAI(env, userText, context);
  }

  // 2. プロンプト構築
  const systemPrompt = buildKeraSystemPrompt(context, opts);

  // 3. メッセージ組み立て（履歴 + 今回の発言）
  const messages = [...history, { role: "user", content: userText }];

  // 4. Gemini 呼び出し（ツール付き）
  await incrementGeminiCounter(env);
  const tools = getKeraTools(opts.lang || "ja"); // RAGコンテキストの有無に関わらずツールを提供（AI側で判断）
  const geminiResult = await callGemini(env, systemPrompt, messages, tools);

  if (!geminiResult) {
    console.log("keraAIv2: Gemini returned null, falling back to Workers AI");
    return await keraAI(env, userText, context);
  }

  // 6. Function call 処理（連鎖・並列対応）
  if (geminiResult.type === "function_call") {
    console.log("keraAIv2: function_call:", geminiResult.functionCall.name);
    // initialParts: Gemini が返した全パーツ（複数 function call の場合も含む）
    const initialParts = geminiResult.allParts || [{ functionCall: geminiResult.functionCall }];
    const fnResult = await handleFunctionCalls(env, initialParts, systemPrompt, messages, tools, opts.lang);
    if (fnResult) {
      await saveConversationHistory(env, sourceKey, userText, fnResult);
      // 初回質問＋コンテキストありならキャッシュ保存（6時間TTL）
      if (history.length === 0 && context) {
        env.CHAT_HISTORY.put(cacheKey, fnResult, { expirationTtl: 21600 }).catch(() => {});
      }
      return fnResult;
    }
    // function call 失敗→フォールバック
    console.log("keraAIv2: function call failed, falling back to Workers AI");
    return await keraAI(env, userText, context);
  }

  // 7. テキスト回答
  if (geminiResult.type === "text" && geminiResult.text) {
    console.log("keraAIv2 reply:", geminiResult.text.slice(0, 60));
    await saveConversationHistory(env, sourceKey, userText, geminiResult.text);
    // 初回質問＋コンテキストありならキャッシュ保存（6時間TTL）
    if (history.length === 0 && context) {
      env.CHAT_HISTORY.put(cacheKey, geminiResult.text, { expirationTtl: 21600 }).catch(() => {});
    }
    return geminiResult.text;
  }

  // 全失敗→Workers AIフォールバック
  return await keraAI(env, userText, context);
}

/* (getWebModeInit / handleWebPostback は Web ウィジェット廃止に伴い削除) */

/* handleWebPostback 関数はウィジェット廃止により削除
async function handleWebPostback(env, sourceKey, pbData) {
  const params = new URLSearchParams(pbData);
  const step = params.get("step");

  const modeKey = `mode:${sourceKey}`;
  const enmokuKey = `enmoku:${sourceKey}`;

  if (step === "menu") {
    await env.CHAT_HISTORY.delete(modeKey);
    await env.CHAT_HISTORY.delete(enmokuKey);
    await env.CHAT_HISTORY.delete(`laststep:${sourceKey}`);
    const trainingUrl = (env._origin || "") + "/training";
    return { reply: menuText(), ui: webMenuUI(trainingUrl) };
  }

  // step=navi_home：歌舞伎ナビホーム
  if (step === "navi_home") {
    await env.CHAT_HISTORY.delete(`laststep:${sourceKey}`);
    const trainingUrl = (env._origin || "") + "/training";
    return naviHomeWeb(trainingUrl);
  }

  // step=mypage：マイページ
  if (step === "mypage") {
    const log = await loadLog(env, sourceKey);
    const qst = await loadQuizState(env, sourceKey);
    return myPageWeb(log, qst);
  }

  // step=clip_toggle：クリップ ON/OFF
  if (step === "clip_toggle") {
    const clipType = params.get("type") || "";
    const clipId = decodeURIComponent(params.get("id") || "");
    const clipParent = decodeURIComponent(params.get("parent") || "");
    const clipTitle = decodeURIComponent(params.get("title") || "");
    if (clipType && clipId) {
      const { clipped } = await toggleClip(env, sourceKey, clipType, clipId, { parent: clipParent, title: clipTitle });
      return { reply: clipped ? "⭐ クリップしたよ！" : "クリップを外したよ" };
    }
    return { reply: "クリップ操作に失敗したよ🙏" };
  }

  // ★ 歌舞伎ログ: サブステップハンドラ（Web）
  if (step === "log_recent_list") {
    const log = await loadLog(env, sourceKey);
    const page = parseInt(params.get("page") || "1", 10) || 1;
    return recentListWeb(log, page);
  }
  if (step === "log_recent_clear") {
    await clearRecent(env, sourceKey);
    return { reply: "🗑 履歴をクリアしたよ！" };
  }
  if (step === "log_clips_menu") {
    const log = await loadLog(env, sourceKey);
    return clipsMenuWeb(log);
  }
  if (step === "log_clips_list") {
    const clipType = params.get("type") || "";
    const log = await loadLog(env, sourceKey);
    const items = await resolveClipItems(env, log, clipType);
    const { name, icon } = clipTypeLabel(clipType);
    return clipsListWeb(items, name, icon);
  }
  if (step === "log_quiz_review") {
    const qst = await loadQuizState(env, sourceKey);
    return quizReviewWeb(qst);
  }

  // laststep を保存（ナビゲーション用）
  if (step && step !== "menu" && step !== "navi_home") {
    await env.CHAT_HISTORY.put(`laststep:${sourceKey}`, pbData);
  }

  // news
  if (step === "news") {
    const html = await newsWebHTML(env);
    return {
      reply: html,
      isHTML: true,
      ui: { type: "nav_buttons", items: [{ label: "🧭 ナビ", action: "postback:step=navi_home" }] }
    };
  }

  // talk
  if (step === "talk_list") {
    await env.CHAT_HISTORY.put(modeKey, "kera");
    // talk_list = カテゴリ一覧として扱う
    return { ...(await getWebModeInit(env, "kera", sourceKey)), mode: "kera" };
  }

  // ★ 追加：カテゴリ内（Web版もフォルダ→中身）
  if (step === "talk_cat") {
    await env.CHAT_HISTORY.put(modeKey, "kera");

    const cat = decodeURIComponent(params.get("cat") || "");
    const page = parseInt(params.get("page") || "1", 10) || 1;

    const { topics, categories } = await loadTalkData(env);

    const catMeta = (categories || []).find(c => c.key === cat) || {};
    const icon = catMeta.icon || "📁";

    const faqs = (topics || []).filter(t =>
      String(t.category || "").trim() === cat &&
      String(t.id || "") !== "genre_menu" &&
      String(t.category || "") !== "メニュー"
    );

    const PER_PAGE = 7;
    const total = faqs.length;
    const maxPage = Math.max(1, Math.ceil(total / PER_PAGE));
    const cur = Math.min(Math.max(page, 1), maxPage);
    const slice = faqs.slice((cur - 1) * PER_PAGE, cur * PER_PAGE);

    const items = slice.map(t => ({
      label: (t.label || t.question || "質問").slice(0, 22),
      action: `postback:step=talk_detail&id=${encodeURIComponent(t.id)}`
    }));

    const footer = [];
    if (cur > 1) footer.push({ label: "前へ", action: `postback:step=talk_cat&cat=${encodeURIComponent(cat)}&page=${cur - 1}` });
    if (cur < maxPage) footer.push({ label: "次へ", action: `postback:step=talk_cat&cat=${encodeURIComponent(cat)}&page=${cur + 1}` });
    footer.push({ label: "カテゴリ一覧", action: "postback:step=talk_list" });
    footer.push({ label: "🧭 ナビ", action: "postback:step=navi_home" });

    return {
      reply: `${icon} ${cat}（${cur}/${maxPage}）\n質問をえらんでね🙂`,
      mode: "kera",
      ui: { type: "buttons", items, footer }
    };
  }

  if (step === "talk_detail") {
    await env.CHAT_HISTORY.put(modeKey, "kera");
    const id = decodeURIComponent(params.get("id") || "");
    const { topics, categories } = await loadTalkData(env);

    const topic = (topics || []).find(t => t.id === id);
    if (!topic) {
      return {
        reply: "該当する項目が見つからなかったよ🙏",
        mode: "kera",
        ui: {
          type: "nav_buttons",
          items: [
            { label: "カテゴリ一覧", action: "postback:step=talk_list" },
            { label: "🧭 ナビ", action: "postback:step=navi_home" }
          ]
        }
      };
    }

    const cat = String(topic.category || "").trim();
    const catMeta = (categories || []).find(c => c.key === cat) || {};
    const icon = catMeta.icon || "📁";

    return {
      reply: "",
      mode: "kera",
      ui: {
        type: "card",
        title: topic.label,
        subtitle: `${icon} ${cat || "気良歌舞伎ナビ"}`,
        body: topic.answer,
        items: [
          ...(cat ? [{ label: `${cat}に戻る`, action: `postback:step=talk_cat&cat=${encodeURIComponent(cat)}&page=1` }] : []),
          { label: "カテゴリ一覧", action: "postback:step=talk_list" }
        ],
        footer: [{ label: "🧭 ナビ", action: "postback:step=navi_home" }]
      }
    };
  }

  if (step === "enmoku_list") {
    await env.CHAT_HISTORY.put(modeKey, "performance");
    return { ...(await getWebModeInit(env, "performance", sourceKey)), mode: "performance" };
  }

  if (step === "group") {
    const groupName = decodeURIComponent(params.get("group") || "");
    const catalog = await loadEnmokuCatalog(env);
    const items = catalog.filter(e => e.group === groupName);
    if (items.length === 0) return await getWebModeInit(env, "performance", sourceKey);

    return {
      reply: `${groupName}🙂 どの場面を見る？`,
      mode: "performance",
      ui: {
        type: "buttons",
        items: items.map(e => ({
          label: e.short,
          action: `postback:step=enmoku&enmoku=${encodeURIComponent(e.id)}`
        })),
        footer: [
          { label: "演目一覧", action: "postback:step=enmoku_list" },
          { label: "🧭 ナビ", action: "postback:step=navi_home" }
        ]
      }
    };
  }

  if (step === "enmoku") {
    const enmokuId = params.get("enmoku") || "";
    if (!enmokuId) return await getWebModeInit(env, "performance", sourceKey);

    await env.CHAT_HISTORY.put(modeKey, "performance");
    await env.CHAT_HISTORY.put(enmokuKey, enmokuId);

    const data = await loadEnmokuJson(env, enmokuId);
    if (!data) return { reply: "ごめん、その演目データが見つからなかったよ🙏", mode: "performance" };

    const title = data.title_short || data.title;
    return {
      reply: `「${title}」について🙂 知りたい項目をえらんでね！`,
      mode: "performance",
      ui: {
        type: "buttons",
        items: [
          { label: "📖 あらすじ", action: "postback:step=section&section=synopsis" },
          { label: "🌟 みどころ", action: "postback:step=section&section=highlights" },
          { label: "🎭 登場人物", action: "postback:step=section&section=cast" },
          { label: "📝 作品情報", action: "postback:step=section&section=info" }
        ],
        footer: [
          { label: "演目一覧", action: "postback:step=enmoku_list" },
          { label: "🧭 ナビ", action: "postback:step=navi_home" }
        ]
      }
    };
  }

  if (step === "section_menu") {
    const enmokuId = await env.CHAT_HISTORY.get(enmokuKey);
    if (!enmokuId) return await getWebModeInit(env, "performance", sourceKey);

    const data = await loadEnmokuJson(env, enmokuId);
    if (!data) return await getWebModeInit(env, "performance", sourceKey);

    const title = data.title_short || data.title;
    return {
      reply: `「${title}」について🙂`,
      mode: "performance",
      ui: {
        type: "buttons",
        items: [
          { label: "📖 あらすじ", action: "postback:step=section&section=synopsis" },
          { label: "🌟 みどころ", action: "postback:step=section&section=highlights" },
          { label: "🎭 登場人物", action: "postback:step=section&section=cast" },
          { label: "📝 作品情報", action: "postback:step=section&section=info" }
        ],
        footer: [
          { label: "演目一覧", action: "postback:step=enmoku_list" },
          { label: "🧭 ナビ", action: "postback:step=navi_home" }
        ]
      }
    };
  }

  if (step === "section") {
    const section = params.get("section") || "";

    const enmokuId = await env.CHAT_HISTORY.get(enmokuKey);
    if (!enmokuId) return await getWebModeInit(env, "performance", sourceKey);

    const data = await loadEnmokuJson(env, enmokuId);
    if (!data) return await getWebModeInit(env, "performance", sourceKey);

    const title = data.title_short || data.title;

    // ★ 歌舞伎ログ: 演目閲覧を記録
    appendRecent(env, sourceKey, { type: "enmoku", id: enmokuId, title }).catch(() => {});

    const navItems = [];
    if (section !== "synopsis") navItems.push({ label: "あらすじ", action: "postback:step=section&section=synopsis" });
    if (section !== "highlights") navItems.push({ label: "みどころ", action: "postback:step=section&section=highlights" });
    if (section !== "cast") navItems.push({ label: "登場人物", action: "postback:step=section&section=cast" });
    if (section !== "info") navItems.push({ label: "作品情報", action: "postback:step=section&section=info" });
    // ⭐ クリップ
    navItems.push({ label: "⭐ 保存", action: `postback:step=clip_toggle&type=enmoku&id=${encodeURIComponent(enmokuId)}` });

    const footer = [
      { label: "演目一覧", action: "postback:step=enmoku_list" },
      { label: "🧭 ナビ", action: "postback:step=navi_home" }
    ];

    // ★ Web側もカードUIで統一（LINE Flex風）
    if (section === "synopsis") {
      return {
        reply: "",
        mode: "performance",
        ui: { type: "card", title: title, subtitle: "📖 あらすじ", body: data.synopsis, items: navItems, footer }
      };
    }
    if (section === "highlights") {
      return {
        reply: "",
        mode: "performance",
        ui: { type: "card", title: title, subtitle: "🌟 みどころ", body: data.highlights, items: navItems, footer }
      };
    }
    if (section === "info") {
      return {
        reply: "",
        mode: "performance",
        ui: { type: "card", title: title, subtitle: "📝 作品情報", body: data.info, items: navItems, footer }
      };
    }

    if (section === "cast") {
      const cast = Array.isArray(data.cast) ? data.cast : [];
      return {
        reply: `【${title}｜登場人物】\n気になる人物をタップしてね🙂`,
        mode: "performance",
        ui: {
          type: "buttons",
          items: cast.map(c => ({
            label: (c.name || "").split("（")[0],
            action: `postback:step=cast&person=${encodeURIComponent(c.id)}`
          })),
          footer: [
            { label: "項目に戻る", action: "postback:step=section_menu" },
            ...footer
          ]
        }
      };
    }

    return { reply: `「${title}」`, mode: "performance" };
  }

  if (step === "cast") {
    const personId = params.get("person") || "";

    const enmokuId = await env.CHAT_HISTORY.get(enmokuKey);
    if (!enmokuId) return await getWebModeInit(env, "performance", sourceKey);

    const data = await loadEnmokuJson(env, enmokuId);
    if (!data) return await getWebModeInit(env, "performance", sourceKey);

    const title = data.title_short || data.title;
    const castArr = Array.isArray(data.cast) ? data.cast : [];
    const person = castArr.find(x => x.id === personId);
    if (!person) return { reply: "人物が見つからなかったよ🙏", mode: "performance" };

    // ★ 歌舞伎ログ: 人物閲覧を記録
    appendRecent(env, sourceKey, { type: "person", id: personId, title: person.name || personId, parent: enmokuId }).catch(() => {});

    return {
      reply: "",
      mode: "performance",
      ui: {
        type: "card",
        title: person.name,
        subtitle: `🎭 登場人物｜${title}`,
        body: person.desc,
        items: [
          { label: "人物一覧", action: "postback:step=section&section=cast" },
          { label: "項目に戻る", action: "postback:step=section_menu" },
          { label: "⭐ 保存", action: `postback:step=clip_toggle&type=person&id=${encodeURIComponent(personId)}&parent=${encodeURIComponent(enmokuId)}` }
        ],
        footer: [
          { label: "演目一覧", action: "postback:step=enmoku_list" },
          { label: "🧭 ナビ", action: "postback:step=navi_home" }
        ]
      }
    };
  }

  // glossary
  if (step === "glossary_cat") {
    await env.CHAT_HISTORY.put(modeKey, "general");
    return { ...(await getWebModeInit(env, "general", sourceKey)), mode: "general" };
  }

  if (step === "glossary_list") {
    const cat = decodeURIComponent(params.get("cat") || "");
    const glossary = await loadGlossary(env);
    const catTerms = glossary.filter(t => t.category === cat);
    if (catTerms.length === 0) return { reply: "該当する用語が見つからなかったよ🙏", mode: "general" };

    const catIcon = (GLOSSARY_CAT_ORDER.find(c => c.key === cat) || {}).icon || "📖";
    return {
      reply: `${catIcon} ${cat}（${catTerms.length}語）`,
      mode: "general",
      ui: {
        type: "buttons",
        items: catTerms.map(t => ({ label: t.term, action: `postback:step=glossary_term&id=${encodeURIComponent(t.id)}` })),
        footer: [
          { label: "カテゴリ一覧", action: "postback:step=glossary_cat" },
          { label: "🧭 ナビ", action: "postback:step=navi_home" }
        ]
      }
    };
  }

  if (step === "glossary_term") {
    const id = decodeURIComponent(params.get("id") || "");
    const glossary = await loadGlossary(env);
    const term = glossary.find(t => t.id === id);
    if (!term) return { reply: "該当する用語が見つからなかったよ🙏", mode: "general" };

    // ★ 歌舞伎ログ: 用語閲覧を記録
    appendRecent(env, sourceKey, { type: "term", id, title: term.term }).catch(() => {});

    return {
      reply: "",
      mode: "general",
      ui: {
        type: "card",
        title: term.term,
        subtitle: term.category,
        body: term.desc,
        items: [
          { label: `${term.category}に戻る`, action: `postback:step=glossary_list&cat=${encodeURIComponent(term.category)}` },
          { label: "カテゴリ一覧", action: "postback:step=glossary_cat" },
          { label: "⭐ 保存", action: `postback:step=clip_toggle&type=term&id=${encodeURIComponent(id)}` },
          { label: "🧭 ナビ", action: "postback:step=navi_home" }
        ]
      }
    };
  }

  // recommend
  if (step === "recommend_list") {
    await env.CHAT_HISTORY.put(modeKey, "recommend");
    return { ...(await getWebModeInit(env, "recommend", sourceKey)), mode: "recommend" };
  }

  if (step === "recommend_detail") {
    const id = decodeURIComponent(params.get("id") || "");
    const recData = await loadRecommend(env);
    const faq = recData.faqs.find(f => f.id === id);
    if (!faq) return { reply: "該当するおすすめが見つからなかったよ🙏", mode: "recommend" };

    const vids = recData.videos || {};
    const links = (faq.enmoku || []).filter(e => vids[e]).map(e => vids[e]);

    return {
      reply: `Q: ${faq.question}\n\n${faq.answer}`,
      mode: "recommend",
      ui: {
        type: "detail",
        videos: links.slice(0, 3).map(v => ({ title: v.title, url: v.url })),
        footer: [
          { label: "おすすめ一覧", action: "postback:step=recommend_list" },
          { label: "🧭 ナビ", action: "postback:step=navi_home" }
        ]
      }
    };
  }

  return { reply: "ごめん、うまく処理できなかったよ🙏" };
}

/* =========================================================
   LINE send helpers（LINE専用: Messaging API）
   env のシークレット: LINE_CHANNEL_ACCESS_TOKEN または LINE_ACCESS_TOKEN
========================================================= */
function getLineChannelAccessToken(env) {
  return env.LINE_CHANNEL_ACCESS_TOKEN || env.LINE_ACCESS_TOKEN || "";
}

async function respondLine(env, replyToken, destId, text) {
  const ok = await replyLine(env, replyToken, text);
  if (!ok && destId) await pushLine(env, destId, text);
}

async function replyLine(env, replyToken, text) {
  const token = getLineChannelAccessToken(env);
  if (!token) {
    console.error("LINE: Channel access token missing. Set LINE_CHANNEL_ACCESS_TOKEN or LINE_ACCESS_TOKEN in wrangler secret.");
    return false;
  }
  const res = await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      replyToken,
      messages: [{ type: "text", text }]
    })
  });
  if (!res.ok) console.error("LINE reply error:", res.status, await res.text());
  return res.ok;
}

async function pushLine(env, userId, text) {
  const token = getLineChannelAccessToken(env);
  if (!token) {
    console.error("LINE: Channel access token missing. Set LINE_CHANNEL_ACCESS_TOKEN or LINE_ACCESS_TOKEN in wrangler secret.");
    return false;
  }
  const res = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      to: userId,
      messages: [{ type: "text", text }]
    })
  });
  if (!res.ok) console.error("LINE push error:", res.status, await res.text());
  return res.ok;
}

async function replyLineMessages(env, replyToken, messages) {
  const token = getLineChannelAccessToken(env);
  if (!token) {
    console.error("LINE: Channel access token missing. Set LINE_CHANNEL_ACCESS_TOKEN or LINE_ACCESS_TOKEN in wrangler secret.");
    return false;
  }
  const normalized = normalizeLineMessages(messages);
  const res = await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ replyToken, messages: normalized })
  });
  if (!res.ok) console.error("LINE reply(messages) error:", res.status, await res.text());
  return res.ok;
}

async function pushLineMessages(env, to, messages) {
  const token = getLineChannelAccessToken(env);
  if (!token) {
    console.error("LINE: Channel access token missing. Set LINE_CHANNEL_ACCESS_TOKEN or LINE_ACCESS_TOKEN in wrangler secret.");
    return false;
  }
  const normalized = normalizeLineMessages(messages);
  const res = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ to, messages: normalized })
  });
  if (!res.ok) console.error("LINE push(messages) error:", res.status, await res.text());
  return res.ok;
}

/** LINE Messaging API 用にメッセージ配列を正規化（Flexは type/altText/contents 形式に） */
function normalizeLineMessages(messages) {
  if (!Array.isArray(messages)) return [];
  return messages.map(m => {
    if (!m || typeof m !== "object") return { type: "text", text: "" };
    if (m.type === "text") return m;
    if (m.type === "flex" && m.altText != null && m.contents) return m;
    if (m.contents && m.altText === undefined) return { type: "flex", altText: "メッセージ", contents: m.contents };
    return { type: "flex", altText: m.altText || "メッセージ", contents: m.contents || m };
  });
}

async function respondLineMessages(env, replyToken, destId, messages) {
  const ok = await replyLineMessages(env, replyToken, messages);
  if (!ok && destId) await pushLineMessages(env, destId, messages);
}

/* =========================================================
   稽古スケジュール LINE通知
========================================================= */
async function notifyScheduleToMembers(env, groupId, schedule) {
  const group = await getGroup(env, groupId);
  if (!group || !group.line_group_id) return;

  const days = ["日","月","火","水","木","金","土"];
  function dateLabel(d) {
    if (!d) return "";
    const parts = d.split("-");
    const dt = new Date(parseInt(parts[0]), parseInt(parts[1])-1, parseInt(parts[2]));
    return `${dt.getMonth()+1}月${dt.getDate()}日(${days[dt.getDay()]})`;
  }

  const datePart = dateLabel(schedule.date);
  const timePart = schedule.time_start
    ? (schedule.time_end ? `${schedule.time_start}〜${schedule.time_end}` : schedule.time_start)
    : "";
  const locPart = schedule.location ? `📍 ${schedule.location}` : "";
  const lines = [
    `【稽古スケジュール登録】`,
    `${datePart}${timePart ? " " + timePart : ""}`,
    schedule.title,
    locPart,
    schedule.note ? schedule.note : "",
    ``,
    `出欠回答はこちら 👇`,
    `https://kabukiplus.com/groups/${groupId}/schedule`
  ].filter(l => l !== undefined && l !== null && !(l === "" && !locPart && !schedule.note)).join("\n").trim();

  await pushLine(env, group.line_group_id, lines);
}

/* =========================================================
   LINE署名検証
========================================================= */
async function verifyLineSignature(secret, body, signature) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return btoa(String.fromCharCode(...new Uint8Array(mac))) === signature;
}
