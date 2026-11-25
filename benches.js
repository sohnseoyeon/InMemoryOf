// Edit individual entries to match your actual files and credits.
// null = not verified. The app will try the official OpenBenches API for metadata.
const BENCH_IDS = [
  2632, 29786, 37763, 37815, 26956, 936, 6931, 5982, 26980, 7779,
];
const BENCH_OVERRIDES = {
  // Example (replace null / empty fields with verified information):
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
    images: [1, 2, 3].map((n) => `assets/images/${id}_${n}.avif`),
    ...("images" in custom ? { images: custom.images } : {}),
    audio: {
      plaque: `assets/audio/plaque/${id}.mp3`,
      conversation: `assets/audio/conversation/${id}.mp3`,
      ambience: `assets/audio/ambience/${id}.${id === 26980 ? "mp3" : "wav"}`,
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
