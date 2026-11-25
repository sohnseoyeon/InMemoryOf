"use strict";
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
let current,
  seated = false,
  generation = 0,
  imageState = {},
  deck = [],
  graph = null,
  tracks = {},
  lastVolume = 75;
const metadataCache = new Map();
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
function updateMix() {
  const t = Number(ui.mix.value) / 100;
  // Opaque lower layer + upper alpha gives exactly (1-t)*plaque + t*view.
  // Two semi-transparent stacked layers would instead leak the background.
  ui.plaqueImage.style.opacity = String(1 - t);
  ui.viewImage.style.opacity = "1";
  ui.plaquePercent.textContent = `${100 - Number(ui.mix.value)}%`;
  ui.conversationPercent.textContent = `${ui.mix.value}%`;
  if (tracks.plaque) smooth(tracks.plaque.gain.gain, 1 - t);
  if (tracks.conversation) smooth(tracks.conversation.gain.gain, t);
}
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
  // Prevent clipping when all three signals add together, without altering the balance values.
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
  // Downmix each source to mono so that hard left / right are reliable even for stereo files.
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
        : 1;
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
function stopTracks() {
  const old = tracks;
  tracks = {};
  for (const track of Object.values(old)) {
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
  // if (!seated) return;
  const errors = roles.filter((r) => tracks[r]?.error);
  const blocked =
    roles.some((r) => tracks[r]?.blocked) || graph?.ctx.state === "suspended";
  const parts = [];
  if (errors.length)
    parts.push(`Audio file unavailable: ${errors.join(", ")}.`);
  if (blocked) parts.push("Sound is paused. Tap resume sound.");
  setStatus(parts.join(" "), Boolean(blocked));
}
async function playTracks() {
  const token = generation;
  const active = tracks;
  // Called directly by a user gesture; resume and play are both invoked before awaiting.
  const resume = graph.ctx.resume().catch(() => {});
  const playing = Object.values(active).map((track) => {
    if (track.error) return Promise.resolve();
    track.blocked = false;
    return track.el.play().catch((err) => {
      if (tracks !== active) return;
      if (err.name === "NotAllowedError" || err.name === "AbortError")
        track.blocked = true;
      else track.error = true;
    });
  });
  await Promise.allSettled([resume, ...playing]);
  if (token === generation && tracks === active) refreshAudioStatus();
}
function startAudio() {
  try {
    createGraph();

    const activeRoles = seated
      ? ["plaque", "conversation", "ambience"]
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

  // 명패와 일상대화 소리만 정지
  for (const role of ["plaque", "conversation"]) {
    const track = tracks[role];

    if (track) {
      track.el.pause();
      track.source.disconnect();
      track.gain.disconnect();
      track.pan.disconnect();
      delete tracks[role];
    }
  }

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
      span.style.display = "block";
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
ui.randomButton.addEventListener("click", nextBench);
ui.seatButton.addEventListener("click", takeSeat);
ui.standButton.addEventListener("click", leaveSeat);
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
ui.infoButton.addEventListener("click", () => {
  toggleVolume(false);
  ui.infoDialog.showModal();
  void showInfo();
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
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest(".volume-wrap")) toggleVolume(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") toggleVolume(false);
});
let firstInteraction = true;

function unlockAudio(e) {
  if (!current || seated || !firstInteraction) return;

  if (e.target.closest?.("button, a, input")) return;

  firstInteraction = false;

  stopTracks();
  startAudio();
}

window.addEventListener("click", unlockAudio, true);

updateMaster();
nextBench();