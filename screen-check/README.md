# 화면 시험

실제 브라우저(크로미움)로 앱을 열어 눌러 보고, 화면 세 가지(360px 밝게, 412px 어둡게, 1024px 밝게)에서 확인한다. 앱에는 쓰이지 않는다.

```
node screen-check/run.js                 모두
node screen-check/run.js payments        이름에 payments가 든 것만
node screen-check/run.js --shots 폴더    화면을 그림으로 남긴다
```

- 시험마다 동작과 함께 글자 16px 이상(앱 이름 옆의 영어 이름만 14px), 버튼 48px 이상, 가로 스크롤 없음, 글자 대비, 브라우저 오류, 밖으로 나간 요청을 본다.
- 날짜는 2026년 12월 27일로 고정하고 가짜 데이터(`data.js`)만 쓴다. 실제 이름과 금액을 넣지 않는다.
- `--shots`의 그림은 저장소에 넣지 않는다.
- 음성 인식과 저장 보호는 흉내 낸 것이다. 실제 휴대폰의 마이크, 설치, 백업 폴더는 직접 확인한다.

## 준비

크로미움을 다루는 `playwright`가 있어야 한다. Claude Code의 클라우드 환경에는 들어 있다. 없는 컴퓨터에서는 앱 밖에 한 번 설치한다. 저장소에는 넣지 않는다.

```
npm install --global playwright
npx playwright install chromium
NODE_PATH=$(npm root --global) node screen-check/run.js
```

없으면 시험을 돌리지 못했다고 알리고 끝난다. 규칙 시험 `node --test`에는 필요 없다.
