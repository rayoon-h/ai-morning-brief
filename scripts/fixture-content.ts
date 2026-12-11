// 데모 스냅샷의 원본 내용. 모든 회사·기관·매체·사건은 가상이다.
// 일부러 심은 오류(★)는 검증 단계에서 걸러져야 한다.
import type { ClaimType, Field, LegalStage, SentenceKind, SentenceSlot, Tier } from '../src/core/types';

export interface SrcDef {
  id: string;
  name: string;
  tier: Tier;
  publisher: string;
  fields: Field[];
  wire_reprint?: boolean;
  host: string;
}

export const SOURCES: SrcDef[] = [
  // T1 공식 발표
  { id: 'nova-blog', name: '노바AI 공식 블로그', tier: 'T1', publisher: '노바AI', fields: ['industry', 'policy', 'global'], host: 'nova-ai.example' },
  { id: 'cubrix-news', name: '큐브릭스 뉴스룸', tier: 'T1', publisher: '큐브릭스', fields: ['industry', 'economy'], host: 'cubrix.example' },
  { id: 'helix-news', name: '헬릭스소프트 뉴스룸', tier: 'T1', publisher: '헬릭스소프트', fields: ['industry'], host: 'helixsoft.example' },
  { id: 'gov-digital', name: '디지털혁신부 보도자료', tier: 'T1', publisher: '디지털혁신부', fields: ['policy', 'society'], host: 'digital.gov.example' },
  { id: 'assembly-bill', name: '국회 의안정보', tier: 'T1', publisher: '국회', fields: ['policy'], host: 'likms.assembly.example' },
  // T2 경제·테크 매체
  { id: 'techdaily', name: '테크데일리', tier: 'T2', publisher: '테크데일리', fields: ['industry', 'policy', 'economy'], host: 'techdaily.example' },
  { id: 'hanbit-econ', name: '경제신문 한빛', tier: 'T2', publisher: '한빛미디어그룹', fields: ['economy', 'policy', 'society', 'industry'], host: 'hanbit-econ.example' },
  { id: 'asiabiz', name: '아시아비즈', tier: 'T2', publisher: '아시아비즈', fields: ['economy', 'industry', 'global', 'society'], host: 'asiabiz.example' },
  { id: 'gtr', name: 'Global Tech Review', tier: 'T2', publisher: 'GTR Media', fields: ['industry', 'global', 'economy', 'policy'], host: 'globaltechreview.example' },
  { id: 'datajournal', name: '데이터저널', tier: 'T2', publisher: '데이터저널', fields: ['industry', 'society', 'economy'], host: 'datajournal.example' },
  { id: 'marketwatch-kr', name: '마켓워치코리아', tier: 'T2', publisher: '마켓워치코리아', fields: ['economy', 'society'], host: 'marketwatch-kr.example' },
  // 통신사 기사를 재배포하는 매체 (같은 크레딧이면 1곳으로 센다)
  { id: 'newshub', name: '뉴스허브', tier: 'T2', publisher: '뉴스허브', fields: ['global'], wire_reprint: true, host: 'newshub.example' },
  { id: 'koreapost', name: '코리아포스트', tier: 'T2', publisher: '코리아포스트', fields: ['global'], wire_reprint: true, host: 'koreapost.example' },
  { id: 'dailyon', name: '데일리온', tier: 'T2', publisher: '데일리온', fields: ['global'], wire_reprint: true, host: 'dailyon.example' },
  // T3 커뮤니티 (화제성 점수에만)
  { id: 'devboard', name: 'DevBoard', tier: 'T3', publisher: 'DevBoard', fields: ['industry', 'policy', 'economy', 'society', 'global'], host: 'devboard.example' },
  { id: 'agora', name: 'AI 토론광장', tier: 'T3', publisher: 'AI 토론광장', fields: ['industry', 'policy', 'economy', 'society', 'global'], host: 'agora.example' },
  { id: 'newsmoa', name: '뉴스모아', tier: 'T3', publisher: '뉴스모아', fields: ['industry', 'policy', 'economy', 'society', 'global'], host: 'newsmoa.example' },
];

export const ENTITIES: Record<string, string[]> = {
  노바AI: ['Nova AI', 'NovaAI', '노바 AI'],
  큐브릭스: ['Cubrix'],
  헬릭스소프트: ['Helix Soft', 'HelixSoft', '헬릭스'],
  오르빗: ['Orbit'],
  '아틀라스 랩스': ['Atlas Labs', '아틀라스랩스'],
  미리내전자: ['Mirinae Electronics', '미리내'],
  디지털혁신부: ['Ministry of Digital Innovation'],
  워크트렌드: ['WorkTrend'],
  그린필드벤처스: ['Greenfield Ventures'],
  루나: ['Luna'],
  C9: [],
};

export const KEYWORDS = [
  { label: '에이전트', aliases: ['agent', '에이전트'] },
  { label: 'AI 안전법', aliases: ['안전법', 'AI safety act'] },
  { label: 'AI 기본법', aliases: ['기본법'] },
  { label: 'AI 감원', aliases: ['감원', 'layoff'] },
  { label: '투자 유치', aliases: ['투자', '기업가치', 'valuation'] },
  { label: 'AI 칩', aliases: ['칩', 'chip'] },
  { label: '데이터센터', aliases: ['data center', '데이터센터'] },
  { label: '저작권', aliases: ['copyright'] },
  { label: '교육', aliases: ['대학', '조교'] },
];

export const BILL_STAGES: Record<string, LegalStage> = { '2126001': '위원회 심사' };

export interface ClaimDef {
  s: string;
  a: string;
  o: string;
  v?: string | null;
  u?: string | null;
  p?: string | null;
  t: ClaimType;
  ev: string;
  extra?: Record<string, unknown>;
}

export interface ArticleDef {
  id: string;
  src: string;
  title: string;
  event?: string; // YYYY-MM-DD
  pub: string; // YYYY-MM-DD (KST 오전 9시 발행으로 둔다)
  fields: Field[];
  body: string[];
  wire?: string;
  access?: 'ok' | 'paywall' | 'blocked';
  claims: ClaimDef[];
}

export interface SentenceDef {
  slot: SentenceSlot;
  kind: SentenceKind;
  text: string;
  /** 인용할 주장: "기사id#번호" (1부터) */
  cites: string[];
}

export interface IssueDef {
  anchor: string; // 이 이슈의 가장 작은 기사 id → 이슈 id = iss-<anchor>
  articles: ArticleDef[];
  sentences: SentenceDef[];
}

// 공통 문장
const I01 = {
  demand: '노바AI는 2027년 상반기까지 AI 안전법을 제정해야 한다고 요구했다.',
  stop: '노바AI는 위험한 모델의 출시를 멈출 수 있는 권한을 법에 넣자고 제안했다.',
  eval: '제안서에는 독립 평가기관 3곳이 고위험 모델을 사전 심사하는 방안이 담겼다.',
};
const I02 = {
  pledge: '노바AI, 큐브릭스, 헬릭스소프트, 오르빗 4개사는 에이전트끼리 맥락을 주고받는 공통 규격을 함께 만들기로 서약했다.',
  draft: '헬릭스소프트는 표준 초안을 2026년 3월에 공개할 계획이라고 밝혔다.',
  foundation: '참여 기업은 표준 운영을 맡을 비영리 재단을 세우기로 했다.',
};
const I03 = {
  launch: '오르빗은 개인 에이전트 루나를 유럽 12개국에 출시했다.',
  tasks: '루나는 여행 예약, 환불 요청, 서류 작성을 대신 처리한다.',
};

