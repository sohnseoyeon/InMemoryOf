# take a seat — 추모벤치 웹 경험

HTML / CSS / JavaScript + Web Audio API. 프레임워크와 npm 설치가 필요 없습니다.

## 실행
1. ZIP 압축을 풉니다. 기존 프로젝트의 assets 폴더는 유지하고, 정리본의 6개 파일만 교체합니다. app.js라는 파일명을 사용합니다.
2. 아래 폴더에 사진과 오디오를 넣습니다. 실제 원본 파일은 이 프로젝트에 포함되지 않습니다.
3. 프로젝트 폴더에서 터미널을 열어 `python -m http.server 8000`을 실행합니다. Windows에서 필요하면 `py -m http.server 8000`을 사용하세요. VS Code의 Live Server도 가능합니다.
4. 브라우저에서 `http://localhost:8000`을 엽니다. 공개 배포 시 폴더 전체를 정적 웹 호스팅에 올리면 됩니다.

## 파일 규칙 (가정한 부분 포함)

```
take-a-seat/
  index.html
  style.css
  app.js
  benches.js
  assets/
    images/
      2632_1.avif  # 벤치 전체
      2632_2.avif  # 명패
      2632_3.avif  # 풍경
      ...
    audio/
      plaque/2632.mp3
      conversation/2632.mp3
      ambience/2632.mp3
      ambience/26980.mp3
      ...
```

모든 10개 ID: 2632, 29786, 37763, 37815, 26956, 936, 6931, 5982, 26980, 7779.
사진은 모두 .avif, 명패/일상대화/풍경 오디오는 모두 .mp3이며 파일명은 벤치 ID를 기준으로 합니다. 실제 이름이 다르면 `benches.js`의 개별 `images`와 `audio` 또는 공통 경로 규칙을 변경하세요. `asset-manifest.txt`에는 기본 경로 60개를 모두 나열했습니다.

## 인터랙션
- 접속하면 10개 중 하나가 무작위 선택되며 벤치 전체 사진이 화면을 채웁니다. `object-fit: cover`이므로 화면 비율에 따라 사진의 가장자리가 잘릴 수 있습니다.
- take a seat: 명패와 풍경이 반씩 섞이고, 클릭 시 명패와 대화 소리를 시작합니다. 풍경 소리는 첫 접속 시부터 재생을 시도합니다.
- 믹스 슬라이더: 왼쪽 명패 100%/대화 0%, 중앙 50%/50%, 오른쪽 0%/100%. 이미지도 같은 비율로 선형 디졸브합니다. 풍경 사진을 불투명한 바탕으로 두고 명패의 불투명도를 조절해야 가운데에서 검은 배경이 새지 않습니다.
- Web Audio API: 명패는 왼쪽 채널, 일상대화는 오른쪽 채널에만 전달합니다. 풍경 소리는 모노로 다운믹스한 뒤 양쪽 채널 중앙으로 보냅니다(원본의 스테레오 공간감은 유지하지 않습니다). 모든 트랙은 반복 재생됩니다. 마스터 볼륨 기본 75%, 합산 클리핑을 막기 위해 별도의 고정 헤드룸 0.55를 적용했습니다. 믹스 100%는 해당 트랙의 믹스 게인이 1이라는 의미입니다. OS의 모노 오디오, 스피커, 기기 설정은 웹에서 제어할 수 없습니다.
- another bench: 10개가 한 번씩 무작위 순서로 나오며, 모두 본 후 다시 섞습니다. 이전 재생을 정지하고 새 벤치의 첫 사진을 표시합니다. 전체 볼륨 설정은 유지합니다. leave this seat은 현재 벤치 첫 화면으로 돌아가며 명패와 대화만 정지하고 풍경 소리는 유지합니다.
- 우측 상단: 마스터 볼륨 세로 슬라이더/음소거, 정보 패널.
- 사진이 없으면 화면에 안내가 표시됩니다. 오디오 파일 누락은 개발자 콘솔에만 표시하며 자동재생 차단 시 화면에 resume sound가 나타납니다. 지원되는 브라우저에서 헤드폰 사용을 권장합니다.

## 실제 정보와 출처 입력

`benches.js`의 `BENCH_OVERRIDES`에서 각 ID에 입력합니다. 아래는 데이터 형식 예시이며 실제 명패 정보가 아닙니다.

```js
2632: {
  address: null,      // 검증한 주소를 문자열로 입력
  latitude: null,     // 숫자
  longitude: null,    // 숫자
  inscription: null,  // 명패 원문
  images: ['assets/images/2632_1.png','assets/images/2632_2.png','assets/images/2632_3.png'], // 필요할 때만 변경
  audio: { plaque: 'assets/audio/plaque/2632.mp3' }, // 나머지 경로는 기본값 유지
  soundSources: { plaque: '', conversation: '', ambience: '' }, // 실제 http(s) URL
  imageCredits: '' // 사진별 작가, 라이선스, 수정 여부 등
}
```

정보 패널을 열 때 공식 OpenBenches GeoJSON API(`https://openbenches.org/api/bench/ID?truncated=false&media=true`)를 호출합니다. 성공하면 좌표·명패·가능한 경우 주소·원본 사진 출처를 표시합니다. 설정 파일에 입력된 값이 우선입니다. API가 주소를 제공하지 않거나 브라우저 CORS/네트워크 정책으로 실패하면 주소 등은 미확인으로 표시됩니다. 이번 작업 환경에서는 사이트의 개별 레코드 접근이 제한되어 실제 데이터 10건을 검증하지 못했습니다. 소리 출처는 사용자가 제공해야 하며 임의 링크를 넣지 않았습니다. 사이트의 이미지와 데이터를 사용하기 전 각 파일의 작성자 및 라이선스를 확인하고 표기하세요. 공식 API 문서: https://github.com/openbenches/openbenches.org#open-data-api

이 프로젝트는 실제 파일을 넣기 위한 코드이며, 공개 웹사이트로 배포된 상태는 아닙니다.

## 디자인 수정 위치

CSS의 각 기능에 한국어 번호 주석을 붙였습니다. `:root`에서 자주 수정하는 수치를 관리합니다.

| 변수 | 역할 |
| --- | --- |
| `--top-edge`, `--tool-gap` | 상단 버튼 여백 및 간격 |
| `--button-radius` | 공통 버튼 모서리 |
| `--footer-top`, `--footer-right`, `--footer-bottom`, `--footer-left` | 앉은 상태 푸터의 상하좌우 여백 |
| `--footer-gap` | 제목 행과 믹스 조절바 간격 |
| `--mix-row-height` | 버튼 최소 높이 및 슬라이더 입력 영역 높이 |
| `--mix-track-height`, `--mix-thumb-size` | 가로 조절바 두께와 손잡이 크기 |

1440px 화면 기준 정상 상태 푸터 높이는 135px(26+35+17+35+22)입니다. 안전 영역과 상태 안내에 따라 달라질 수 있습니다. 좁은 화면에서는 clamp() 및 마지막 반응형 섹션으로 조정합니다.

사진은 현재 CSS의 object-fit: cover를 유지합니다. 벤치 정보 버튼 위치 및 정보 패널 디자인은 변경하지 않았습니다. SF Symbols는 기기에 설치된 글꼴의 지원 여부에 따라 표시가 달라집니다.
