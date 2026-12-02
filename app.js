"use strict";

// ============================================================================
// 01. HTML 요소 연결 및 앱 상태
// ============================================================================

const $ = (id) => document.getElementById(id);
const ui = Object.fromEntries(
  [
    "experience",
    "benchImage",
    "plaqueImage",
    "viewImage",
    "missingImage",
    "arrivalNumber",
    "arrivalControls",
    "seatedControls",
    "seatButton",
    "standButton",
    "randomButton",
    "mix",
    "plaquePercent",
    "conversationPercent",
    "master",
    "volumeValue",
    "volumeButton",
    "volumePanel",
    "muteButton",
    "audioStatus",
    "retryAudio",
    "infoButton",
    "siteInfo",
    "benchInfoButton",
    "benchInfoPanel",
    "languageButton",
  ].map((id) => [id, $(id)]),
);
const roles = ["plaque", "conversation", "ambience"];
let current; // 현재 벤치 데이터
let seated = false; // 앉기 전 / 후 상태
let generation = 0; // 벤치를 바꿨을 때 이전 비동기 응답 무시
let imageState = {}; // 사진별 로딩 상태
let deck = []; // 중복 없는 랜덤 방문 순서
let graph = null; // Web Audio 공통 연결 구조
let tracks = {}; // 현재 재생 중인 오디오 트랙
let lastVolume = 75; // 음소거 전 마지막 볼륨
let firstInteraction = true; // 첫 배경 클릭에서 자동재생 재시도
const metadataCache = new Map();

// ============================================================================
// 02. 랜덤 벤치 선택
// ============================================================================

function refillDeck() {
  deck = BENCHES.slice();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  if (deck.length > 1 && deck[0].id === current?.id)
    [deck[0], deck[1]] = [deck[1], deck[0]];
}
function nextBench() {
  if (!deck.length) refillDeck();
  selectBench(deck.shift());
}

// ============================================================================
// 03. 사진 로딩 및 누락 안내
// ============================================================================

function setImage(el, path, key, token) {
  el.removeAttribute("src");
  imageState[key] = "loading";
  const probe = new Image();
  probe.onload = () => {
    if (token !== generation) return;
    el.src = path;
    imageState[key] = "ready";
    showImageStatus();
  };
  probe.onerror = () => {
    if (token !== generation) return;
    imageState[key] = "missing";
    showImageStatus();
  };
  probe.src = path;
}
function showImageStatus() {
  const active = seated ? ["plaque", "view"] : ["bench"];
  const missing = active.filter((k) => imageState[k] === "missing");
  ui.missingImage.hidden = missing.length !== active.length;
}

// ============================================================================
// 04. 화면 상태 전환 — 벤치 선택 / 앉기 / 일어서기
// ============================================================================

function selectBench(bench) {
  toggleBenchInfo(false);
  generation++;
  stopTracks();
  current = bench;
  seated = false;
  imageState = {};
  ui.experience.dataset.state = "arrival";
  ui.arrivalControls.hidden = false;
  ui.seatedControls.hidden = true;
  ui.arrivalNumber.textContent = `MEMORIAL BENCH / ${bench.id}`;
  ui.mix.value = 50;
  updateMix();
  setStatus("");
  setImage(ui.benchImage, bench.images[0], "bench", generation);
  setImage(ui.plaqueImage, bench.images[1], "plaque", generation);
  setImage(ui.viewImage, bench.images[2], "view", generation);
  showImageStatus();
  startAudio();
}

function takeSeat() {
  if (seated) return;
  seated = true;
  ui.mix.value = 50;
  updateMix();
  ui.experience.dataset.state = "seated";
  ui.arrivalControls.hidden = true;
  ui.seatedControls.hidden = false;
  showImageStatus();
  startAudio();
}
function leaveSeat() {
  toggleBenchInfo(false);
  seated = false;

  // 명패와 대화만 정지하고 ambience는 끊지 않음.
  stopTracks(["plaque", "conversation"]);

  // 기존 화면 전환 기능 유지
  ui.experience.dataset.state = "arrival";
  ui.arrivalControls.hidden = false;
  ui.seatedControls.hidden = true;
  ui.mix.value = 50;
  updateMix();
  setStatus("");
  showImageStatus();
  ui.seatButton.focus({ preventScroll: true });
}