export const ISSUES: IssueDef[] = [
  // ── I01 정책 · 공식 발표 ─────────────────────────────────────
  {
    anchor: 'i01a',
    articles: [
      {
        id: 'i01a', src: 'nova-blog', title: '노바AI, AI 안전법 제정 제안서 공개', event: '2026-12-05', pub: '2026-12-05', fields: ['policy'],
        body: ['노바AI가 12월 5일 AI 안전 정책 제안서를 공개했다.', I01.demand, I01.stop, I01.eval, '회사는 제안서 전문을 블로그에 실었다.'],
        claims: [
          { s: '노바AI', a: '요구했다', o: 'AI 안전법 제정', v: '2027년 상반기', t: 'event', ev: I01.demand },
          { s: '노바AI', a: '제안했다', o: '위험 모델 출시를 멈출 수 있는 권한', t: 'event', ev: I01.stop },
          { s: '제안서', a: '담았다', o: '독립 평가기관의 고위험 모델 사전 심사', v: '3곳', t: 'event', ev: I01.eval },
        ],
      },
      {
        id: 'i01b', src: 'techdaily', title: '노바AI "AI 안전법, 2027년 상반기까지 만들어야"', event: '2026-12-05', pub: '2026-12-05', fields: ['policy'],
        body: ['테크데일리 취재 결과 업계는 이번 제안을 규제 논의의 분수령으로 보고 있다.', I01.demand, I01.stop, '국내 개발사들은 아직 공식 입장을 내지 않았다.', '정치권에서도 관련 입법 논의가 이어질 것으로 보인다.'],
        claims: [
          // ★ 근거 문장은 2027년인데 주장 값은 2028년
          { s: '노바AI', a: '요구했다', o: 'AI 안전법 제정', v: '2028년 상반기', t: 'event', ev: I01.demand },
          { s: '노바AI', a: '제안했다', o: '위험 모델 출시를 멈출 수 있는 권한', t: 'event', ev: I01.stop },
        ],
      },
      {
        id: 'i01c', src: 'hanbit-econ', title: 'AI 기업이 먼저 "규제해 달라"…노바AI 안전법 요구', event: '2026-12-05', pub: '2026-12-06', fields: ['policy'],
        body: ['선두 AI 기업이 스스로 규제를 요청하는 것은 이례적이라는 평가가 나온다.', I01.demand, I01.eval, '경제계 일각에서는 신규 사업자의 진입 장벽이 높아질 수 있다는 우려도 제기했다.'],
        claims: [
          { s: '노바AI', a: '요구했다', o: 'AI 안전법 제정', v: '2027년 상반기', t: 'event', ev: I01.demand },
          { s: '제안서', a: '담았다', o: '독립 평가기관의 고위험 모델 사전 심사', v: '3곳', t: 'event', ev: I01.eval },
          // ★ 의견은 사실 칸에 쓸 수 없다
          { s: '경제계', a: '우려했다', o: '진입 장벽', t: 'opinion', ev: '경제계 일각에서는 신규 사업자의 진입 장벽이 높아질 수 있다는 우려도 제기했다.' },
        ],
      },
      {
        id: 'i01d', src: 'gtr', title: 'Nova AI calls for an AI safety act by the first half of 2027', event: '2026-12-05', pub: '2026-12-05', fields: ['policy', 'global'],
        body: ['Nova AI published a policy proposal on December 5.', 'Nova AI said lawmakers should pass an AI safety act by the first half of 2027.', 'The proposal would let regulators halt the release of dangerous models.', 'Rivals have not yet responded to the proposal.'],
        claims: [
          { s: '노바AI', a: '요구했다', o: 'AI 안전법 제정', v: '2027년 상반기', t: 'event', ev: 'Nova AI said lawmakers should pass an AI safety act by the first half of 2027.' },
        ],
      },
      { id: 'i01e', src: 'devboard', title: '노바AI 안전법 제안서 읽어보신 분?', event: '2026-12-05', pub: '2026-12-05', fields: ['policy'], body: ['노바AI 안전법 제안서에 2027년 상반기까지 제정하자는 내용이 있네요.', '위험한 모델 출시를 멈추는 권한이 핵심 같습니다.'], claims: [] },
      { id: 'i01f', src: 'agora', title: '노바AI가 AI 안전법을 요구한 이유', event: '2026-12-06', pub: '2026-12-06', fields: ['policy'], body: ['노바AI가 AI 안전법 제정을 요구한 배경을 토론해 봅시다.', '2027년 상반기라는 시한이 현실적인지 궁금합니다.'], claims: [] },
    ],
    sentences: [
      { slot: 'headline', kind: 'fact', text: '노바AI, 2027년 상반기까지 AI 안전법 제정 요구', cites: ['i01a#1'] },
      { slot: 'what', kind: 'fact', text: '노바AI는 위험한 모델의 출시를 멈출 수 있는 권한을 법에 넣자고 제안했다.', cites: ['i01a#2'] },
      { slot: 'what', kind: 'fact', text: '독립 평가기관 3곳이 고위험 모델을 사전 심사하는 방안도 담겼다.', cites: ['i01a#3'] },
      { slot: 'why', kind: 'analysis', text: '선두 기업이 스스로 규제 시한을 제시해, 모델 출시 일정이 법 제정 일정에 묶일 수 있다.', cites: [] },
      { slot: 'implication', kind: 'analysis', text: '모델 출시 일정이 규제에 묶일 수 있음. 대체 모델 계획 필요', cites: [] },
      { slot: 'easy', kind: 'fact', text: '노바AI가 위험한 AI는 출시를 멈출 수 있게 2027년 상반기까지 법을 만들자고 했어요.', cites: ['i01a#1', 'i01a#2'] },
      { slot: 'action', kind: 'analysis', text: '자사 모델 도입 일정에 규제 심사 기간을 반영할지 검토', cites: [] },
    ],
  },
  // ── I02 산업 · 공식 발표 ─────────────────────────────────────
  {
    anchor: 'i02a',
    articles: [
      {
        id: 'i02a', src: 'helix-news', title: '헬릭스소프트, 에이전트 표준 공동 서약 참여', event: '2026-12-04', pub: '2026-12-04', fields: ['industry'],
        body: ['헬릭스소프트는 12월 4일 에이전트 표준 서약 사실을 발표했다.', I02.pledge, I02.draft, I02.foundation],
        claims: [
          { s: '노바AI, 큐브릭스, 헬릭스소프트, 오르빗', a: '서약했다', o: '에이전트 공통 규격 공동 개발', v: '4개사', t: 'event', ev: I02.pledge },
          { s: '헬릭스소프트', a: '공개할 계획', o: '표준 초안', v: '2026년 3월', t: 'forecast', ev: I02.draft, extra: { announcer: '헬릭스소프트', announcedAt: '2026-12-04', targetYear: '2026' } },
          { s: '참여 기업', a: '세우기로 했다', o: '표준 운영 비영리 재단', t: 'event', ev: I02.foundation },
        ],
      },
      {
        id: 'i02b', src: 'cubrix-news', title: '큐브릭스, 에이전트 상호운용 표준 서약', event: '2026-12-04', pub: '2026-12-04', fields: ['industry'],
        body: ['큐브릭스는 하드웨어 기업으로는 처음으로 서약에 이름을 올렸다.', I02.pledge, I02.foundation],
        claims: [
          { s: '노바AI, 큐브릭스, 헬릭스소프트, 오르빗', a: '서약했다', o: '에이전트 공통 규격 공동 개발', v: '4개사', t: 'event', ev: I02.pledge },
          { s: '참여 기업', a: '세우기로 했다', o: '표준 운영 비영리 재단', t: 'event', ev: I02.foundation },
        ],
      },
      {
        id: 'i02c', src: 'techdaily', title: '에이전트 표준 연합 출범…노바AI·큐브릭스·헬릭스소프트·오르빗', event: '2026-12-04', pub: '2026-12-04', fields: ['industry'],
        body: ['에이전트 시장의 주도권 경쟁이 표준 경쟁으로 번지고 있다.', I02.pledge, '업계는 다른 플랫폼 기업의 합류 여부를 주시하고 있다.'],
        claims: [{ s: '노바AI, 큐브릭스, 헬릭스소프트, 오르빗', a: '서약했다', o: '에이전트 공통 규격 공동 개발', v: '4개사', t: 'event', ev: I02.pledge }],
      },
      {
        id: 'i02d', src: 'asiabiz', title: '4개 AI 기업, 에이전트 표준 공동 서약', event: '2026-12-04', pub: '2026-12-05', fields: ['industry'],
        body: ['아시아 시장 기업들도 이번 에이전트 표준을 따를지 관심이 모인다.', I02.pledge, I02.draft],
        claims: [{ s: '노바AI, 큐브릭스, 헬릭스소프트, 오르빗', a: '서약했다', o: '에이전트 공통 규격 공동 개발', v: '4개사', t: 'event', ev: I02.pledge }],
      },
      { id: 'i02e', src: 'devboard', title: '에이전트 표준 서약, 개발자 입장에선 반가운 소식', event: '2026-12-04', pub: '2026-12-04', fields: ['industry'], body: ['노바AI, 큐브릭스, 헬릭스소프트, 오르빗이 에이전트 표준을 함께 만든다니 기대됩니다.'], claims: [] },
      { id: 'i02f', src: 'agora', title: '에이전트 표준 서약의 승자는?', event: '2026-12-05', pub: '2026-12-05', fields: ['industry'], body: ['노바AI, 큐브릭스, 헬릭스소프트, 오르빗의 에이전트 표준 서약, 누가 이득일까요.'], claims: [] },
    ],
    sentences: [
      { slot: 'headline', kind: 'fact', text: '노바AI·큐브릭스·헬릭스소프트·오르빗, 에이전트 표준 공동 서약', cites: ['i02a#1'] },
      { slot: 'what', kind: 'fact', text: '참여 기업은 표준 운영을 맡을 비영리 재단을 세우기로 했다.', cites: ['i02a#3'] },
      { slot: 'what', kind: 'fact', text: '헬릭스소프트는 표준 초안을 2026년 3월에 공개할 계획이라고 밝혔다.', cites: ['i02a#2'] },
      // ★ 통과한 주장에 없는 회사(미리내전자)를 쓴 분석 문장 → 삭제
      { slot: 'why', kind: 'analysis', text: '미리내전자도 곧 합류해 표준 경쟁이 굳어질 전망이다.', cites: [] },
      { slot: 'implication', kind: 'analysis', text: '에이전트 도입 시 표준 호환 여부를 확인 항목에 추가', cites: [] },
      { slot: 'easy', kind: 'fact', text: 'AI 비서끼리 대화할 수 있게 4개 회사가 공통 규칙을 함께 만들기로 했어요.', cites: ['i02a#1'] },
      { slot: 'action', kind: 'analysis', text: '도입 검토 중인 에이전트 제품의 표준 참여 여부 확인', cites: [] },
    ],
  },
  // ── I03 산업 · 여러 매체 보도 ────────────────────────────────
  {
    anchor: 'i03a',
    articles: [
      {
        id: 'i03a', src: 'techdaily', title: '오르빗, 개인 에이전트 루나 유럽 출시', event: '2026-12-06', pub: '2026-12-06', fields: ['industry', 'global'],
        body: ['오르빗이 첫 해외 진출 지역으로 유럽을 골랐다.', I03.launch, I03.tasks, '회사는 한국 출시 일정은 밝히지 않았다.'],
        claims: [
          { s: '오르빗', a: '출시했다', o: '개인 에이전트 루나', v: '12개국', t: 'event', ev: I03.launch },
          { s: '루나', a: '대신 처리한다', o: '여행 예약, 환불 요청, 서류 작성', t: 'event', ev: I03.tasks },
        ],
      },
      {
        id: 'i03b', src: 'hanbit-econ', title: '개인 비서 에이전트 시장 열린다…오르빗 루나 유럽 12개국 출시', event: '2026-12-06', pub: '2026-12-07', fields: ['industry'],
        body: ['소비자용 에이전트가 본격적인 상용화 단계에 들어섰다는 분석이 나온다.', I03.launch, I03.tasks, '유럽의 개인정보 규제를 어떻게 통과했는지도 관심사다.'],
        claims: [
          { s: '오르빗', a: '출시했다', o: '개인 에이전트 루나', v: '12개국', t: 'event', ev: I03.launch },
          { s: '루나', a: '대신 처리한다', o: '여행 예약, 환불 요청, 서류 작성', t: 'event', ev: I03.tasks },
        ],
      },
      {
        id: 'i03c', src: 'gtr', title: 'Orbit launches its Luna personal agent across Europe', event: '2026-12-06', pub: '2026-12-06', fields: ['industry', 'global'],
        body: ['Orbit launched its Luna personal agent in 12 European countries on December 6.', 'Luna can book travel, request refunds and fill out forms for users.', 'Pricing details were not disclosed.'],
        claims: [{ s: '오르빗', a: '출시했다', o: '개인 에이전트 루나', v: '12개국', t: 'event', ev: 'Orbit launched its Luna personal agent in 12 European countries on December 6.' }],
      },
      { id: 'i03d', src: 'devboard', title: '오르빗 루나 유럽 출시, 써 보신 분', event: '2026-12-06', pub: '2026-12-06', fields: ['industry'], body: ['오르빗 루나가 유럽 12개국에 출시됐네요. 환불 요청 대행이 꽤 편하다고 합니다.'], claims: [] },
      { id: 'i03e', src: 'agora', title: '루나 같은 개인 에이전트가 앱을 대체할까', event: '2026-12-07', pub: '2026-12-07', fields: ['industry'], body: ['오르빗 루나의 유럽 출시를 보며 개인 에이전트가 앱을 대체할지 이야기해 봅시다.'], claims: [] },
      { id: 'i03f', src: 'newsmoa', title: '[모음] 오르빗 루나 유럽 출시 관련 기사', event: '2026-12-06', pub: '2026-12-06', fields: ['industry'], body: ['오르빗 루나 유럽 12개국 출시 관련 기사를 모았습니다.'], claims: [] },
    ],
    sentences: [
      { slot: 'headline', kind: 'fact', text: '오르빗, 개인 에이전트 루나 유럽 12개국 출시', cites: ['i03a#1'] },
      { slot: 'what', kind: 'fact', text: '루나는 여행 예약, 환불 요청, 서류 작성을 대신 처리한다.', cites: ['i03a#2'] },
      // ★ 원문에 없는 숫자(월 9.99유로) → 삭제
      { slot: 'what', kind: 'fact', text: '이용료는 월 9.99유로로 책정됐다.', cites: ['i03a#1'] },
      { slot: 'why', kind: 'analysis', text: '소비자가 앱 대신 에이전트에게 일을 맡기는 흐름이 시작됐다.', cites: [] },
      { slot: 'implication', kind: 'analysis', text: '고객 접점이 에이전트로 옮겨가는 중', cites: [] },
      { slot: 'easy', kind: 'fact', text: '여행 예약이나 환불 요청을 대신해 주는 AI 비서 루나가 유럽에 나왔어요.', cites: ['i03a#1', 'i03a#2'] },
      { slot: 'action', kind: 'analysis', text: '자사 서비스가 에이전트에게 호출될 수 있는 구조인지 점검', cites: [] },
    ],
  },
  // ── I04 사회 · 설문 ──────────────────────────────────────────
  {
    anchor: 'i04a',
    articles: [
      {
        id: 'i04a', src: 'hanbit-econ', title: '"11월 감원의 28%는 AI 때문"…워크트렌드 조사', event: '2026-12-03', pub: '2026-12-03', fields: ['society'],
        body: ['고용시장에서 AI 도입이 감원 사유로 등장하는 일이 늘고 있다.', '워크트렌드가 11월 4일부터 22일까지 인사 담당자 1,200명을 조사한 결과, 11월 감원의 28%가 AI 도입을 사유로 들었다.', '응답자의 59%는 AI 사유가 과장됐다고 답했다.'],
        claims: [
          { s: '워크트렌드', a: '조사했다', o: '11월 감원 중 AI 사유 비중', v: '28%', t: 'survey', ev: '워크트렌드가 11월 4일부터 22일까지 인사 담당자 1,200명을 조사한 결과, 11월 감원의 28%가 AI 도입을 사유로 들었다.', extra: { sampleSize: 1200, surveyPeriod: '11월 4일~22일', surveyor: '워크트렌드' } },
          { s: '응답자', a: '답했다', o: 'AI 사유가 과장됐다는 응답', v: '59%', t: 'survey', ev: '응답자의 59%는 AI 사유가 과장됐다고 답했다.', extra: { sampleSize: 1200, surveyPeriod: '11월 4일~22일', surveyor: '워크트렌드' } },
        ],
      },
      {
        id: 'i04b', src: 'asiabiz', title: '감원 사유 넷 중 하나 이상이 AI…인사 담당자 59% "과장됐다"', event: '2026-12-03', pub: '2026-12-04', fields: ['society'],
        body: ['기업들이 AI를 감원 명분으로 쓰고 있다는 지적이 나온다.', '워크트렌드 조사에서 11월 감원의 28%가 AI 도입을 사유로 들었다.', '응답자의 59%는 AI 사유가 과장됐다고 답했다.', '조사는 인사 담당자 1,200명을 대상으로 했다.'],
        claims: [
          { s: '워크트렌드', a: '조사했다', o: '11월 감원 중 AI 사유 비중', v: '28%', t: 'survey', ev: '워크트렌드 조사에서 11월 감원의 28%가 AI 도입을 사유로 들었다.', extra: { sampleSize: 1200, surveyPeriod: '11월 4일~22일', surveyor: '워크트렌드' } },
        ],
      },
      {
        id: 'i04c', src: 'marketwatch-kr', title: 'AI 감원 28%…고용시장 영향 커진다', event: '2026-12-03', pub: '2026-12-03', fields: ['society', 'economy'],
        body: ['AI 감원이 실물 고용 지표에도 반영되기 시작했다.', '워크트렌드 집계에서 11월 감원의 28%가 AI 도입을 사유로 든 것으로 나타났다.', '증권가에서는 인건비 절감 효과가 내년 실적에 반영될 것으로 본다.'],
        claims: [
          // ★ 표본 수·조사 주체가 없는 설문 주장 → 탈락
          { s: '워크트렌드', a: '조사했다', o: '11월 감원 중 AI 사유 비중', v: '28%', t: 'survey', ev: '워크트렌드 집계에서 11월 감원의 28%가 AI 도입을 사유로 든 것으로 나타났다.', extra: { sampleSize: null, surveyPeriod: null, surveyor: null } },
        ],
      },
    ],
    sentences: [
      { slot: 'headline', kind: 'fact', text: '워크트렌드 조사, 11월 감원의 28%가 "AI 때문"', cites: ['i04a#1'] },
      { slot: 'what', kind: 'fact', text: '인사 담당자 1,200명 중 59%는 AI 사유가 과장됐다고 답했다.', cites: ['i04a#2'] },
      { slot: 'why', kind: 'analysis', text: 'AI가 감원의 명분으로 쓰이면서 기업 평판 위험이 커지고 있다.', cites: [] },
      { slot: 'implication', kind: 'analysis', text: 'AI 도입에 따른 인력 계획을 대외 메시지와 함께 준비할 필요', cites: [] },
      { slot: 'easy', kind: 'fact', text: '11월에 회사를 떠난 사람 넷 중 하나 이상은 "AI 때문"이라는 조사가 나왔어요.', cites: ['i04a#1'] },
      { slot: 'action', kind: 'analysis', text: '사내 AI 도입 계획의 인력 영향과 소통 방안 점검', cites: [] },
    ],
  },
  // ── I05 경제·투자 · 충돌 ─────────────────────────────────────
  {
    anchor: 'i05a',
    articles: [
      {
        id: 'i05a', src: 'hanbit-econ', title: '업무 에이전트 아틀라스 랩스, 기업가치 20억 달러', event: '2026-12-07', pub: '2026-12-07', fields: ['economy'],
        body: ['에이전트 스타트업으로 돈이 몰리고 있다.', '아틀라스 랩스는 12월 7일 시리즈 C 투자를 마무리하며 기업가치 20억 달러를 인정받았다.', '이번 라운드에서 아틀라스 랩스는 3억 달러를 조달했다.', '투자는 그린필드벤처스가 주도했다.'],
        claims: [
          { s: '아틀라스 랩스', a: '인정받았다', o: '기업가치', v: '20억 달러', u: '달러', p: '12월', t: 'figure', ev: '아틀라스 랩스는 12월 7일 시리즈 C 투자를 마무리하며 기업가치 20억 달러를 인정받았다.' },
          { s: '아틀라스 랩스', a: '조달했다', o: '투자 금액', v: '3억 달러', u: '달러', p: '시리즈 C', t: 'figure', ev: '이번 라운드에서 아틀라스 랩스는 3억 달러를 조달했다.' },
          { s: '그린필드벤처스', a: '주도했다', o: '투자', t: 'event', ev: '투자는 그린필드벤처스가 주도했다.' },
        ],
      },
      {
        id: 'i05b', src: 'gtr', title: 'Atlas Labs hits $2 billion valuation', event: '2026-12-07', pub: '2026-12-07', fields: ['economy', 'global'],
        body: ['Atlas Labs closed its Series C on December 7 at a $2 billion valuation.', 'Atlas Labs raised $300 million in the round.', 'Greenfield Ventures led the investment in Atlas Labs.', 'The company sells agents that automate back-office work.'],
        claims: [
          { s: '아틀라스 랩스', a: '인정받았다', o: '기업가치', v: '20억 달러', u: '달러', p: '12월', t: 'figure', ev: 'Atlas Labs closed its Series C on December 7 at a $2 billion valuation.' },
          { s: '아틀라스 랩스', a: '조달했다', o: '투자 금액', v: '3억 달러', u: '달러', p: '시리즈 C', t: 'figure', ev: 'Atlas Labs raised $300 million in the round.' },
          { s: '그린필드벤처스', a: '주도했다', o: '투자', t: 'event', ev: 'Greenfield Ventures led the investment in Atlas Labs.' },
        ],
      },
      {
        id: 'i05c', src: 'marketwatch-kr', title: '아틀라스 랩스 시리즈 C, 3억5000만 달러 조달', event: '2026-12-07', pub: '2026-12-08', fields: ['economy'],
        body: ['아틀라스 랩스가 그린필드벤처스가 주도한 시리즈 C 투자 유치에 성공했다.', '아틀라스 랩스는 이번 시리즈 C에서 3억5000만 달러를 조달했다.', '업계는 에이전트 투자 열기가 내년에도 이어질 것으로 본다.'],
        claims: [
          // ★ 같은 주체·지표·기간에 값이 다르다 → T1이 없으므로 둘 다 보류
          { s: '아틀라스 랩스', a: '조달했다', o: '투자 금액', v: '3억5000만 달러', u: '달러', p: '시리즈 C', t: 'figure', ev: '아틀라스 랩스는 이번 시리즈 C에서 3억5000만 달러를 조달했다.' },
        ],
      },
    ],
    sentences: [
      { slot: 'headline', kind: 'fact', text: '업무 에이전트 아틀라스 랩스, 기업가치 20억 달러', cites: ['i05a#1'] },
      { slot: 'what', kind: 'fact', text: '투자는 그린필드벤처스가 주도했다.', cites: ['i05a#3'] },
      { slot: 'why', kind: 'analysis', text: '투자가 업무 자동화 에이전트 쪽으로 몰리고 있다.', cites: [] },
      { slot: 'implication', kind: 'analysis', text: '백오피스 자동화 영역의 협력·인수 후보를 살펴볼 시점', cites: [] },
      { slot: 'easy', kind: 'fact', text: '회사 업무를 대신해 주는 AI를 만드는 아틀라스 랩스가 20억 달러 가치를 인정받았어요.', cites: ['i05a#1'] },
      { slot: 'action', kind: 'analysis', text: '업무 자동화 에이전트 시장의 경쟁사·협력사 목록 갱신', cites: [] },
    ],
  },
  // ── I06 정책 · 법안 단계 (24시간 포함) ───────────────────────
  {
    anchor: 'i06a',
    articles: [
      {
        id: 'i06a', src: 'assembly-bill', title: '인공지능 기본법 일부개정법률안(의안번호 2126001) 위원회 심사', event: '2026-12-08', pub: '2026-12-08', fields: ['policy'],
        body: ['인공지능 기본법 일부개정법률안(의안번호 2126001)은 12월 8일 과학기술정보방송통신위원회 심사에 들어갔다.', '개정안은 고영향 AI 사업자의 영향평가 의무를 담고 있다.'],
        claims: [
          { s: '과학기술정보방송통신위원회', a: '심사에 들어갔다', o: '인공지능 기본법 일부개정법률안', v: '12월 8일', t: 'legal_stage', ev: '인공지능 기본법 일부개정법률안(의안번호 2126001)은 12월 8일 과학기술정보방송통신위원회 심사에 들어갔다.', extra: { stage: '위원회 심사', billId: '2126001' } },
          { s: '개정안', a: '담고 있다', o: '고영향 AI 사업자의 영향평가 의무', t: 'event', ev: '개정안은 고영향 AI 사업자의 영향평가 의무를 담고 있다.' },
        ],
      },
      {
        id: 'i06b', src: 'gov-digital', title: '디지털혁신부, AI 기본법 개정안 영향평가 시행 계획 제출', event: '2026-12-08', pub: '2026-12-08', fields: ['policy'],
        body: ['디지털혁신부는 인공지능 기본법 일부개정법률안(의안번호 2126001) 심사에 맞춰 시행 계획을 국회에 제출했다.', '디지털혁신부는 고영향 AI 영향평가 의무를 2027년 1월부터 적용하는 방안을 함께 제출했다.'],
        claims: [
          { s: '디지털혁신부', a: '제출했다', o: '고영향 AI 영향평가 의무 적용 방안', v: '2027년 1월', t: 'event', ev: '디지털혁신부는 고영향 AI 영향평가 의무를 2027년 1월부터 적용하는 방안을 함께 제출했다.' },
        ],
      },
      {
        id: 'i06c', src: 'techdaily', title: 'AI 기본법 개정안 국회 통과', event: '2026-12-08', pub: '2026-12-08', fields: ['policy'],
        body: ['AI 기본법 개정안이 국회 문턱을 넘었다는 소식에 업계가 술렁였다.', '인공지능 기본법 일부개정법률안(의안번호 2126001)이 본회의를 통과했다.', '고영향 AI 사업자는 영향평가를 받아야 한다.'],
        claims: [
          // ★ 기사는 "본회의 통과", 의안정보는 "위원회 심사" → 탈락
          { s: '인공지능 기본법 일부개정법률안', a: '통과했다', o: '인공지능 기본법 일부개정법률안', t: 'legal_stage', ev: '인공지능 기본법 일부개정법률안(의안번호 2126001)이 본회의를 통과했다.', extra: { stage: '본회의 통과', billId: '2126001' } },
        ],
      },
    ],
    sentences: [
      { slot: 'headline', kind: 'fact', text: 'AI 기본법 개정안, 12월 8일 상임위원회 심사 시작', cites: ['i06a#1'] },
      { slot: 'what', kind: 'fact', text: '디지털혁신부는 고영향 AI 영향평가 의무를 2027년 1월부터 적용하는 방안을 제출했다.', cites: ['i06b#1'] },
      // ★ 단정 표현 "통과했다"가 법안 단계(위원회 심사)와 맞지 않음 → 삭제
      { slot: 'what', kind: 'fact', text: '개정안은 국회를 통과했다.', cites: ['i06a#1'] },
      { slot: 'why', kind: 'analysis', text: '고영향 AI로 분류되면 영향평가가 출시 전 필수 절차가 된다.', cites: [] },
      { slot: 'implication', kind: 'analysis', text: '자사 AI 서비스가 고영향 AI에 해당하는지 미리 분류해 둘 필요', cites: [] },
      { slot: 'easy', kind: 'fact', text: '위험도가 높은 AI는 영향평가를 받게 하는 법 개정안의 상임위원회 심사가 시작됐어요.', cites: ['i06a#1', 'i06a#2'] },
      { slot: 'action', kind: 'analysis', text: '고영향 AI 해당 여부 사전 분류', cites: [] },
    ],
  },
  // ── I07 산업 · 당사자 주장·전망 (24시간 포함) ────────────────
  {
    anchor: 'i07a',
    articles: [
      {
        id: 'i07a', src: 'cubrix-news', title: '큐브릭스, 차세대 AI 칩 C9 공개', event: '2026-12-08', pub: '2026-12-08', fields: ['industry'],
        body: ['큐브릭스는 12월 8일 차세대 AI 칩 C9을 공개했다.', '큐브릭스는 C9이 이전 세대보다 전력 효율이 40% 높다고 밝혔다.', '큐브릭스는 C9 양산을 2027년 2분기에 시작할 계획이라고 밝혔다.'],
        claims: [
          { s: '큐브릭스', a: '공개했다', o: '차세대 AI 칩 C9', v: '12월 8일', t: 'event', ev: '큐브릭스는 12월 8일 차세대 AI 칩 C9을 공개했다.' },
          { s: '큐브릭스', a: '밝혔다', o: 'C9 전력 효율 개선', v: '40%', t: 'party_claim', ev: '큐브릭스는 C9이 이전 세대보다 전력 효율이 40% 높다고 밝혔다.' },
          { s: '큐브릭스', a: '계획이라고 밝혔다', o: 'C9 양산 시작', v: '2027년 2분기', t: 'forecast', ev: '큐브릭스는 C9 양산을 2027년 2분기에 시작할 계획이라고 밝혔다.', extra: { announcer: '큐브릭스', announcedAt: '2026-12-08', targetYear: '2027' } },
        ],
      },
      {
        id: 'i07b', src: 'techdaily', title: '큐브릭스 C9 공개…"전력 효율 40% 개선"', event: '2026-12-08', pub: '2026-12-08', fields: ['industry'],
        body: ['AI 칩 경쟁이 전력 효율 싸움으로 옮겨가고 있다.', '큐브릭스는 12월 8일 차세대 AI 칩 C9을 공개했다.', '회사 측 수치로는 전력 효율이 40% 높다.'],
        claims: [{ s: '큐브릭스', a: '공개했다', o: '차세대 AI 칩 C9', v: '12월 8일', t: 'event', ev: '큐브릭스는 12월 8일 차세대 AI 칩 C9을 공개했다.' }],
      },
      { id: 'i07c', src: 'devboard', title: '큐브릭스 C9 스펙 정리', event: '2026-12-08', pub: '2026-12-08', fields: ['industry'], body: ['큐브릭스 C9 차세대 AI 칩, 전력 효율 40% 개선이라는데 독립 벤치마크를 기다려 봐야겠네요.'], claims: [] },
    ],
    sentences: [
      { slot: 'headline', kind: 'fact', text: '큐브릭스, 차세대 AI 칩 C9 공개', cites: ['i07a#1'] },
      { slot: 'what', kind: 'fact', text: '큐브릭스는 C9이 이전 세대보다 전력 효율이 40% 높다고 밝혔다(회사 주장).', cites: ['i07a#2'] },
      { slot: 'what', kind: 'fact', text: '양산은 2027년 2분기에 시작할 계획이다(회사 전망).', cites: ['i07a#3'] },
      { slot: 'why', kind: 'analysis', text: 'AI 인프라 비용에서 전력이 차지하는 비중이 커지고 있다.', cites: [] },
      { slot: 'implication', kind: 'analysis', text: '데이터센터 증설 계획에 차세대 칩 도입 시점을 반영할지 검토', cites: [] },
      { slot: 'easy', kind: 'fact', text: '큐브릭스가 전기를 덜 쓰는 새 AI 칩 C9을 공개했어요.', cites: ['i07a#1'] },
      { slot: 'action', kind: 'analysis', text: '인프라 증설 일정과 차세대 칩 양산 시점 비교', cites: [] },
    ],
  },
  // ── I11 정책 · 한 달 기간에만 ────────────────────────────────
  {
    anchor: 'i11a',
    articles: [
      {
        id: 'i11a', src: 'gov-digital', title: '디지털혁신부, AI 학습데이터 저작권 가이드라인 발표', event: '2026-11-20', pub: '2026-11-20', fields: ['policy'],
        body: ['디지털혁신부는 11월 20일 AI 학습데이터 저작권 가이드라인을 발표했다.', '가이드라인은 학습에 쓴 데이터의 출처를 공개하도록 권고한다.', '디지털혁신부는 가이드라인을 2027년 상반기에 법제화할지 검토한다고 밝혔다.'],
        claims: [
          { s: '디지털혁신부', a: '발표했다', o: 'AI 학습데이터 저작권 가이드라인', v: '11월 20일', t: 'event', ev: '디지털혁신부는 11월 20일 AI 학습데이터 저작권 가이드라인을 발표했다.' },
          { s: '가이드라인', a: '권고한다', o: '학습 데이터 출처 공개', t: 'event', ev: '가이드라인은 학습에 쓴 데이터의 출처를 공개하도록 권고한다.' },
        ],
      },
      {
        id: 'i11b', src: 'hanbit-econ', title: '저작권 가이드라인 나왔다…"학습데이터 출처 공개 권고"', event: '2026-11-20', pub: '2026-11-21', fields: ['policy'],
        body: ['창작자 단체는 늦었지만 환영한다는 입장을 냈다.', '디지털혁신부는 11월 20일 AI 학습데이터 저작권 가이드라인을 발표했다.', '가이드라인은 학습에 쓴 데이터의 출처를 공개하도록 권고한다.'],
        claims: [{ s: '디지털혁신부', a: '발표했다', o: 'AI 학습데이터 저작권 가이드라인', v: '11월 20일', t: 'event', ev: '디지털혁신부는 11월 20일 AI 학습데이터 저작권 가이드라인을 발표했다.' }],
      },
    ],
    sentences: [
      { slot: 'headline', kind: 'fact', text: '디지털혁신부, AI 학습데이터 저작권 가이드라인 발표', cites: ['i11a#1'] },
      { slot: 'what', kind: 'fact', text: '가이드라인은 학습에 쓴 데이터의 출처를 공개하도록 권고한다.', cites: ['i11a#2'] },
      { slot: 'why', kind: 'analysis', text: '권고가 의무로 바뀌면 학습 데이터 관리 비용이 늘어난다.', cites: [] },
      { slot: 'implication', kind: 'analysis', text: '사내 학습 데이터의 출처 기록 체계를 점검할 필요', cites: [] },
      { slot: 'easy', kind: 'fact', text: 'AI가 어떤 자료로 배웠는지 밝히라는 정부 권고가 나왔어요.', cites: ['i11a#2'] },
      { slot: 'action', kind: 'analysis', text: '학습 데이터 출처 기록 현황 점검', cites: [] },
    ],
  },
  // ── I12 경제·투자 · 공시 (한 달) ─────────────────────────────
  {
    anchor: 'i12a',
    articles: [
      {
        id: 'i12a', src: 'cubrix-news', title: '큐브릭스 3분기 실적 발표', event: '2026-11-14', pub: '2026-11-14', fields: ['economy'],
        body: ['큐브릭스는 11월 14일 3분기 실적을 발표했다.', '큐브릭스의 3분기 데이터센터 매출은 48억 달러로 집계됐다.', '데이터센터 매출은 전년 같은 기간보다 62% 늘었다.'],
        claims: [
          { s: '큐브릭스', a: '집계됐다', o: '데이터센터 매출', v: '48억 달러', u: '달러', p: '3분기', t: 'figure', ev: '큐브릭스의 3분기 데이터센터 매출은 48억 달러로 집계됐다.' },
          { s: '데이터센터 매출', a: '늘었다', o: '전년 대비 증가율', v: '62%', u: '%', p: '전년 같은 기간', t: 'figure', ev: '데이터센터 매출은 전년 같은 기간보다 62% 늘었다.' },
        ],
      },
      {
        id: 'i12b', src: 'asiabiz', title: '큐브릭스 데이터센터 매출 48억 달러…62% 증가', event: '2026-11-14', pub: '2026-11-15', fields: ['economy'],
        body: ['AI 칩 수요가 실적으로 확인됐다.', '큐브릭스의 3분기 데이터센터 매출은 48억 달러로 집계됐다.', '시장 예상치를 웃도는 수준이다.'],
        claims: [{ s: '큐브릭스', a: '집계됐다', o: '데이터센터 매출', v: '48억 달러', u: '달러', p: '3분기', t: 'figure', ev: '큐브릭스의 3분기 데이터센터 매출은 48억 달러로 집계됐다.' }],
      },
    ],
    sentences: [
      { slot: 'headline', kind: 'fact', text: '큐브릭스, 3분기 데이터센터 매출 48억 달러', cites: ['i12a#1'] },
      { slot: 'what', kind: 'fact', text: '데이터센터 매출은 전년 같은 기간보다 62% 늘었다.', cites: ['i12a#2'] },
      { slot: 'why', kind: 'analysis', text: 'AI 인프라 투자가 실제 매출로 이어지고 있다.', cites: [] },
      { slot: 'implication', kind: 'analysis', text: 'AI 인프라 공급 부족에 대비해 조달 일정을 앞당길지 검토', cites: [] },
      { slot: 'easy', kind: 'fact', text: 'AI 칩 회사 큐브릭스의 데이터센터 매출이 48억 달러로 크게 늘었어요.', cites: ['i12a#1'] },
      { slot: 'action', kind: 'analysis', text: 'AI 인프라 조달 일정 점검', cites: [] },
    ],
  },
  // ── I13 사회(교육) · 여러 매체 보도 ──────────────────────────
  {
    anchor: 'i13a',
    articles: [
      {
        id: 'i13a', src: 'datajournal', title: '대학 30곳, 내년 1학기부터 AI 조교 도입', event: '2026-12-02', pub: '2026-12-02', fields: ['society'],
        body: ['대학 강의실에도 AI가 들어온다.', '전국 대학 30곳이 2027년 1학기부터 AI 조교를 도입한다.', 'AI 조교는 과제 피드백과 질의응답을 맡는다.', '교수 사회에서는 평가의 공정성을 걱정하는 목소리도 있다.'],
        claims: [
          { s: '전국 대학', a: '도입한다', o: 'AI 조교', v: '30곳', p: '2027년 1학기', t: 'event', ev: '전국 대학 30곳이 2027년 1학기부터 AI 조교를 도입한다.' },
          { s: 'AI 조교', a: '맡는다', o: '과제 피드백과 질의응답', t: 'event', ev: 'AI 조교는 과제 피드백과 질의응답을 맡는다.' },
          // ★ 의견
          { s: '교수 사회', a: '걱정한다', o: '평가의 공정성', t: 'opinion', ev: '교수 사회에서는 평가의 공정성을 걱정하는 목소리도 있다.' },
        ],
      },
      {
        id: 'i13b', src: 'hanbit-econ', title: 'AI 조교 시대…대학 30곳 2027년 1학기 도입', event: '2026-12-02', pub: '2026-12-03', fields: ['society'],
        body: ['에듀테크 업계가 대학 시장을 두고 경쟁에 나섰다.', '전국 대학 30곳이 2027년 1학기부터 AI 조교를 도입한다.', 'AI 조교는 과제 피드백과 질의응답을 맡는다.'],
        claims: [
          { s: '전국 대학', a: '도입한다', o: 'AI 조교', v: '30곳', p: '2027년 1학기', t: 'event', ev: '전국 대학 30곳이 2027년 1학기부터 AI 조교를 도입한다.' },
          { s: 'AI 조교', a: '맡는다', o: '과제 피드백과 질의응답', t: 'event', ev: 'AI 조교는 과제 피드백과 질의응답을 맡는다.' },
        ],
      },
    ],
    sentences: [
      { slot: 'headline', kind: 'fact', text: '대학 30곳, 2027년 1학기부터 AI 조교 도입', cites: ['i13a#1'] },
      { slot: 'what', kind: 'fact', text: 'AI 조교는 과제 피드백과 질의응답을 맡는다.', cites: ['i13a#2'] },
      { slot: 'why', kind: 'analysis', text: 'AI에 익숙한 신입 인력이 빠르게 늘어날 수 있다.', cites: [] },
      { slot: 'implication', kind: 'analysis', text: '신입 교육 과정에 AI 활용 역량을 반영할 시점', cites: [] },
      { slot: 'easy', kind: 'fact', text: '대학 30곳이 2027년 1학기부터 숙제를 봐 주는 AI 조교를 쓰기로 했어요.', cites: ['i13a#1', 'i13a#2'] },
      { slot: 'action', kind: 'analysis', text: '신입 교육 과정의 AI 활용 항목 점검', cites: [] },
    ],
  },
  // ── I14 국제 · 원문 확인 불가와 근거 없는 문장 ───────────────
  {
    anchor: 'i14a',
    articles: [
      {
        id: 'i14a', src: 'nova-blog', title: '노바AI, 일본·싱가포르 데이터센터에 50억 달러 투자', event: '2026-12-03', pub: '2026-12-03', fields: ['global', 'economy'],
        body: ['노바AI는 아시아 고객을 위한 인프라를 늘린다.', '노바AI는 일본과 싱가포르 데이터센터에 50억 달러를 투자한다고 발표했다.', '두 데이터센터는 2028년에 가동을 시작한다.'],
        claims: [
          { s: '노바AI', a: '투자한다고 발표했다', o: '일본·싱가포르 데이터센터', v: '50억 달러', t: 'event', ev: '노바AI는 일본과 싱가포르 데이터센터에 50억 달러를 투자한다고 발표했다.' },
          { s: '두 데이터센터', a: '가동을 시작한다', o: '가동 시작', v: '2028년', t: 'event', ev: '두 데이터센터는 2028년에 가동을 시작한다.' },
        ],
      },
      {
        id: 'i14b', src: 'gtr', title: 'Nova AI to spend $5 billion on Asian data centers', event: '2026-12-03', pub: '2026-12-03', fields: ['global'],
        body: ['Nova AI will invest $5 billion in data centers in Japan and Singapore.', 'Both sites are scheduled to come online in 2028.'],
        claims: [
          // ★ 근거 문장을 바꿔 적음 → 원문에 없음
          { s: '노바AI', a: '투자한다', o: '일본·싱가포르 데이터센터', v: '50억 달러', t: 'event', ev: 'Nova AI announced a $5 billion investment in Japanese and Singaporean data centers.' },
        ],
      },
      {
        id: 'i14c', src: 'asiabiz', title: '노바AI 아시아 데이터센터 투자 배경은', event: '2026-12-03', pub: '2026-12-04', fields: ['global'], access: 'paywall',
        body: ['노바AI 일본 싱가포르 데이터센터 투자'],
        claims: [
          // ★ 유료 기사라 원문을 열지 못함
          { s: '노바AI', a: '투자한다', o: '일본·싱가포르 데이터센터', v: '50억 달러', t: 'event', ev: '노바AI는 일본과 싱가포르 데이터센터에 50억 달러를 투자한다.' },
        ],
      },
    ],
    sentences: [
      { slot: 'headline', kind: 'fact', text: '노바AI, 일본·싱가포르 데이터센터에 50억 달러 투자', cites: ['i14a#1'] },
      { slot: 'what', kind: 'fact', text: '두 데이터센터는 2028년에 가동을 시작한다.', cites: ['i14a#2'] },
      { slot: 'why', kind: 'analysis', text: '아시아 지역 AI 서비스의 응답 속도와 데이터 보관 요건이 개선될 수 있다.', cites: [] },
      { slot: 'implication', kind: 'analysis', text: '아시아 고객 데이터의 국외 보관 요건을 다시 확인할 필요', cites: [] },
      { slot: 'easy', kind: 'fact', text: '노바AI가 일본과 싱가포르에 50억 달러짜리 데이터센터를 짓기로 했어요.', cites: ['i14a#1'] },
      { slot: 'action', kind: 'analysis', text: '아시아 리전 이전 가능성 검토', cites: [] },
    ],
  },
  // ── I15 통과 사실 1개 → 목록에서 빠짐 (FR-19) ────────────────
  {
    anchor: 'i15a',
    articles: [
      {
        id: 'i15a', src: 'techdaily', title: '헬릭스소프트, 코딩 에이전트 가격 30% 인하', event: '2026-12-05', pub: '2026-12-05', fields: ['industry'],
        body: ['코딩 에이전트 가격 경쟁이 시작됐다.', '헬릭스소프트는 코딩 에이전트 요금을 30% 내렸다.', '헬릭스소프트는 기업 고객 수가 2만 곳을 넘었다고 밝혔다.'],
        claims: [
          { s: '헬릭스소프트', a: '내렸다', o: '코딩 에이전트 요금', v: '30%', t: 'event', ev: '헬릭스소프트는 코딩 에이전트 요금을 30% 내렸다.' },
          { s: '헬릭스소프트', a: '밝혔다', o: '기업 고객 수', v: '2만 곳', t: 'event', ev: '헬릭스소프트는 기업 고객 수가 2만 곳을 넘었다고 밝혔다.' },
        ],
      },
      {
        id: 'i15b', src: 'datajournal', title: '코딩 에이전트 요금 경쟁…헬릭스소프트 30% 인하', event: '2026-12-05', pub: '2026-12-06', fields: ['industry'],
        body: ['개발 도구 시장에서 가격 인하 압박이 커지고 있다.', '헬릭스소프트는 코딩 에이전트 요금을 30% 내렸다.', '경쟁사들도 대응을 검토하고 있다.'],
        claims: [{ s: '헬릭스소프트', a: '내렸다', o: '코딩 에이전트 요금', v: '30%', t: 'event', ev: '헬릭스소프트는 코딩 에이전트 요금을 30% 내렸다.' }],
      },
    ],
    sentences: [
      { slot: 'headline', kind: 'fact', text: '헬릭스소프트, 코딩 에이전트 요금 30% 인하', cites: ['i15a#1'] },
    ],
  },
];

