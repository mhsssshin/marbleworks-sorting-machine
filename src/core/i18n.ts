import { PartType } from '../game/types';

const EN = {
  build: 'BUILD', pour: 'POUR', tinker: 'TINKER', stop: 'STOP', undo: 'Undo', clear: 'Clear', hint: 'Hint', parts2: 'Parts',
  levels: 'LEVELS', daily: 'DAILY', workshop: 'WORKSHOP', settings: 'SETTINGS', paused: 'PAUSED', resume: 'RESUME',
  restart: 'REBUILD', menu: 'MENU', next: 'NEXT LEVEL', retry: 'RETRY', save: 'Save blueprint', saved: 'Saved!', full: 'Rack is full',
  perfect: 'PERFECT POUR!', great: 'GREAT POUR!', good: 'SORTED!', fail: 'JAMMED!', almost: 'ALMOST!', savestamp: 'SAVE!',
  order: '{b} BOXES · {m} MARBLES · {p} PARTS', order1: '1 BOX · {m} MARBLES · {p} PARTS', orderShort: '{m} MARBLES · {p} PARTS', level: 'LEVEL {n}', sorted: 'Sorted', combo: 'Combo', parts: 'Spare parts',
  time: 'Time', score: 'SCORE', best: 'Best', coins: 'Coins', newbest: 'NEW BEST!', tagline: 'Build. Pour. Sort.',
  drag: 'Drag it here', tapPour: 'Now pour!', tapPart: 'Pick a part', pickPlace: 'Tap the board', rotate: 'Tap to turn',
  upgrades: 'UPGRADES', gallery: 'GALLERY', codex: 'PARTS', max: 'MAX', emptyRack: 'Save a machine after a pour and it appears here.',
  code: 'Blueprint code', paste: 'Paste a code', load: 'LOAD', copy: 'COPY', copied: 'COPIED', badCode: 'That code does not work',
  lockedCode: 'Reach that level first', remove: 'Remove', sound: 'Sound', scale: 'Text size', marks: 'Bold color marks', low: 'Light effects',
  on: 'ON', off: 'OFF', dailyInfo: 'One machine, the same for everyone. Upgrades are off.', play: 'PLAY', streak: 'Streak {n}',
  dailyBest: 'Today: {p}%', dailyLock: 'Clear level 8 to unlock', reward: '+{n} coins for the first clear',
  adTinker: 'EXTRA TINKER', noTinker: 'KEEP POURING', adSlate: 'CLEAN SLATE', adSlateInfo: 'Sweep the floor and pour the spilled marbles again',
  adParts: '2 EXTRA RAMPS', partsInfo: 'Two more ramps for this level', tinkerInfo: 'Out of tinkers. One more?', unavailable: 'AD UNAVAILABLE', cancel: 'NO THANKS',
  starRule: '★ 75%   ★★ 90%   ★★★ 99% + 1 spare part', sortedCount: '{n} sorted', unlockAt: 'Level {n}', newPart: 'NEW PART', loading: 'Oiling the gears',
  rank: 'Rank', allDone: 'YOU DID IT!', failTip: 'Tap the bulb for a hint',
  ch1: 'The Bench', ch2: 'Split Decision', ch3: 'Color Code', ch4: 'Overclock', ch5: 'The Works',
  r0: 'Apprentice', r1: 'Tinkerer', r2: 'Sorter', r3: 'Machinist', r4: 'Marble Master',
  u_hopper: 'Steady Hopper', u_tinker: 'Tinker Kit', u_locker: 'Part Locker', u_magnet: 'Marble Magnet', u_slow: 'Slow Pour', u_rack: 'Blueprint Rack',
  d_hopper: 'Pours 10% slower, rolls truer', d_tinker: '+1 tinker per pour', d_locker: '+1 part on every level',
  d_magnet: 'Rescues 1 spilled marble per pour', d_slow: 'Button: a few seconds at half speed', d_rack: 'More room for saved machines',
  ramp: 'Ramp', funnel: 'Funnel', chute: 'Chute', splitter: 'Splitter', bumper: 'Bumper', gate: 'Color gate', magnet: 'Magnet', belt: 'Belt',
  fan: 'Fan', tramp: 'Trampoline', prism: 'Prism', reverse: 'Reverse gate',
  i_ramp: 'Rolls marbles where you point it', i_funnel: 'Calms marbles and drops them straight', i_chute: 'A curved slide, catches bounces',
  i_splitter: 'Left, right, left, right…', i_bumper: 'Kicks marbles away, +1 point', i_gate: 'Its own colour falls through, the rest roll on',
  i_magnet: 'Pulls passing marbles closer', i_belt: 'Carries marbles along', i_fan: 'Blows marbles away from it', i_tramp: 'Throws marbles high',
  i_prism: 'Purple → red + blue. Green → yellow + blue', i_reverse: 'Red ⇄ green, blue ⇄ yellow',
  rankTitle: "TODAY'S RANKING", rankMine: 'Your best today: {s} ({p}%)', rankNone: 'No score of yours today yet',
  rankLocal: 'The world ranking shows on CrazyGames.', rankLoading: 'Loading…', rankFail: 'Ranking unavailable right now.',
  rankEmpty: 'No scores yet today. Be the first!', nickPh: 'Nickname (1-20)', post: 'POST', skip: 'SKIP',
  postNote: 'Only your nickname and score are saved. No login.', posted: 'Posted! #{n} today', postedOut: 'Posted!', postFail: 'Could not post this time.',
  assist: 'Stuck? Three misses in a row. Take one free Tinker for your next pour.', assistTake: 'FREE TINKER +1', assistTaken: 'Ready for your next pour',
  devStars: 'Stars per level (dev)', devNone: 'No results yet', close: 'Close',
  hintAd: 'Watch an ad for a hint', hintNoAd: 'No ad now. Miss once for a free hint.',
  hint1: 'Hint 1: a {part} goes in the {zone}', hint2: 'Hint 2: roughly here, leaning this way', hint3: 'Hint 3: match the outlines',
  hintCap: 'Hint used: max\u00a0{s}', hintCost: 'Hint (then max {s})', hintRule: 'Hints lower the most stars you can earn',
  z00: 'upper left', z01: 'upper middle', z02: 'upper right', z10: 'middle left', z11: 'center', z12: 'middle right', z20: 'lower left', z21: 'lower middle', z22: 'lower right',
  c0: 'Red', c1: 'Blue', c2: 'Yellow', c3: 'Green', c4: 'Purple', gateOf: '{c} gate',
  fix: 'FIX MACHINE', mapLabel: 'Where the marbles went', legend: '✕ lost · ✓ sorted · ! went wrong here', okLine: '{n} of {m} reached the right box',
  lossWrong: '{n} {c} marbles landed in the {box} box', lossFull: '{n} {c} marbles found their box full', lossFloor: '{n} {c} marbles hit the floor after the {part}',
  lossFree: '{n} {c} marbles fell past every part', lossStuck: '{n} {c} marbles got stuck at the {part}', lossStuckFree: '{n} {c} marbles got stuck', lossMore: '+{n} more lost',
  dropHere: 'Ramp or funnel? Drop it here', twoBins: 'Two colors, two bins — one ramp each',
  pack: 'Pack {n}', packClear: 'Cleared {a}/{b} for +{c}', packCleared: 'All cleared', packGoal: '★ {a}/{b} for +{c}', packStarred: 'Star goal reached',
  rewardPackClear: 'Pack {n} cleared! +{c} coins', rewardPackStars: 'Pack {n} star goal! +{c} coins', rewardThree: '{n} three-star levels! +{c} coins',
  threeGoal: '★★★ {a}/{b} · {n} more for +{c}', threeAll: '★★★ rewards all collected',
  goalDaily: "Today's puzzle is ready", goalDailyStreak: 'Play today: {n}-day streak', goalDailyDone: 'Daily done · {n}-day streak · new one tomorrow', goalDailyLock: 'Daily puzzle: clear level 8',
  goalPack: 'Pack {n}: ★ {a}/{b}', dailyNew: "TODAY'S PUZZLE", dailyDone: 'DAILY DONE ✓',
  pause: 'Pause', rotLeft: 'Turn left', rotRight: 'Turn right', moveL: 'Move left', moveR: 'Move right', moveU: 'Move up', moveD: 'Move down',
};
type Key = keyof typeof EN;