// ============================================================================
// 05. 믹스 슬라이더 — 이미지 디졸브 + 좌우 오디오 비율
// ============================================================================

function updateMix() {
  const t = Number(ui.mix.value) / 100;
  // 풍경은 불투명하게 유지하고 명패의 투명도만 바꿔 선형 디졸브.
  // 두 레이어를 동시에 투명하게 만들면 배경이 비쳐 보임.
  ui.plaqueImage.style.opacity = String(1 - t);
  ui.viewImage.style.opacity = "1";
  ui.plaquePercent.textContent = `${100 - Number(ui.mix.value)}%`;
  ui.conversationPercent.textContent = `${ui.mix.value}%`;
  if (tracks.plaque) smooth(tracks.plaque.gain.gain, 1 - t);
  if (tracks.conversation) smooth(tracks.conversation.gain.gain, t);
}

// ============================================================================
// 06. Web Audio — 연결 / 재생 / 정지 / 오류 안내
// ============================================================================

function smooth(param, value) {
  const now = graph.ctx.currentTime;
  param.cancelScheduledValues(now);
  param.setTargetAtTime(value, now, 0.025);
}
function createGraph() {
  if (graph) return graph;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) throw new Error("Web Audio is not supported in this browser.");
  const ctx = new AudioCtx();
  const master = ctx.createGain();
  master.gain.value = Number(ui.master.value) / 100;
  // 세 트랙이 합쳐질 때 클리핑을 줄이기 위한 고정 헤드룸.
  const headroom = ctx.createGain();
  headroom.gain.value = 0.55;
  master.connect(headroom).connect(ctx.destination);
  graph = { ctx, master };
  return graph;
}
function makeTrack(role, path) {
  const { ctx, master } = graph;
  const el = new Audio();
  el.preload = "auto";
  el.loop = true;
  const source = ctx.createMediaElementSource(el);
  // 스테레오 원본도 모노로 변환하여 좌/우 채널을 정확히 분리.
  const gain = ctx.createGain();
  gain.channelCount = 1;
  gain.channelCountMode = "explicit";
  gain.channelInterpretation = "speakers";
  const pan = ctx.createStereoPanner();
  pan.pan.value = role === "plaque" ? -1 : role === "conversation" ? 1 : 0;
  gain.gain.value =
    role === "plaque"
      ? 1 - Number(ui.mix.value) / 100
      : role === "conversation"
        ? Number(ui.mix.value) / 100
        : 0.7;
  source.connect(gain).connect(pan).connect(master);
  const track = { el, source, gain, pan, error: false, blocked: false };
  el.addEventListener("error", () => {
    if (tracks[role] !== track) return;
    track.error = true;
    refreshAudioStatus();
  });
  el.src = path;
  return track;
}
// 지정한 트랙만 정리. 인수가 없으면 모든 트랙을 정지.
function stopTracks(activeRoles = roles) {
  for (const role of activeRoles) {
    const track = tracks[role];
    if (!track) continue;

    // 이벤트가 발생하기 전에 등록 해제하여 이전 트랙의 오류를 무시.
    delete tracks[role];
    track.el.pause();
    track.el.removeAttribute("src");
    track.el.load();
    track.source.disconnect();
    track.gain.disconnect();
    track.pan.disconnect();
  }
}
function setStatus(message, retry = false) {
  ui.audioStatus.textContent = message;
  ui.audioStatus.hidden = !message;
  ui.retryAudio.hidden = !retry;
}
function refreshAudioStatus() {
  const errors = roles.filter((r) => tracks[r]?.error);
  const blocked =
    roles.some((r) => tracks[r]?.blocked) || graph?.ctx.state === "suspended";
  const parts = [];
  // 파일 누락은 화면에 표시하지 않고 개발자 콘솔에만 출력.
  if (errors.length) {
    console.warn(`Audio file unavailable: ${errors.join(", ")}.`);
  }
  if (blocked) parts.push("Sound is paused. Tap resume sound.");
  setStatus(parts.join(" "), Boolean(blocked));
}
async function playTracks() {
  const token = generation;
  const active = Object.entries(tracks);
  // 사용자 제스처에서 resume과 play를 await 전에 호출.
  const resume = graph.ctx.resume().catch(() => {});
  const playing = active.map(([role, track]) => {
    if (track.error) return Promise.resolve();
    track.blocked = false;
    return track.el.play().catch((err) => {
      if (token !== generation || tracks[role] !== track) return;
      if (err.name === "NotAllowedError" || err.name === "AbortError")
        track.blocked = true;
      else track.error = true;
    });
  });
  await Promise.allSettled([resume, ...playing]);
  if (
    token === generation &&
    active.some(([role, track]) => tracks[role] === track)
  ) {
    refreshAudioStatus();
  }
}
function startAudio() {
  try {
    createGraph();

    const activeRoles = seated ? roles : ["ambience"];

    for (const role of activeRoles) {
      if (!tracks[role]) {
        tracks[role] = makeTrack(role, current.audio[role]);
      }
    }

    updateMix();
    void playTracks();
  } catch (err) {
    setStatus(err.message || "Unable to start audio.", true);
  }
}