/** 이슈로 묶이지만 목록에서 빠지는 기사들 (단일 보도) */
export const SINGLE_REPORTS: ArticleDef[] = [
  // 같은 통신사 기사를 실은 매체 3곳 → 독립 출처 1곳
  ...['newshub', 'koreapost', 'dailyon'].map((src, i): ArticleDef => ({
    id: `i08${'abc'[i]}`, src, title: ['아시아 5개국, AI 인재 교류 협정 논의', '아시아 5개국 AI 인재 협정 추진', '5개국 AI 인재 교류 협정 논의 착수'][i],
    event: '2026-12-05', pub: '2026-12-05', fields: ['global'], wire: '한빛통신',
    body: ['아시아 5개국 정부 대표가 AI 인재 교류 협정을 논의하기 위해 모였다.', '협정이 맺어지면 AI 연구자의 비자 발급 기간이 줄어든다.', '(한빛통신)'],
    claims: [],
  })),
  {
    id: 'i09a', src: 'datajournal', title: '미리내전자, AI 데이터센터 사업 매각 검토', event: '2026-12-06', pub: '2026-12-06', fields: ['economy'],
    body: ['미리내전자가 AI 데이터센터 사업 매각을 검토하는 것으로 알려졌다.', '회사는 공식 입장을 내지 않았다.'], claims: [],
  },
  {
    id: 'i10a', src: 'asiabiz', title: '헬릭스소프트, 사내 코딩 도구 AI로 전면 교체', event: '2026-12-02', pub: '2026-12-02', fields: ['industry'],
    body: ['헬릭스소프트가 사내 개발 도구를 AI 기반으로 전면 교체했다.', '개발자 생산성이 크게 올랐다고 회사 관계자는 전했다.'], claims: [],
  },
  // 커뮤니티 글만 있는 묶음 → 이슈 후보 아님
  { id: 'i16a', src: 'agora', title: '요즘 쓰는 프롬프트 공유합니다', event: '2026-12-07', pub: '2026-12-07', fields: ['industry'], body: ['일상 업무에서 쓰는 프롬프트 모음을 공유합니다.'], claims: [] },
];
