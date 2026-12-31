{
// AI 동네 — 데이터(data/*.json)를 읽어 textContent 로만 그린다. 상태 규칙은 Python 이 만든 status_timeline 에서 고르기만 한다.
const $ = id => document.getElementById(id);
// 공개 웹사이트에서는 데이터가 v/<버전>/ 아래에 있다(webdist.py). 없으면 이 페이지와 같은 자리
const DATA = (document.querySelector('meta[name="aiedu-base"]') || {}).content || "";
const DAY = ["일", "월", "화", "수", "목", "금", "토"];
// 시도 코드 → 이름. 화면의 지역 선택지는 이 표 가운데 실제 공고가 있는 곳만 데이터에서 만든다.
const REGION = {seoul: "서울", busan: "부산", daegu: "대구", incheon: "인천", gwangju: "광주", daejeon: "대전", ulsan: "울산",
  sejong: "세종", gyeonggi: "경기", gangwon: "강원", chungbuk: "충북", chungnam: "충남", jeonbuk: "전북", jeonnam: "전남",
  gyeongbuk: "경북", gyeongnam: "경남", jeju: "제주", online: "온라인"};
const AUD = {youth_jobseeker: "청년 구직자", jobseeker: "구직자", employee: "재직자", middle_aged: "중장년",
  citizen: "시민", student: "학생", teacher: "교사"};
const AUD_CODE = {youth: "youth_jobseeker", jobseeker: "jobseeker", employee: "employee", middleaged: "middle_aged",
  citizen: "citizen", student: "student", teacher: "teacher"};
const TOPIC = {genai: "생성형 AI", design: "영상·디자인", marketing: "마케팅", data: "데이터·업무", dev: "개발·웹"};
// 비용: 파이프라인이 원문 근거까지 대조한 cost_class 만 쓴다(없거나 옛 규칙 값이면 미확인).
const COST = {free: "무료", conditional_free: "조건부 무료", partial: "일부 자부담", paid: "유료", unknown: "비용 미확인"};
const COST_FILTER = {zero: ["free", "conditional_free"], free: ["free"], conditional: ["conditional_free"], partial: ["partial"],
  paid: ["paid"], unknown: ["unknown"]};
const FORMAT = {course: "교육과정", lecture: "특강·강연", seminar: "세미나·워크숍", conference: "학회·컨퍼런스"};
const fmtOf = c => FORMAT[c.format] ? c.format : "course";
const isEvent = c => fmtOf(c) !== "course";
const costOf = c => COST[c.cost_class] ? c.cost_class : "unknown";
const won = n => n.toLocaleString("ko-KR") + "원";
const DELIVERY = {offline: "오프라인", online: "온라인", hybrid: "혼합"};
const PHASE = {before: "개강 전", ongoing: "교육 진행 중", ended: "교육 종료", unknown: ""};
const PHASE_EVENT = {before: "행사 전", ongoing: "행사 진행 중", ended: "행사 종료", unknown: ""};
const phaseText = (c, ph) => (isEvent(c) ? PHASE_EVENT : PHASE)[ph] || "";
const FIELD = {title: "제목", organizer: "기관", provider: "운영 기관", round: "회차", summary: "요약", schedule_text: "수업 시간",
  hours: "교육 시간", delivery: "교육 방식", venue_region: "지역", venue_text: "장소", eligibility_region_text: "거주 조건",
  audience_tags: "대상", eligibility_text: "자격", selection_text: "선발 방법", cost: "비용", capacity: "정원",
  source_notice_id: "원문 공고 번호", topics: "분야", venue_area: "동네", application: "신청 기간", "application.start": "신청 시작일",
  "application.end": "신청 마감일", "application.mode": "신청 방식", training: "교육 기간", "training.start": "교육 시작일", "training.end": "교육 종료일",
  format: "형식"};
const ISSUE = {fetch_failed: "최근 실행에서 원문을 열지 못했습니다", duplicate_candidate: "중복일 수 있는 공고가 있습니다"};
const ENDED = new Set(["closed", "cancelled", "closed_early"]);
const ACTIVE = st => !ENDED.has(st.status);
const showDday = st => st.status === "open" || st.status === "upcoming";
const STATUS_ORDER = {open: 0, upcoming: 1, check: 2, closed: 3, closed_early: 3, cancelled: 4};
const SAVE_KEY = "aiedu-saved-v1", HOME_KEY = "aiedu-home-v1";
const PAGE = 30, TL_PAGE = 20;   // 카드는 30장씩, 기간 막대는 20줄씩 보여 주고 "더 보기"
let meta = null, courses = [], news = [], perks = [], lastListHash = "#";
// area 는 "지역코드:동네" (예: busan:서면). 같은 이름의 동네(중구 등)가 여러 시도에 있어도 섞이지 않게.
const ui = {topic: "all", area: null, q: "", sort: "due", calMonth: null, calDay: null, mapRegion: null, mapArea: null, mapPlace: null, mapGroup: null, fromPin: false, mapMissing: false, focusTile: null, focusPin: null, mapJump: false, pages: {}, homeOpen: false};
let home = null;   // 내 지역 (이 브라우저에 저장). null 이면 아직 고르지 않음
let saved = new Set();

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "href") { if (/^(https?:\/\/|#|mailto:)/.test(v)) el.setAttribute("href", v); }
    else if (k === "class") el.className = v;
    else if (k === "style") Object.assign(el.style, v);
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}
// replaceChildren 은 null 을 "null" 글자로 넣으므로, 조건부 자식이 있는 곳은 fill 을 쓴다.
function fill(el, ...kids) { el.replaceChildren(...kids.flat().filter(k => k != null && k !== false)); }
function svgHeart() {
  const ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true");
  p.setAttribute("d", "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z");
  s.append(p); return s;
}

// ---- 날짜 (KST 기준, 브라우저 시간대와 무관) ----
function kst(d) { return new Date(d.getTime() + 9 * 3600e3).toISOString(); }
function todayKst() { return kst(new Date()).slice(0, 10); }
const dnum = s => Date.parse(s + "T00:00:00Z") / 864e5;
const wday = s => DAY[new Date(s + "T00:00:00Z").getUTCDay()];
function addDays(s, n) { return new Date((dnum(s) + n) * 864e5).toISOString().slice(0, 10); }
function fmtDate(v) {
  if (!v) return "미확인";
  const [y, m, d] = v.date.split("-").map(Number);
  const yearPart = y === Number(todayKst().slice(0, 4)) ? "" : y + "-";
  return `${yearPart}${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")} (${wday(v.date)})` +
    (v.time ? " " + v.time : "") + (v.year_basis === "inferred" ? " · 연도 추정" : "");
}
function md(s) { return `${Number(s.slice(5, 7))}.${Number(s.slice(8, 10))}`; }
function short(v, withDay) { return v ? md(v.date) + (withDay ? `(${wday(v.date)})` : "") : "?"; }
function fmtStamp(iso) {
  if (!iso) return "기록 없음";
  const s = kst(new Date(iso));
  return `${Number(s.slice(5, 7))}월 ${Number(s.slice(8, 10))}일 ${s.slice(11, 16)}`;
}
function daysLeft(v) { return v ? dnum(v.date) - dnum(todayKst()) : null; }
function dday(v) { const n = daysLeft(v); return n == null || n < 0 ? null : n === 0 ? "D-DAY" : "D-" + n; }
function period(block, kind) {
  if (!block || (!block.start && !block.end)) return "미확인";
  if (!block.start && kind === "app") return `${fmtDate(block.end)} 마감 (시작일 미기재)`;
  return `${block.start ? fmtDate(block.start) : "시작일 미기재"} ~ ${block.end ? fmtDate(block.end) : "미확인"}`;
}
function appShort(c) {
  const a = c.application || {};
  if (!a.end && isEvent(c) && c.training && c.training.start) return "행사 전까지";
  if (!a.end) return a.start ? short(a.start, true) + " 부터" : "미확인";
  return "~" + short(a.end, true) + (a.end.time ? " " + a.end.time : "");
}
function trainShort(c) {
  const t = c.training || {};
  if (!t.start && !t.end) return "미확인";
  if (t.start && t.end && t.start.date === t.end.date) return short(t.start, true) + (t.start.time ? " " + t.start.time : "") + " 하루";
  if (t.start && !t.end && isEvent(c)) return short(t.start, true) + (t.start.time ? " " + t.start.time : "");
  return `${short(t.start)} – ${short(t.end)}` + (c.hours ? ` · ${c.hours}시간` : "");
}
function place(c) {
  const r = REGION[c.venue_region], t = c.venue_text;
  return (t && r && t.startsWith(r) ? [t] : [r, t]).filter(Boolean).join(" · ") || "미확인";
}
function current(c) {
  const now = Date.now(), tl = c.status_timeline;
  let pick = tl[0];
  for (const e of tl) if (Date.parse(e.from) <= now) pick = e;
  return pick;
}
function verifiedText(c) {
  const v = c.verification || {};
  if (!c.last_checked_ok_at) return "원문에서 날짜를 아직 확인하지 못함";
  const who = v.method === "human" ? "사람이 원문 날짜 확인" : "원문 날짜 자동 확인";
  return `${who} · ${fmtStamp(c.last_checked_ok_at)}`;
}
function costText(c) {
  const k = costOf(c), cost = c.cost || {}, parts = [COST[k]];
  if (k === "unknown") return parts[0];
  if (Number.isInteger(cost.self_pay_krw) && cost.self_pay_krw > 0) parts.push("본인부담 " + won(cost.self_pay_krw));
  else if (Number.isInteger(cost.self_pay_max_krw) && cost.self_pay_max_krw > 0) parts.push(`유형별 최대 ${won(cost.self_pay_max_krw)}`);
  else if (k === "conditional_free") parts.push("자격·유형에 따라");
  return parts.join(" · ");
}
function evidenceFor(c, value) {
  if (!value || !value.evidence_id) return null;
  return (c.evidence || []).find(e => e.id === value.evidence_id) || null;
}
const areaOf = c => c.venue_area || REGION[c.venue_region] || "지역 미확인";
// 화면에 쓰는 동네 이름: 내 지역 밖의 공고는 시도 이름을 앞에 붙인다 (예: 서울 중구).
const placeText = c => c.venue_area && REGION[c.venue_region] && (defRegion() === "all" || c.venue_region !== home)
  ? `${REGION[c.venue_region]} ${c.venue_area}` : areaOf(c);
const areaKey = c => (c.venue_region || "none") + ":" + areaOf(c);
const keyName = k => k ? k.slice(k.indexOf(":") + 1) : "";
const keyRegion = k => k ? k.slice(0, k.indexOf(":")) : "";
// 지도 밖 버튼 이름: 동네를 모르는 공고는 시도 이름이 동네 자리에 오므로 "동네 미정"으로 바꿔 보여 준다.
const areaLabel = k => keyName(k) === REGION[keyRegion(k)] ? "동네 미정" : keyName(k);
const topicsOf = c => Array.isArray(c.topics) ? c.topics.filter(t => TOPIC[t]) : [];

// ---- 찜 (이 브라우저에만 저장) ----
function loadSaved() { try { saved = new Set(JSON.parse(localStorage.getItem(SAVE_KEY) || "[]")); } catch { saved = new Set(); } }
function storeSaved() { try { localStorage.setItem(SAVE_KEY, JSON.stringify([...saved])); } catch { /* 저장이 막힌 환경: 이번 방문 동안만 유지 */ } }
function saveButton(c) {
  const on = saved.has(c.id);
  return h("button", {type: "button", class: "save", "aria-pressed": String(on), "aria-label": (on ? "찜 해제: " : "찜하기: ") + c.title,
    "data-id": c.id, onclick: e => {
      e.preventDefault();
      const btn = e.currentTarget, now = !saved.has(c.id);
      if (now) saved.add(c.id); else saved.delete(c.id);
      storeSaved();
      if (now) firstSaveHint();
      for (const b of document.querySelectorAll(".save")) if (b.dataset.id === c.id) {
        b.setAttribute("aria-pressed", String(now)); b.setAttribute("aria-label", (now ? "찜 해제: " : "찜하기: ") + c.title);
      }
      if (!now && !$("view-saved").hidden && location.hash === "#saved") {   // 찜 목록에서 뺐으면 목록을 다시 그리고 다음 카드로 포커스
        const i = [...$("saved-cards").children].indexOf(btn.closest("li"));
        renderSaved();
        const items = $("saved-cards").children, next = items[Math.min(i, items.length - 1)];
        const target = next && next.querySelector(".save");
        if (target) target.focus(); else { $("saved-title").setAttribute("tabindex", "-1"); $("saved-title").focus(); }
      }
    }}, svgHeart());
}

// ---- 필터와 주소 (#f-…, #c-공고id, #calendar, #map[-시도], #p-장소id, #tips[-도구][-단계], #t-팁id, #saved, #s-찜id.찜id 다른 기기로 옮기기) ----
// #f-지역-대상-상태[-분야[-정렬]][~동네키] — 정렬이 기본(마감 임박순)이 아니면 분야 자리에 all 을 채워 붙인다.
// 동네키는 encodeURIComponent("busan:서면"). 화면에는 textContent 로만 쓰고 비교에만 쓴다.
// 비용·형식은 이름 붙은 매개변수로 뒤에 붙인다: #f-…?cost=zero&fmt=seminar (옛 주소는 그대로 읽힌다).
function readFilterHash(hash) {
  const [path, query] = String(hash || "").split("?", 2);
  const m = /^#f-([a-z]+)-([a-z]+)-([a-z]+)(?:-([a-z]+))?(?:-([a-z]+))?(?:~([^~]{1,800}))?$/.exec(path);
  if (!m) return null;
  const params = new URLSearchParams(query || "");
  const cost = COST_FILTER[params.get("cost")] ? params.get("cost") : "all";
  const fmt = FORMAT[params.get("fmt")] ? params.get("fmt") : "all";
  let area = null;
  if (m[6]) { try { area = decodeURIComponent(m[6]); } catch { area = null; } }
  if (area && !/^[a-z]+:.{1,40}$/.test(area)) area = null;
  return {region: m[1], aud: m[2], status: m[3], topic: m[4] || "all", sort: m[5] || "due", area, cost, fmt};
}
function filterHash() {
  const sort = $("f-sort").value;
  return `#f-${$("f-region").value}-${$("f-aud").value}-${$("f-status").value}` +
    (sort !== "due" ? `-${ui.topic}-${sort}` : ui.topic !== "all" ? "-" + ui.topic : "") +
    (ui.area ? "~" + encodeURIComponent(ui.area) : "") + filterQuery();
}
function filterQuery() {
  const q = new URLSearchParams();
  if ($("f-cost").value !== "all") q.set("cost", $("f-cost").value);
  if ($("f-fmt").value !== "all") q.set("fmt", $("f-fmt").value);
  const t = q.toString();
  return t ? "?" + t : "";
}
// 지금 고른 조건으로 목록 주소를 바꾼다 (같은 주소면 다시 그리기만).
function navList() { const t = filterHash(); if (location.hash === t) route(); else location.hash = t; }
function setSelect(id, value, fallback) {
  const el = $(id);
  if ([...el.options].some(o => o.value === value)) el.value = value; else if (fallback != null) el.value = fallback;
}
// 내 지역을 골랐으면 그 지역이 기본 조건이다 (초기화하면 내 지역으로 돌아간다).
const defRegion = () => home && home !== "all" && REGION[home] ? home : "all";
const inHome = c => defRegion() === "all" || c.venue_region === home;
const homeRows = () => allRows().filter(([c]) => inHome(c));
function activeFilterCount() {
  return [$("f-region").value !== defRegion(), $("f-aud").value !== "all", $("f-status").value !== "active",
    $("f-sort").value !== "due", !!ui.area, $("f-cost").value !== "all", $("f-fmt").value !== "all"].filter(Boolean).length;
}
// 지역별 공고 수 (상태와 관계없이, 많은 순). 선택지·지도 지역 단추를 데이터에서 만든다.
function regionCounts() {
  const m = new Map();
  for (const c of courses) if (REGION[c.venue_region]) m.set(c.venue_region, (m.get(c.venue_region) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || cmp(REGION[a[0]], REGION[b[0]]));
}
function buildRegionOptions(want) {
  const codes = regionCounts().map(([r]) => r);
  for (const r of [want, home]) if (r && REGION[r] && !codes.includes(r)) codes.push(r);
  $("f-region").replaceChildren(h("option", {value: "all"}, "전체"), ...codes.map(r => h("option", {value: r}, REGION[r])));
}
function isFiltered() { return activeFilterCount() > 0 || ui.topic !== "all" || !!ui.area || !!ui.q; }
// 지역·대상 선택지에 '이 값을 고르면 몇 건' 을 붙이고, 0건이면 고를 수 없게 한다 (지금 고른 값은 예외).
function renderFilterCounts() {
  const rows = allRows();
  for (const [id, key] of [["f-region", "region"], ["f-aud", "aud"], ["f-cost", "cost"], ["f-fmt", "fmt"]]) {
    const sel = $(id);
    for (const o of sel.options) {
      if (!o.dataset.label) o.dataset.label = o.textContent;
      // 지역을 바꾸면 동네 선택은 풀리므로, 지역 건수는 동네 조건 없이 센다
      const n = rows.filter(([c, st]) => matches(c, st, key === "region" ? {region: o.value, noArea: true} : {[key]: o.value})).length;
      o.textContent = `${o.dataset.label} (${n})`;
      // 지역·대상은 0건이면 고를 수 없게, 비용·형식은 0건도 그대로 둔다(고르면 '없음'을 보여 줌)
      o.disabled = n === 0 && o.value !== sel.value && (key === "region" || key === "aud");
    }
  }
  renderAreaSelect();
  const n = activeFilterCount();
  $("filters-toggle").textContent = n ? `조건 ${n}개 걸림` : "조건 고르기";
  $("reset").hidden = !isFiltered();
}
// 지역을 하나 고르면 그 지역의 동네를 두 번째 선택지로 보여 준다 (동네가 2곳 이상일 때).
function renderAreaSelect() {
  const region = $("f-region").value, sel = $("f-area"), label = $("area-label");
  if (region === "all") { label.hidden = true; return; }
  const counts = new Map();
  for (const [c, st] of allRows()) {
    if (c.venue_region !== region || !matchesBase(c, st) || (ui.topic !== "all" && !topicsOf(c).includes(ui.topic))) continue;
    counts.set(areaKey(c), (counts.get(areaKey(c)) || 0) + 1);
  }
  if (ui.area && !counts.has(ui.area)) counts.set(ui.area, 0);
  label.hidden = counts.size < 2 && !ui.area;
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  sel.replaceChildren(h("option", {value: ""}, `전체 (${total})`),
    ...[...counts].sort((a, b) => b[1] - a[1] || cmp(a[0], b[0])).map(([k, n]) => h("option", {value: k}, `${areaLabel(k)} (${n})`)));
  sel.value = ui.area || "";
}

function matchesBase(c, st, over = {}) {
  const region = over.region || $("f-region").value, aud = over.aud || $("f-aud").value, want = $("f-status").value;
  if (region !== "all" && c.venue_region !== region) return false;
  if (aud !== "all" && !(c.audience_tags || []).includes(AUD_CODE[aud])) return false;
  const cost = over.cost || $("f-cost").value, fmt = over.fmt || $("f-fmt").value;
  if (cost !== "all" && !(COST_FILTER[cost] || []).includes(costOf(c))) return false;
  if (fmt !== "all" && fmtOf(c) !== fmt) return false;
  if (ui.q) {
    const hay = [c.title, c.organizer, c.provider, c.venue_text, c.venue_area, ...(p => p ? [p.name, p.address] : [])(placeById(c.place_id)), c.summary, FORMAT[fmtOf(c)], ...topicsOf(c).map(t => TOPIC[t])]
      .filter(Boolean).join(" ").toLowerCase();
    if (!ui.q.toLowerCase().split(/\s+/).every(w => hay.includes(w))) return false;
  }
  if (want === "all") return true;
  if (want === "active") return ACTIVE(st);
  if (want === "ended") return !ACTIVE(st);
  return want === "soon" ? isSoon(c, st) : st.status === want;
}
const isSoon = (c, st) => { const n = daysLeft(c.application && c.application.end); return st.status === "open" && n != null && n >= 0 && n <= 7; };
function matches(c, st, over) {
  if (!matchesBase(c, st, over)) return false;
  if (ui.topic !== "all" && !topicsOf(c).includes(ui.topic)) return false;
  if (ui.area && !(over && over.noArea) && areaKey(c) !== ui.area) return false;
  return true;
}
function cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
// 정렬용 마감: 신청 마감일, 없으면 행사(특강·세미나·학회)는 행사 시작 (Python status.event_fallback 과 같은 규칙)
function dueValue(c) {
  const a = c.application || {}, t = c.training || {};
  return a.end || (isEvent(c) && t.start ? t.start : null);
}
function sortRows(rows) {
  const key = {
    // 시각 없는 신청 마감은 그날 끝(99), 시각 없는 행사 시작은 그날 0시(00:00) — Python deadline() 과 같은 순서
    due: ([c, st]) => { const e = dueValue(c), fb = e && !(c.application && c.application.end);
      return [STATUS_ORDER[st.status] ?? 9, e ? e.date + (e.time || (fb ? "00:00" : "99")) : "9999"]; },
    start: ([c, st]) => [ACTIVE(st) ? 0 : 1, c.training && c.training.start ? c.training.start.date : "9999"],
    new: ([c]) => [0, String(9e15 - Date.parse(c.first_seen_at || 0))]
  }[ui.sort] || (() => [0, ""]);
  return rows.sort((a, b) => { const x = key(a), y = key(b); return x[0] - y[0] || cmp(x[1], y[1]) || cmp(a[0].title, b[0].title); });
}
const allRows = () => courses.map(c => [c, current(c)]);

// ---- 카드 ----
function card(c, compact) {
  const st = current(c), end = c.application && c.application.end, dd = showDday(st) && dday(end);
  const hot = dd && daysLeft(end) <= 7;
  return h("li", {class: "card", "data-s": st.status},
    saveButton(c),
    h("div", {class: "row1"}, dd ? h("span", {class: "dd" + (hot ? " hot" : "")}, dd) : null,
      isNew(c) ? h("span", {class: "new", title: "3일 안에 새로 올라온 공고"}, "NEW") : null,
      h("span", {class: "st " + st.status}, st.label),
      phaseText(c, st.training_phase) && st.training_phase !== "before" ? h("span", {class: "area"}, phaseText(c, st.training_phase)) : null,
      isEvent(c) ? h("span", {class: "fmt"}, FORMAT[fmtOf(c)]) : null,
      h("span", {class: "area"}, "· " + placeText(c))),
    !compact ? h("div", {class: "topics"}, h("span", {class: "cost " + costOf(c)}, costText(c)),
      topicsOf(c).map(t => h("span", {class: "topic"}, TOPIC[t]))) : null,
    h("h3", {}, h("a", {href: "#c-" + c.id}, c.title)),
    h("p", {class: "org"}, [c.organizer, compact ? costText(c) : null].filter(Boolean).join(" · ")),
    h("dl", {class: "pm"}, h("dt", {}, "신청"), h("dd", {class: "end"}, appShort(c)), h("dt", {}, isEvent(c) ? "행사" : "교육"), h("dd", {}, trainShort(c))),
    st.status === "check" && st.reasons.length ? h("p", {class: "reasons-line"}, st.reasons[0]) : null,
    compact ? null : h("p", {class: "checked" + (!c.last_checked_ok_at ? " warn" : st.status === "check" ? " dim" : "")}, shortVerified(c)));
}
// 카드용 짧은 확인 표시. 자세한 문구(누가·언제)는 상세 화면에 둔다.
function shortVerified(c) {
  if (!c.last_checked_ok_at) return "원문 날짜 미확인";
  const s = kst(new Date(c.last_checked_ok_at));
  return `✓ ${c.verification && c.verification.method === "human" ? "사람 검수" : "원문 날짜 대조"} ${md(s.slice(0, 10))}`;
}
function isNew(c) {
  if (!c.first_seen_at) return false;
  const n = dnum(todayKst()) - dnum(kst(new Date(c.first_seen_at)).slice(0, 10));
  return n >= 0 && n <= 2;
}
// 공고 보기 모양: 같은 카드를 CSS(.cards.lines)로 한 줄씩 또는 상자로 놓는다. 홈 목록과 찜 목록이 함께 바뀐다. 처음은 리스트.
const CARD_LOOK_KEY = "aiedu-cardlook-v1";
let cardLook = "list";
try { if (localStorage.getItem(CARD_LOOK_KEY) === "box") cardLook = "box"; } catch { /* 저장이 막히면 늘 리스트로 시작 */ }
const lookButtons = (now, pick) => [["list", "☰ 리스트"], ["box", "▦ 박스"]].map(([k, label]) =>
  h("button", {type: "button", "aria-pressed": String(now === k), onclick: () => pick(k)}, label));
function renderCardLook() {
  for (const id of ["cards", "saved-cards"]) $(id).classList.toggle("lines", cardLook === "list");
  for (const id of ["cards-look", "saved-look"]) {
    const box = $(id), at = [...box.children].indexOf(document.activeElement);
    box.replaceChildren(...lookButtons(cardLook, k => {
      cardLook = k;
      try { localStorage.setItem(CARD_LOOK_KEY, k); } catch { /* 저장이 막힌 환경: 이번 방문 동안만 */ }
      renderCardLook();
    }));
    if (at >= 0) box.children[at].focus({preventScroll: true});
  }
}
function emptyItem(text) { return h("li", {class: "empty"}, text); }

// ---- 홈: 인사말, 바로 찾기, 이번 주 마감 ----
// 바로 찾기 단추: [이름, 설명, 아이콘, 상태-정렬 주소, 세는 규칙]. 맞는 공고가 없으면 단추를 두지 않는다.
const QUICK = [
  ["무료로 배우기", "조건부 무료 포함", "check", r => `#f-${r}-all-active?cost=zero`, c => COST_FILTER.zero.includes(costOf(c))],
  ["곧 마감돼요", "7일 안에 마감", "clock", r => `#f-${r}-all-soon`, isSoon],
  ["새로 나왔어요", "최근 3일", "like", r => `#f-${r}-all-active-all-new`, c => isNew(c)],
  ["취업 준비해요", "구직자 대상", "user", r => `#f-${r}-jobseeker-active`, c => (c.audience_tags || []).includes(AUD_CODE.jobseeker)],
  ["누구나 환영해요", "시민 대상", "chat", r => `#f-${r}-citizen-active`, c => (c.audience_tags || []).includes(AUD_CODE.citizen)]
];
// 계절 꾸밈: 한국 날짜로 고른다. 기념일이 계절보다 먼저다. 색과 마스코트 차림은 CSS([data-season]), 떠다니는 조각은 여기서 만든다.
const SEASON_HELLO = {xmas: "메리 크리스마스! ", newyear: "새해 복 많이 받으세요! "};
const SEASON_BIT = {
  spring: "M12 22C5 17 4 9 8 3l4 3 4-3c4 6 3 14-4 19z", summer: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", autumn: "M3 3c11-1 18 6 17 17C9 21 2 14 3 3z",
  winter: "M12 2v20M3.300 7l17.400 10M20.700 7L3.300 17M9 3.500l3 3 3-3M9 20.500l3-3 3 3", newyear: "M12 2l2.600 7.400L22 12l-7.400 2.600L12 22l-2.600-7.400L2 12l7.400-2.600z"
};
SEASON_BIT.xmas = SEASON_BIT.winter;
function seasonOf(day) {
  const d = day.slice(5), m = Number(d.slice(0, 2));
  if (d >= "12-15" && d <= "12-25") return "xmas";
  if (d >= "12-31" || d <= "01-03") return "newyear";
  return m >= 3 && m <= 5 ? "spring" : m >= 6 && m <= 8 ? "summer" : m >= 9 && m <= 11 ? "autumn" : "winter";
}
function renderSeason(name = seasonOf(todayKst())) {
  const box = $("hello");
  if (box.dataset.season === name) return;
  box.dataset.season = name;
  const bits = [...Array(14)].map((_, i) => {
    const size = [14, 22, 17, 26, 12, 20][i % 6] + "px", s = svgEl("svg", {viewBox: "0 0 24 24"}, svgEl("path", {d: SEASON_BIT[name]}));
    const left = (i * 37 + 4) % 100;   // 글이 있는 왼쪽은 흐리게 둔다
    return h("span", {style: {opacity: left < 55 ? .28 : .8, left: left + "%", top: (i * 53 + 8) % 92 + "%", width: size, height: size, animationDuration: 7 + i * 5 % 8 + "s", animationDelay: -(i * 1.7) + "s"}}, s);
  });
  $("sky").replaceChildren(...bits, ...(name === "xmas" ? [h("div", {class: "lights"}, ...[...Array(18)].map(() => h("i", {})))] : []));
}
function renderHello() {
  renderSeason();
  const rows = homeRows().filter(([, st]) => ACTIVE(st)), open = rows.filter(([, st]) => st.status === "open").length, r = defRegion();
  $("hello-title").textContent = (r !== "all" ? REGION[r] + "에서 " : "") + "어떤 AI 교육을 찾으세요?";
  $("hello-sub").textContent = (SEASON_HELLO[$("hello").dataset.season] || "") + (open ? `지금 신청할 수 있는 공고가 ${open}개 있어요. 아래에서 골라 보세요.` : "지금 접수 중인 공고는 없어요. 곧 열릴 공고를 아래에서 볼 수 있어요.");
  $("quick").replaceChildren(...QUICK.map(([name, sub, ic, to, test]) => {
    const n = rows.filter(([c, st]) => test(c, st)).length, target = to(r), on = !ui.q && location.hash === target;
    return n || on ? h("button", {type: "button", "aria-pressed": String(on), onclick: () => {
      ui.q = ""; $("q").value = ""; ui.jump = !on;
      if (location.hash === target && !on) route(); else location.hash = on ? "#" : target;
    }}, svgEl("svg", {viewBox: "0 0 24 24", "aria-hidden": "true"}, svgEl("path", {d: PIC_ICON[ic]})), h("b", {}, name), h("span", {}, h("i", {class: ic === "like" ? "keep" : null}, sub + " · "), n + "개")) : null;
  }).filter(Boolean));
}
function renderWeek() {
  const t = todayKst(), days = [...Array(7)].map((_, i) => addDays(t, i));
  const ends = new Set(homeRows().filter(([, st]) => ACTIVE(st)).map(([c]) => c.application && c.application.end && c.application.end.date).filter(Boolean));
  $("week-title").textContent = "이번 주 마감" + (defRegion() !== "all" ? ` · ${REGION[home]}` : "");
  // 마감이 있는 날은 눌러서 달력의 그날로 간다.
  $("week").replaceChildren(...days.map((d, i) => h(ends.has(d) ? "button" : "div", {class: "day" + (i === 0 ? " today" : ""),
    type: ends.has(d) ? "button" : null,
    "aria-label": `${md(d)} ${wday(d)}요일` + (ends.has(d) ? " · 신청 마감 있음, 달력에서 보기" : ""),
    onclick: ends.has(d) ? () => { ui.calMonth = d.slice(0, 7); ui.calDay = d; location.hash = "#calendar"; } : null},
    h("small", {}, wday(d)), String(Number(d.slice(8))), h("i", {class: ends.has(d) ? "on" : ""}))));
}
function renderChips() {
  const base = allRows().filter(([c, st]) => matchesBase(c, st) && (!ui.area || areaKey(c) === ui.area));
  const count = t => base.filter(([c]) => t === "all" || topicsOf(c).includes(t)).length;
  const items = ["all", ...Object.keys(TOPIC)].filter(t => t === "all" || t === ui.topic || count(t) > 0);
  $("chips").replaceChildren(...items.map(t => h("button", {type: "button", "aria-pressed": String(ui.topic === t),
    onclick: () => { ui.topic = t; location.hash = filterHash(); }}, `${t === "all" ? "전체" : TOPIC[t]} ${count(t)}`)));
}
function renderList() {
  const rows = sortRows(allRows().filter(([c, st]) => matches(c, st)));
  const key = filterHash() + "|" + ui.q;
  pagedCards($("cards"), rows, key, c => card(c), "이 조건에 맞는 공고가 없어요. 조건을 하나 빼거나 다른 지역을 골라 보세요.");
  const kids = [h("span", {}, `${REGION[$("f-region").value] ? REGION[$("f-region").value] + " " : ""}공고 ${rows.length}개를 찾았어요`, h("i", {}, ` · 전체 ${courses.length}개`))];
  if (ui.area) kids.push(h("button", {type: "button", onclick: () => { ui.area = null; navList(); }}, `동네: ${areaLabel(ui.area)} ✕`));
  if (ui.q) kids.push(h("button", {type: "button", onclick: () => { ui.q = ""; $("q").value = ""; route(); }}, `검색: ${ui.q} ✕`));
  $("count").replaceChildren(...kids);
  renderTimeline($("timeline"), rows, key);
}
// 카드를 PAGE 장씩. 조건(key)이 같으면 펼친 장수를 기억해 상세에서 돌아와도 그 자리가 남는다.
function pagedCards(ul, rows, key, make, emptyText) {
  const st = ui.pages[ul.id] || (ui.pages[ul.id] = {key: null, n: PAGE});
  if (st.key !== key) { st.key = key; st.n = PAGE; }
  if (!rows.length) { ul.replaceChildren(emptyItem(emptyText)); return; }
  const rest = rows.length - Math.min(st.n, rows.length);
  fill(ul, ...rows.slice(0, st.n).map(([c]) => make(c)),
    rest > 0 ? h("li", {class: "more"}, h("button", {type: "button", onclick: () => {
      const at = st.n; st.n += PAGE;
      pagedCards(ul, rows, key, make, emptyText);
      const a = ul.children[at] && ul.children[at].querySelector("h3 a");
      if (a) a.focus();
    }}, `${Math.min(PAGE, rest)}건 더 보기 · 남은 ${rest}건`)) : null);
}

// ---- 지도 (OpenStreetMap 에서 만든 땅·구 경계·도시철도 선 위에 핀) ----
// 지도에 그릴 지역: 고른 지역 → 내 지역 → 공고가 가장 많은 지역 순. 온라인은 지도에 두지 않는다.
function mapRegionFor(want) {
  const list = regionCounts().filter(([r]) => r !== "online").map(([r]) => r);
  for (const r of [want, defRegion() !== "all" ? home : null]) if (r && r !== "online" && REGION[r] && (list.includes(r) || geoView(r))) return r;
  return list[0] || "busan";
}
const KIND = {academy: "학원·직업학교", university: "대학", public: "공공시설", company: "교육 기업"};
const places = () => Array.isArray(meta.places) ? meta.places : [];
const placeById = id => id && places().find(p => p.id === id) || null;
const geoView = r => meta.geo && meta.geo.views && meta.geo.views[r] || null;   // 처음 보여 줄 범위 [x, y, 너비, 높이]
const geoLimit = r => meta.geo.limits && meta.geo.limits[r] || geoView(r);      // 움직일 수 있는 범위(먼 섬까지)
// 시도 지도(data/geo/<시도>.json)는 그 지역을 볼 때만 받는다. 실패한 요청은 지워서 다음에 다시 받는다
const geoLoads = new Map(), geoReady = new Map(), geoWant = new WeakMap();
function loadGeo(r) {
  if (!geoLoads.has(r)) {
    const p = (async () => {
      const res = await fetch(DATA + `data/geo/${r}.json?v=` + ((meta.geo.files || {})[r] || ""));
      if (!res.ok) throw new Error("geo " + res.status);
      const g = await res.json();
      if (!g || g.region !== r || typeof g.land !== "string" || !Array.isArray(g.labels) || !Array.isArray(g.stations) || !Array.isArray(g.lines)) throw new Error("geo format");
      // 동네 핀 자리: 시군구 이름표 자리 위에, 손으로 정한 동네 자리(config/areas.json)를 덮는다
      g.at = new Map(Object.entries(g.spots || {}).map(([k, [x, y]]) => [k, {x, y}]));
      for (const [k, v] of Object.entries((meta.areas || {})[r] || {})) g.at.set(k, v);
      geoReady.set(r, g);
      return g;
    })();
    geoLoads.set(r, p);
    p.catch(() => geoLoads.delete(r));
  }
  return geoLoads.get(r);
}
// 지도를 받아 draw(지도 또는 null)를 부른다. 기다리는 사이 같은 상자에 다른 지역을 청하면 늦게 온 것은 버린다
function withGeo(box, r, draw, waiting) {
  const ready = geoReady.get(r);
  if (ready) { geoWant.delete(box); draw(ready); return; }
  const mark = {}; geoWant.set(box, mark);
  waiting();
  const done = g => { if (geoWant.get(box) !== mark) return; geoWant.delete(box); draw(g); };
  loadGeo(r).then(done, () => done(null));
}
const K_MIN = 0.8;   // k = 화면 1px 이 나타내는 지도 단위(1단위 약 11m). 가장 크게 봤을 때 1px 약 9m
let terrainSeq = 0;
function svgEl(tag, attrs, ...kids) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}
function terrain(g) {
  const id = "land" + (++terrainSeq);
  // 역은 길이 0인 선을 둥근 끝으로 그려, 확대해도 점 크기가 그대로이게 한다
  const dots = (g.stations || []).map(s => `M${s[1]} ${s[2]}h0`).join("");
  return svgEl("svg", {class: "terrain", "aria-hidden": "true", preserveAspectRatio: "none"},
    svgEl("clipPath", {id}, svgEl("path", {d: g.land})),
    svgEl("path", {class: "land", d: g.land}),
    svgEl("g", {"clip-path": `url(#${id})`}, svgEl("path", {class: "gu", d: g.gu}), svgEl("path", {class: "sido", d: g.sido})),
    svgEl("g", {class: "rail-lines"}, ...(g.lines || []).map(l => svgEl("path", {d: l.d, stroke: l.color}))),
    svgEl("path", {class: "stop-ring", d: dots}), svgEl("path", {class: "stop-dot", d: dots}));
}
const hits = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const textW = s => [...s].reduce((n, ch) => n + (ch > "\u00ff" ? 13 : 7.5), 0) + 12;
/* 지도 한 장. opt = {geo, label, live(확대·이동), pins() → [{id, x, y, n, name, area, dim}], selected(), onPin(id), onGroup(ids), one(pin) → 읽을 이름}
   핀이 화면에서 겹치면 "N곳" 하나로 묶고, 누르면 벌어질 때까지 확대하거나(벌어지지 않으면) 묶음 목록을 연다. */
function geoMap(box, opt) {
  const svg = terrain(opt.geo), names = h("div", {class: "geo-names", "aria-hidden": "true"}), layer = h("div", {class: "geo-pins"});
  const btns = new Map();
  const PIN = opt.live ? 44 : 10;   // 이보다 가까운 핀은 묶는다
  const R = box.classList.contains("small") ? 16 : 22;   // 핀 가운데에서 이름표까지
  const view = geoView(opt.geo.region);
  let cx = 0, cy = 0, k = 8, kMax = 30, limit = null;
  box.classList.add("geo"); box.classList.remove("nomap"); box.classList.toggle("live", !!opt.live);
  const credit = h("a", {class: "geo-credit", href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noopener noreferrer"}, "© OpenStreetMap contributors");
  box.replaceChildren(svg, names, layer, credit);
  const size = () => [box.clientWidth, box.clientHeight];
  function zoom(f, px, py) {
    const [W, H] = size(), nk = Math.min(kMax, Math.max(K_MIN, k * f));
    px ??= W / 2; py ??= H / 2;
    cx += (px - W / 2) * (k - nk); cy += (py - H / 2) * (k - nk); k = nk; draw();
  }
  function fit([x, y, w, hh], least = K_MIN, pad = 1) {
    const [W, H] = size();
    if (!W || !H) return false;
    cx = x + w / 2; cy = y + hh / 2; k = Math.max(least, w * pad / W, hh * pad / H);
    return true;
  }
  function bounds(list) {
    const xs = list.map(p => p.x), ys = list.map(p => p.y), x = Math.min(...xs), y = Math.min(...ys);
    return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
  }
  function groups(list) {
    const out = [];
    for (const p of [...list].sort((a, b) => cmp(a.id, b.id))) {
      const g = out.find(o => Math.hypot(o.x - p.x, o.y - p.y) < PIN * k);
      if (!g) { out.push({x: p.x, y: p.y, items: [p]}); continue; }
      g.items.push(p);
      g.x = g.items.reduce((s, i) => s + i.x, 0) / g.items.length; g.y = g.items.reduce((s, i) => s + i.y, 0) / g.items.length;
    }
    return out;
  }
  function draw() {
    const [W, H] = size();
    if (!W || !H) return;
    if (limit) { cx = Math.min(limit[0] + limit[2], Math.max(limit[0], cx)); cy = Math.min(limit[1] + limit[3], Math.max(limit[1], cy)); }
    const X = x => (x - cx) / k + W / 2, Y = y => (y - cy) / k + H / 2;
    svg.setAttribute("viewBox", `${cx - W * k / 2} ${cy - H * k / 2} ${W * k} ${H * k}`);
    svg.classList.toggle("near", k < 5);
    const taken = opt.live ? [[W - 60, 0, W, 170]] : [], sel = opt.selected ? opt.selected() : null, keep = new Set();
    const gs = groups(opt.pins()).map(g => ({...g, px: X(g.x), py: Y(g.y)}));
    for (const g of gs) taken.push([g.px - R + 2, g.py - R + 2, g.px + R - 2, g.py + R - 2]);
    for (const g of gs) {
      const one = g.items.length === 1 ? g.items[0] : null, ids = g.items.map(p => p.id), key = ids.join(" ");
      const areas = new Set(g.items.map(p => p.area)), picked = g.items.find(p => p.id === sel),
        text = one ? one.name : picked ? `${picked.name} 외 ${ids.length - 1}곳` : areas.size < 3 ? [...areas].join("·") : "";
      let b = btns.get(key);
      if (!b) {
        b = h("button", {type: "button", class: "gpin", "data-k": key, onclick: () => press(ids)}, h("b", {}), h("span", {}));
        btns.set(key, b);
      }
      keep.add(key);
      const on = sel != null && ids.includes(sel);
      b.className = "gpin" + (one ? "" : " many") + (g.items.every(p => p.dim) ? " dim" : "") + (g.items.every(p => p.soft) ? " soft" : "") + (on ? " on" : "");
      b.setAttribute("aria-pressed", String(on));
      b.setAttribute("aria-label", one ? opt.one(one) : `${text ? text + " " : ""}장소 ${ids.length}곳 묶음: ${g.items.map(p => p.name).join(", ")}`);
      b.style.transform = `translate(${g.px}px,${g.py}px)`;
      b.hidden = g.px < -30 || g.py < -30 || g.px > W + 30 || g.py > H + 30;
      b.firstChild.textContent = one ? String(one.n) : ids.length + "곳";
      // 이름은 오른쪽·왼쪽·아래·위 가운데 빈 자리에. 자리가 없으면 숨긴다(버튼 이름으로는 항상 읽힌다)
      const w = textW(text), tag = b.lastChild;
      const spot = text && [["r", R, -12, R + w, 12], ["l", -R - w, -12, -R, 12], ["d", -w / 2, R - 1, w / 2, R + 23], ["u", -w / 2, -R - 23, w / 2, 1 - R]]
        .map(([c, ...r]) => [c, [g.px + r[0], g.py + r[1], g.px + r[2], g.py + r[3]]])
        .find(([, r]) => r[0] > 0 && r[2] < W && r[1] > 0 && r[3] < H && !taken.some(t => hits(r, t)));
      tag.hidden = !spot; tag.textContent = text;
      if (spot) { tag.className = spot[0]; taken.push(spot[1]); }
      if (b.parentNode !== layer) layer.append(b);
    }
    for (const [key, b] of btns) if (!keep.has(key)) { const had = b === document.activeElement; b.remove(); btns.delete(key); if (had && opt.live) box.focus({preventScroll: true}); }
    const text = [];
    const put = (name, x, y, cls, dy) => {
      const w = textW(name), r = [x - w / 2, y + dy - 10, x + w / 2, y + dy + 10];
      if (r[0] < 2 || r[2] > W - 2 || r[1] < 2 || r[3] > H - 22 || taken.some(t => hits(r, t))) return;
      taken.push(r);
      text.push(h("span", {class: cls, style: {transform: `translate(${x}px,${y + dy}px) translate(-50%,-50%)`}}, name));
    };
    for (const l of opt.geo.labels) if (l.r / k > 9) put(l.name, X(l.x), Y(l.y), "gu-name", 0);
    if (k < 4.2) for (const s of opt.geo.stations) put(s[0], X(s[1]), Y(s[2]), "stop-name", 13);
    names.replaceChildren(...text);
  }
  function press(ids) {
    if (ids.length === 1) { opt.onPin(ids[0]); return; }
    const own = opt.pins().filter(p => ids.includes(p.id)), b = bounds(own);
    if (!opt.live || Math.max(b[2], b[3]) / K_MIN < PIN) { opt.onGroup(ids); return; }
    const [W, H] = size();
    cx = b[0] + b[2] / 2; cy = b[1] + b[3] / 2;
    k = Math.min(k * 0.6, Math.max(K_MIN, b[2] / (W * 0.6), b[3] / (H * 0.6)));
    k = Math.max(K_MIN, k); draw(); box.focus({preventScroll: true});
  }
  const api = {draw, zoom, svg,
    alive: () => svg.parentNode === box,
    setLimit(v) { limit = v; const [W, H] = size(); kMax = Math.max(v[2] / (W || 1), v[3] / (H || 1)) * 1.15; },
    // 핀에 맞추되 지역 전체의 절반쯤은 보이게 한다(핀이 하나뿐이어도 어디인지 알 수 있게)
    home() { const [W, H] = size(); if (!api.fitPins(Math.max(3, Math.max(view[2] / (W || 1), view[3] / (H || 1)) * 0.7))) api.fit(view); },
    fit(v, least, pad) { if (fit(v, least, pad)) draw(); },
    fitPins(least) { const l = opt.pins(); if (l.length && fit(bounds(l), least, 1.35)) draw(); return l.length > 0; },
    // 고른 장소로 이동. 이웃 핀과 갈라질 만큼 확대한다(같은 건물처럼 갈라지지 않으면 묶음 그대로)
    go(p) {
      const near = Math.min(...opt.pins().filter(o => o.id !== p.id).map(o => Math.hypot(o.x - p.x, o.y - p.y)).filter(d => d / K_MIN > PIN * 1.2));
      cx = p.x; cy = p.y; k = Math.max(K_MIN, Math.min(k, 3.5, near / (PIN * 1.2))); draw();
    }};
  if (opt.live) {
    box.tabIndex = 0; box.setAttribute("role", "group"); box.setAttribute("aria-label", opt.label + ". 방향키로 이동, 더하기·빼기로 확대·축소");
    box.append(h("div", {class: "geo-ctl"},
      h("button", {type: "button", "aria-label": "확대", onclick: () => zoom(0.6)}, "+"),
      h("button", {type: "button", "aria-label": "축소", onclick: () => zoom(1 / 0.6)}, "−"),
      h("button", {type: "button", class: "wide", "aria-label": "지역 전체 보기", onclick: () => api.fit(view)}, "전체")));
    const step = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
    box.onkeydown = e => {
      if (e.target !== box || e.ctrlKey || e.metaKey || e.altKey) return;
      if (step[e.key]) { cx += step[e.key][0] * 80 * k; cy += step[e.key][1] * 80 * k; draw(); }
      else if (e.key === "+" || e.key === "=") zoom(0.7);
      else if (e.key === "-") zoom(1 / 0.7);
      else if (e.key === "0") api.fit(view);
      else return;
      e.preventDefault();
    };
    const pts = new Map(), skip = e => e.target.closest("button,a");
    const at = e => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    box.onpointerdown = e => { if (skip(e) || e.button) return; pts.set(e.pointerId, at(e)); try { box.setPointerCapture(e.pointerId); } catch { /* 이미 끝난 포인터 */ } };
    box.onpointermove = e => {
      if (!pts.has(e.pointerId)) return;
      const was = pts.get(e.pointerId), now = at(e);
      if (pts.size === 1) { cx -= (now[0] - was[0]) * k; cy -= (now[1] - was[1]) * k; pts.set(e.pointerId, now); draw(); return; }
      const other = [...pts].find(([id]) => id !== e.pointerId)[1];
      const a = Math.hypot(was[0] - other[0], was[1] - other[1]), b = Math.hypot(now[0] - other[0], now[1] - other[1]);
      pts.set(e.pointerId, now);
      cx -= (now[0] - was[0]) * k / 2; cy -= (now[1] - was[1]) * k / 2;   // 두 손가락으로 함께 밀면 이동
      if (a > 10 && b > 10) zoom(a / b, (now[0] + other[0]) / 2, (now[1] + other[1]) / 2); else draw();
    };
    box.onpointerup = box.onpointercancel = e => pts.delete(e.pointerId);
    box.ondblclick = e => { if (!skip(e)) zoom(0.6, ...at(e)); };
    // 그냥 굴리면 페이지가 움직이고, Ctrl(⌘)을 누르거나 두 손가락으로 벌릴 때만 확대한다
    box.onwheel = e => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.01), ...at(e)); };
  }
  return api;
}
// 지도 없이 단추 목록만 있는 상자로 되돌린다
function plainMap(box, ...kids) {
  box.classList.remove("geo", "live"); box.classList.add("nomap");
  for (const a of ["tabindex", "role", "aria-label"]) box.removeAttribute(a);
  box.onkeydown = box.onpointerdown = box.onpointermove = box.onpointerup = box.onpointercancel = box.ondblclick = box.onwheel = null;
  box.replaceChildren(h("div", {class: "map-note"}, ...kids));
}
const mapOf = new WeakMap();   // 상자 → {map, 그린 지역}. 크기가 바뀌면 다시 그린다
const mapResize = new ResizeObserver(list => { for (const e of list) { const m = mapOf.get(e.target); if (m && m.map.alive()) m.onSize(); } });

// 전국 시도 칸 지도: 실제 경계가 아니라 대략의 위치에 시도 칸을 놓은 그림. [열, 행, 너비]
const KOREA_TILE = {seoul: [1, 0], gangwon: [2, 0], incheon: [0, 1], gyeonggi: [1, 1], chungbuk: [2, 1], gyeongbuk: [3, 1],
  chungnam: [0, 2], sejong: [1, 2], daejeon: [2, 2], daegu: [3, 2], jeonbuk: [1, 3], gyeongnam: [2, 3], ulsan: [3, 3],
  gwangju: [0, 4], jeonnam: [1, 4], busan: [3, 4], jeju: [0, 5], online: [2, 5, 2]};
function renderKorea(box, region, per) {
  const max = Math.max(1, ...[...per].filter(([r]) => r !== "online").map(([, n]) => n));
  let again = null;
  const tiles = Object.entries(KOREA_TILE).map(([r, [x, y, span]]) => {
    const n = per.get(r) || 0, mine = home === r;
    const lv = !n ? 0 : r === "online" ? 1 : n >= max * 0.66 ? 3 : n >= max * 0.33 ? 2 : 1;
    const b = h("button", {type: "button", class: `tile lv${lv}` + (r === "online" ? " online" : "") + (mine ? " home" : ""),
      "aria-pressed": String(r === region),
      "aria-label": `${REGION[r]}${mine ? " (내 지역)" : ""} · ${n ? `신청 가능·확인 필요 ${n}건` : "신청 가능한 공고 없음"}`,
      style: {gridColumn: `${x + 1} / span ${span || 1}`, gridRow: String(y + 1)},
      onclick: () => {
        ui.focusTile = r;
        if (location.hash === "#map-" + r) renderMapView();   // 같은 주소면 hashchange 가 없으니 바로 다시 그린다
        else location.hash = "#map-" + r;
      }},
      h("b", {}, REGION[r]), h("span", {}, n ? String(n) : "–"));
    if (ui.focusTile === r) again = b;
    return b;
  });
  fill(box, ...tiles);
  if (again) {   // 다시 그려도 누른 칸에 초점을 둔다. 좁은 화면은 칸 지도가 길어 고른 시도의 동네로 내려 준다
    ui.focusTile = null; again.focus({preventScroll: true});
    if (matchMedia("(max-width:760px)").matches) ui.mapJump = true;
  }
}
// 동네 지도(첫 화면 옆, 핀 = 동네). 지도를 받지 못하면 동네 단추 목록.
function renderMap(box, region, selected, onPick) {
  const extra = $("minimap-extra");
  extra.replaceChildren();
  if (region === "online") { geoWant.delete(box); plainMap(box, h("span", {}, "온라인 과정은 장소가 없어 지도에 두지 않습니다. 아래 목록을 보세요.")); return; }
  const counts = new Map();
  for (const [c, st] of allRows()) if (ACTIVE(st) && c.venue_region === region) counts.set(areaKey(c), (counts.get(areaKey(c)) || 0) + 1);
  const pick = k => { ui.focusPin = region + "|" + k; onPick(selected === k ? null : k); };
  const buttons = keys => keys.sort((a, b) => b[1] - a[1]).map(([k, n]) => h("button", {type: "button", class: "off", "aria-pressed": String(selected === k), "data-k": k,
    "aria-label": `${REGION[region]} ${areaLabel(k)} 과정 ${n}개 보기`, onclick: () => pick(k)}, `${areaLabel(k)} ${n}`));
  const plain = (...more) => plainMap(box, h("span", {}, counts.size ? `${REGION[region]} — 동네를 누르면 그 동네 과정만 보입니다` : `${REGION[region]} — 신청 가능한 공고가 없습니다`), ...buttons([...counts]), ...more);
  if (!geoView(region)) { geoWant.delete(box); plain(); refocusPin(box, region); return; }
  withGeo(box, region, geo => {
    if (!geo) { plain(h("button", {type: "button", class: "off", onclick: () => renderMap(box, region, selected, onPick)}, "지도 다시 받기")); refocusPin(box, region); return; }
    const spot = k => geo.at.get(keyName(k));
    const pins = [...counts].filter(([k]) => spot(k)).map(([k, n]) => ({id: k, x: spot(k).x, y: spot(k).y, n, name: keyName(k), area: keyName(k)}));
    const map = geoMap(box, {geo, pins: () => pins, selected: () => selected, onPin: pick, onGroup: ids => pick(ids.find(i => i === selected) || ids[0]),
      one: p => `${p.name} 과정 ${p.n}개 보기`});
    mapOf.set(box, {map, onSize: map.home}); mapResize.observe(box);
    // 핀이 없는 동네(동네를 못 정한 공고, 자리를 모르는 동네)는 눌러서 거르는 단추로
    const off = buttons([...counts].filter(([k]) => !spot(k)));
    fill(extra, off.length ? h("div", {class: "map-note"}, ...off) : counts.size ? null : h("div", {class: "map-note"}, h("span", {}, "지금 신청 가능한 공고가 없습니다.")));
    map.home();
    refocusPin(box, region);
  }, () => plainMap(box, h("span", {}, "지도를 불러오는 중입니다.")));
}
// 동네를 누르면 지도를 다시 그리므로, 누른 단추에 초점을 돌려 준다 (키보드·화면 읽기 사용자가 자리를 잃지 않게)
function refocusPin(box, region) {
  const want = ui.focusPin; if (!want || !want.startsWith(region + "|")) return;
  ui.focusPin = null;
  const k = want.slice(region.length + 1);
  const b = [...box.parentNode.querySelectorAll("button[data-k]")].find(x => x.dataset.k === k);
  if (b) b.focus({preventScroll: true});
}

// ---- 신청 기간과 교육 기간 막대 ----
function renderTimeline(box, rows, key) {
  rows = rows.filter(([c]) => (c.application && (c.application.start || c.application.end)) || (c.training && (c.training.start || c.training.end)));
  if (!rows.length) { box.replaceChildren(h("p", {class: "sub"}, "날짜가 확인된 공고가 없습니다.")); return; }
  const pg = ui.pages[box.id] || (ui.pages[box.id] = {key: null, n: TL_PAGE});
  if (pg.key !== key) { pg.key = key; pg.n = TL_PAGE; }
  const all = rows, rest = all.length - Math.min(pg.n, all.length);
  rows = all.slice(0, pg.n);
  const t = todayKst(), first = t.slice(0, 8) + "01";
  let last = addDays(first, 90);
  for (const [c] of rows) for (const v of [c.application && c.application.end, c.training && c.training.end, c.training && c.training.start])
    if (v && v.date > last) last = v.date;
  const cap = addDays(first, 366); if (last > cap) last = cap;
  const span = dnum(last) - dnum(first) + 1;
  const pct = s => Math.max(0, Math.min(100, (dnum(s) - dnum(first)) / span * 100));
  const months = [];
  for (let m = first; m <= last; m = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)).toISOString().slice(0, 10))
    months.push(h("span", {class: pct(m) > 90 ? "last" : null, style: {left: pct(m) + "%"}}, Number(m.slice(5, 7)) + "월",
      m.slice(5, 7) === "01" || !months.length ? h("small", {}, m.slice(0, 4)) : null));   // 연도는 첫 달과 1월 아래 작은 줄에
  const bar = (cls, a, b) => {
    const cut = !a || a.date < first;
    const x0 = a ? pct(a.date) : 0, x1 = b ? pct(addDays(b.date, 1)) : (a ? Math.min(100, x0 + 1.2) : 0);
    return h("span", {class: cls + (cut ? " cut" : ""), style: {left: x0 + "%", width: Math.max(0, x1 - x0) + "%"}});
  };
  fill(box,
    h("div", {class: "tl-axis", "aria-hidden": "true"}, h("span", {}, "과정"), h("span", {class: "tl-months"}, months)),
    ...rows.map(([c, st]) => {
      const a = c.application || {}, tr = c.training || {}, warn = st.status === "check" ? "확인 필요 · " : "";
      const label = `${c.title}. ${warn}신청 ${period(a, "app")}. ${isEvent(c) ? "행사" : "교육"} ${period(tr)}.`;
      return h("button", {type: "button", class: "tl-row", "aria-label": label, onclick: () => { location.hash = "#c-" + c.id; }},
        h("span", {class: "tl-name"}, c.title, h("small", {}, `${warn}신청 ${appShort(c)} · ${isEvent(c) ? "행사" : "교육"} ${trainShort(c)}`)),
        h("span", {class: "tl-bar", "aria-hidden": "true"},
          a.end ? bar("a", a.start, a.end) : a.start ? bar("a", a.start, null) : null,
          tr.start || tr.end ? bar("t", tr.start || tr.end, tr.end || tr.start) : null,
          h("span", {class: "now", style: {left: pct(t) + "%"}})));
    }),
    rest > 0 ? h("button", {type: "button", class: "tl-more", onclick: () => {
      const at = pg.n; pg.n += TL_PAGE; renderTimeline(box, all, key);
      const b = box.querySelectorAll(".tl-row")[at]; if (b) b.focus();
    }}, `기간 막대 ${Math.min(TL_PAGE, rest)}개 더 보기 · 남은 ${rest}개`) : null,
    h("p", {class: "tl-legend", "aria-hidden": "true"}, h("span", {}, h("i", {class: "la"}), "신청 기간"),
      h("span", {}, h("i", {class: "lt"}), "교육 기간"), h("span", {}, h("i", {class: "ln"}), "오늘"),
      h("span", {}, "왼쪽이 잘린 막대는 이번 달 이전에 시작")));
  requestAnimationFrame(() => thinMonths(box));
}
// 좁은 화면에서 달 이름이 겹치면 앞 이름과 겹치는 것을 숨긴다 (연도가 붙은 달은 남긴다).
function thinMonths(box) {
  const spans = [...box.querySelectorAll(".tl-months span")];
  for (const s of spans) s.hidden = false;
  let prev = null, right = -Infinity;
  for (const s of spans) {
    const r = s.getBoundingClientRect();
    if (!r.width) return;                       // 숨은 화면: 보일 때 다시 그린다
    if (r.left < right + 6) {
      if (!s.querySelector("small")) { s.hidden = true; continue; }
      prev.hidden = true;                       // 연도가 붙은 달(1월)을 남기고 앞 이름을 숨긴다
    }
    prev = s; right = r.right;
  }
}
let thinTimer = 0;
addEventListener("resize", () => {
  clearTimeout(thinTimer);
  thinTimer = setTimeout(() => { for (const b of document.querySelectorAll(".timeline")) thinMonths(b); }, 120);
});