function unlockAudio(e) {
  if (!ui.siteInfo.hidden) return;
  if (!current || seated || !firstInteraction) return;

  if (e.target.closest?.("button, a, input")) return;

  firstInteraction = false;

  stopTracks();
  startAudio();
}

// ============================================================================
// 07. 마스터 볼륨 및 팝업
// ============================================================================

function updateMaster() {
  const v = Number(ui.master.value);
  // 슬라이더 검은색 채우기
  ui.master.parentElement.style.setProperty("--volume", `${v}%`);

  ui.volumeValue.textContent = `${v}%`;
  ui.muteButton.textContent = v === 0 ? "unmute" : "mute";

  // 볼륨에 따라 SVG 아이콘 변경
  ui.volumeButton.querySelector(".ui-icon").src =
    v === 0 ? "assets/icons/mute.svg" : "assets/icons/volume.svg";

  if (graph) smooth(graph.master.gain, v / 100);
  if (v > 0) lastVolume = v;
}
function toggleVolume(force) {
  const open = typeof force === "boolean" ? force : ui.volumePanel.hidden;
  ui.volumePanel.hidden = !open;
  ui.volumeButton.setAttribute("aria-expanded", String(open));
}

// ============================================================================
// 08. 벤치 정보 — 링크 / OpenBenches API / 패널 표시
// ============================================================================

const validText = (value) =>
  typeof value === "string" && value.trim() ? value.trim() : null;
// 패널 내부에서만 정보 항목을 찾음. 기존 dialog와 분리.
const infoField = (id) => ui.benchInfoPanel.querySelector(`#${id}`);

function setInfoText(id, text) {
  const el = infoField(id);
  if (el) el.textContent = text;
}

// 주소 및 좌표를 Google Maps 링크로 표시
function setMapLink(id, text, query) {
  const el = infoField(id);
  if (!el) return;

  el.textContent = text;

  if (!query) return;

  const link = document.createElement("a");

  link.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = text;

  el.replaceChildren(link);
}

// 실제 출처 URL만 링크로 표시. 값이 없으면 안내 문구를 표시.
function renderSource(id, url) {
  const el = infoField(id);
  if (!el) return;
  const missing = "Source not entered";
  el.textContent = missing;
  if (el.tagName === "A") el.removeAttribute("href");
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) return;
    const link = el.tagName === "A" ? el : document.createElement("a");
    link.href = parsed.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = url;
    if (link !== el) el.replaceChildren(link);
  } catch {
    if (el.tagName === "A") el.removeAttribute("href");
  }
}

