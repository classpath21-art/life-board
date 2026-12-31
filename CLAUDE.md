# life-board 작업 안내

개인용 생활 일정 관리 웹앱. 앱 이름은 하루챙김(영어 Life Board)이고, 주소·저장 키·백업 파일 이름은 `life-board` 그대로 둔다. 규칙의 기준은 `docs/SPEC.md`, 모양과 말의 기준은 `docs/DESIGN.md`이다. 동작을 바꾸면 명세와 시험도 함께 고친다.

## 시험

```
node --test
```

Node 22 이상. 설치할 것은 없다. PR을 만들기 전에 모두 통과해야 한다.

```
node screen-check/run.js
```

화면 시험. 브라우저로 앱을 열어 360px, 412px, 1024px에서 확인한다. `playwright`가 필요하며 준비와 사용법은 `screen-check/README.md`에 있다. 화면을 바꾸면 돌리고, 바꾼 동작에 맞게 `screen-check/checks/`를 고친다.

## 버전

앱을 바꾸는 PR마다 `js/data/versions.js`의 맨 위에 새 버전을 더한다. 번호는 PR 번호와 같게 하고(마지막 PR이나 이슈 번호 + 1), 날짜와 시각(`time`, `HH:MM`)은 PR을 올리는 한국 날짜와 시각, `text`는 쓰는 사람이 읽을 쉬운 말로 한두 문장, `title`은 무엇이 바뀌었는지 20자 안의 한 줄로 적는다. 최근 10개만 둔다. PR을 만든 뒤 번호가 다르면 고쳐서 다시 올린다. 이미 열린 PR에 이어 올리면 번호는 그대로 두고 글과 날짜, 시각을 고친다.

## 구조