// ---- 달력 ----
function calEvents() {
  const map = new Map(), add = (d, kind, c) => { if (!map.has(d)) map.set(d, []); map.get(d).push({kind, c}); };
  for (const [c, st] of homeRows()) {
    if (!ACTIVE(st) && st.training_phase === "ended") continue;
    if (c.application && c.application.end) add(c.application.end.date, "end", c);
    if (c.training && c.training.start) add(c.training.start.date, "start", c);
  }
  for (const [p] of perkRows()) {   // 혜택은 끝나는 날, 플랫폼 행사는 여는 날
    if (p.type === "deal" && p.end) add(whenDay(p.end), "perk", {id: p.id, title: p.title, organizer: p.host, perk: "혜택 종료", time: p.end});
    if (p.type === "event") for (const d of p.dates || (p.start && !p.ongoing ? [p.start] : [])) add(whenDay(d), "perk", {id: p.id, title: p.title, organizer: p.host, perk: "AI 행사", time: d});
  }
  return map;
}
function renderCalendar() {
  const t = todayKst();
  if (!ui.calMonth) ui.calMonth = t.slice(0, 7);
  const [y, m] = ui.calMonth.split("-").map(Number);
  const first = `${ui.calMonth}-01`, startPad = new Date(first + "T00:00:00Z").getUTCDay();
  const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const ev = calEvents();
  if (!ui.calDay || ui.calDay.slice(0, 7) !== ui.calMonth) {
    const inMonth = [...ev.keys()].filter(d => d.slice(0, 7) === ui.calMonth && d >= t).sort();
    ui.calDay = t.slice(0, 7) === ui.calMonth ? t : inMonth[0] || first;
  }
  $("cal-title").textContent = `${y}년 ${m}월`;
  $("cal-scope").textContent = defRegion() !== "all" ? `내 지역(${REGION[home]}) 공고만 보입니다. 맨 위 '${REGION[home]}' 단추로 지역을 바꿀 수 있습니다.` : "";
  const cells = DAY.map((d, i) => h("div", {class: "cal-wd" + (i === 0 ? " sun" : i === 6 ? " sat" : ""), "aria-hidden": "true"}, d));
  const total = Math.ceil((startPad + daysIn) / 7) * 7;
  for (let i = 0; i < total; i++) {
    const n = i - startPad + 1;
    if (n < 1 || n > daysIn) { cells.push(h("div", {class: "cal-cell out", "aria-hidden": "true"})); continue; }
    const d = `${ui.calMonth}-${String(n).padStart(2, "0")}`, list = ev.get(d) || [];
    const ends = list.filter(e => e.kind === "end").length, perk = list.filter(e => e.kind === "perk").length, starts = list.length - ends - perk;
    const wd = (startPad + n - 1) % 7;
    cells.push(h("button", {type: "button", class: "cal-cell" + (d === t ? " today" : "") + (wd === 0 ? " sun" : wd === 6 ? " sat" : ""), "aria-pressed": String(ui.calDay === d),
      "aria-label": `${m}월 ${n}일 ${wday(d)}요일` + (ends ? ` · 신청 마감 ${ends}건` : "") + (starts ? ` · 교육 시작 ${starts}건` : "") + (perk ? ` · AI 혜택·행사 ${perk}건` : ""),
      onclick: () => { ui.calDay = d; renderCalendar(); }},
      h("span", {class: "n"}, String(n)),
      list.slice(0, 3).map(e => h("span", {class: "ev " + e.kind}, (e.kind === "end" ? "마감 " : e.c.perk ? (e.c.perk === "AI 행사" ? "AI 행사 " : "혜택 ") : isEvent(e.c) ? "행사 " : "시작 ") + e.c.title)),
      list.length > 3 ? h("span", {class: "ev start"}, `+${list.length - 3}건`) : null,
      h("span", {class: "dots", "aria-hidden": "true"}, ends ? h("i", {class: "end"}) : null, starts ? h("i", {class: "start"}) : null, perk ? h("i", {class: "perk"}) : null)));
  }
  $("cal-grid").replaceChildren(...cells);
  const day = ev.get(ui.calDay) || [];
  $("cal-day").replaceChildren(h("h3", {}, `${Number(ui.calDay.slice(5, 7))}월 ${Number(ui.calDay.slice(8))}일 (${wday(ui.calDay)})`),
    day.length ? h("ul", {}, day.map(e => e.c.perk ? h("li", {}, h("span", {class: "k perk"}, e.c.perk + (e.c.time.length > 10 ? " " + kst(new Date(e.c.time)).slice(11, 16) : "")),
      h("a", {href: "#k-" + e.c.id}, e.c.title), h("span", {class: "org"}, e.c.organizer)) : h("li", {},
      h("span", {class: "k " + e.kind}, e.kind === "end"
        ? "신청 마감" + (e.c.application.end.time ? " " + e.c.application.end.time : "") : isEvent(e.c) ? "행사" : "교육 시작"),
      h("a", {href: "#c-" + e.c.id}, e.c.title),
      h("span", {class: "org"}, [e.c.organizer, placeText(e.c), e.kind === "end" ? (isEvent(e.c) ? "행사 " : "교육 ") + trainShort(e.c) : null].filter(Boolean).join(" · ")))))
      : h("p", {class: "sub"}, "이날 마감하거나 시작하는 과정이 없습니다."));
  renderTimeline($("timeline2"), sortRows(homeRows().filter(([, st]) => ACTIVE(st))), "cal:" + defRegion());
}

