// 기능 찾기: 기능의 이름, 평소 부르는 말, 있는 곳과 찾는 방법. 찾은 말은 저장하지 않는다.

const RECORD = '전체 → 적고 보는 것';
const MANAGE = '전체 → 하루챙김 관리';
const PREFERENCES = '전체 → 환경 설정';
const ABOUT = '전체 → 앱 정보';
const BACKUP = '전체 → 백업과 복원';

/**
 * 찾을 수 있는 기능. key는 js/ui/find.js에서 그림과 여는 방법을 고르는 이름이다.
 * words는 이름과 다르게 부를 만한 말이다. 새 기능을 만들면 여기에도 더한다.
 */
export const FEATURES = [
  { key: 'addVisit', name: '병원 방문 등록', path: '등록 → 병원', words: '예약 진료 검진 추가 새로 넣기 병원 가는 날' },
  { key: 'addMedicine', name: '약 등록', path: '등록 → 약', words: '처방 복용 추가 새로 넣기 약봉투' },
  { key: 'addPayment', name: '납부 등록', path: '등록 → 납부', words: '고지서 공과금 요금 세금 추가 새로 넣기 돈 내기' },
  { key: 'addLife', name: '생활 일정 등록', path: '등록 → 생활', words: '생일 생신 기념일 제사 모임 약속 청소 필터 교체 점검 수리 자동차 검사 정비 서류 스케줄 할 일 새로 넣기' },
  { key: 'speak', name: '말로 등록', path: '등록 → 맨 위', words: '음성 마이크 목소리 말하기 말로 입력 말로 채우기' },
  { key: 'bill', name: '고지서 글자로 채우기', path: '등록 → 납부', words: '붙여넣기 복사 문자 사진' },
  { key: 'board', name: '현황판', path: '아래 메뉴', words: '홈 처음 화면 오늘 할 일 확인할 일' },
  { key: 'list', name: '일정 목록', path: '아래 메뉴 → 일정', words: '예정 지난 일정 완료 이력 취소 검색' },
  { key: 'flow', name: '일정 흐름', path: '일정 → 흐름', words: '그래프 달력 캘린더 한눈에' },
  { key: 'payments', name: '월별 지출', path: '아래 메뉴 → 지출', words: '이번 달 나간 돈 생활비 가계부 합계' },
  { key: 'paymentsYear', name: '연별 지출', path: '지출 → 연별', words: '올해 한 해 그래프 통계 비교 지난해 금액이 큰 순서' },
  { key: 'meter', name: '가스비와 지침', path: RECORD, words: '가스계량기 계량기 검침 사용량 쓴 양 도시가스 전기 수도 당월지침' },
  { key: 'pensions', name: '연금 입금', path: '아래 메뉴 → 연금', words: '받은 돈 노후 통장 수입' },
  { key: 'claims', name: '실손보험 청구', path: RECORD, words: '실비 보험금 병원비 청구 입금 실손24' },
  { key: 'medicalYear', name: '한 해 의료비 정리', path: RECORD, words: '연말정산 병원비 약값 진료비 엑셀 표 파일 영수증' },
  { key: 'clinics', name: '병원 관리', path: MANAGE, words: '전화번호 주소 의원 치과 물어볼 것 질문 진료 추가 새로 넣기 지난 방문 카드 내역 붙여넣기 다녀온 내역 조회 기간별 약국 약값' },
  { key: 'medicines', name: '약 관리', path: MANAGE, words: '영양제 알레르기 부작용 사진 모양 색 햇살 효능 꼭 챙길 약 자세히' },
  { key: 'hospital', name: '병원에서 보여 주기', path: '약 관리', words: '먹는 약 목록 진료실 의사 보여주기' },
  { key: 'measures', name: '혈압·혈당 적기', path: `${RECORD} → 혈압·혈당·검사`, words: '평균 기록 재기 당뇨 고혈압 맥박 지난 방문 비교' },
  { key: 'labs', name: '병원 검사 수치', path: `${RECORD} → 혈압·혈당·검사`, words: '당화혈색소 콜레스테롤 LDL HDL 중성지방 간 콩팥 신장 피검사 혈액검사 건강검진 결과지' },
  { key: 'doseTimes', name: '복용 시간 정하기', path: MANAGE, words: '아침 점심 저녁 자기 전 약 먹는 시간 알람' },
  { key: 'doses', name: '복용 기록', path: RECORD, words: '먹었는지 약 먹은 기록 빠뜨린 약 건너뛴' },
  { key: 'notes', name: '일기·아이디어·나들이', path: RECORD, words: '메모 다이어리 생각 기록 적어 두기 노트 하루 한 줄' },
  { key: 'outings', name: '나들이 사진', path: `${RECORD} → 일기·아이디어·나들이`, words: '여행 미술관 박물관 전시 공연 산책 다녀온 곳 간 곳 앨범 추억' },
  { key: 'lifeKinds', name: '생활 종류 관리', path: MANAGE, words: '생일 생신 종류 이름 바꾸기' },
  { key: 'payees', name: '납부 대상 관리', path: MANAGE, words: '관리비 가스비 전기 수도 보험 통신비 지난 납부 넣기 납입 만기' },
  { key: 'payKinds', name: '납부 종류 관리', path: '납부 대상 관리 → 종류 관리', words: '분류 카테고리 항목' },
  { key: 'pensionList', name: '연금 관리', path: MANAGE, words: '연금보험 국민연금 퇴직연금 개시일 보증 기간 지난 입금 넣기' },
  { key: 'calories', name: '칼로리·당 찾기', path: RECORD, words: '음식 열량 탄수화물 당류 다이어트 식품' },
  { key: 'lock', name: '앱 잠금', path: PREFERENCES, words: '비밀번호 비번 암호 지문 보안 숫자 바꾸기 남이 못 보게' },
  { key: 'backup', name: '백업과 복원', path: MANAGE, words: '저장 파일 옮기기 휴대폰 바꾸기 새 휴대폰 되살리기 전체 삭제 초기화 지우기' },
  { key: 'backupLock', name: '백업 파일 잠금', path: BACKUP, words: '비밀번호 암호 비번 보안' },
  { key: 'backupCycle', name: '백업 안내 주기', path: BACKUP, words: '얼마나 자주 알림 2주' },
  { key: 'theme', name: '화면 밝기', path: PREFERENCES, words: '다크 모드 어두운 밝은 야간 밤 검은 배경' },
  { key: 'letters', name: '글자체와 크기', path: PREFERENCES, words: '글씨 폰트 글꼴 크게 작게 안 보여 돋보기' },
  { key: 'sun', name: '오늘 복용의 해 그림', path: PREFERENCES, words: '햇살 그림 모양' },
  { key: 'favorites', name: '자주 쓰는 것', path: PREFERENCES, words: '즐겨찾기 바로가기 단축 큰 버튼' },
  { key: 'folds', name: '접기와 펼치기', path: PREFERENCES, words: '숨기기 열어 두기 묶음' },
  { key: 'voice', name: '말로 등록의 음성 인식', path: PREFERENCES, words: '구글 마이크 목소리 키보드 듣는 시간 기다리는 시간' },
  { key: 'reading', name: '읽어 주기', path: PREFERENCES, words: '소리 음성 듣기 약 설명' },
  { key: 'install', name: '휴대폰에 설치', path: ABOUT, words: '홈 화면 아이콘 앱 깔기 추가' },
  { key: 'help', name: '사용 방법', path: ABOUT, words: '도움말 설명서 질문 안내 모르겠어' },
  { key: 'guide', name: '버튼 모양의 뜻', path: '사용 방법', words: '색 아이콘 그림 의미' },
  { key: 'about', name: '알아 두세요', path: ABOUT, words: '개인정보 저장되는 곳 전송 보안 알림' },
  { key: 'story', name: '하루챙김 이야기', path: ABOUT, words: '아이콘 뜻 소개' },
  { key: 'version', name: '버전', path: ABOUT, words: '업데이트 새 버전 바뀐 내용 최신' },
];