- `js/rules/dates.js` 날짜 계산, 기한 구분, 납부 합계
- `js/rules/items.js` 일정 만들기, 형식 검사
- `js/rules/completion.js` 완료, 완료 취소
- `js/rules/changes.js` 등록, 수정, 삭제와 되돌리기
- `js/rules/catalog.js` 병원, 약, 납부 대상, 납부 종류, 연금 목록의 공통 추가·수정·삭제
- `js/rules/clinics.js` 병원 입력 검사, 최근 방문일
- `js/rules/medical.js` 의료비(방문의 진료비와 약값) 합계, 병원별 묶음, 한 해의 정리와 표 파일의 글자
- `js/rules/claims.js` 실손보험 청구 표시: 청구할 방문의 진료비와 약값, 청구·입금·목록에서 빼기와 되돌리기, 날짜와 금액의 검사
- `js/rules/hospital.js` 병원에서 보여 줄 것: 알레르기와 부작용의 목록과 입력 검사, 지금 먹는 약
- `js/rules/questions.js` 진료 때 물어볼 것의 추가·표시·삭제, 지난번에 들은 말
- `js/rules/measures.js` 혈압과 혈당의 입력 검사, 추가·수정·삭제, 평균과 최저·최고, 참고 범위와 출처, 그래프 자리, 병원에서 보여 줄 평균, 지난 방문 앞뒤의 비교
- `js/rules/life.js` 생활 일정: 종류의 목록과 입력 검사, 뜻이 비슷한 종류, 지난 날짜로 적은 매년 일정의 다음 날
- `js/rules/notes.js` 일기·아이디어: 입력 검사와 추가·수정·삭제, 달과 구분과 낱말로 고르기
- `js/rules/meters.js` 계량기 지침: 입력 검사와 추가·수정·삭제, 쓴 양, 달마다와 해마다의 가스비와 쓴 양, 전년과의 비교
- `js/rules/labs.js` 검사 수치: 살펴볼 항목, 결과지의 입력 검사와 추가·수정·삭제, 지난번과의 차이, 결과지의 범위, 그래프 자리
- `js/rules/medicines.js` 약 입력 검사, 붙여넣은 글자 나누기
- `js/rules/doses.js` 복용 시간, 오늘 복용, 복용 기록, 오늘 복용에 나올 수 없는 꼭 챙길 약
- `js/rules/rays.js` 오늘 복용의 해에 그릴 햇살과 해 그림의 모양, 약마다의 햇살 색 추천
- `js/rules/payees.js` 납부 대상과 종류의 입력 검사, 다음 납부
- `js/rules/payments.js` 월별 지출 묶음과 합계, 지난번 납부
- `js/rules/forecast.js` 다음 달의 납부 예정과 금액을 정한 근거
- `js/rules/pastpayments.js` 지난 납부 한꺼번에 넣기
- `js/rules/pensions.js` 연금의 처음 받는 달, 보증 기간, 입금 예정일, 확인할 입금, 입금 확인과 취소, 달과 해의 합계
- `js/rules/pastdeposits.js` 지난 입금 한꺼번에 넣기
- `js/rules/holidays.js` 주말, 공휴일, 대체공휴일 계산
- `js/rules/bill.js` 고지서 글자에서 금액과 납부기한 찾기
- `js/rules/aliases.js` 병원·납부 대상·생활 종류를 부르는 다른 말: 나누기, 서로 겹치지 않는지 검사
- `js/rules/speech-plan.js` 말로 등록할 때의 하루챙김 칸 목록(병원, 납부, 생활)과 하루챙김에만 있는 말
- `js/voice/` 말로 칸 채우기 모듈. 하루챙김을 모르며 앱의 말을 적지 않는다(시험이 확인한다). 쓰는 방법은 `js/voice/README.md`. `words` 알아듣는 말의 목록(말버릇, 말끝, 조사, 단위. 새로 알아듣게 할 말은 여기에 더하고 `test/speech.test.js`의 말투 표에도 더한다), `values` 날짜·시간·금액·숫자·전화번호·반복 읽기와 칸 하나에 넣을 값, `sentence` 한 문장을 칸 목록에 맞춰 나누기, `listen` 구글 음성 인식(목소리를 밖으로 보내는 유일한 파일), `field` 누른 칸 옆의 말하기
- `js/rules/reading.js` 소리로 읽을 글을 문장으로 나누기, 단위를 말로 바꾸기, 쉬어 읽을 곳
- `js/rules/paystats.js` 연별 합계, 종류·분류별 금액이 큰 순서와 달마다의 몫, 종류 하나와 분류 하나의 12개월, 해마다의 합계, 달과 해의 비교
- `js/rules/words.js` 낱말 뒤의 조사
- `js/rules/names.js` 일정에 보일 이름과 이름 숨기기
- `js/rules/form.js` 입력칸 검사와 오류 설명
- `js/rules/lists.js` 일정 상태, 현황판 묶음, 일정 목록 고르기와 순서
- `js/rules/flow.js` 일정의 흐름 화면의 줄 묶기, 날짜 범위와 가로 위치
- `js/rules/install.js` 휴대폰에 설치하는 방법과 안내를 보일 곳
- `js/rules/find.js` 기능 찾기: 기능의 이름, 부르는 말, 있는 곳과 찾는 방법. 새 기능을 만들면 여기와 `js/ui/find.js`에 더한다
- `js/rules/favorites.js` 자주 쓰는 것으로 고를 수 있는 것, 고르기와 빼기
- `js/rules/folds.js` 접고 펼친 모습의 기억
- `js/rules/theme.js` 화면 밝기 고르기와 시간에 따른 밝기
- `js/rules/letters.js` 고를 수 있는 글자체와 글자 크기
- `js/rules/lock.js` 앱 잠금의 숫자 검사, 다시 잠글 때, 틀렸을 때 기다리는 시간
- `js/rules/foods.js` 음식 자료 읽기, 이름으로 찾기, 고른 양의 칼로리·탄수화물·당류, 하루 기준, 자료의 출처와 원문 주소
- `js/data/foods.js` 음식 자료. 손으로 고치지 않고 `tools/foods.js`로 만든다(방법은 그 파일의 맨 위에 있다). 500KB를 넘지 않는다.
- `js/data/versions.js` 버전 번호와 바뀐 내용
- `js/rules/backup.js` 백업 파일 검사, 잠긴 파일 알아보기, 백업 비밀번호 검사, 백업 안내 기준
- `js/storage/store.js` 저장, 읽기, 복구. 저장 방식을 아는 유일한 파일
- `js/app.js` 화면 전환, 동작 연결, 오른쪽 아래의 등록 버튼
- `js/ui/` 화면. `board` 현황판, `totals` 현황판의 지출과 연금 현황, `flow` 일정의 흐름(SVG 그래프), `list` 일정의 목록, `schedule-tabs` 두 화면의 제목과 바꾸는 버튼, `icon` 모든 아이콘, `card` 일정 카드, `field` 입력칸과 오류 표시, `format` 날짜와 금액의 글자, `problem` 저장한 것을 읽지 못했을 때, `toast` 아래의 알림과 실행 취소, `download` 파일 내려받기, `heading` 화면의 제목과 그 앞의 그림, 메뉴 다섯 화면의 오늘 날짜, 앱 아이콘, 앞 화면으로 나가기, `kind` 종류별 색과 아이콘, 했는지 묻는 버튼과 상태 글자, `fold` 누르면 펼치고 접는 묶음과 마지막 모습의 기억, `fold-setting` 접기와 펼치기 화면, `theme` 화면 밝기 적용과 고르기, `letters` 글자체와 크기의 적용과 고르기, 글꼴 받기, `form` 등록·수정, `backup-folder` 고른 폴더에 백업 저장, `backup-lock` 백업 파일 잠그기와 열기(암호화), `backup-lock-setting` 백업 파일 잠금 화면과 비밀번호를 적는 창, `backup-remind` 백업한 지 오래됐다는 안내의 글과 백업 안내 주기 화면, `bill-paste` 고지서 글자로 채우기, `alias-field` 부르는 다른 말의 칸, `voice-entry` 말로 등록, `voice-field` 누른 칸 옆의 말하기를 하루챙김의 칸에 맞추기(`createField`로 만든 칸이면 새 화면에도 저절로 붙는다. 두지 않을 칸과 지난날로 볼 칸만 여기에 적는다), `voice-setting` 음성 인식 방법 고르기, `read-aloud` 약 설명 읽어 주기의 버튼과 설정, `speak` 글을 소리로 읽기(음성 기능에 글을 넘기는 유일한 파일), `lock` 잠긴 화면과 숫자를 잊었을 때, `lock-setting` 앱 잠금 설정, `lock-keys` 숫자·복구 번호·지문 만들기와 확인, `pin-pad` 숫자 누르는 칸, `secret` 숫자를 되돌릴 수 없는 값으로 바꾸기, `fingerprint` 지문 확인(패스키를 다루는 유일한 파일), `calories` 칼로리·당 찾기, `unsaved` 저장하지 않은 내용이 있는지 알아보기, `update` 새 버전 알림과 새로 열기, `version` 버전 화면, `row` 그림과 제목이 있는 한 줄 버튼, 다른 화면으로 가는 버튼, 줄 안의 `수정 ›`, `guide` 버튼 모양의 뜻(버튼의 모양이나 색의 뜻을 바꾸면 설명도 고친다), `help` 사용 방법(기능을 바꾸면 답도 고친다), `install` 휴대폰에 설치하는 안내와 방법, `find` 전체 화면 맨 위의 기능 찾기, `favorites` 자주 쓰는 것 고르기, `settings` 전체 화면(자주 쓰는 것, 하루챙김 관리·환경 설정·앱 정보의 묶음), `settings-pages` 화면 밝기·글자체와 크기·말로 등록·읽어 주기·백업과 복원·알아 두세요 화면, `story` 하루챙김 이야기(아이콘을 바꾸면 글도 고친다), `dialogs` 창의 틀과 확인 창, 납부 창, `double-tap` 빠르게 두 번 누르기 막기, `finish` 방문 완료와 복용 완료 창, `period` 약 처방 기간 입력, `catalog`·`entry-form` 병원·약·납부 대상 관리의 공통 틀, `more-fields` 덜 쓰는 선택 칸을 모은 더 적기, `payees`·`payee-form` 납부 대상과 종류 관리, `past-payments` 지난 납부 넣기와 지난 입금 넣기, `payments` 월별·연별 지출, `paystats` 지출 그래프와 금액이 큰 순서, `pay-category` 분류 하나의 12개월, `medical-year` 한 해 의료비 정리, `claims` 실손보험 청구 화면과 청구한 날·받은 보험금의 창, `pay-compare` 달과 해의 비교, `pay-trend` 종류 하나의 12개월, `pensions` 연금 화면과 연금 관리, `pension-form` 연금 기본 정보 입력, `deposit` 입금 확인 창, 연금 고르는 창과 현황판의 입금 카드, `clinics`·`clinic-form` 병원 관리, `medicines`·`medicine-form` 약 관리, `allergies` 알레르기와 부작용의 묶음과 입력, `hospital` 병원에서 보여 주기 화면, `questions` 진료 때 물어볼 것과 지난번에 들은 말, `measures` 혈압·혈당·검사 화면과 혈압·혈당의 그래프, `life` 생활 일정의 종류 고르기와 관리, 모두·병원·약·납부·생활 골라 보기, `notes` 일기·아이디어 화면과 고치는 창, `meters` 가스비와 지침 화면(전기, 수도도)과 지침을 적는 창, `labs` 검사 수치의 내용과 결과지·항목·범위의 창, `measure-compare` 지난 방문과 비교, `measure-form` 혈압·혈당 적기, 기준 병원, 평균 낼 기록, 참고 범위의 창, `doses` 오늘 복용과 복용 기록, `look` 약 모양과 색의 그림과 고르기, `sun` 오늘 복용의 해 그림, `sun-setting` 해 그림의 모양 고르기 화면, `ray` 햇살 색 고르기와 이름 옆의 점, `must` 꼭 챙길 약의 표시와 고르기, 오늘 복용에 나오지 않을 때의 안내, `photo` 약 사진 줄이기·그리기·고르기, `dose-times` 복용 시간과 먹는 때 고르기, `schedule` 먹는 간격 고르기
- `index.html`, `css/style.css`
- `fonts/` 고른 사람만 받는 글꼴. 손으로 고치지 않고 `tools/fonts.py`로 만든다. 내용을 바꾸면 파일 이름의 번호도 바꾼다. 모두 1MB를 넘지 않는다. 고친 글꼴에는 원래 이름을 쓰지 않는다(라이선스).
- `manifest.webmanifest`, `icons/` 홈 화면 추가. PNG는 `icon.svg`를 그대로 옮긴 것이다. 그림을 바꾸면 PNG의 파일 이름도 바꾼다. 크롬은 주소가 같으면 이미 설치한 앱의 아이콘을 바꾸지 않는다.
- `sw.js` 오프라인 실행. 앱 파일을 더하거나 지우면 `FILES` 목록도 고친다(시험이 확인한다). 글꼴은 `FONTS`에 적는다.
- `test/` 규칙과 저장의 자동 시험
- `screen-check/` 화면 시험. `run.js` 실행, `app.js` 앱을 여는 도우미, `layout.js` 글자·버튼 크기, 버튼끼리 겹침, 대비 검사, `data.js` 가짜 데이터, `checks/` 화면별 시험. 바꾼 화면은 `--shots`로 그림을 남겨 눈으로도 본다. `length`는 자주 보는 화면이 길어지지 않았는지 잰다. 한도를 넘으면 먼저 덜 쓰는 것을 접는다(`docs/DESIGN.md`의 화면의 길이).

