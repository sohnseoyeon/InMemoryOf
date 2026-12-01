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
    "benchInfoButton",
    "benchInfoPanel", 
    "infoDialog",
    "closeInfo",
    "infoTitle",
    "infoStatus",
    "address",
    "coordinates",
    "inscription",
    "benchSource",
    "soundSources",
    "imageCredits",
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
  if (ui.infoDialog.open) showInfo();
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
        : 0.25;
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
  if (token === generation && active.some(([role, track]) => tracks[role] === track)) {
    refreshAudioStatus();
  }
}
function startAudio() {
  try {
    createGraph();

    const activeRoles = seated
      ? roles
      : ["ambience"];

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

  // 볼륨에 따라 아이콘 변경
  ui.volumeButton.querySelector(".sf-symbol").textContent =
    v === 0 ? "􀊣" : "􀊧";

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
function safeLink(container, label, url) {
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) return false;
    const a = document.createElement("a");
    a.href = parsed.href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = label + " ↗";
    container.append(a);
    return true;
  } catch {
    return false;
  }
}
function renderInfo(bench, remote, status) {
  const data = remote || {};
  ui.infoTitle.textContent = `Memorial bench ${bench.id}`;
  ui.infoStatus.textContent = status;
  ui.address.textContent =
    validText(bench.address) ||
    data.address ||
    "Address not available. See the source page.";
  const lat = bench.latitude ?? data.latitude,
    lon = bench.longitude ?? data.longitude;
  ui.coordinates.textContent =
    Number.isFinite(lat) && Number.isFinite(lon)
      ? `${lat.toFixed(6)} / ${lon.toFixed(6)}`
      : "Coordinates not available";
  ui.inscription.textContent =
    validText(bench.inscription) ||
    data.inscription ||
    "Inscription not available";
  ui.benchSource.href = bench.benchSource;
  ui.soundSources.replaceChildren();
  const labels = {
    plaque: "Plaque narration",
    conversation: "Everyday conversation",
    ambience: "Ambient sound",
  };
  for (const role of roles) {
    if (!safeLink(ui.soundSources, labels[role], bench.soundSources[role])) {
      const span = document.createElement("span");
      span.textContent = `${labels[role]} — source not entered`;
      ui.soundSources.append(span);
    }
  }
  ui.imageCredits.textContent =
    validText(bench.imageCredits) ||
    data.credits ||
    "Image creator and licence not verified. Check the source page before publication.";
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
  const bench = current,
    token = generation;
  renderInfo(bench, null, "Looking up OpenBenches information…");
  try {
    const data = await getMetadata(bench.id);
    if (token === generation && ui.infoDialog.open)
      renderInfo(
        bench,
        data,
        data.address || bench.address
          ? ""
          : "OpenBenches does not provide an address in this response. Add the verified address in benches.js.",
      );
  } catch {
    if (token === generation && ui.infoDialog.open)
      renderInfo(
        bench,
        null,
        "Online lookup unavailable. Open the source link or enter verified details in benches.js.",
      );
  }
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

  // 언어 전환 버튼 표시 변경
  const languageButton = document.getElementById("languageButton");

  languageButton.textContent =
    currentLanguage === "en" ? "EN" : "한";

  languageButton.setAttribute(
    "aria-label",
    currentLanguage === "en" ? "Switch to Korean" : "영어로 전환"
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

// 벤치 정보 패널 열기 / 닫기
function toggleBenchInfo(open = ui.benchInfoPanel.hidden) {
  toggleVolume(false);

  ui.benchInfoPanel.hidden = !open;
  ui.benchInfoButton.setAttribute("aria-expanded", String(open));

  // 아이콘은 유지하고 버튼 텍스트만 변경
  const label = ui.benchInfoButton.querySelector("[data-en][data-ko]");

  if (label) {
    label.dataset.en = open ? "Hide Bench Info" : "Show Bench Info";
    label.dataset.ko = open ? "벤치 정보 닫기" : "벤치 정보 보기";
  }

  updateLanguage();

  if (open) void showInfo();
}

// 벤치 정보 버튼 클릭 이벤트
ui.benchInfoButton.addEventListener("click", () => {
  toggleBenchInfo();
});

ui.closeInfo.addEventListener("click", () => ui.infoDialog.close());
ui.infoDialog.addEventListener("click", (e) => {
  if (e.target === ui.infoDialog) {
    const r = ui.infoDialog.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      ui.infoDialog.close();
  }
});
// 볼륨 패널 바깥 클릭 / Escape
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest(".volume-wrap")) toggleVolume(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") toggleVolume(false);
});

window.addEventListener("click", unlockAudio, true);

// 한영 전환
document.getElementById("languageButton").addEventListener("click", () => {
  currentLanguage = currentLanguage === "en" ? "ko" : "en";
  updateLanguage();
});

// ============================================================================
// 10. 앱 시작 — 기본 볼륨 설정 후 첫 벤치 선택
// ============================================================================

updateMaster();
nextBench();