// ---- 교육 장소 ----
const mapSearch = p => encodeURIComponent(p.address.replace(/^(\S+ \S+ \S+(?:로|길) ?[\d-]+).*/, "$1"));   // 건물 이름을 뺀 도로명 주소로 찾는다
function nearText(p) {
  if (!p.near || (p.access || "").includes(p.near.name)) return null;
  const lines = p.near.lines || [];
  return `${p.near.name}${p.near.name.endsWith("역") ? "" : "역"}에서 직선 약 ${p.near.m}m` + (lines.length ? ` (${lines.join("·")})` : "");
}
// 장소 카드. role 이 org 면 원문에 교육 장소가 없어 주최 기관 주소를 대신 보여 주는 경우다.
function placeInfo(p, role) {
  const note = h("span", {class: "org", role: "status"}), near = nearText(p);
  const row = (k, ...v) => [h("dt", {}, k), h("dd", {}, ...v)];
  const full = p.address + (p.floor ? " " + p.floor : "");
  return [
    role === "org" ? h("p", {class: "org-note"}, "원문에 교육 장소가 적혀 있지 않아 주최 기관의 주소를 보여 줍니다. 수업 장소는 기관에 확인하세요.") : null,
    h("dl", {class: "place-dl"},
      row("주소", full),
      p.access ? row("가는 길", p.access) : null,
      near ? row("가까운 역", near) : null,
      p.phone ? row("전화", p.phone) : null,
      p.homepage ? row("홈페이지", h("a", {href: p.homepage, target: "_blank", rel: "noopener noreferrer"}, p.homepage.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, ""))) : null),
    p.note ? h("p", {class: "org"}, p.note) : null,
    h("div", {class: "place-act"},
      h("a", {href: "https://map.kakao.com/link/search/" + mapSearch(p), target: "_blank", rel: "noopener noreferrer"}, "카카오맵에서 찾기"),
      h("a", {href: "https://map.naver.com/p/search/" + mapSearch(p), target: "_blank", rel: "noopener noreferrer"}, "네이버지도에서 찾기"),
      h("button", {type: "button", onclick: () => copyText(full, () => { note.textContent = "주소를 복사했습니다."; }, () => { note.textContent = "복사가 막혀 있습니다."; })}, "주소 복사"), note),
    h("p", {class: "org small"}, (p.precision === "building" ? "" : "지도 핀은 대략 위치입니다. ") + `주소 확인 ${md(p.checked_at)} · `,
      h("a", {href: p.source_url, target: "_blank", rel: "noopener noreferrer"}, "주소 출처"))];
}
// 상세 화면의 장소 구역: 작은 지도 + 장소 카드
function placeBlock(c) {
  const p = placeById(c.place_id);
  if (!p) return null;
  const box = geoView(p.region) ? h("div", {class: "map place-map"}) : null;
  const el = h("div", {class: "block place-block"}, h("h3", {}, c.place_role === "org" ? "주최 기관 위치" : "교육 장소"),
    h("p", {class: "place-name"}, h("a", {href: "#p-" + p.id}, p.name), " ", h("span", {class: "kind"}, KIND[p.kind])), box, placeInfo(p, c.place_role));
  if (box) withGeo(box, p.region, geo => {
    if (!geo) { box.hidden = true; return; }   // 지도를 못 받아도 주소와 길찾기 링크는 그대로 쓸 수 있다
    const map = geoMap(box, {geo, pins: () => [{id: p.id, x: p.x, y: p.y, n: "●", name: p.short || p.name, area: p.area}], selected: () => p.id,
      onPin: () => { location.hash = "#p-" + p.id; }, onGroup() {}, one: () => `${p.name} 지도에서 크게 보기`});
    const size = () => map.fit([p.x, p.y, 0, 0], p.precision === "area" ? 8 : 2.4);
    mapOf.set(box, {map, onSize: size}); mapResize.observe(box); size();
  }, () => plainMap(box, h("span", {}, "지도를 불러오는 중입니다.")));
  return el;
}