// 로컬 데이터 우선, 없는 항목은 OpenBenches API로 보완.
function renderInfo(bench, remote, status = "") {
  const data = remote || {};
  const unavailable = "Not available";
  setInfoText("benchInfoTitle", `Memorial bench ${bench.id}`);
  setInfoText("infoStatus", status);
  // 주소 — Google Maps 주소 검색
  const address = validText(bench.address) || validText(data.address);

  setMapLink("address", address || unavailable, address);

  // 위도, 경도 — Google Maps 좌표 검색
  const lat = bench.latitude ?? data.latitude;
  const lon = bench.longitude ?? data.longitude;

  const coordinates =
    Number.isFinite(lat) && Number.isFinite(lon)
      ? `${lat.toFixed(6)}, ${lon.toFixed(6)}`
      : null;

  setMapLink("coordinates", coordinates || unavailable, coordinates);
  setInfoText(
    "inscription",
    validText(bench.inscription) || data.inscription || unavailable,
  );

  renderSource("benchSource", bench.benchSource);
  renderSource("ambienceSource", bench.soundSources?.ambience);
  renderSource("conversationSource", bench.soundSources?.conversation);
  // 선택 항목: HTML에 추가하면 명패 음원 출처와 사진 크레딧도 표시.
  renderSource("plaqueSource", bench.soundSources?.plaque);
  setInfoText(
    "imageCredits",
    validText(bench.imageCredits) || data.credits || unavailable,
  );
}

async function getMetadata(id) {
  if (metadataCache.has(id)) return metadataCache.get(id);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(
      `https://openbenches.org/api/bench/${id}?truncated=false&media=true`,
      { signal: ctrl.signal },
    );
    if (!res.ok) throw Error("API unavailable");
    const json = await res.json();
    const feature =
      json.features?.find((f) => String(f.id) === String(id)) ||
      json.features?.[0];
    if (!feature) throw Error("Bench unavailable");
    const p = feature.properties || {},
      [longitude, latitude] = feature.geometry?.coordinates || [];
    const credits = Array.isArray(p.media)
      ? p.media
          .map((m) =>
            [m.media_type, m.username, m.licence].filter(Boolean).join(" / "),
          )
          .filter(Boolean)
          .join("\n")
      : "";
    const result = {
      latitude,
      longitude,
      inscription: validText(p.popupContent) || validText(p.inscription),
      address: validText(p.address),
      credits: credits
        ? `OpenBenches source media (verify against your local files):\n${credits}`
        : "",
    };
    metadataCache.set(id, result);
    return result;
  } finally {
    clearTimeout(timer);
  }
}
async function showInfo() {
  if (!current || ui.benchInfoPanel.hidden) return;
  const bench = current;
  const token = generation;
  const isActive = () => token === generation && !ui.benchInfoPanel.hidden;
  // 패널을 먼저 열고 로컬 정보를 바로 표시. API 응답을 기다리지 않음.
  renderInfo(bench, metadataCache.get(bench.id), "");
  try {
    const data = await getMetadata(bench.id);
    if (isActive()) renderInfo(bench, data);
  } catch (error) {
    if (isActive()) {
      console.warn("OpenBenches information unavailable:", bench.id, error);
      renderInfo(bench, null);
    }
  }
}

// 패널 열기 / 닫기. 재생 중인 오디오는 변경하지 않음.
function toggleBenchInfo(open = ui.benchInfoPanel.hidden) {
  if (open) toggleVolume(false);
  ui.benchInfoPanel.hidden = !open;
  ui.benchInfoButton.setAttribute("aria-expanded", String(open));
  const label = ui.benchInfoButton.querySelector("[data-en][data-ko]");
  if (label) {
    label.dataset.en = open ? "Hide Bench" : "Show Bench";
    label.dataset.ko = open ? "벤치 정보 닫기" : "벤치 정보 보기";
    label.textContent = label.dataset[currentLanguage];
  } else {
    // 텍스트 span이 없는 경우에도 아이콘을 삭제하지 않고 문구 변경.
    const textNode = Array.from(ui.benchInfoButton.childNodes).find(
      (node) => node.nodeType === 3 && node.textContent.trim(),
    );
    const text =
      currentLanguage === "ko"
        ? open
          ? "벤치 정보 닫기"
          : "벤치 정보 보기"
        : open
          ? "Hide Bench"
          : "Show Bench";
    if (textNode) textNode.textContent = text + " ";
    else ui.benchInfoButton.prepend(document.createTextNode(text + " "));
  }
  if (open) void showInfo();
}

// ============================================================================
// 웹사이트 전체 화면 정보뷰
// ============================================================================

