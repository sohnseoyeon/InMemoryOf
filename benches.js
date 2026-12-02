// 01. 벤치 ID 목록 — 여기에 ID를 추가하면 랜덤 선택에 포함됩니다.
const BENCH_IDS = [
  2632, 29786, 37763, 37815, 26956, 936, 6931, 5982, 26980, 7779,
];
// 02. 벤치별 정보 및 출처 — 확인한 내용만 입력 (null은 미확인).
const BENCH_OVERRIDES = {
  2632: {
    address:
      "Royal Naval Volunteer Reserve Trophy (Memorial), Bromley, London, Greater London, England, United Kingdom",
    latitude: 51.421886,
    longitude: 0.064469,
    inscription: `In loving memory of
Frank Amphlett
1927 - 1998`,
    soundSources: {
      plaque: "",
      ambience: "https://freesound.org/people/Morphic__/sounds/638347/",
      conversation:
        "https://www.linguistics.ucsb.edu/sites/default/files/sitefiles/research/SBC/SBC002.trn",
    },
    imageCredits: "",
  },

  29786: {
    address:
      "Pembroke Lodge Gardens, Petersham, Richmond upon Thames, London, Greater London, England, United Kingdom",
    latitude: 51.44392,
    longitude: -0.294168,
    inscription: `IN LOVING MEMORY OF TERRY POTON WOOD WHO
PASSED AWAY PEACEFULLY ON 15TH JUNE 2009
TERRY WORKED AT AND LOVED RICHMOND PARK`,
    soundSources: {
      plaque: "",
      ambience: "https://freesound.org/people/iscence/sounds/800948/",
      conversation:
        "https://www.linguistics.ucsb.edu/sites/default/files/sitefiles/research/SBC/SBC004.trn",
    },
    imageCredits: "",
  },

  37763: {
    address: "The Boat Beach Cafe, Weymouth, Dorset, England, United Kingdom",
    latitude: 50.609493,
    longitude: -2.452531,
    inscription: `IN MEMORY OF
VERA COX
1934 - 2020
COULD SIT HERE ALL DAY`,
    soundSources: {
      plaque: "",
      ambience: "https://freesound.org/people/PMBROWNE/sounds/584876/",
      conversation:
        "https://www.linguistics.ucsb.edu/sites/default/files/sitefiles/research/SBC/SBC005.trn",
    },
    imageCredits: "",
  },

  37815: {
    address:
      "Arnolfini Harbourside Bar, Old City, Bristol, England, United Kingdom",
    latitude: 51.449051,
    longitude: -2.59701,
    inscription: `IN LOVING MEMORY OF A SPECIAL SON
BROOKLYN LEE SHEEHAN
07/06/02-09/08/19
FOREVER 17
TRAGICALLY TAKEN TOO SOON
ALWAYS LOVED AND NEVER FORGOTTEN
MISS YOU MORE THAN WORDS CAN SAY
R.I.P MY BABY BOY`,
    soundSources: {
      plaque: "",
      ambience: "https://freesound.org/people/IsaacRoman/sounds/420840/",
      conversation:
        "https://www.linguistics.ucsb.edu/sites/default/files/sitefiles/research/SBC/SBC006.trn",
    },
    imageCredits: "",
  },

  26956: {
    address:
      "Hampstead No. 1 Pond, Hampstead Heath, Camden, London, Greater London, England, United Kingdom",
    latitude: 51.558319,
    longitude: -0.165814,
    inscription: `IN MEMORY OF JOHN AND MARGARET BEMROSE
CITY OF LONDON
Hampstead Heath
We would like to trace the
sponsors of this bench
If you have any information, please contact:
tel: 020 7332 3322
email: hampstead.heath@cityoflondon.gov.uk`,
    soundSources: {
      plaque: "",
      ambience: "https://freesound.org/people/JoniHeinonen/sounds/213271/",
      conversation:
        "https://www.linguistics.ucsb.edu/sites/default/files/sitefiles/research/SBC/SBC009.trn",
    },
    imageCredits: "",
  },

  936: {
    address:
      "Boy and Frog Statue, Regent's Park, Westminster, London, Greater London, England, United Kingdom",
    latitude: 51.527454,
    longitude: -0.153813,
    inscription: `For Claire and Geoffrey Greenbury
They loved this garden`,
    soundSources: {
      plaque: "",
      ambience: "https://freesound.org/people/Kalou/sounds/343203/",
      conversation:
        "https://www.linguistics.ucsb.edu/sites/default/files/sitefiles/research/SBC/SBC003.trn",
    },
    imageCredits: "",
  },

  6931: {
    address:
      "Dogs of Alcibiades, Victoria Park, Tower Hamlets, London, Greater London, England, United Kingdom",
    latitude: 51.533691,
    longitude: -0.047974,
    inscription: `IN LOVING MEMORY OF EGE KESKIN
A WORLD CLASS FRIEND, BROTHER AND SON
WHO ENJOYED THE COMPANY OF HIS FRIENDS
IN VICTORIA PARK. WE MISS YOU A LOT`,
    soundSources: {
      plaque: "",
      ambience: "https://freesound.org/people/Tessa_Elieff/sounds/189517/",
      conversation:
        "https://www.linguistics.ucsb.edu/sites/default/files/sitefiles/research/SBC/SBC017.trn",
    },
    imageCredits: "",
  },

  5982: {
    address:
      "St Thomas' Hospital / County Hall, South Bank, Lambeth, London, Greater London, England, United Kingdom",
    latitude: 51.500443,
    longitude: -0.119753,
    inscription: `In memory of
Pamela Cranston
"A loyal friend for many years"
1916 - 2000`,
    soundSources: {
      plaque: "",
      ambience: "https://freesound.org/people/jerryf/sounds/115510/",
      conversation:
        "https://www.linguistics.ucsb.edu/sites/default/files/sitefiles/research/SBC/SBC023.trn",
    },
    imageCredits: "",
  },

  26980: {
    address:
      "Robert Louis Stevenson Memorial, West End, Edinburgh, City of Edinburgh, Scotland, United Kingdom",
    latitude: 55.950256,
    longitude: -3.202399,
    inscription: `A gift in Memory of my late Husband
Cedric L. Mellor of Gayndah Queensland
And also my late Parents
William and Janet Harvey of Elgin, Morayshire,
And Memories of their Respective Families
From Margory "Bunty" Mellor - 1974`,
    soundSources: {
      plaque: "",
      ambience: "https://freesound.org/people/Benson_Arizona/sounds/875898/",
      conversation:
        "https://www.linguistics.ucsb.edu/sites/default/files/sitefiles/research/SBC/SBC043.trn",
    },
    imageCredits: "",
  },

  7779: {
    address:
      "Nannies' Lawn, Hyde Park, Westminster, London, Greater London, England, United Kingdom",
    latitude: 51.504318,
    longitude: -0.158133,
    inscription: `IN LOVING MEMORY OF THEO JOEKES
1.9.1923 ~ 16.3.1999`,
    soundSources: {
      plaque: "",
      ambience: "https://freesound.org/people/Graudio/sounds/484252/",
      conversation:
        "https://www.linguistics.ucsb.edu/sites/default/files/sitefiles/research/SBC/SBC060.cha",
    },
    imageCredits: "",
  },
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
    images:
      custom.images ?? [1, 2, 3].map((n) => `assets/images/${id}_${n}.avif`),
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