const KO: Partial<Record<Key, string>> = {
  rankTitle: '오늘의 순위', rankMine: '오늘 내 최고 기록: {s} ({p}%)', rankNone: '오늘 아직 기록이 없어요',
  rankLocal: '세계 순위는 CrazyGames에서 볼 수 있어요.', rankLoading: '불러오는 중…', rankFail: '지금은 순위를 불러올 수 없어요.',
  rankEmpty: '오늘 첫 기록의 주인공이 되어 보세요!', nickPh: '닉네임 (1~20자)', post: '등록', skip: '건너뛰기',
  postNote: '닉네임과 점수만 저장돼요. 로그인은 없어요.', posted: '등록 완료! 오늘 {n}위', postedOut: '등록 완료!', postFail: '이번엔 등록하지 못했어요.',
  assist: '3번 연속 막혔네요. 다음 시도에 손보기 1회를 무료로 드릴게요.', assistTake: '무료 손보기 +1', assistTaken: '다음 시도에 적용돼요',
  devStars: '레벨별 별점 분포 (개발)', devNone: '아직 기록이 없어요', close: '닫기',
  build: '만들기', pour: '붓기', tinker: '손보기', stop: '정지', undo: '되돌리기', clear: '비우기', hint: '힌트', parts2: '부품',
  levels: '레벨', daily: '오늘의 기계', workshop: '작업실', settings: '설정', paused: '일시정지', resume: '계속하기', restart: '다시 조립', menu: '메뉴',
  next: '다음 레벨', retry: '다시 하기', save: '설계도 저장', saved: '저장됨!', full: '보관함이 가득 찼어요', perfect: '완벽해요!', great: '훌륭해요!',
  good: '분류 완료!', fail: '기계가 멈췄어요!', almost: '아까워요!', order: '상자 {b} · 구슬 {m} · 부품 {p}', order1: '상자 1 · 구슬 {m} · 부품 {p}', orderShort: '구슬 {m} · 부품 {p}', level: '레벨 {n}', sorted: '분류율',
  combo: '콤보', parts: '남긴 부품', time: '시간', score: '점수', best: '최고', coins: '코인', newbest: '최고 기록!', tagline: '조립하고, 붓고, 분류하세요',
  drag: '여기로 끌어오세요', tapPour: '이제 부어요!', tapPart: '부품을 고르세요', pickPlace: '놓을 곳을 누르세요', rotate: '누르면 돌아가요', upgrades: '업그레이드',
  gallery: '보관함', codex: '부품 도감', max: '최대', emptyRack: '구슬을 부은 뒤 기계를 저장하면 여기에 보여요.', code: '설계도 코드', paste: '코드 붙여넣기',
  load: '불러오기', copy: '복사', copied: '복사됨', badCode: '올바르지 않은 코드예요', lockedCode: '먼저 그 레벨까지 진행하세요', remove: '삭제', sound: '소리',
  scale: '글자 크기', marks: '색 문양 크게', low: '효과 줄이기', on: '켜짐', off: '꺼짐', dailyInfo: '모두가 같은 기계로 겨뤄요. 업그레이드는 적용되지 않아요.', play: '시작',
  streak: '연속 {n}일', dailyBest: '오늘 {p}%', dailyLock: '레벨 8을 깨면 열려요', reward: '첫 클리어 +{n} 코인', adTinker: '손보기 +1', noTinker: '그냥 계속',
  adSlate: '다시 붓기', adSlateInfo: '바닥을 쓸고 흘린 구슬을 다시 부어요', adParts: '경사로 2개', partsInfo: '이번 레벨에 경사로 2개 추가', tinkerInfo: '손보기를 다 썼어요. 한 번 더?',
  unavailable: '광고 없음', cancel: '괜찮아요', starRule: '★ 75%   ★★ 90%   ★★★ 99% + 부품 1개 남기기', sortedCount: '{n}개 분류', unlockAt: '레벨 {n}', newPart: '새 부품',
  loading: '톱니에 기름칠하는 중', rank: '칭호', allDone: '모두 해냈어요!', failTip: '전구를 누르면 힌트가 나와요', ch1: '작업대', ch2: '갈림길', ch3: '색깔 문', ch4: '과부하', ch5: '대공장',
  r0: '견습생', r1: '손재주꾼', r2: '분류사', r3: '기계공', r4: '구슬 장인', u_hopper: '차분한 호퍼', u_tinker: '손보기 도구', u_locker: '부품 사물함', u_magnet: '구슬 자석',
  u_slow: '천천히 붓기', u_rack: '설계도 선반', d_hopper: '10% 천천히, 더 정확하게', d_tinker: '손보기 +1회', d_locker: '모든 레벨에서 부품 +1', d_magnet: '흘린 구슬 1개 구조',
  d_slow: '버튼: 몇 초간 절반 속도', d_rack: '기계 저장 칸 증가', ramp: '경사로', funnel: '깔때기', chute: '미끄럼틀', splitter: '분배기', bumper: '범퍼', gate: '색문', magnet: '자석',
  belt: '벨트', fan: '선풍기', tramp: '트램펄린', prism: '프리즘', reverse: '반전문', i_ramp: '기울인 쪽으로 굴려요', i_funnel: '구슬을 모아 똑바로 떨어뜨려요',
  i_chute: '튀는 구슬을 받아 흘려요', i_splitter: '왼쪽, 오른쪽, 번갈아 보내요', i_bumper: '구슬을 튕겨요, +1점', i_gate: '같은 색만 통과하고 나머지는 굴러가요', i_magnet: '지나가는 구슬을 끌어당겨요',
  i_belt: '구슬을 실어 날라요', i_fan: '구슬을 바람으로 밀어요', i_tramp: '구슬을 높이 튕겨요', i_prism: '보라 → 빨강+파랑, 초록 → 노랑+파랑', i_reverse: '빨강 ⇄ 초록, 파랑 ⇄ 노랑',
  hintAd: '광고 보고 힌트', hintNoAd: '지금은 광고가 없어요. 한 번 실패하면 무료 힌트!',
  hint1: '힌트 1: {zone}에 {part}', hint2: '힌트 2: 이쯤, 이런 방향으로', hint3: '힌트 3: 윤곽에 맞춰 놓으세요',
  hintCap: '힌트 사용: 최대 {s}', hintCost: '힌트 (쓰면 최대 {s})', hintRule: '힌트를 쓰면 받을 수 있는 별이 줄어요',
  z00: '왼쪽 위', z01: '가운데 위', z02: '오른쪽 위', z10: '왼쪽', z11: '한가운데', z12: '오른쪽', z20: '왼쪽 아래', z21: '가운데 아래', z22: '오른쪽 아래',
  c0: '빨강', c1: '파랑', c2: '노랑', c3: '초록', c4: '보라', gateOf: '{c} 색문',
  fix: '기계 고치기', mapLabel: '구슬이 간 길', legend: '✕ 놓침 · ✓ 성공 · ! 여기서 어긋남', okLine: '{m}개 중 {n}개가 맞는 상자에',
  lossWrong: '{c} 구슬 {n}개가 {box} 상자에 들어갔어요', lossFull: '{c} 구슬 {n}개의 상자가 꽉 찼어요', lossFloor: '{c} 구슬 {n}개가 {part} 뒤에 바닥으로',
  lossFree: '{c} 구슬 {n}개가 부품에 안 닿고 떨어졌어요', lossStuck: '{c} 구슬 {n}개가 {part}에 걸렸어요', lossStuckFree: '{c} 구슬 {n}개가 걸렸어요', lossMore: '{n}개 더 놓침',
  dropHere: '경사로나 깔때기를 여기에', twoBins: '두 색, 두 상자 — 경사로 하나로씩',
  pack: '팩 {n}', packClear: '{a}/{b} 클리어하면 +{c}', packCleared: '모두 클리어', packGoal: '★ {a}/{b}이면 +{c}', packStarred: '별 목표 달성',
  rewardPackClear: '팩 {n} 완료! +{c} 코인', rewardPackStars: '팩 {n} 별 목표! +{c} 코인', rewardThree: '별 3개 레벨 {n}개! +{c} 코인',
  threeGoal: '★★★ {a}/{b} · {n}개 더면 +{c}', threeAll: '★★★ 보상을 모두 받았어요',
  goalDaily: '오늘의 퍼즐이 준비됐어요', goalDailyStreak: '오늘도 하면 {n}일 연속 유지', goalDailyDone: '오늘 완료 · {n}일 연속 · 내일 새 퍼즐', goalDailyLock: '데일리: 레벨 8을 깨면 열려요',
  goalPack: '팩 {n}: ★ {a}/{b}', dailyNew: '오늘의 퍼즐', dailyDone: '오늘 완료 ✓',
  pause: '일시정지', rotLeft: '왼쪽으로 돌리기', rotRight: '오른쪽으로 돌리기', moveL: '왼쪽으로', moveR: '오른쪽으로', moveU: '위로', moveD: '아래로',
};

let ko = false;
export function setLocale(l: string): void {
  ko = l.toLowerCase().startsWith('ko');
  document.documentElement.lang = ko ? 'ko' : 'en';
}
export function t(k: Key, v?: Record<string, string | number>): string {
  let s: string = (ko && KO[k]) || EN[k];
  if (v) for (const n of Object.keys(v)) s = s.replace(`{${n}}`, typeof v[n] === 'number' ? fmt(v[n] as number) : String(v[n]));
  return s;
}
export const partName = (p: PartType): string => t(p);
export const partInfo = (p: PartType): string => t(('i_' + p) as Key);
export const tk = (k: string): string => t(k as Key);
export const fmt = (n: number): string => Math.round(n).toLocaleString('en-US');
export const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