// ---- 지도 화면: 장소를 아는 과정은 장소 핀, 모르는 과정은 동네 핀으로 한 지도에 둔다 ----
const AREA_PIN = "a|";   // 동네 핀 id = "a|" + 동네 키
function renderMapView() {
  const picked = placeById(ui.mapPlace);
  // 주소(#map-시도, #p-장소)나 칸으로 고른 시도는 공고가 없어도 그대로 보여 준다
  const region = picked ? picked.region : ui.mapRegion && REGION[ui.mapRegion] ? ui.mapRegion : mapRegionFor(null);
  if (picked || ui.mapGroup || ui.mapArea && keyRegion(ui.mapArea) !== region) ui.mapArea = null;
  const active = allRows().filter(([, st]) => ACTIVE(st)), per = new Map(), byPlace = new Map(), byArea = new Map();
  const push = (map, k, row) => { if (!map.has(k)) map.set(k, []); map.get(k).push(row); };
  for (const [c] of active) if (REGION[c.venue_region]) per.set(c.venue_region, (per.get(c.venue_region) || 0) + 1);
  const rows = active.filter(([c]) => c.venue_region === region), lost = [];
  for (const row of active) if (placeById(row[0].place_id)) push(byPlace, row[0].place_id, row);
  for (const row of rows) if (!placeById(row[0].place_id)) { lost.push(row); push(byArea, areaKey(row[0]), row); }
  const nOf = p => (byPlace.get(p.id) || []).length;
  renderKorea($("korea"), region, per);
  $("korea-note").textContent = "칸 위치는 대략입니다" + (home && KOREA_TILE[home] ? " · 주황 점은 내 지역" : "");
  const here = places().filter(p => p.region === region).sort((a, b) => nOf(b) - nOf(a) || cmp(a.name, b.name));
  const areas = [...byArea].sort((a, b) => b[1].length - a[1].length || cmp(a[0], b[0]));
  if (ui.mapArea && !byArea.has(ui.mapArea)) ui.mapArea = null;
  const box = $("bigmap"), list = $("map-places"), jump = ui.fromPin; ui.fromPin = false;
  $("map-region-title").textContent = region === "online" ? "온라인 과정" : here.length ? `${REGION[region]} 교육 장소` : `${REGION[region]} 지도`;
  drawBigMap(box, region, here, areas, nOf, jump ? null : picked);
  const toggleArea = k => { ui.mapArea = ui.mapArea === k ? null : k; ui.mapGroup = null; ui.mapFocus = true; renderMapView(); };
  const line = p => h("li", {}, h("a", {class: "place-row" + (nOf(p) ? "" : " none"), href: "#p-" + p.id},
    h("b", {}, p.name), h("span", {class: "n"}, nOf(p) ? `과정 ${nOf(p)}` : "모집 없음"),
    h("small", {}, [KIND[p.kind], p.area, p.access || (p.near ? `${p.near.name}${p.near.name.endsWith("역") ? "" : "역"} 약 ${p.near.m}m` : null)].filter(Boolean).join(" · "))));
  const areaLine = ([k, mine]) => h("li", {}, h("button", {type: "button", class: "place-row area", onclick: () => toggleArea(k)},
    h("b", {}, areaLabel(k) === "동네 미정" ? "동네를 모르는 과정" : `${areaLabel(k)} 일대`), h("span", {class: "n"}, `과정 ${mine.length}`),
    h("small", {}, "정확한 장소는 공고에서 확인하세요")));
  const held = list.contains(document.activeElement) || ui.mapFocus;   // 목록에서 골랐으면 사라진 줄 대신 제목으로 초점을 옮긴다
  ui.mapFocus = false;
  if (region === "online") {
    list.replaceChildren();
    $("map-count").textContent = `온라인 과정 · 신청 가능·확인 필요 ${rows.length}건`;
    pagedCards($("map-cards"), sortRows(rows), "online", c => card(c, true), "지금 모집 중인 온라인 과정이 없습니다.");
  } else if (picked) {
    ui.mapGroup = null;
    const mine = sortRows(byPlace.get(picked.id) || []), other = mine.filter(([c]) => c.place_role === "org").length;
    fill(list, h("a", {class: "back", href: "#map-" + region}, `← ${REGION[region]} 장소 모두 보기`),
      h("section", {class: "place-card", "aria-labelledby": "place-title"}, h("h3", {id: "place-title", tabindex: "-1"}, picked.name),
        h("span", {class: "kind"}, KIND[picked.kind]), placeInfo(picked)));
    if (held) $("place-title").focus({preventScroll: true});
    $("map-count").textContent = `이곳 과정 ${mine.length}건 (신청 가능·확인 필요)` + (other ? ` · ${other}건은 원문에 교육 장소가 없어 기관 주소로 이었습니다` : "");
    pagedCards($("map-cards"), mine, "p|" + picked.id, c => card(c, true), "지금 모집 중인 과정이 없습니다.");
  } else if (ui.mapArea) {
    const mine = sortRows(byArea.get(ui.mapArea));
    fill(list, h("button", {type: "button", class: "back", onclick: () => toggleArea(ui.mapArea)}, `← ${REGION[region]} 모두 보기`),
      h("section", {class: "place-card", "aria-labelledby": "place-title"}, h("h3", {id: "place-title", tabindex: "-1"}, `${REGION[region]} ${areaLabel(ui.mapArea)}`),
        h("p", {class: "org"}, "공고에서 건물 주소까지는 확인하지 못해 동네 가운데에 핀을 두었습니다. 정확한 장소는 공고 원문을 확인하세요.")));
    if (held) $("place-title").focus({preventScroll: true});
    $("map-count").textContent = `${areaLabel(ui.mapArea)} 과정 ${mine.length}건 (신청 가능·확인 필요)`;
    pagedCards($("map-cards"), mine, "a|" + ui.mapArea, c => card(c, true), "");
  } else {
    const group = ui.mapGroup;
    fill(list, group ? h("div", {class: "group-head"}, h("b", {}, `가까이 모인 곳 ${group.length}곳`),
        h("button", {type: "button", class: "ghost", onclick: () => { ui.mapGroup = null; renderMapView(); }}, "모두 보기")) : null,
      here.length || areas.length ? h("ul", {class: "place-list", "aria-label": `${REGION[region]} 교육 장소`},
        here.filter(p => !group || group.includes(p.id)).map(line), areas.filter(([k]) => !group || group.includes(AREA_PIN + k)).map(areaLine))
        : h("p", {class: "org"}, `${REGION[region]}에는 지금 신청 가능한 공고가 없습니다. 매일 새로 확인합니다.`));
    $("map-count").textContent = group || !rows.length ? "" : !here.length ? `${REGION[region]} · 신청 가능·확인 필요 ${rows.length}건`
      : lost.length ? `장소를 확인하지 못한 과정 ${lost.length}건` : `장소 ${here.length}곳 · 과정 ${rows.length}건이 모두 지도에 있습니다`;
    if (group || !lost.length) $("map-cards").replaceChildren(); else pagedCards($("map-cards"), sortRows(lost), region + "|lost", c => card(c, true), "");
  }
  if (ui.mapMissing) { $("map-count").textContent = "주소에 있는 장소를 찾을 수 없어 전체 장소를 보여 줍니다."; ui.mapMissing = false; }
  if (ui.mapJump) { ui.mapJump = false; $("map-region-title").scrollIntoView({block: "start"}); }
  else if (jump && matchMedia("(max-width:1100px)").matches && (picked || ui.mapGroup || ui.mapArea)) list.scrollIntoView({block: "start"});
}
// 큰 지도. 같은 지역이면 지도는 그대로 두고 핀만 다시 그린다(보던 자리와 확대를 지킨다)
function drawBigMap(box, region, here, areas, nOf, goTo) {
  const old = mapOf.get(box);
  if (old && old.region !== region) mapOf.delete(box);
  if (!geoView(region)) { geoWant.delete(box); plainMap(box, h("span", {}, region === "online" ? "온라인 과정은 장소가 없어 지도에 두지 않습니다. 아래 목록을 보세요." : "이 지역은 지도가 없습니다.")); return; }
  withGeo(box, region, geo => {
    if (!geo) {
      plainMap(box, h("span", {}, "지도를 받지 못했습니다. 장소와 과정 목록은 그대로 볼 수 있습니다."), h("button", {type: "button", class: "off", onclick: renderMapView}, "지도 다시 받기"));
      return;
    }
    let m = mapOf.get(box);
    if (!m || !m.map.alive()) {
      const map = geoMap(box, {geo, live: true, label: `${REGION[region]} 교육 장소 지도`,
        pins: () => m.pins, selected: () => ui.mapPlace || ui.mapArea && AREA_PIN + ui.mapArea,
        onPin: id => {
          ui.fromPin = true;
          if (!id.startsWith(AREA_PIN)) { location.hash = location.hash === "#p-" + id ? "#map-" + region : "#p-" + id; return; }
          const k = id.slice(AREA_PIN.length);
          ui.mapArea = ui.mapArea === k ? null : k; ui.mapGroup = null;
          if (ui.mapPlace) { ui.mapPlace = null; location.hash = "#map-" + region; } else renderMapView();
        },
        onGroup: ids => { ui.mapGroup = ids; ui.fromPin = true; if (ui.mapPlace) location.hash = "#map-" + region; else renderMapView(); },
        one: p => p.id.startsWith(AREA_PIN) ? `${p.name} 일대 · 과정 ${p.n}개` : `${p.name} · ${p.n ? `신청 가능·확인 필요 과정 ${p.n}개` : "지금 모집 중인 과정 없음"}`});
      m = {map, region, pins: [], placed: false, onSize: () => { if (!m.placed) m.first(); else map.draw(); }};
      m.first = () => { if (!box.clientWidth) return; map.setLimit(geoLimit(region)); map.home(); m.placed = true; };
      mapOf.set(box, m); mapResize.observe(box);
    }
    m.pins = [...here.map(p => ({id: p.id, x: p.x, y: p.y, n: nOf(p), name: p.short || p.name, area: p.area, dim: !nOf(p)})),
      ...areas.filter(([k]) => geo.at.has(keyName(k))).map(([k, mine]) => ({id: AREA_PIN + k, ...geo.at.get(keyName(k)), n: mine.length, name: keyName(k), area: keyName(k), soft: true}))];
    if (!m.placed) m.first();
    if (goTo) m.map.go(goTo); else m.map.draw();
  }, () => plainMap(box, h("span", {}, "지도를 불러오는 중입니다.")));
}
// 찜 목록. incoming 이 있으면(#s-주소로 열었을 때) 그 목록을 먼저 보여 주고 합칠지 묻는다.
function renderSaved(incoming) {
  const known = new Set(courses.map(c => c.id));
  const box = $("saved-import");
  if (incoming) {
    const ids = [...new Set(incoming)].filter(id => known.has(id));
    const fresh = ids.filter(id => !saved.has(id));
    box.hidden = false;
    fill(box,
      h("p", {}, ids.length ? `이 주소에 찜한 과정 ${ids.length}개가 들어 있습니다. 그중 ${fresh.length}개가 이 브라우저의 찜에 없습니다.`
        : "이 주소의 과정은 지금 목록에 없습니다 (마감 뒤 빠졌을 수 있습니다)."),
      fresh.length ? h("button", {type: "button", onclick: () => {
        for (const id of fresh) saved.add(id);
        storeSaved(); location.hash = "#saved";
      }}, `${fresh.length}개를 내 찜에 합치기`) : null,
      h("a", {href: "#saved"}, "내 찜만 보기"));
    pagedCards($("saved-cards"), sortRows(allRows().filter(([c]) => ids.includes(c.id))), "imp:" + ids.join("."), c => card(c), "");
    return;
  }
  box.hidden = true;
  const rows = sortRows(allRows().filter(([c]) => saved.has(c.id)));
  $("saved-move").hidden = $("saved-look").hidden = !rows.length;
  pagedCards($("saved-cards"), rows, "saved", c => card(c), "아직 찜한 과정이 없습니다. 공고 오른쪽 하트를 누르면 여기에 모입니다. 로그인은 필요 없습니다.");
}
let toastTimer = 0;
function toast(text) {
  const t = $("toast");
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 7000);
}
const HINT_KEY = "aiedu-saved-hint-v1";
function firstSaveHint() {
  try { if (localStorage.getItem(HINT_KEY)) return; localStorage.setItem(HINT_KEY, "1"); } catch { /* 저장이 막혀도 알림은 보여 준다 */ }
  toast("찜했습니다. 로그인 없이 이 브라우저에만 저장되며, 다른 기기에서는 '찜' 화면의 '다른 기기로 옮기기'를 쓰세요.");
}
async function copyText(text, onOk, onFail) {
  try { await navigator.clipboard.writeText(text); onOk(); } catch { onFail(); }
}
// ---- AI 소식 기사 ----
// 기사는 원문을 읽고 새로 쓴 글이다. 기사가 없는 소식은 원문으로 바로 간다.
const NEWS_KIND = {model: "새 모델", tool: "도구", policy: "정책", industry: "업계", other: "기타"};
let lastNewsHash = "#news";
const okUrl = u => /^https?:\/\//.test(u || "");
const outLink = (url, text, cls) => h("a", {class: cls, href: url, target: "_blank", rel: "noopener noreferrer"}, text, h("span", {"aria-hidden": "true"}, " ↗"), h("span", {class: "sr"}, " (새 창)"));
const newsRows = () => (news || []).filter(n => okUrl(n.url));
const newsMeta = n => [n.source, n.date ? md(n.date) : null].filter(Boolean).join(" · ");
// 자료 사진: 모두 실제로 찍은 CC0 사진(StockSnap). 이름: [설명, 촬영자, StockSnap 번호]. 파일은 img/<이름>.jpg, 작은 것은 -s
const PHOTO = {
  books: ["펼친 책과 노트", "Aaron Burden", "books-reading-CN63QSUO8C"], chip: ["반도체 칩의 접점", "Tim Sullivan", "cpu-processor-9YQOWPBCGM"],
  circuit: ["회로 기판", "Lenharth Systems", "computer-circuit-G2DF3R79ZS"], code: ["코드가 떠 있는 화면", "Sai Kiran Anagani", "coding-programming-CWYK8CLC61"],
  desk: ["안경과 커피가 놓인 책상", "Lia Leslie", "macbook-laptop-DWLWL9USBG"], hanok: ["한옥 처마", "Brady Bellini", "architecture-castle-6JRVFBPQG5"],
  laptop: ["코드를 띄운 노트북과 커피잔", "Negative Space", "macbook-computer-6UHHE19YG7"], medical: ["청진기와 노트북", "Negative Space", "stethoscope-medical-9M1HWW2JFV"],
  meeting: ["여럿이 일하는 회의 책상", "Startup Stock Photos", "team-meeting-69TMH4ITIE"], mic: ["녹음용 마이크", "Maciej Korsan", "microphone-audio-IQVHQYS3GL"],
  phone: ["휴대폰을 쥔 손", "Adrianna Calvo", "iphone-smartphone-ODN23L0AC9"], river: ["강변의 저녁 불빛", "Ethan Brooke", "purple-sunset-MOVTC3MCBL"],
  seoul: ["해 질 녘 서울", "Ethan Brooke", "aerial-seoul-BEWFBV0QXM"], stage: ["무대 위 마이크", "Freestocks.org", "microphone-music-8KQC04JDT0"]
};
// 제목에 맞는 첫 줄을 쓰고, 없으면 종류로 고른다. 바로 앞 소식 네 건과 같은 사진은 되도록 피한다.
const PHOTO_RULES = [
  [/전화|카카오톡|휴대폰|스마트폰|모바일/, ["phone"]], [/음성|목소리|통화|대화하는|Live/, ["mic", "phone"]],
  [/의료|병원|신약|생물|건강|바이오/, ["medical", "books"]], [/논문|연구|과학|수학/, ["books", "medical"]], [/교육|학교|학생|교사|대학|강의/, ["books", "meeting", "desk"]],
  [/반도체|칩|GPU|데이터센터|데이터 센터|인프라/, ["chip", "circuit"]], [/행사|콘퍼런스|컨퍼런스|포럼|박람회|대회/, ["stage", "meeting"]],
  [/코드|코딩|개발자|Code|Codex/, ["code", "laptop"]]
];
const PHOTO_KIND = {model: ["circuit", "chip", "code", "laptop"], tool: ["laptop", "desk", "code", "phone"], policy: ["seoul", "hanok", "river", "meeting"], industry: ["meeting", "desk", "river", "seoul"], other: ["desk", "laptop", "books"]};
let photoOf = new Map(), photoFor = null;
function photoName(n) {
  if (photoFor !== news) {
    photoFor = news; photoOf = new Map();
    const used = [];
    for (const x of [...newsRows()].sort((a, b) => cmp(a.date || "", b.date || "") || cmp(a.id, b.id))) {
      const rule = PHOTO_RULES.find(([re]) => re.test(x.title)), kind = PHOTO_KIND[x.kind] || PHOTO_KIND.other, want = rule ? [...rule[1], ...kind] : kind;
      const name = want.find(p => !used.slice(-4).includes(p)) || want[0];
      used.push(name); photoOf.set(x.id, name);
    }
  }
  return photoOf.get(n.id) || "desk";
}
const photo = (n, big) => { const p = photoName(n);
  return h("img", {src: `${DATA}img/${p}${big ? "" : "-s"}.jpg`, alt: "", width: big ? 960 : 360, height: big ? 600 : 240, loading: big ? null : "lazy", decoding: "async"}); };
