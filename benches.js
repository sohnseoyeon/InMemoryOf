// 01. 벤치 ID 목록 — 여기에 ID를 추가하면 랜덤 선택에 포함됩니다.
const BENCH_IDS = [
  2632, 29786, 37763, 37815, 26956, 936, 6931, 5982, 26980, 7779,
];
// 02. 벤치별 정보 및 출처 — 확인한 내용만 입력 (null은 미확인).
// 비워두면 정보 패널에서 OpenBenches API 조회를 시도합니다.
const BENCH_OVERRIDES = {
  // 입력 형식 예시:
  2632: {
    address: null,
    latitude: null,
    longitude: null,
    inscription: null,
    soundSources: { plaque: "", conversation: "", ambience: "" },
    imageCredits: "",
  },
  29786: {},
  37763: {},
  37815: {},
  26956: {},
  936: {},
  6931: {},
  5982: {},
  26980: {},
  7779: {},
};
// 03. 공통 파일 경로 및 기본값 — 모든 사진 AVIF, 모든 오디오 MP3.
const BENCHES = BENCH_IDS.map((id) => {
  const custom = BENCH_OVERRIDES[id] || {};
  return {
    id,
    address: null,
    latitude: null,
    longitude: null,
    inscription: null,
    benchSource: `https://openbenches.org/bench/${id}`,
    imageCredits: "",
    ...custom,
    // 1: 벤치 전체 / 2: 명패 / 3: 풍경
    images: custom.images ?? [1, 2, 3].map((n) => `assets/images/${id}_${n}.avif`),
    audio: {
      plaque: `assets/audio/plaque/${id}.mp3`,
      conversation: `assets/audio/conversation/${id}.mp3`,
      ambience: `assets/audio/ambience/${id}.mp3`,
      ...custom.audio,
    },
    soundSources: {
      plaque: "",
      conversation: "",
      ambience: "",
      ...custom.soundSources,
    },
  };
});