## 원칙

- GitHub Pages가 저장소 루트를 그대로 배포한다. 빌드 과정과 외부 라이브러리를 넣지 않고, 경로는 상대 경로로 쓴다.
- 서버, 로그인, 외부 전송, 분석 도구를 넣지 않는다. 예외는 사용자가 동의하고 고른 `js/voice/listen.js`의 음성 인식, 휴대폰의 음성에 따라 글이 서버로 갈 수 있는 `js/ui/speak.js`의 읽어 주기, 열쇠(패스키)가 휴대폰의 계정에 맞춰질 수 있는 `js/ui/fingerprint.js`의 지문으로 열기뿐이다. 다른 외부 기능은 무엇이, 어디로, 언제 나가는지와 끄는 방법을 먼저 설명하고 승인받는다.
- 화면, 규칙, 저장소 코드를 파일로 분리한다. 규칙 코드는 화면과 저장소를 참조하지 않는다.
- 날짜는 `YYYY-MM-DD` 문자열로 다루고 `js/rules/dates.js`로만 계산한다. `toISOString`을 쓰지 않는다.
- `index.html`의 콘텐츠 보안 정책을 풀지 않는다. 서비스 워커는 이 앱의 경로와 `lifeboard-app-` 캐시만 다룬다.
- 사용자가 쓴 글자는 텍스트로만 넣는다. `innerHTML`을 쓰지 않고 `js/ui/dom.js`의 `h`로 만든다.
- 글자 크기와 간격은 `rem`으로 적는다. 글자를 130%로 키워도 겹치지 않아야 한다. 글자 크기와 모서리는 `css/style.css`의 `--size-`와 `--round`로 정한 것만 쓴다(`test/style.test.js`가 확인한다).
- 글자 16px 이상, 버튼 높이 48px 이상, 360px에서 가로 스크롤 없음을 지킨다. 상태는 색과 글자로 함께 표시한다.
- 진단, 약 용량 조언, 실제 결제, 캘린더 연동, 알림, 식사 관리는 만들지 않는다. 혈압과 혈당은 적은 것과 공식 참고 범위를 출처와 함께 보여주기만 하고 판정, 경고, 조언은 만들지 않는다. 병원 검사 수치는 적은 것과 사용자가 적은 결과지의 범위만 보여주고, 정상 범위를 앱에 넣거나 판정하지 않는다. 음식은 칼로리, 탄수화물, 당류와 공식 하루 기준 찾아보기만 허용하고 식사 기록, 개인 목표, 평가, 식단 조언은 만들지 않는다. 음식 정보에는 출처를 함께 적는다.
- 저장 형식을 바꾸면 `SCHEMA_VERSION`을 올리고 `upgradeData`에 변환을 더한다. 예전 데이터와 백업 파일을 계속 읽을 수 있어야 한다.
- 규칙 함수는 받은 데이터를 바꾸지 않는다. 예상되는 실패는 예외 대신 `{ ok: false, error }`로 돌려준다.
- 저장소는 공개되어 있다. 실제 개인정보, 병원명, 전화번호, 주소, 약 이름을 코드, 시험, 문서, 커밋에 넣지 않는다. 가짜 데이터만 쓴다.
- 명세가 모호하면 넓히지 말고 가장 단순한 방법을 고른 뒤 PR에 적는다.