const newsTitle = n => n.article ? h("a", {href: "#n-" + n.id}, n.title) : outLink(n.url, n.title);
function renderNews() {
  const items = newsRows().slice(0, 6);
  $("news-rail").replaceChildren(...(items.length ? items.map(n => h("li", {}, photo(n), h("div", {}, newsTitle(n),
    h("small", {}, newsMeta(n), n.article ? " · " : null, n.article ? outLink(n.url, "원문") : null))))
    : [h("li", {}, h("small", {}, news ? "다음 갱신부터 AI 소식이 이곳에 올라옵니다." : "소식을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요."))]));
}
function pickChips(box, rows) {   // [{on, label, hash}] 단추를 다시 그리되 누른 단추의 초점을 지킨다
  const at = [...box.children].indexOf(document.activeElement);
  box.replaceChildren(...rows.map(r => h("button", {type: "button", "aria-pressed": String(r.on), onclick: () => { location.hash = r.hash; }}, r.label)));
  if (at >= 0 && box.children[at]) box.children[at].focus({preventScroll: true});
}
function renderNewsList(kind) {
  const all = newsRows(), rows = all.filter(n => kind === "all" || n.kind === kind);
  pickChips($("news-kinds"), [["all", "전체"], ...Object.entries(NEWS_KIND)].filter(([k]) => k === "all" || all.some(n => n.kind === k))
    .map(([k, label]) => ({on: k === kind, label: `${label} ${k === "all" ? all.length : all.filter(n => n.kind === k).length}`, hash: k === "all" ? "#news" : "#news-" + k})));
  $("news-list").replaceChildren(...(rows.length ? rows.map((n, i) => h("li", {class: "news-item" + (i ? "" : " first")}, photo(n, !i), h("div", {}, h("div", {class: "tip-tags"}, h("span", {class: "topic"}, NEWS_KIND[n.kind] || NEWS_KIND.other), h("span", {class: "org"}, newsMeta(n))),
    h("h3", {}, newsTitle(n)), n.article ? h("p", {}, n.article.lead) : null,
    h("p", {class: "org"}, outLink(n.url, "원문"))))) : [emptyItem(news ? "아직 올라온 소식이 없습니다." : "소식을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.")]));
}
function renderArticle(id) {
  const view = $("view-article"), n = newsRows().find(x => x.id === id), a = n && n.article, back = h("a", {class: "back", href: lastNewsHash}, lastNewsHash === "#" ? "← 첫 화면" : "← 소식 목록");
  if (!a) {
    fill(view, back, h("h2", {tabindex: "-1"}, n ? n.title : "소식을 찾지 못했습니다"),
      h("p", {class: "empty"}, n ? "이 소식은 정리한 글이 없습니다. 원문에서 확인해 주세요." : news ? "오래되어 내려갔거나 주소가 바뀐 소식입니다." : "소식을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요."),
      n ? h("p", {}, outLink(n.url, "원문 보기", "go-out")) : null);
    return;
  }
  const report = reportUrl("[소식 오류 신고] " + n.title.slice(0, 60), [`글: ${n.title}`, `원문: ${n.url}`, "잘못된 부분:", "맞는 내용과 근거:", "", "※ 누구나 볼 수 있는 게시판입니다. 개인정보는 적지 마세요."].join("\n"));
  const pic = PHOTO[photoName(n)];
  const others = newsRows().filter(x => x.article && x !== n).slice(0, 3);
  fill(view, back, h("article", {class: "article"},
    h("div", {class: "tip-tags"}, h("span", {class: "topic"}, NEWS_KIND[n.kind] || NEWS_KIND.other), h("span", {class: "org"}, [n.source, n.date ? perkTime(n.date) : null].filter(Boolean).join(" · "))),
    h("h2", {tabindex: "-1"}, n.title),
    h("figure", {class: "news-photo"}, photo(n, true), h("figcaption", {}, `자료 사진: ${pic[0]}. 촬영 ${pic[1]}, `, outLink("https://stocksnap.io/photo/" + pic[2], "StockSnap(CC0)"))),
    h("p", {class: "lead"}, a.lead),
    h("p", {class: "ai-note"}, `AI가 원문을 읽고 정리한 글입니다. ${a.written_at ? fmtStamp(a.written_at) + "에 정리했으며, " : ""}이후 원문이 바뀌었을 수 있습니다. `, outLink(n.url, "원문 보기")),
    h("div", {class: "key"}, h("h3", {}, "핵심만 보기"), h("ul", {}, ...a.points.map(p => h("li", {}, p)))),
    ...a.sections.flatMap(s => [h("h3", {}, s.h), ...s.p.map(p => h("p", {}, p))]),
    a.use ? h("div", {class: "use"}, h("h3", {}, "나에게는"), h("p", {}, a.use)) : null,
    a.terms ? h("dl", {class: "terms"}, ...a.terms.map(([w, m]) => h("div", {}, h("dt", {}, w), h("dd", {}, m)))) : null,
    h("p", {class: "go-row"}, outLink(n.url, "원문 보기", "go-out"), h("span", {class: "org"}, n.source)),
    report ? h("p", {class: "org"}, h("a", {href: report, target: "_blank", rel: "noopener noreferrer"}, "틀린 내용 알리기")) : null),
    others.length ? h("section", {class: "more-news"}, h("h3", {}, "다른 소식"), h("ul", {class: "news"}, ...others.map(x => h("li", {}, photo(x), h("div", {}, newsTitle(x), h("small", {}, newsMeta(x))))))) : null);
}
function routeNews(hash) {
  const one = /^#n-(n[0-9a-f]{10})$/.exec(hash);
  if (one) {
    if (curView === "home" || curView === "news") lastNewsHash = curView === "home" ? "#" : lastListHash;
    show("article"); lastItemHash = hash; renderArticle(one[1]); window.scrollTo(0, 0);
    document.querySelector("#view-article h2").focus({preventScroll: true});
    return true;
  }
  const list = /^#news(?:-([a-z]+))?$/.exec(hash);
  if (!list) return false;
  const ch = show("news"); renderNewsList(Object.hasOwn(NEWS_KIND, list[1] || "") ? list[1] : "all"); lastListHash = hash; settle(ch);
  return true;
}

// ---- AI 혜택·행사 ----
// 상태는 저장하지 않고 볼 때마다 한국 시각으로 계산한다. 규칙은 src/aiedu/extras.py 의 ended_at 과 같다.
const PERK_TYPE = {deal: "혜택", event: "플랫폼 행사"}, PERK_STATE = {live: "진행 중", soon: "커밍순", ended: "종료"};
const PERK_MODE = {online: "온라인", onsite: "현장", hybrid: "온라인·현장"}, PERK_LANG = {ko: "한국어", en: "영어", "ko-sub": "한국어 자막"};
const PERK_ORDER = Object.keys(PERK_STATE), DAY_MS = 864e5, PERK_SHOW_ENDED = 30, PERK_OLD = 14;
let perkUi = {type: "all", state: "all"}, perkSig = "";
const whenMs = s => Date.parse(s.length === 10 ? s + "T00:00:00+09:00" : s);
const whenDay = s => s.length === 10 ? s : kst(new Date(s)).slice(0, 10);
const dayEnd = s => Date.parse(addDays(whenDay(s), 1) + "T00:00:00+09:00");
function perkEnd(p) {
  if (p.end) return p.end.length > 10 ? whenMs(p.end) : dayEnd(p.end);
  if (p.dates) return dayEnd(p.dates[p.dates.length - 1]);
  return p.type === "event" && p.start && !p.ongoing ? dayEnd(p.start) : null;
}
function perkState(p, now = Date.now()) {
  const end = perkEnd(p), today = kst(new Date(now)).slice(0, 10);
  if (end != null && now >= end) return {k: "ended", label: "종료", ago: Math.floor((now - end) / DAY_MS), at: -end};
  const next = p.dates ? p.dates.find(d => dayEnd(d) > now) : p.start;
  if (next && whenMs(next) > now) {
    const n = dnum(whenDay(next)) - dnum(today);
    return {k: "soon", label: "커밍순", dd: n ? "D-" + n : "오늘 시작", at: whenMs(next)};
  }
  if (p.type === "event" && p.ongoing && !end) return {k: "live", label: "진행 중", dd: "여러 날짜", at: Infinity};
  const last = end == null ? null : dnum(kst(new Date(end - 1)).slice(0, 10)) - dnum(today);
  return {k: "live", label: "진행 중", hurry: last != null && last <= 7, dd: last == null ? null : last ? `${last}일 뒤 종료` : "오늘 종료", at: end == null ? Infinity : end};
}
function perkTime(s) {
  const day = whenDay(s), [y, m, d] = day.split("-").map(Number);
  return `${y === +todayKst().slice(0, 4) ? "" : y + "년 "}${m}월 ${d}일(${wday(day)})` + (s.length > 10 ? " " + kst(new Date(s)).slice(11, 16) : "");
}
function perkWhen(p) {
  if (p.dates) return p.dates.map(perkTime).join(", ");
  if (p.start && p.end) {
    if (whenDay(p.start) === whenDay(p.end)) return p.start.length > 10 ? perkTime(p.start) + "~" + kst(new Date(p.end)).slice(11, 16) : perkTime(p.start);
    return perkTime(p.start) + " ~ " + (whenDay(p.start).slice(0, 4) === whenDay(p.end).slice(0, 4) ? perkTime(p.end).replace(/^\d+년 /, "") : perkTime(p.end));
  }
  if (p.end) return perkTime(p.end) + "까지";
  if (p.type === "event" && p.ongoing) return "여러 날짜 가운데 선택";
  return (p.start ? perkTime(p.start) + "부터 · " : "") + (p.ongoing ? "종료일 안내 없음" : p.type === "event" && p.start.length > 10 ? "끝나는 시각 안내 없음" : "");
}
const perkRows = (type = "all") => (perks || []).filter(p => okUrl(p.url) && (type === "all" || p.type === type)).map(p => [p, perkState(p)])
  .filter(([, s]) => s.k !== "ended" || s.ago < PERK_SHOW_ENDED)
  .sort(([p, a], [q, b]) => PERK_ORDER.indexOf(a.k) - PERK_ORDER.indexOf(b.k) || (a.at === b.at ? 0 : a.at - b.at) || p.title.localeCompare(q.title, "ko"));
const perkAge = p => p.checked_at ? Math.floor((Date.now() - Date.parse(p.checked_at)) / DAY_MS) : 999;
const perkBadge = s => h("span", {class: "pst " + s.k + (s.hurry ? " hurry" : "")}, s.hurry ? "곧 종료" : s.label);
function perkCard([p, s]) {
  const row = (k, v, cls) => v ? [h("dt", {}, k), h("dd", {class: cls}, v)] : [];
  const old = perkAge(p), ended = s.k === "ended";
  return h("li", {class: "card perk " + s.k, id: "perk-" + p.id, tabindex: "-1"},
    h("div", {class: "row1"}, perkBadge(s), s.dd ? h("b", {class: "pdd"}, s.dd) : null, h("span", {class: "topic"}, PERK_TYPE[p.type]), p.cost === "free" ? h("span", {class: "cost free"}, "무료") : null),
    h("h4", {}, p.title), h("p", {class: "org"}, [p.host, p.type === "event" ? [PERK_MODE[p.mode], PERK_LANG[p.lang]].filter(Boolean).join(", ") : p.region].filter(Boolean).join(" · ")),
    h("p", {}, p.summary),
    h("dl", {class: "perk-dl"}, ...row("기간", perkWhen(p)), ...row("장소", p.place), ...row("대상", p.who), ...row(p.type === "event" ? "참가비" : "가격", p.price), ...row("그 뒤", p.after, "after")),
    p.note ? h("p", {class: "org"}, p.note) : null,
    h("p", {class: "perk-go"}, ended && p.replay_url && okUrl(p.replay_url) ? outLink(p.replay_url, "다시보기 찾기", "go-out") : outLink(p.url, "공식 페이지", "go-out" + (ended ? " dim" : ""))),
    old >= PERK_OLD && !ended ? h("p", {class: "checked warn"}, `확인한 지 ${old}일이 지났습니다. 공식 페이지에서 조건을 다시 확인하세요.`)
      : h("p", {class: "checked dim"}, p.checked_at ? `${md(kst(new Date(p.checked_at)).slice(0, 10))} 공식 페이지 확인` : ""));
}
const perkSign = () => perkRows().map(([p, s]) => p.id + s.k + s.dd + !!s.hurry + (perkAge(p) >= PERK_OLD)).join();
function renderPerks() {
  const link = (type, state) => "#perks" + (type === "all" ? "" : "-" + type) + (state === "all" ? "" : "-" + state), {type, state} = perkUi;
  const inType = perkRows(type), n = t => perkRows(t).filter(([, s]) => state === "all" || s.k === state).length;
  pickChips($("perks-types"), ["all", "deal", "event"].map(t => ({on: t === type, label: `${t === "all" ? "전체" : PERK_TYPE[t]} ${n(t)}`, hash: link(t, state)})));
  pickChips($("perks-states"), ["all", ...Object.keys(PERK_STATE)].map(k => ({on: k === state, label: `${k === "all" ? "모든 상태" : PERK_STATE[k]} ${k === "all" ? inType.length : inType.filter(([, s]) => s.k === k).length}`, hash: link(type, k)})));
  const groups = Object.keys(PERK_STATE).filter(k => state === "all" || state === k).map(k => [k, inType.filter(([, s]) => s.k === k)]).filter(g => g[1].length);
  perkSig = perkSign();
  fill($("perks-list"), groups.length ? groups.map(([k, rows]) => h("section", {class: "tip-group"}, h("h3", {}, PERK_STATE[k], ` ${rows.length}개 `, h("small", {}, k === "ended" ? `끝난 지 ${PERK_SHOW_ENDED}일까지 보여 줍니다` : k === "live" ? "먼저 끝나는 순서" : "먼저 시작하는 순서")),
    h("ul", {class: "cards tips"}, ...rows.map(perkCard)))) : h("p", {class: "empty"}, perks ? "조건에 맞는 항목이 없습니다. 다른 상태를 골라 보세요." : "혜택을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요."));
}
function renderPerkRail() {   // 첫 화면: 7일 안에 끝나는 혜택 3개까지
  const rows = perkRows("deal").filter(([, s]) => s.hurry).slice(0, 3);
  $("perk-rail").hidden = !rows.length;
  $("perk-rail-list").replaceChildren(...rows.map(([p, s]) => h("li", {}, h("a", {href: "#k-" + p.id}, p.title), h("small", {}, `${p.host} · ${s.dd}`))));
}
function routePerks(hash) {
  const one = /^#k-([a-z][a-z0-9-]{2,50})$/.exec(hash), list = /^#perks((?:-[a-z]+){0,2})$/.exec(hash);
  if (!one && !list) return false;
  const parts = list ? list[1].split("-").filter(Boolean) : [];
  perkUi = {type: parts.find(x => Object.hasOwn(PERK_TYPE, x)) || "all", state: parts.find(x => Object.hasOwn(PERK_STATE, x)) || "all"};
  const ch = show("perks"); renderPerks(); lastListHash = one ? "#perks" : hash;
  const card = one && $("perk-" + one[1]);
  if (card) { card.scrollIntoView({block: "center"}); card.focus({preventScroll: true}); } else { settle(ch); if (one) toast("찾는 혜택이 끝났거나 내려졌습니다."); }
  return true;
}
function perkTick() {   // 시작·종료 시각이나 자정을 지나면 상태를 다시 그린다. 스크롤과 초점은 그대로 둔다
  if (perkSig === perkSign()) return;
  renderPerkRail();
  if (curView !== "perks") { perkSig = perkSign(); return; }
  const at = document.activeElement, card = at && at.closest && at.closest(".perk"), id = card && card.id, link = card && at !== card;
  renderPerks();
  const again = id && $(id);
  if (again) (link && again.querySelector("a") || again).focus({preventScroll: true});
}

// ---- 상세 ----
// 공개 게시판(GitHub Issues)에 미리 채운 글을 여는 주소. 공고 정보만 넣는다
function reportUrl(title, body) {
  return meta.report_url ? meta.report_url + "?" + new URLSearchParams({title, body}) : null;
}
function reportBlock(c) {
  const text = [`[${meta.site_name} 오류 신고]`, `공고: ${c.title}`, `공고 ID: ${c.id}`, `원문: ${c.canonical_url}`,
    "문제 항목(날짜·대상·비용·기타):", "맞는 내용과 근거:"].join("\n");
  const area = h("textarea", {id: "report-text", "aria-label": "신고 내용"}, text);
  const note = h("span", {class: "org", role: "status"});
  const email = meta.report_email, url = reportUrl(`[오류 신고] ${c.title}`, text);
  return h("div", {class: "block"}, h("h3", {}, "내용이 틀렸나요?"),
    h("p", {}, email ? `아래 내용을 복사해 ${email} 로 보내 주세요.`
      : url ? "신고 게시판에 남겨 주세요. 누구나 볼 수 있는 곳이니 이름·전화번호 같은 개인정보는 적지 마세요. GitHub 로그인이 필요합니다."
      : "신고 받을 주소를 준비하고 있습니다. 아래 내용을 복사해 두세요."),
    area,
    h("div", {class: "row"},
      url ? h("a", {href: url, target: "_blank", rel: "noopener noreferrer"}, "신고 게시판 열기") : null,
      h("button", {type: "button", onclick: async () => {
        try { await navigator.clipboard.writeText(area.value); note.textContent = "복사했습니다."; }
        catch { area.select(); note.textContent = "복사가 막혀 있습니다. 선택된 글을 직접 복사하세요."; }
      }}, "신고 내용 복사"),
      email ? h("a", {href: "mailto:" + email}, "메일 앱 열기") : null, note));
}
// 근거 문장. 문장을 싣지 않는 출처(구청·시청 등)는 원문으로 가는 링크만 둔다
const quoteOf = e => e.quote ? h("blockquote", {}, "원문: “" + e.quote + "”")
  : h("p", {class: "org"}, "근거: ", h("a", {href: e.url, target: "_blank", rel: "noopener noreferrer"}, "원문에서 확인"));