const MAX_QUESTIONS = 4;
const compact = (text) => text.replace(/[\s·.,?!]/g, '').toLowerCase();
/** 뒤에 붙는 말을 뗀다. "글씨를"과 "글씨가"도 "글씨"로 찾는다. */
const PARTICLE = /(?:에서|으로|하기|하는|을|를|이|가|은|는|에|로|도|의)$/;

/** 찾는 말 하나가 얼마나 맞는지. 이름의 처음, 이름의 안, 부르는 말, 있는 곳의 차례이고 맞지 않으면 0이다. */
function scoreOf({ name, words, path }, token) {
  const title = compact(name);
  if (title.startsWith(token)) return 5;
  if (title.includes(token)) return 4;
  const others = words.split(' ').map(compact);
  if (others.some((word) => word.startsWith(token))) return 3;
  if (compact(words).includes(token)) return 2;
  // "실비보험"처럼 아는 말에 다른 말을 이어 적은 것.
  if ([...others, title].some((word) => word.length >= 2 && token.includes(word))) return 2;
  return compact(path).includes(token) ? 1 : 0;
}

/**
 * 말마다 모두 맞는 기능을 찾고, 없으면 하나라도 맞는 것을 찾는다. 잘 맞는 것이 앞이고 같으면 FEATURES의 순서이다.
 * questions는 [{ question, text }]이고, 질문에 맞는 것이 답에만 맞는 것보다 앞이다.
 * 찾을 말이 없으면 null이다.
 */
export function findFeatures(query, questions, features = FEATURES) {
  const raw = query.split(/\s+/).map(compact).filter(Boolean);
  if (raw.length === 0) return null;
  const tokens = raw.map((word) => {
    const stem = word.replace(PARTICLE, '');
    return stem.length >= 2 ? [word, stem] : [word];
  });
  const rank = (entries, score) => {
    const scored = entries.map((entry) => ({ entry, scores: tokens.map((forms) => Math.max(...forms.map((form) => score(entry, form)))) }));
    const full = scored.filter(({ scores }) => scores.every((value) => value > 0));
    const found = full.length > 0 ? full : scored.filter(({ scores }) => scores.some((value) => value > 0));
    const sum = ({ scores }) => scores.reduce((total, value) => total + value, 0);
    return found.toSorted((a, b) => sum(b) - sum(a)).map(({ entry }) => entry);
  };
  return {
    features: rank(features, scoreOf),
    // 답은 길어 한 글자로는 거의 다 맞으므로 두 글자부터 찾는다.
    questions: rank(questions, ({ question, text }, token) => {
      if (token.length < 2) return 0;
      if (compact(question).includes(token)) return 2;
      return compact(text).includes(token) ? 1 : 0;
    }).slice(0, MAX_QUESTIONS),
  };
}