function toggleSiteInfo(open = ui.siteInfo.hidden) {
  // 볼륨 팝업 닫기
  toggleVolume(false);

  // 정보뷰 표시 여부
  ui.siteInfo.hidden = !open;

  // CSS에서 사용할 화면 상태
  ui.experience.dataset.siteInfo = open ? "open" : "closed";

  // 버튼 접근성 상태
  ui.infoButton.setAttribute("aria-expanded", String(open));

  // 정보뷰가 열려 있는 동안 뒤쪽 벤치 화면 조작 방지
  for (const el of ui.experience.children) {
    if (el === ui.siteInfo || el.matches(".topbar")) continue;
    el.inert = open;
  }

  if (open) {
    // 정보뷰를 열 때 항상 본문 처음부터 표시
    ui.siteInfo.querySelector(".site-info-scroll").scrollTop = 0;
  } else {
    // 닫은 후 정보 버튼으로 포커스 복귀
    ui.infoButton.focus({ preventScroll: true });
  }

  // 현재 언어에 맞춰 접근성 문구 및 텍스트 변경
  updateLanguage();
}

// ============================================================================
// 언어 설정 — 한국어 / 영어 전환
// ============================================================================

let currentLanguage = "en";

function updateLanguage() {
  // 문서 언어 설정
  document.documentElement.lang = currentLanguage;

  // 번역이 지정된 모든 텍스트 변경
  document.querySelectorAll("[data-en][data-ko]").forEach((el) => {
    el.textContent = el.dataset[currentLanguage];
  });

  // 한영 전환 버튼
  const languageButton = ui.languageButton;

  languageButton.textContent = currentLanguage === "en" ? "EN" : "한";

  languageButton.setAttribute(
    "aria-label",
    currentLanguage === "en" ? "Switch to Korean" : "영어로 전환",
  );

  // 웹사이트 정보 버튼의 접근성 문구
  const siteInfoOpen = !ui.siteInfo.hidden;

  ui.infoButton.setAttribute(
    "aria-label",
    currentLanguage === "en"
      ? siteInfoOpen
        ? "Close information"
        : "About this project"
      : siteInfoOpen
        ? "정보 닫기"
        : "프로젝트 소개",
  );
}

// ============================================================================
// 09. 이벤트 연결
// ============================================================================

// 벤치 이동 및 앉기 / 일어서기
ui.randomButton.addEventListener("click", nextBench);
ui.seatButton.addEventListener("click", takeSeat);
ui.standButton.addEventListener("click", leaveSeat);
// 믹스 및 마스터 볼륨
ui.mix.addEventListener("input", updateMix);
ui.master.addEventListener("input", updateMaster);
ui.volumeButton.addEventListener("click", () => toggleVolume());
ui.muteButton.addEventListener("click", () => {
  ui.master.value = Number(ui.master.value) === 0 ? lastVolume : 0;
  updateMaster();
});
ui.retryAudio.addEventListener("click", () => {
  startAudio();
});

// 벤치 정보 버튼 클릭 이벤트
ui.benchInfoButton.addEventListener("click", () => toggleBenchInfo());

// 웹사이트 전체 화면 정보뷰 열기 / 닫기
ui.infoButton.addEventListener("click", () => {
  toggleSiteInfo();
});

// 볼륨 패널 바깥 클릭 / Escape
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest(".volume-wrap")) toggleVolume(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;

  // 1. 볼륨 팝업이 열려 있으면 먼저 닫기
  if (!ui.volumePanel.hidden) {
    toggleVolume(false);
    ui.volumeButton.focus({ preventScroll: true });
    return;
  }

  // 2. 웹사이트 정보뷰 닫기
  if (!ui.siteInfo.hidden) {
    toggleSiteInfo(false);
    return;
  }

  // 3. 벤치 정보 패널 닫기
  if (!ui.benchInfoPanel.hidden) {
    toggleBenchInfo(false);
    ui.benchInfoButton.focus({ preventScroll: true });
  }
});

window.addEventListener("click", unlockAudio, true);

// 한영 전환
// 한영 전환 — 인터페이스 텍스트만 변경
ui.languageButton.addEventListener("click", () => {
  currentLanguage = currentLanguage === "en" ? "ko" : "en";
  updateLanguage();
});

// ============================================================================
// 10. 앱 시작 — 기본 볼륨 설정 후 첫 벤치 선택
// ============================================================================

updateMaster();
updateLanguage();
nextBench();