// 비용: 분류 · 조건 · 수당(근거 대조된 것만) · 원문 근거. 미확인이면 옛 설명이 있어도 '원문 확인'을 앞세운다.
function costBlock(c) {
  const cost = c.cost || {}, k = costOf(c), ver = (c.cost_verification || {});
  const quotes = ids => (ids || []).map(id => (c.evidence || []).find(e => e.id === id)).filter(Boolean);
  const ev = k === "unknown" ? [] : quotes(cost.evidence_ids);
  return h("div", {class: "block"}, h("h3", {}, "비용"),
    h("p", {}, h("span", {class: "cost " + k}, costText(c))),
    k === "conditional_free" ? h("p", {class: "org"}, "0원으로 들으려면 아래 조건을 원문에서 확인하세요.") : null,
    cost.conditions_text && k !== "unknown" ? h("p", {}, "조건: " + cost.conditions_text) : null,
    cost.text && k !== "unknown" ? h("p", {class: "org"}, "원문 요약: " + cost.text) : null,
    k === "unknown" ? h("p", {class: "org"}, cost.text ? `원문 표현: ${cost.text} — 수강료를 확정하지 못했습니다. 원문을 확인하세요.` : "원문에서 비용을 확인하지 못했습니다.") : null,
    cost.allowance_text && ver.allowance === "verified" ? h("p", {}, "수당·지원금(수강료와 별개): " + cost.allowance_text) : null,
    ev.map(quoteOf));
}
function dateBlock(c, title, block, kind) {
  const ev = [evidenceFor(c, block && block.start), evidenceFor(c, block && block.end)].filter(Boolean);
  const unique = [...new Map(ev.map(e => [e.id, e])).values()];
  const oneDay = kind === "train" && isEvent(c) && block && block.start && (!block.end || block.end.date === block.start.date);
  return h("div", {class: "block"}, h("h3", {}, title), h("p", {}, oneDay ? trainShort(c) : period(block, kind)),
    unique.length ? unique.map(quoteOf) : h("p", {class: "org"}, "근거 문장 없음"));
}
function revisionGroups(c) {   // 같은 시각에 바뀐 항목을 한 줄로 묶고, 항목 이름은 한국어로
  const groups = new Map();
  for (const r of c.revisions.slice().reverse()) {
    const at = fmtStamp(r.at);
    if (!groups.has(at)) groups.set(at, new Set());
    groups.get(at).add(FIELD[r.field] || r.field);
  }
  return [...groups].map(([at, names]) => [at, [...names]]);
}
// 신청 마감일을 하루짜리 일정으로 넣는 구글 캘린더 주소. 공고 제목·원문 주소만 담는다.
function calendarLink(c) {
  const d = c.application.end.date, next = addDays(d, 1);
  const q = new URLSearchParams({action: "TEMPLATE", text: `[신청 마감] ${c.title}`,
    dates: `${d.replace(/-/g, "")}/${next.replace(/-/g, "")}`,
    details: `${c.application.end.time ? "마감 시각 " + c.application.end.time + "\n" : ""}원문: ${goUrl(c)}\n(${meta.site_name}에서 추가)`});
  return "https://calendar.google.com/calendar/render?" + q.toString();
}
// 공개 API 공고(canonical_url 이 공공데이터포털 안내 화면)는 자료에 적힌 기관 주소로 보낸다. 기관 주소를 싣지 못하면 자료 화면만 연다.
const fromApi = c => /^https:\/\/www\.data\.go\.kr\/data\/\d+\/.*[?&]notice=/.test(c.canonical_url || "");
const goUrl = c => c.apply_url || c.canonical_url;
const toCourse = c => /^https:\/\/dle\.study\.daegu\.kr\/learning\//.test(c.apply_url || "");   // 기관 첫 화면이 아니라 강좌 화면이 바로 열리는 주소
function goText(c, st) {
  if (!fromApi(c)) return st.status === "check" ? "원문 확인" : ACTIVE(st) ? "원문 보고 신청" : "원문 보기";
  return toCourse(c) ? "강좌 화면 열기" : c.apply_url ? "기관 누리집에서 확인" : "자료 출처 보기";
}
function apiNote(c) {
  if (!fromApi(c)) return null;
  return h("div", {class: "block"}, h("h3", {}, "공공데이터에서 가져온 강좌입니다"),
    c.reference_date ? h("p", {}, `자료 기준일 ${c.reference_date}. 분기마다 갱신되는 자료라 지금 접수하는지는 기관에 확인하세요.`) : null,
    h("p", {}, toCourse(c) ? "버튼을 누르면 기관 누리집의 강좌 화면이 열립니다. 신청도 그 화면에서 합니다." : c.apply_url ? `신청은 기관 누리집에서 합니다. 찾을 강좌명: ${c.title}` : `신청 주소는 싣지 못했습니다. ${c.organizer} 누리집이나 전화로 확인하세요.`));
}
function pageUrl(hash) { return location.href.split("#")[0] + hash; }
async function shareCourse(c, note) {
  const url = pageUrl("#c-" + c.id);
  if (navigator.share) {
    try { await navigator.share({title: c.title, text: `${c.title} — ${appShort(c)}`, url}); return; }
    catch (e) { if (e && e.name === "AbortError") return; }
  }
  copyText(url, () => { note.textContent = "주소를 복사했습니다."; toast("이 공고 주소를 복사했습니다."); },
    () => { note.textContent = "복사가 막혀 있습니다: " + url; toast("복사가 막혀 있습니다. 주소: " + url); });
}
// ---- 상세 조각 (data/detail/<id 두 번째 글자>.json, 상세를 열 때만 받는다) ----
const detailCache = new Map();   // "빌드시각|조각" → Promise. 실패한 요청은 지워서 다음에 다시 받는다
let detailSeq = 0;
let listStamp = "";             // 목록(courses.json)의 빌드 시각. 상세 조각도 이 시각이어야 합친다               // 늦게 온 응답이 다른 상세 화면을 덮지 않게
async function fetchShard(hx, bust) {
  const r = await fetch(DATA + `data/detail/${hx}.json` + (bust ? `?b=${Date.now()}` : ""), {cache: "no-store"});
  if (!r.ok) throw new Error("detail " + r.status);
  const j = await r.json();
  if (!j || typeof j !== "object" || !j.courses || typeof j.courses !== "object") throw new Error("detail format");
  return j;
}
function loadDetail(id) {
  const hx = id[1], key = listStamp + "|" + hx;
  if (!detailCache.has(key)) {
    const p = (async () => {
      let j = await fetchShard(hx, false);
      if (j.generated_at !== listStamp) j = await fetchShard(hx, true);   // 게시 직후 캐시: 한 번만 다시
      if (j.generated_at !== listStamp) { const e = new Error("stale"); e.stale = true; throw e; }
      return j;
    })();
    detailCache.set(key, p);
    p.catch(() => detailCache.delete(key));
  }
  return detailCache.get(key).then(j => Object.prototype.hasOwnProperty.call(j.courses, id) ? j.courses[id] : null);
}
// 상세 조각이 와야 그릴 수 있는 본문. 오기 전에는 '불러오는 중'만 둔다 (정원·자격을 '미확인'으로 잘못 보이지 않게).
function detailBody(c, st) {
  const app = c.application || {};
  return [
    !app.end && isEvent(c) && c.training && c.training.start
      ? h("div", {class: "block"}, h("h3", {}, "신청 기간" + (app.mode === "first_come" ? " (선착순)" : "")),
          h("p", {}, `행사 시작 전까지 (${trainShort(c)}) · 마감일 미기재`),
          h("p", {class: "org"}, "원문에 따로 신청 마감일이 없어 행사 시작을 마감으로 봅니다. 자리가 먼저 찰 수 있습니다."))
      : dateBlock(c, "신청 기간" + (app.mode === "first_come" ? " (선착순)" : app.mode === "budget" ? " (예산 소진 시 마감)" : ""), app, "app"),
    dateBlock(c, (isEvent(c) ? "행사 일정" : "교육 기간") + (phaseText(c, st.training_phase) ? " · " + phaseText(c, st.training_phase) : ""), c.training, "train"),
    h("div", {class: "block"}, h("h3", {}, isEvent(c) ? FORMAT[fmtOf(c)] + " 정보" : "교육 정보"),
      h("p", {}, "장소: " + place(c)),
      h("p", {}, "방식: " + (DELIVERY[c.delivery] || "미확인") + (c.hours ? ` · 총 ${c.hours}시간` : "") + (c.schedule_text ? " · " + c.schedule_text : "")),
      h("p", {}, "정원: " + (c.capacity ? c.capacity + "명" : "미확인"))),
    h("div", {class: "block"}, h("h3", {}, "대상과 자격"),
      h("ul", {class: "tags"}, (c.audience_tags || []).map(t => h("li", {}, AUD[t] || t))),
      h("p", {}, c.eligibility_text || "자격 미확인 — 원문을 확인하세요"),
      c.eligibility_region_text ? h("p", {}, "거주 조건: " + c.eligibility_region_text) : null,
      c.selection_text ? h("p", {}, "선발: " + c.selection_text) : null),
    costBlock(c),
    h("div", {class: "block"}, h("h3", {}, "원문"),
      [c.canonical_url, ...(c.alternate_urls || [])].map((u, i) => h("p", {}, h("a", {href: u, rel: "noopener noreferrer", target: "_blank"}, i ? "다른 게시처 " + i : fromApi(c) ? "공공데이터포털 자료 안내" : "공고 원문 열기")))),
    (c.revisions || []).length ? h("div", {class: "block"}, h("h3", {}, "바뀐 내용"),
      h("ul", {}, revisionGroups(c).map(([at, names]) => h("li", {}, `${at} · ${names.join(", ")} 바뀜`)))) : null,
    reportBlock(c)];
}
function detailFailed(c, err) {
  return [h("div", {class: "block warnbox"},
    h("p", {}, err && err.stale ? "사이트가 방금 갱신되어 이 공고의 자세한 내용(근거 문장·자격·바뀐 내용)이 아직 맞지 않습니다."
      : err === "missing" ? "이 공고의 자세한 내용을 찾지 못했습니다." : "이 공고의 자세한 내용(근거 문장·자격·바뀐 내용)을 불러오지 못했습니다."),
    h("p", {}, "신청 전에 원문을 확인하세요."),
    h("div", {class: "row"},
      h("a", {href: goUrl(c), rel: "noopener noreferrer", target: "_blank"}, fromApi(c) ? goText(c) : "공고 원문 열기"),
      h("button", {type: "button", onclick: () => location.reload()}, "새로 고침"))),
    reportBlock(c)];
}
function renderDetail(id) {
  const c = courses.find(x => x.id === id);
  const view = $("view-detail");
  const seq = ++detailSeq;
  if (!c) { view.replaceChildren(h("a", {class: "back", href: lastListHash}, "← 목록으로"), h("p", {class: "empty"}, "이 공고를 찾을 수 없습니다. 목록에서 빠졌을 수 있습니다.")); return; }
  const st = current(c), app = c.application || {};
  const issues = [...(c.issues || []).map(i => i.text), ...(c.system_issues || []).map(i => ISSUE[i.code] || i.text)];
  const shareNote = h("span", {class: "org", role: "status"});
  const cal = ACTIVE(st) && app.end && /^\d{4}-\d{2}-\d{2}$/.test(app.end.date || "") ? calendarLink(c) : null;
  const body = h("div", {id: "detail-body", "aria-busy": "true"}, h("p", {class: "sub loading"}, "자세한 내용을 불러오는 중…"));
  fill(view,
    h("a", {class: "back", href: lastListHash}, "← 목록으로"),
    h("div", {class: "dhead"}, saveButton(c),
      h("span", {class: "st " + st.status}, st.label), showDday(st) && dday(app.end) ? h("span", {class: "dd", style: {marginLeft: "8px"}}, dday(app.end)) : null,
      h("h2", {tabindex: "-1", id: "detail-title"}, c.title),
      h("p", {class: "org"}, [c.organizer, c.provider, c.round].filter(Boolean).join(" · ")),
      topicsOf(c).length ? h("div", {class: "topics"}, topicsOf(c).map(t => h("span", {class: "topic"}, TOPIC[t]))) : null,
      h("p", {class: "checked" + (!c.last_checked_ok_at ? " warn" : st.status === "check" ? " dim" : "")}, verifiedText(c) + (c.verification && c.verification.method !== "human" ? " · 사람 검수 전" : "")),
      st.reasons && st.reasons.length ? h("ul", {class: "reasons"}, st.reasons.map(r => h("li", {}, r))) : null),
    // 가장 중요한 다음 행동을 제목 바로 아래(모바일은 화면 아래 고정)에 둔다.
    h("div", {class: "dock", role: "group", "aria-label": "이 공고로 할 일"},
      h("a", {class: "go", href: goUrl(c), rel: "noopener noreferrer", target: "_blank"}, goText(c, st)),
      cal ? h("a", {class: "sub-act", href: cal, rel: "noopener noreferrer", target: "_blank"}, "마감일 내 달력에") : null,
      h("button", {type: "button", class: "sub-act", onclick: () => shareCourse(c, shareNote)}, "공유"),
      shareNote),
    // 신청 판단에 필요한 경고는 목록 데이터에 있으므로 바로 보여 준다
    issues.length ? h("div", {class: "block"}, h("h3", {}, "참고할 점"), h("ul", {}, issues.map(t => h("li", {}, t)))) : null,
    apiNote(c),
    c.summary ? h("p", {}, c.summary) : null,
    h("div", {class: "timeline", id: "detail-tl"}),
    placeBlock(c),
    body);
  renderTimeline($("detail-tl"), [[c, st]]);
  $("detail-title").focus();
  const still = () => seq === detailSeq && location.hash === "#c-" + id;
  loadDetail(id).then(d => {
    if (!still()) return;
    body.removeAttribute("aria-busy");
    // 목록 필드가 우선 (상세 조각은 목록에 없는 필드만 채운다)
    fill(body, d ? detailBody({...d, ...c}, st) : detailFailed(c, "missing"));
  }, err => {
    if (!still()) return;
    body.removeAttribute("aria-busy");
    fill(body, detailFailed(c, err));
  });
}

// ---- 화면 전환 ----
// ---- AI 활용 팁 (data/tips.json). 공고와 따로 읽어서, 못 읽어도 공고 화면은 그대로 쓴다 ----
// 주소: #tips[-도구][-easy|-basic|-pro] 는 목록, #t-<id> 는 팁 하나(view-tip). 주제·검색어·보기 모양은 주소에 넣지 않는다.
const TIP_LEVEL = {easy: ["기초", "처음 써 보는 분. 입력창에서 바로 따라 합니다."], basic: ["기본", "메뉴와 설정을 한두 번 눌러 봅니다."], pro: ["심화", "여러 기능을 엮거나 코드 도구를 씁니다."]};
const TIP_TOPIC = {start: "시작하기", chat: "대화·자료", code: "코드", extend: "플러그인·연결", model: "모델 고르기", prompt: "질문 잘하기", privacy: "개인정보", usage: "사용량"};
const TIP_LOOK_KEY = "aiedu-tiplook-v1";
let tipDoc = null, tipState = "loading", tipDay = null, lastTipsHash = "#tips", tipsWaiting = null;
const tipUi = {tool: "all", level: "all", topic: "all", q: "", look: "list"};
try { if (localStorage.getItem(TIP_LOOK_KEY) === "box") tipUi.look = "box"; } catch { /* 저장이 막히면 늘 리스트로 시작 */ }
const tipTool = id => tipDoc.tools.find(t => t.id === id);
const tipsHash = (tool, level) => "#tips" + (tool !== "all" ? "-" + tool : "") + (level !== "all" ? "-" + level : "");
async function loadTips() {
  tipState = "loading";
  try {
    const r = await fetch(DATA + "data/tips.json", {cache: "no-store"});
    if (!r.ok) throw new Error("tips " + r.status);
    const doc = await r.json();
    if (!Array.isArray(doc.tools) || !Array.isArray(doc.tips) || !doc.tips.every(t => TIP_LEVEL[t.level] && Array.isArray(t.steps))) throw new Error("tips format");
    const order = Object.keys(TIP_LEVEL);
    doc.tips = order.flatMap(l => doc.tips.filter(t => t.level === l));   // 목록과 이전·다음이 같은 차례를 쓴다
    tipDoc = doc; tipState = "ok";
  } catch { tipDoc = null; tipState = "failed"; }
  renderTipToday();
  if (curView === "tips" || curView === "tip") route();
}

// ---- 팁 그림: 장면 설명(src/aiedu/tips.py 의 PICS)을 도구 화면처럼 그린다. 글은 모두 글자 노드라 HTML 이 섞이지 않는다 ----
const PIC_ICON = {
  plus: "M12 5v14M5 12h14", edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4", search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5", folder: "M3 6h6l2 2h10v11H3z",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9h.01", clip: "M20 11l-8 8a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3.5 3.5 3.5 14.5 0 18M12 3c-3.5 3.5-3.5 14.5 0 18", book: "M5 4h11l3 3v13H5zM9 10h6M9 14h6",
  plug: "M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4", sliders: "M4 7h9M19 7h1M4 17h1M11 17h9M13 4.500v5h5v-5zM5 14.500v5h5v-5z",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2", trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6",
  ghost: "M5 20V11a7 7 0 0 1 14 0v9l-2.3-2-2.3 2-2.4-2-2.4 2-2.3-2zM9.5 11h.01M14.5 11h.01", scope: "M4 15l12-7 2 4-12 7zM12 14l-3 7M12 14l3 7",
  bulb: "M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.500c.8.8 1 1.5 1 2.500h6c0-1 .2-1.7 1-2.500A6 6 0 0 0 12 3z", bell: "M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zM10 21h4",
  down: "M12 4v11M7 11l5 5 5-5M5 20h14", mail: "M3 6h18v12H3zM3 7l9 7 9-7", pin: "M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11zM12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
  play: "M8 5l11 7-11 7z", chat: "M4 5h16v11H9l-5 4z", grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z", mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4",
  up: "M12 19V5M6 11l6-6 6 6", copy: "M9 9h11v11H9zM5 15H4V4h11v1", like: "M4 11h3v9H4zM7 11l4-8c2 0 3 1 3 3v3h5l-1.5 9c-.2 1-1 2-2 2H7", dislike: "M4 13h3V4H4zM7 13l4 8c2 0 3-1 3-3v-3h5l-1.5-9c-.2-1-1-2-2-2H7",
  redo: "M20 12a8 8 0 1 1-2.5-5.800M20 4v4h-4", panel: "M4 5h16v14H4zM9 5v14", wave: "M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4", user: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21a8 8 0 0 1 16 0",
  shield: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z", pause: "M8 5v14M16 5v14", check: "M5 12l5 5L20 7", card: "M3 6h18v12H3zM3 10h18"};
// 메뉴 이름에 어울리는 그림 기호. 위에서부터 먼저 맞는 것을 쓴다
const PIC_ICON_OF = [[/새 채팅|이름 바꾸기|수정|만들기$/, "edit"], [/삭제/, "trash"], [/일시 중지/, "pause"], [/임시|시크릿/, "ghost"], [/리서치|연구|Research/, "scope"], [/이미지|사진/, "image"], [/웹|Google 검색|Sites/, "globe"],
  [/검색/, "search"], [/Gmail|메일/, "mail"], [/지도/, "pin"], [/YouTube|동영상|재생/, "play"], [/오디오|음성/, "wave"], [/프로젝트|Drive/, "folder"], [/파일|첨부/, "clip"], [/스킬/, "book"], [/플러그인|커넥터|앱/, "plug"], [/에이전트|아티팩트|Canvas/, "grid"],
  [/예약|기록/, "clock"], [/알림/, "bell"], [/메모리|기억|Think|생각/, "bulb"], [/내보내기|다운로드|내려받/, "down"], [/데이터|개인정보|보안/, "shield"], [/계정|프로필|Your Claude/, "user"], [/결제|Usage|사용량/, "card"], [/설정|맞춤|사용자 정의|기능|일반/, "sliders"], [/채팅|대화/, "chat"]];
const picIcon = n => svgEl("svg", {viewBox: "0 0 24 24", class: "q-pi"}, svgEl("path", {d: PIC_ICON[n]}));
const picIconName = t => (PIC_ICON_OF.find(([re]) => re.test(t)) || [])[1];
const picIconOf = t => picIcon(picIconName(t) || "book");
// 도구 화면의 겉모습: 주소줄 이름, 왼쪽 메뉴, 인사말, 빈 입력창 글, 입력창의 모델 이름
const PIC_APP = {
  claude: {url: "claude.ai", name: "Claude", nav: ["새 채팅", "채팅", "프로젝트", "아티팩트", "사용자 정의"], hello: "오늘 어떤 일을 해 볼까요?", ph: "무엇을 도와드릴까요?", model: "Sonnet 5.6"},
  chatgpt: {url: "chatgpt.com", name: "ChatGPT", nav: ["새 채팅", "이미지", "플러그인", "심층 리서치", "예약", "프로젝트"], hello: "오늘은 무엇을 해볼까요", ph: "ChatGPT에게 물어보세요", model: null},
  gemini: {url: "gemini.google.com", name: "Gemini", nav: ["새 채팅", "에이전트", "이미지", "맞춤설정"], hello: "무엇을 도와드릴까요?", ph: "Gemini에게 물어보기", model: "자동 모드"},
  notebooklm: {url: "Gemini Notebook", name: "Gemini Notebook", nav: [], hello: "", ph: "질문을 입력하세요", model: null},
};
const PIC_RECENT = ["주말 여행 일정", "회의록 요약", "영어 메일 다듬기"];
function tipPic(pic, tool) {
  try { return drawPic(pic, tool); } catch { return null; }   // 그림 하나가 잘못돼도 글과 목록은 보이게
}
function drawPic(pic, tool) {
  const app = PIC_APP[tool] || PIC_APP.claude;
  let left = pic.hit == null ? 0 : 1;   // 누를 곳은 그림에 하나뿐이다
  const q = cls => cls.split(" ").filter(Boolean).map(c => "q-" + c).join(" ") || null;   // 안쪽 class 는 모두 q- 로 시작
  const s = (cls, ...kids) => h("span", {class: q(cls)}, ...kids);
  // label 이 pic.hit 과 같으면 테두리와 손 모양 화살표를 붙인다
  const mark = (label, node) => {
    if (left && label === pic.hit) { left = 0; node.classList.add("q-hit"); node.append(svgEl("svg", {viewBox: "0 0 24 24", class: "q-cur"}, svgEl("path", {d: "M5 2l14 11h-7l4 8-3 1.5-4-8-4 5z"}))); }
    return node;
  };
  // **굵게** 와 [1] 인용 번호만 알아본다
  const rich = t => t.split(/(\*\*[^*]+\*\*|\[\d\])/).filter(Boolean).map(x => x.startsWith("**") ? h("b", {}, x.slice(2, -2)) : /^\[\d\]$/.test(x) ? mark(x, s("cite", x.slice(1, -1))) : x);
  const ext = name => (/\.([a-z]{2,4})$/i.exec(name) || [0, "파일"])[1].toLowerCase();
  const file = (name, meta) => mark(name, s("fc", s("fx x-" + ext(name), ext(name).toUpperCase()), s("fn", h("b", {}, name), meta ? h("small", {}, meta) : null)));
  const table = rows => s("tw", h("table", {}, h("tr", {}, ...rows[0].map(t => h("th", {}, ...rich(t)))), ...rows.slice(1).map(r => h("tr", {}, ...r.map(t => h("td", {}, ...rich(t)))))));
  const block = b => typeof b === "string" ? mark(b, s("tx", ...rich(b)))
    : b.table ? table(b.table)
    : b.file ? file(b.file[0], b.file[1])
    : b.list ? s("ls", ...b.list.map((t, i) => mark(t, s("li", s("no", b.num ? i + 1 + "." : "•"), s("", ...rich(t))))))
    : b.did ? s("did", picIcon("check"), b.did)
    : b.src ? s("srcs", ...b.src.map(t => mark(t, s("src", picIcon("globe"), t))))
    : null;
  const talk = msgs => s("talk", ...msgs.map(([who, ...bs]) => who === "me"
    ? s("m me", bs[1] ? file(bs[1]) : null, mark(bs[0], s("bub", ...rich(bs[0]))))
    : who === "note" ? s("m note", mark(bs[0], s("", bs[0])))
    : s("m ai", ...bs.map(block), s("acts", picIcon("copy"), mark("좋아요", s("ac", picIcon("like"))), mark("싫어요", s("ac", picIcon("dislike"))), picIcon("redo")))));
  // 펼쳐진 목록. 항목: "이름" | ["이름", "설명"] | null(구분선). 이름 앞의 ✓ 는 고른 것, 뒤의 › 는 더 펼쳐지는 것
  const menu = m => { const icons = m.items.some(it => it && picIconName([].concat(it)[0])); return s("menu", m.head ? s("mh", m.head) : null, ...m.items.map(it => {
    if (it == null) return s("sep");
    const [name, desc] = Array.isArray(it) ? it : [it], on = name.startsWith("✓ "), more = name.endsWith(" ›"), plain = name.replace(/^✓ | ›$/g, "");
    return mark(plain, s("mi", icons ? picIconOf(plain) : null, s("", plain, desc ? h("small", {}, desc) : null), on ? s("ok", picIcon("check")) : more ? s("ok", "›") : null));
  })); };
  const input = () => {
    const m = pic.menu, model = pic.model || app.model, at = m && m.at;
    return s("ibx", m && at !== "top" ? s("mpos" + (at === "model" ? " right" : ""), menu(m)) : null,
      mark("입력창", s("ib", pic.files ? s("fl", ...pic.files.map(f => file(f))) : null, s("it" + (pic.input ? "" : " ph"), ...(pic.input ? [pic.input, s("caret")] : [app.ph])),
        s("tools", mark("+", s("rb" + (at === "+" ? " open" : ""), picIcon("plus"))), ...(pic.chips || []).map(c => mark(c, s("chip" + (at === c ? " open" : ""), picIconOf(c), c))), s("gap"),
          model ? mark(model, s("md" + (at === "model" ? " open" : ""), model, " ▾")) : null, s("mic", picIcon("mic")), mark("보내기", s("send", picIcon(pic.input ? "up" : tool === "chatgpt" ? "wave" : "up")))))));
  };
  const nav = () => {
    const names = pic.nav || app.nav, recent = pic.recent || PIC_RECENT;
    if (left && (names.includes(pic.hit) || recent.includes(pic.hit))) box.classList.add("navhit");
    return s("nav", s("brand", app.name, picIcon("panel")), ...names.map(t => mark(t, s("ni" + (t === pic.on ? " on" : ""), picIconOf(t), s("", t)))),
      s("nh", "최근"), ...recent.map(t => mark(t, s("ni rc", t))), s("me2", s("av", "나"), "내 계정"));
  };
  const win = (...kids) => [s("bar", s("dots", h("i", {}), h("i", {}), h("i", {})), s("url", pic.where || app.url)), s("body", ...kids)];
  const btn = (t, main) => mark(t, s("btn" + (main ? " main" : ""), t));
  const paper = bs => bs.map(b => typeof b !== "string" ? block(b) : b.startsWith("# ") ? mark(b.slice(2), s("h1", b.slice(2))) : b.startsWith("## ") ? mark(b.slice(3), s("h2", b.slice(3)))
    : b.startsWith("- ") ? mark(b.slice(2), s("li", s("no", "•"), s("", ...rich(b.slice(2))))) : block(b));
  const box = h("div", {class: `scr s-${tool} k-${pic.k}`});
  const draw = {
    app: () => win(nav(), s("main", s("top", pic.title ? mark(pic.title, s("tt", pic.title)) : null, s("gap"), pic.badge ? mark(pic.badge, s("badge", picIconOf(pic.badge), pic.badge)) : null, pic.more ? mark("•••", s("dts", "•••")) : null),
      pic.menu && pic.menu.at === "top" ? s("mpos right", menu(pic.menu)) : null,
      pic.msgs ? talk(pic.msgs) : s("hello", pic.hello || app.hello), input())),
    page: () => win(nav(), s("main pg", s("ph1", mark(pic.title, s("pt", pic.title)), s("gap"), pic.btn ? btn(pic.btn, true) : null), pic.desc ? s("pd", pic.desc) : null,
      pic.tabs ? s("tabs", ...pic.tabs.map((t, i) => mark(t, s("tab" + (i === (pic.tab || 0) ? " on" : ""), t)))) : null,
      pic.find ? s("find", picIcon("search"), pic.find) : null,
      pic.menu ? s("mpos right", menu(pic.menu)) : null,
      pic.cards ? s("grid", ...pic.cards.map(([name, desc, act]) => mark(name, s("pc", s("pci", picIconOf(name)), h("b", {}, name), h("small", {}, desc), act ? btn(act) : null)))) : null,
      pic.rows ? s("rows", ...pic.rows.map(([name, desc, val]) => mark(name, s("pr", picIconOf(name), s("", h("b", {}, name), desc ? h("small", {}, desc) : null), val ? s("v", val) : null)))) : null)),
    set: () => win(s("set", s("stabs", ...pic.tabs.map(t => mark(t, s("ni" + (t === pic.on ? " on" : ""), picIconOf(t), s("", t))))),
      s("sbody", s("sh", pic.on), ...pic.rows.map(([name, desc, v]) => mark(name, s("sr", s("", h("b", {}, name), desc ? h("small", {}, desc) : null),
        typeof v === "boolean" ? s("sw" + (v ? " on" : ""), h("em", {}, v ? "켬" : "끔"), h("i", {})) : /^\d+%$/.test(v || "") ? s("pb", h("i", {style: {width: v}}), h("em", {}, v + " 사용")) : v ? s("sel", v, " ▾") : null)))))),
    form: () => win(s("dim", s("dlg", s("dt", pic.title, s("gap"), s("x", "✕")), pic.desc ? s("pd", pic.desc) : null,
      ...pic.fields.map(([name, v]) => mark(name, s("fd", h("small", {}, name), Array.isArray(v) ? s("rs", ...v.map(([n, d, on]) => mark(n, s("ro" + (on ? " on" : ""), h("i", {}), s("", h("b", {}, n), d ? h("small", {}, d) : null)))))
        : s("inp" + (v.length > 40 ? " big" : ""), v)))),
      s("dbs", pic.cancel === false ? null : s("btn", "취소"), btn(pic.btn, true))))),
    sheet: () => [s("bar x", s("dots", h("i", {}), h("i", {}), h("i", {})), s("url", pic.name)), s("fxb", s("cell", pic.at || "A1"), h("em", {}, "fx"), mark(pic.fx || "", s("ff", pic.fx || ""))),
      s("tw", h("table", {}, h("tr", {}, h("th", {}), ...pic.rows[0].map((_, i) => h("th", {}, "ABCDEFGH"[i]))), ...pic.rows.map((r, i) => h("tr", {class: i === 0 && !pic.bad ? "q-hd" : null}, h("th", {}, String(i + 1)),
        ...r.map((t, j) => { const id = "ABCDEFGH"[j] + (i + 1); return mark(id, h("td", {class: q((id === pic.at ? "at" : "") + (/^[\d,.]+$/.test(t) ? " num" : "") + (pic.bad && !t ? " no" : ""))}, t)); }))))),
      s("tabsx", s("on", pic.tab || "Sheet1"), pic.bad ? s("warn", "이대로는 AI 가 헷갈립니다") : null)],
    doc: () => [s("bar x", s("dots", h("i", {}), h("i", {}), h("i", {})), s("url", pic.name), s("gap"), pic.btn ? btn(pic.btn) : null), s("paper", s("sheet1", ...paper(pic.blocks)))],
    term: () => [s("bar x", s("dots", h("i", {}), h("i", {}), h("i", {})), s("url", pic.title || "Claude Code — 내 프로젝트")), s("tm", ...pic.lines.map(([d, t]) => mark(t, s("l " + d, s("pf", {in: "❯", tool: "●", sub: "⎿", add: "+", del: "-", pick: "❯", opt: " "}[d] || ""), s("", t))))),
      pic.input != null ? s("tin", s("pf", "❯"), mark("입력창", s("", pic.input, s("caret")))) : null],
    vs: () => [["no", "이렇게 쓰면", pic.a], ["yes", "이렇게 바꾸면", pic.b]].map(([c, label, [ask, ...bs]]) => s("side " + c, s("vh", c === "no" ? "✕ " + label : "○ " + label), s("talk", s("m me", mark(ask, s("bub", ...rich(ask)))), s("m ai", ...bs.map(block))))),
    cards: () => pic.items.map(([icon, name, desc, ex]) => mark(name, s("cd", s("ci", picIcon(icon)), h("b", {}, name), s("", desc), ex ? h("small", {}, "예: " + ex) : null))),
    meter: () => [pic.unit ? s("mu", pic.unit) : null, ...pic.items.map(([name, n, desc]) => mark(name, s("mt", h("b", {}, name), s("mb", ...[1, 2, 3, 4, 5].map(i => h("i", {class: i <= n ? "q-on" : null}))), h("small", {}, desc))))],
    tree: () => [s("bar x", s("dots", h("i", {}), h("i", {}), h("i", {})), s("url", pic.name)), s("tr", ...pic.items.map(([depth, name, desc]) => mark(name, h("span", {class: "q-tn", style: {paddingLeft: 14 + depth * 22 + "px"}}, picIcon(name.endsWith("/") ? "folder" : "book"), h("b", {}, name), desc ? h("small", {}, desc) : null))))],
    nb: () => win(s("nbx" + (pic.view ? " vw" : pic.studio ? " st" : ""),
      s("pn src1", s("pnh", "소스"), pic.view ? s("vd", h("b", {}, pic.view.name), ...pic.view.lines.map(t => mark(t, s("vl" + (t === pic.view.on ? " on" : ""), t))))
        : s("sl", s("btn", "+ 소스 추가"), ...pic.sources.map(([name, on]) => mark(name, s("so", s("fx x-" + ext(name), ext(name).toUpperCase()), s("", name), s("ck" + (on ? " on" : ""), on ? picIcon("check") : null)))))),
      s("pn ch1", s("pnh", "채팅"), pic.msgs ? talk(pic.msgs) : s("hello", "소스를 고르고 질문해 보세요"), input()),
      pic.studio ? s("pn st1", s("pnh", "스튜디오"), s("sg", ...pic.studio.map(t => mark(t, s("sb", picIconOf(t), t)))), pic.menu2 ? menu(pic.menu2) : null, pic.audio ? mark("재생", s("au", s("rb", picIcon("play")), s("", h("b", {}, pic.audio[0]), h("small", {}, pic.audio[1])))) : null) : null)),
  }[pic.k];
  if (!draw) return null;
  box.append(...draw().filter(Boolean));
  return box;
}
// 그림을 볼 수 없는 분께 읽어 줄 말: 장면에 든 글을 차례대로 잇는다
function tipPicAlt(pic) {
  const out = [], KEY = {me: "나", ai: "AI"};
  const walk = v => {
    if (typeof v === "string") { if (v.trim() && !out.includes(v)) out.push(v.replace(/\*\*/g, "")); }
    else if (typeof v === "boolean") out.push(v ? "켬" : "끔");
    else if (Array.isArray(v)) { if (KEY[v[0]]) { out.push(KEY[v[0]] + ": " + String(typeof v[1] === "string" ? v[1] : "").replace(/\*\*/g, "")); v.slice(typeof v[1] === "string" ? 2 : 1).forEach(walk); } else v.forEach(walk); }
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  if (pic.k === "vs") { out.push("이렇게 쓰면: " + pic.a[0]); walk(pic.a.slice(1)); out.push("이렇게 바꾸면: " + pic.b[0]); walk(pic.b.slice(1)); }
  else if (pic.k === "meter" ) for (const [n, v, d] of pic.items) out.push(`${n}: 다섯 칸 중 ${v}칸, ${d}`);
  else for (const [k, v] of Object.entries(pic)) if (!["k", "hit", "cap", "tab", "at", "bad", "more", "cancel"].includes(k)) walk(v);
  return "다시 그린 예시 화면. " + out.join(". ").slice(0, 900) + (pic.hit ? `. 표시한 곳: ${pic.hit}` : "");
}
function tipFigure(pic, tool) {
  const el = tipPic(pic, tool);
  return el ? h("figure", {}, h("div", {role: "img", "aria-label": tipPicAlt(pic)}, el), pic.cap ? h("figcaption", {}, pic.cap) : null) : null;
}

const tipTags = (t, level) => h("span", {class: "tip-tags"}, level ? h("span", {class: "lv " + t.level}, TIP_LEVEL[t.level][0]) : null, h("span", {class: "topic"}, tipTool(t.tool).name), h("span", {class: "area"}, TIP_TOPIC[t.topic]));
function tipRow(t) {
  const link = h("a", {href: "#t-" + t.id}, t.title), more = h("span", {class: "tip-more"}, `그림 ${t.steps.length}장으로 따라 하기`);
  return tipUi.look === "box"
    ? h("li", {class: "card tip-box"}, h("div", {class: "tip-thumb", "aria-hidden": "true"}, tipPic((t.steps.find(x => x.pic.k !== "vs" && x.pic.k !== "form") || t.steps[0]).pic, t.tool)), tipTags(t), h("h4", {}, link), h("p", {}, t.body), more)
    : h("li", {class: "tip-line"}, h("div", {}, h("h4", {}, link), h("p", {}, t.body)), tipTags(t), more);
}
function tipHit(t, over = {}) {
  const f = {...tipUi, ...over}, q = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  const text = [t.title, t.body, t.conditions, t.when, t.result, ...t.steps.flatMap(s => [s.title, s.text, s.note, s.copy]), tipTool(t.tool).name, t.tool, TIP_TOPIC[t.topic]].join(" ").toLowerCase();
  return (f.tool === "all" || t.tool === f.tool) && (f.level === "all" || t.level === f.level) && (f.topic === "all" || t.topic === f.topic) && q.every(w => text.includes(w));
}
function tipWait() {   // 아직 못 읽었을 때 보여 줄 말
  return tipState === "loading" ? h("p", {class: "empty"}, "팁을 불러오는 중입니다.")
    : h("p", {class: "empty"}, "팁을 불러오지 못했습니다. ", h("button", {type: "button", class: "ghost", onclick: () => { loadTips(); route(); }}, "다시 시도"));
}
function renderTips() {
  const list = $("tips-list"), ready = tipState === "ok";
  for (const id of ["tips-tools", "tips-levels", "tips-bar"]) $(id).hidden = !ready;
  $("tips-intro").hidden = true;
  if (!ready) { $("tips-count").textContent = ""; list.replaceChildren(tipWait()); return; }
  const n = over => tipDoc.tips.filter(t => tipHit(t, over)).length;
  const go = (tool, level) => { const to = tipsHash(tool, level); if (location.hash === to) route(); else location.hash = to; };
  // 단추를 새로 그리므로, 키보드로 누른 단추 자리에 포커스를 돌려놓는다
  const box = document.activeElement && document.activeElement.closest("#tips-tools,#tips-levels,#tips-look");
  const at = box ? [...box.children].indexOf(document.activeElement) : -1;
  const btn = (on, label, act) => h("button", {type: "button", "aria-pressed": String(on), onclick: act}, label);
  $("tips-tools").replaceChildren(btn(tipUi.tool === "all", `전체 ${n({tool: "all"})}`, () => go("all", tipUi.level)),
    ...tipDoc.tools.map(t => btn(tipUi.tool === t.id, `${t.name} ${n({tool: t.id})}`, () => go(t.id, tipUi.level))));
  $("tips-levels").replaceChildren(...["all", ...Object.keys(TIP_LEVEL)].map(k => btn(tipUi.level === k, `${k === "all" ? "모든 단계" : TIP_LEVEL[k][0]} ${n({level: k})}`, () => go(tipUi.tool, k))));
  $("tips-look").replaceChildren(...lookButtons(tipUi.look, k => {
    tipUi.look = k;
    try { localStorage.setItem(TIP_LOOK_KEY, k); } catch { /* 저장이 막힌 환경: 이번 방문 동안만 */ }
    renderTips();
  }));
  if (at >= 0 && box.children[at]) box.children[at].focus({preventScroll: true});
  const topics = Object.keys(TIP_TOPIC).filter(k => tipDoc.tips.some(t => t.topic === k));
  $("tips-topic").replaceChildren(h("option", {value: "all"}, "전체"), ...topics.map(k => h("option", {value: k}, `${TIP_TOPIC[k]} (${n({topic: k})})`)));
  $("tips-topic").value = tipUi.topic;
  if (tipUi.tool !== "all") { $("tips-intro").hidden = false; $("tips-intro").textContent = tipTool(tipUi.tool).intro; }
  const rows = tipDoc.tips.filter(t => tipHit(t));
  $("tips-count").textContent = `팁 ${rows.length}개`;
  if (!rows.length) { list.replaceChildren(h("p", {class: "empty"}, "조건에 맞는 팁이 없습니다. 검색어나 주제를 바꿔 보세요.")); return; }
  list.replaceChildren(...Object.entries(TIP_LEVEL).map(([k, [name, who]]) => [k, name, who, rows.filter(t => t.level === k)]).filter(g => g[3].length)
    .map(([k, name, who, g]) => h("section", {class: "tip-group"}, h("h3", {}, h("span", {class: "lv " + k}, name), ` ${g.length}개 `, h("small", {}, who)),
      h("ul", {class: tipUi.look === "box" ? "cards tips" : "tip-lines"}, ...g.map(tipRow)))));
}
function renderTip(t) {
  const view = $("view-tip"), back = h("a", {class: "back", href: lastTipsHash}, "← 팁 목록");
  if (!t) {
    view.replaceChildren(back, tipState === "ok" ? h("p", {class: "empty"}, "찾는 팁이 없거나 내려졌습니다. 목록에서 다른 팁을 골라 주세요.") : tipWait());
    return;
  }
  // 목록에서 고른 조건 안에서 이전·다음. 주소로 바로 들어와 조건에 안 맞으면 전체에서 찾는다
  const near = tipDoc.tips.filter(x => tipHit(x)), all = near.includes(t) ? near : tipDoc.tips, i = all.indexOf(t);
  const nav = (x, label, cls) => x ? h("a", {class: cls, href: "#t-" + x.id}, h("small", {}, label), x.title) : h("span", {});
  view.replaceChildren(back, h("article", {class: "tip-read"},
    tipTags(t, true), h("h2", {tabindex: "-1"}, t.title), h("p", {class: "lead"}, t.body),
    t.when || t.result ? h("dl", {class: "tip-why"}, t.when ? h("div", {}, h("dt", {}, "이럴 때 쓰세요"), h("dd", {}, t.when)) : null, t.result ? h("div", {}, h("dt", {}, "다 하면"), h("dd", {}, t.result)) : null) : null,
    t.conditions ? h("p", {class: "need"}, h("b", {}, "먼저 확인하세요 "), t.conditions) : null,
    h("ol", {class: "tip-steps"}, ...t.steps.map((s, k) => h("li", {},
      h("div", {class: "say"}, h("span", {class: "num", "aria-hidden": "true"}, String(k + 1)), s.title ? h("h3", {}, s.title) : null, h("p", {}, s.text),
        s.copy ? h("div", {class: "copy"}, h("pre", {}, s.copy), h("button", {type: "button", "aria-label": `${k + 1}단계 문장 복사`, onclick: () => copyText(s.copy, () => toast("복사했습니다. 입력창에 붙여 넣으세요."), () => toast("복사가 막혀 있습니다. 글을 길게 눌러 직접 복사하세요."))}, "복사")) : null,
        s.note ? h("p", {class: "tip-note"}, s.note) : null),
      tipFigure(s.pic, t.tool)))),
    h("p", {class: "org"}, "그림은 실제 화면을 본떠 다시 그린 예시이고, 대화 내용은 지어낸 것입니다. 업데이트나 요금제에 따라 모양과 메뉴 이름이 다를 수 있습니다."),
    h("p", {class: "org"}, h("b", {}, "공식 문서 "), ...t.sources.flatMap((s, k) => [k ? " · " : null, h("a", {href: s.url, target: "_blank", rel: "noopener noreferrer"}, s.title)])),
    h("div", {class: "row"}, h("button", {type: "button", class: "ghost", onclick: () => {
      const url = pageUrl("#t-" + t.id);
      copyText(url, () => toast("팁 주소를 복사했습니다."), () => toast("복사가 막혀 있습니다. " + url));
    }}, "이 팁 주소 복사")),
    h("nav", {class: "tip-nav", "aria-label": "다른 팁"}, nav(all[i - 1], "← 이전 팁", "prev"), nav(all[i + 1], "다음 팁 →", "nextt"))));
}
function renderTipToday() {   // 날짜로 고르므로 하루 동안 같은 팁이 나온다
  tipDay = todayKst();
  const box = $("tip-today");
  box.hidden = !tipDoc || !tipDoc.tips.length;
  if (box.hidden) return;
  const t = tipDoc.tips[dnum(todayKst()) % tipDoc.tips.length];
  $("tip-today-body").replaceChildren(h("p", {class: "org"}, tipTool(t.tool).name + " · " + TIP_LEVEL[t.level][0]),
    h("h3", {}, h("a", {href: "#t-" + t.id}, t.title)), h("p", {}, t.body), h("p", {}, h("a", {href: "#tips"}, "팁 모두 보기")));
}
function routeTips(hash) {
  const one = /^#t-([a-z][a-z0-9-]{2,50})$/.exec(hash);
  if (one) {
    const tip = tipDoc ? tipDoc.tips.find(t => t.id === one[1]) : null, moved = lastItemHash !== hash || curView !== "tip";
    show("tip"); lastItemHash = hash; renderTip(tip);
    if (moved) window.scrollTo(0, 0);
    const title = document.querySelector("#view-tip h2");
    if (title) title.focus({preventScroll: true});
    return true;
  }
  if (!/^#tips(-|$)/.test(hash)) return false;
  const parts = hash.slice(5).split("-").filter(Boolean);   // 예전 주소의 -quick, -deep 은 모르는 말이라 '모든 단계'가 된다
  tipUi.tool = (tipDoc && parts.find(p => tipTool(p))) || "all";
  tipUi.level = parts.find(p => Object.hasOwn(TIP_LEVEL, p)) || "all";
  if ($("tips-q").value !== tipUi.q) $("tips-q").value = tipUi.q;
  const ch = show("tips");
  renderTips(); lastTipsHash = lastListHash = hash;
  if (tipState !== "ok") { if (ch) tipsWaiting = {from: fromDetail}; return true; }   // 목록이 그려진 뒤에 떠난 자리로 되돌린다
  if (!ch && tipsWaiting) { fromDetail = tipsWaiting.from; settle(true); } else settle(ch);
  tipsWaiting = null;
  return true;
}

const VIEWS = ["home", "calendar", "map", "tips", "tip", "perks", "news", "article", "saved", "detail"], ITEM_VIEWS = ["detail", "tip", "article"];   // ITEM_VIEWS: 목록에서 하나를 연 화면
let curView = null, fromDetail = null;
const scrollMem = {};
function show(name) {
  const changed = curView !== name;
  if (changed && curView && !ITEM_VIEWS.includes(curView)) scrollMem[curView] = window.scrollY;
  fromDetail = ITEM_VIEWS.includes(curView) && !ITEM_VIEWS.includes(name) ? lastItemHash : null;
  curView = name;
  for (const v of VIEWS) $("view-" + v).hidden = v !== name;
  document.body.classList.toggle("in-detail", name === "detail");
  for (const a of document.querySelectorAll("[data-nav]")) {
    if (a.dataset.nav === ({tip: "tips", article: "news"}[name] || name)) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  return changed;
}
// 화면을 그린 뒤 스크롤: 상세에서 목록으로 돌아오면 떠난 자리로, 다른 화면에서 넘어오면 맨 위로.
function settle(changed) {
  if (ui.jump) { ui.jump = false; $("count").scrollIntoView({block: "start"}); return; }
  if (!changed) return;
  if (fromDetail) {
    window.scrollTo(0, scrollMem[curView] || 0);
    const link = document.querySelector(`#view-${curView} a[href="${fromDetail}"]`);
    if (link) link.focus({preventScroll: true});
  } else window.scrollTo(0, 0);
}
let lastItemHash = null;
function route() {
  const hash = location.hash;
  const m = /^#c-(c[0-9a-f]{10})$/.exec(hash);
  if (m) { show("detail"); lastItemHash = hash; renderDetail(m[1]); window.scrollTo(0, 0); return; }
  if (routeTips(hash) || routeNews(hash) || routePerks(hash)) return;
  if (hash === "#calendar") { const ch = show("calendar"); renderCalendar(); lastListHash = hash; settle(ch); return; }
  const mm = /^#map(?:-([a-z]{2,12}))?$/.exec(hash);
  if (mm) {
    if (mm[1] && REGION[mm[1]] && mm[1] !== ui.mapRegion) { ui.mapRegion = mm[1]; ui.mapArea = null; ui.mapGroup = null; }   // 모르는 시도 코드는 무시
    ui.mapPlace = null;
    const ch = show("map"); renderMapView(); lastListHash = hash; settle(ch); return;
  }
  const pm = /^#p-([a-z][a-z0-9-]{2,40})$/.exec(hash);
  if (pm) {
    const p = placeById(pm[1]);
    ui.mapPlace = p ? p.id : null; ui.mapMissing = !p; ui.mapGroup = null;
    if (p) ui.mapRegion = p.region;
    const ch = show("map"); renderMapView(); lastListHash = hash; settle(ch); return;
  }
  const imp = /^#s-((?:c[0-9a-f]{10}\.?){1,200})$/.exec(hash);
  if (hash === "#saved" || imp) { const ch = show("saved"); renderSaved(imp ? imp[1].split(".").filter(Boolean) : null); lastListHash = imp ? hash : "#saved"; settle(ch); return; }
  const f = readFilterHash(hash);
  buildRegionOptions(f ? f.region : null);
  if (f) {
    setSelect("f-region", f.region, defRegion()); setSelect("f-aud", f.aud, "all"); setSelect("f-status", f.status, "active"); setSelect("f-sort", f.sort, "due");
    setSelect("f-cost", f.cost, "all"); setSelect("f-fmt", f.fmt, "all");
    ui.topic = TOPIC[f.topic] ? f.topic : "all"; ui.sort = $("f-sort").value;
    const r = $("f-region").value;   // 고른 지역과 다른 지역의 동네가 주소에 있으면 버린다
    ui.area = f.area && (r === "all" || keyRegion(f.area) === r) ? f.area : null;
  } else {
    setSelect("f-region", defRegion(), "all"); setSelect("f-aud", "all"); setSelect("f-status", "active"); setSelect("f-sort", "due");
    setSelect("f-cost", "all"); setSelect("f-fmt", "all");
    ui.topic = "all"; ui.area = null; ui.sort = "due";
  }
  lastListHash = hash && f ? hash : "#";
  const ch = show("home");
  renderHello(); renderHomeRegion(); renderChips(); renderFilterCounts(); renderList();
  const r = $("f-region").value, mr = mapRegionFor(r !== "all" ? r : ui.area ? keyRegion(ui.area) : null);
  $("minimap-title").textContent = `${REGION[mr]} 동네 · 눌러서 거르기`;
  renderMap($("minimap"), mr, ui.area, k => { ui.area = k; navList(); });
  settle(ch);
}

// ---- 내 지역 (이 브라우저에만 저장, 로그인 없음) ----
function loadHome() {
  try { const v = localStorage.getItem(HOME_KEY); home = v === "all" || REGION[v] ? v : null; } catch { home = null; }
}
function setHome(v) {
  home = v; ui.homeOpen = false; ui.area = null; ui.mapRegion = null; ui.mapArea = null; ui.mapPlace = null; ui.mapGroup = null;
  try { localStorage.setItem(HOME_KEY, v); } catch { /* 저장이 막힌 환경: 이번 방문 동안만 */ }
  renderWeek();
  if ((location.hash || "#") === "#") route(); else location.hash = "#";
  toast(v === "all" ? "모든 지역의 공고를 보여 드려요." : `내 지역을 ${REGION[v]}${ro(REGION[v])} 정했어요. 다음에 와도 ${REGION[v]} 공고부터 보여 드려요.`);
  $("my-region").focus({preventScroll: true});
}
const pin = () => svgEl("svg", {viewBox: "0 0 24 24", "aria-hidden": "true"}, svgEl("path", {d: "M12 22s7-6.6 7-12a7 7 0 1 0-14 0c0 5.400 7 12 7 12zM12 12.500a2.500 2.500 0 1 1 0-5 2.500 2.500 0 0 1 0 5z"}));
const ro = w => { const k = (w.charCodeAt(w.length - 1) - 0xAC00) % 28; return k === 0 || k === 8 ? "로" : "으로"; };   // 받침이 없거나 ㄹ 이면 "로"
const homeName = () => !home ? "" : home === "all" ? "전체 지역" : REGION[home];
// 맨 위 지역 단추: 모든 화면에 보인다. 정했으면 채운 색, 아직이면 점선. 누르면 첫 화면의 고르는 칸을 연다.
// 휴대폰의 위쪽 메뉴: 공고를 읽기 전에도 열리도록 바로 연결한다
(() => {
  const top = document.querySelector(".top"), btn = $("menu-btn");
  const set = open => { top.classList.toggle("menu-open", open); btn.setAttribute("aria-expanded", String(open)); };
  btn.addEventListener("click", () => set(!top.classList.contains("menu-open")));
  $("top-nav").addEventListener("click", e => { if (e.target.closest("a")) set(false); });
  document.addEventListener("click", e => { if (!e.target.closest("#menu-btn,#top-nav")) set(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && top.classList.contains("menu-open")) { set(false); btn.focus(); } });
  addEventListener("hashchange", () => set(false));
})();
function renderMyRegion() {
  const b = $("my-region");
  b.hidden = !home && regionCounts().filter(([r]) => r !== "online").length < 2;
  b.className = "my-region" + (home ? "" : " unset");
  b.setAttribute("aria-label", home ? `내 지역 ${homeName()}, 바꾸기` : "내 지역 고르기, 아직 정하지 않음");
  b.replaceChildren(pin(), h("span", {}, homeName() || "지역 선택"));
}
function openRegionPicker() {
  ui.homeOpen = true;
  const focus = () => { window.scrollTo(0, 0); const b = document.querySelector("#home-region [aria-pressed=true]") || document.querySelector("#home-region button"); if (b) b.focus({preventScroll: true}); };
  if (curView === "home") { renderHomeRegion(); focus(); }
  else { window.addEventListener("hashchange", () => setTimeout(focus), {once: true}); location.hash = "#"; }
}
function renderHomeRegion() {
  const box = $("home-region"), list = regionCounts().filter(([r]) => r !== "online");
  box.hidden = list.length < 2 && !home;   // 지역이 하나뿐이면 물을 필요가 없다
  renderMyRegion();
  if (box.hidden) return;
  if (!home || ui.homeOpen) {
    const pick = (v, label) => h("button", {type: "button", "aria-pressed": String(home === v), onclick: () => setHome(v)}, label);
    box.classList.add("open");
    box.replaceChildren(...[
      h("p", {}, ...(home ? [`지금 내 지역은 ${homeName()}이에요. 어느 지역으로 바꿀까요?`] : [h("b", {class: "todo"}, "아직 지역을 정하지 않았어요"), " 고르면 그 지역 공고부터 보여 드려요. 로그인은 필요 없어요."])),
      h("div", {class: "choices", role: "group", "aria-label": "내 지역"},
        ...list.map(([r, n]) => pick(r, `${REGION[r]} ${n}`)), pick("all", "전체 지역")),
      home ? h("button", {type: "button", class: "ghost", onclick: () => { ui.homeOpen = false; renderHomeRegion(); }}, "닫기") : null].filter(Boolean));
    return;
  }
  box.classList.remove("open");
  box.replaceChildren(h("button", {type: "button", class: "region-now", onclick: openRegionPicker}, pin(), h("span", {}, "내 지역"), h("b", {}, homeName()), h("i", {}, "바꾸기")));
}

function renderMeta() {
  renderMyRegion();   // 첫 화면이 아닌 주소로 바로 들어와도 보이게
  const late = Date.now() > Date.parse(meta.delayed_after);
  const banner = $("banner");
  const partial = (meta.partial_sources || []).filter(s => !s.startsWith("(")).length, unfinished = (meta.partial_sources || []).length > partial;
  if (late) { banner.hidden = false; banner.textContent = `갱신이 늦어지고 있습니다. 마지막 갱신 ${fmtStamp(meta.generated_at)} — 접수 상태가 바뀌었을 수 있으니 원문을 확인하세요.`; }
  else if (partial) { banner.hidden = false; banner.textContent = `이번 갱신에서 기관 사이트 ${partial}곳을 열지 못했습니다. 그곳 공고는 지난번에 확인한 내용이니, 신청 전 원문을 한 번 더 확인하세요.`; }
  else if (unfinished) { banner.hidden = false; banner.textContent = "이번 갱신은 일부 지역만 확인했습니다. 나머지 공고는 지난번에 확인한 내용이니, 신청 전 원문을 한 번 더 확인하세요."; }
  $("foot").replaceChildren(...[
    h("p", {}, `사이트 갱신 ${fmtStamp(meta.generated_at)} · 자동 갱신 ${meta.schedule_text}`),
    h("p", {}, `공고 ${meta.course_count}건 · 규칙 버전 ${meta.rules_version} · 실행 ${meta.run_id || "-"}`),
    h("p", {}, "공고 내용의 권리는 각 기관에 있으며, 이 사이트는 요약과 짧은 근거 문장, 원문 링크를 제공합니다. 신청 전에 원문을 꼭 확인하세요."),
    h("details", {}, h("summary", {}, "개인정보와 저장되는 정보"),
      h("p", {}, "회원 가입, 광고, 방문 분석 도구가 없습니다. 찜 목록, 내 지역, 공고와 팁의 보기 모양은 이 브라우저에만 저장되고 운영자에게 전송되지 않습니다. 브라우저의 사이트 데이터를 지우면 함께 지워집니다."),
      h("p", {}, "사이트를 제공하는 회사는 보안을 위해 접속 IP 주소를 기록할 수 있고, 글꼴을 내려받을 때 글꼴 배포 서비스(jsDelivr)에 접속 정보가 전달됩니다.")),
    meta.report_url ? h("p", {}, h("a", {href: reportUrl("[정정·삭제 요청] ", "대상 공고나 화면:\n요청 내용과 이유:\n\n※ 누구나 볼 수 있는 게시판입니다. 개인정보는 적지 마세요."), target: "_blank", rel: "noopener noreferrer"}, "정정·삭제 요청")) : null].filter(Boolean));
}

async function start() {
  loadSaved(); loadHome();
  $("my-region").addEventListener("click", openRegionPicker);
  const get = p => fetch(DATA + p, {cache: "no-store"}).then(r => { if (!r.ok) throw new Error(p + " " + r.status); return r.json(); });
  try {
    let listing, shown = false;   // 소식·혜택은 받지 못해도(null) 공고 화면은 그대로 보인다. 2.5초 넘게 걸리면 먼저 그리고 나중에 채운다
    const extra = (p, put) => Promise.race([new Promise(r => setTimeout(r, 2500)), get(p).then(v => {
      put(Array.isArray(v) ? v : null);
      if (shown) { renderNews(); renderPerkRail(); if (["news", "article", "perks", "calendar"].includes(curView)) route(); }
    }).catch(() => {})]);
    news = perks = null;
    [meta, listing] = await Promise.all([get("data/meta.json"), get("data/courses.json"), extra("data/news.json", v => { news = v; }), extra("data/perks.json", v => { perks = v; })]);
    shown = true;
    if (!listing || !Array.isArray(listing.courses) || !listing.generated_at) throw new Error("courses format");
    courses = listing.courses; listStamp = listing.generated_at;
  } catch (err) {
    $("cards").replaceChildren(emptyItem("데이터를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요."));
    $("count").textContent = "";
    return;
  }
  renderMeta(); renderWeek(); renderNews(); renderPerkRail(); route(); loadTips();
  for (const id of ["f-region", "f-aud", "f-status", "f-cost", "f-fmt"]) $(id).addEventListener("change", () => {
    if (id === "f-region") ui.area = null;   // 지역을 바꾸면 동네 선택은 풀린다
    location.hash = filterHash();
  });
  $("f-area").addEventListener("change", e => { ui.area = e.target.value || null; navList(); });
  $("f-sort").addEventListener("change", () => { location.hash = filterHash(); });
  $("reset").addEventListener("click", () => {
    ui.q = ""; $("q").value = ""; ui.area = null; ui.topic = "all";
    setSelect("f-sort", "due");
    if ((location.hash || "#") === "#") route(); else location.hash = "#";
  });
  $("filters-toggle").addEventListener("click", e => {
    const open = $("filters").classList.toggle("open");
    e.currentTarget.setAttribute("aria-expanded", String(open));
  });
  $("saved-move").addEventListener("click", () => {
    const url = pageUrl("#s-" + [...saved].filter(id => courses.some(c => c.id === id)).join("."));
    const note = $("saved-move-note");
    copyText(url, () => { note.textContent = "주소를 복사했습니다. 다른 기기에서 이 주소를 열고 '내 찜에 합치기'를 누르세요."; },
      () => { note.textContent = "복사가 막혀 있습니다. 이 주소를 직접 옮기세요: " + url; });
  });
  $("skip").addEventListener("click", e => {   // 주소(#)를 바꾸지 않고 본문으로 포커스만 옮긴다
    e.preventDefault();
    const target = document.querySelector(".view:not([hidden]) h1, .view:not([hidden]) h2") || $("main");
    target.setAttribute("tabindex", "-1"); target.focus();
  });
  $("search").addEventListener("submit", e => {
    e.preventDefault(); ui.q = $("q").value.trim(); ui.area = null; ui.topic = "all";
    const target = readFilterHash(location.hash) ? filterHash() : "#";
    if ((location.hash || "#") !== target) location.hash = target; else route();
    $("cards").scrollIntoView({block: "start"});
  });
  renderCardLook();
  $("q").addEventListener("input", e => { if (!e.target.value) { ui.q = ""; if ($("view-home").hidden === false) { renderFilterCounts(); renderList(); } } });
  $("tips-topic").addEventListener("change", e => { tipUi.topic = e.target.value; renderTips(); });
  $("tips-q").addEventListener("input", e => { tipUi.q = e.target.value.trim(); renderTips(); });
  $("cal-prev").addEventListener("click", () => { const [y, m] = ui.calMonth.split("-").map(Number); ui.calMonth = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7); ui.calDay = null; renderCalendar(); });
  $("cal-next").addEventListener("click", () => { const [y, m] = ui.calMonth.split("-").map(Number); ui.calMonth = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7); ui.calDay = null; renderCalendar(); });
  $("share").addEventListener("click", async () => {
    const url = location.href.split("#")[0] + filterHash();
    try { await navigator.clipboard.writeText(url); $("count").textContent = "이 조건의 주소를 복사했습니다."; }
    catch { $("count").textContent = "복사가 막혀 있습니다. 주소창의 주소를 직접 복사하세요."; }
  });
  addEventListener("hashchange", route);
  // 열어 둔 채 날이 바뀌면 "오래된 내용" 표시와 오늘의 팁을 다시 그린다
  const newDay = () => { if (tipDoc && tipDay !== todayKst()) { renderTipToday(); if (curView === "tips") renderTips(); } if ($("hello").dataset.season !== seasonOf(todayKst())) renderHello(); perkTick(); };
  document.addEventListener("visibilitychange", () => { if (!document.hidden) newDay(); });
  setInterval(newDay, 60e3);
  addEventListener("claude:export", e => e.detail.setRows("#cards", courses.map(c => {
    const st = current(c);
    return {"상태": st.label, "형식": FORMAT[fmtOf(c)], "과정": c.title, "기관": c.organizer, "분야": topicsOf(c).map(t => TOPIC[t]).join(", "),
      "신청": period(c.application, "app"), "교육·행사": period(c.training), "지역": REGION[c.venue_region] || "", "동네": c.venue_area || "",
      "비용": costText(c), "원문": c.canonical_url};
  })));
}
start();
}
