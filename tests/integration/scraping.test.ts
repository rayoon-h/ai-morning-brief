// 웹 스크래핑: 본문 추출(Readability), RSS 없는 목록 페이지, robots.txt 지키기
import { describe, expect, it } from 'vitest';
import { collect, extractBody, isAttachmentNotice, parseListPage } from '../../pipeline/collect';
import { isAllowed, parseRobots } from '../../pipeline/robots';
import { src } from '../helpers';

const para = (s: string) => `<p>${s.repeat(6)}</p>`;
const articleHtml = `<html><head><title>t</title></head><body>
  <nav><ul><li><a href="/">홈</a></li><li><a href="/news">뉴스</a></li></ul><p>${'메뉴 안내 문구입니다. '.repeat(4)}</p></nav>
  <div class="ad">${'광고 문구 '.repeat(20)}</div>
  <main><article><h1>노바AI 새 모델</h1>
    ${para('노바AI는 12월 5일 새 추론 모델 노바-3를 공개했다. ')}
    ${para('회사는 응답 속도가 이전 모델보다 2배 빠르다고 밝혔다. ')}
  </article></main>
  <footer><p>${'저작권 안내 문구입니다. '.repeat(4)}</p></footer></body></html>`;

describe('본문 추출', () => {
  it('Readability로 본문을 뽑는다', () => {
    const body = extractBody(articleHtml, 'https://n.example/a')!;
    expect(body).toContain('노바AI는 12월 5일 새 추론 모델 노바-3를 공개했다.');
    expect(body).toContain('2배 빠르다고');
  });

  it('본문이 첨부파일에만 있는 안내 페이지는 본문 없음으로 본다 (LLM을 부르지 않게)', () => {
    const notice = '관련 보도자료 내용입니다. 자세한 내용은 첨부파일을 참고하시기 바랍니다.';
    expect(isAttachmentNotice(notice)).toBe(true);
    expect(isAttachmentNotice('노바AI는 새 모델을 공개했다.'.repeat(50) + ' 자세한 내용은 첨부파일을 참고')).toBe(false);
    expect(extractBody(`<html><body><article><h1>제목</h1><p>${notice}</p><p>${notice}</p><p>${notice}</p></article></body></html>`)).toBeNull();
  });
});

describe('RSS 없는 목록 페이지', () => {
  const list = `<html><body><div class="board">
    <a href="/bbs/view.do?nttSeqNo=101" onclick="fn_detail(101)"><p class="title">AI 기본법 시행령 입법예고</p><div class="meta">부서 담당자</div></a>
    <a href="/bbs/view.do?nttSeqNo=102"><p class="title">  2026 클라우드·데이터
      진흥주간 개막 </p></a>
    <a href="/bbs/view.do?nttSeqNo=101"><p class="title">중복</p></a>
    <a href="/notice">공지</a>
  </div></body></html>`;

  it('선택자로 기사 링크와 제목을 찾고, 주소를 절대 경로로 바꾸고, 중복을 뺀다', () => {
    const items = parseListPage(list, 'https://gov.example/bbs/list.do?x=1', { item: "a[href*='nttSeqNo']", title: '.title' }, '2026-12-14T00:00:00Z');
    expect(items).toEqual([
      { title: 'AI 기본법 시행령 입법예고', link: 'https://gov.example/bbs/view.do?nttSeqNo=101', publishedAt: '2026-12-14T00:00:00Z', summary: '' },
      { title: '2026 클라우드·데이터 진흥주간 개막', link: 'https://gov.example/bbs/view.do?nttSeqNo=102', publishedAt: '2026-12-14T00:00:00Z', summary: '' },
    ]);
  });

  it('수집기가 list_page 출처를 읽는다 (ai_filter 함께 적용)', async () => {
    const fetchImpl = (async (url: string) => {
      if (url.endsWith('/robots.txt')) return new Response('', { status: 404 });
      if (url.includes('list.do')) return new Response(list);
      return new Response(articleHtml);
    }) as typeof fetch;
    const s = src('gov', 'T1', { method: 'list_page', url: 'https://gov.example/bbs/list.do', aiFilter: true, list: { item: "a[href*='nttSeqNo']", title: '.title' } });
    const r = await collect([s], { now: '2026-12-14T00:00:00Z', fetchImpl });
    expect(r.articles.map((a) => a.title)).toEqual(['AI 기본법 시행령 입법예고']);
    expect(r.articles[0].access).toBe('ok');
    expect(r.attempts[0]).toMatchObject({ ok: true, newItems: 2 });
  });
});

describe('robots.txt', () => {
  const txt = `
User-agent: Googlebot
Disallow: /

User-agent: *
Disallow: /private/
Disallow: /*.pdf$
Allow: /private/press/
# 주석
`;
  const rules = parseRobots(txt);

  it('* 그룹 규칙을 쓰고, 가장 긴 규칙이 이긴다', () => {
    expect(isAllowed(rules, 'https://a.example/news/1')).toBe(true);
    expect(isAllowed(rules, 'https://a.example/private/x')).toBe(false);
    expect(isAllowed(rules, 'https://a.example/private/press/1')).toBe(true);
    expect(isAllowed(rules, 'https://a.example/files/a.pdf')).toBe(false);
    expect(isAllowed(rules, 'https://a.example/files/a.pdf?x=1')).toBe(true);
  });

  it('우리 이름 그룹이 있으면 그것을 따른다', () => {
    const own = parseRobots('User-agent: *\nDisallow:\n\nUser-agent: ai-morning-brief\nDisallow: /');
    expect(isAllowed(own, 'https://a.example/')).toBe(false);
    expect(isAllowed(parseRobots('User-agent: *\nDisallow:'), 'https://a.example/x')).toBe(true);
  });

  it('막힌 기사는 열지 않고, 막힌 출처는 실패로 세지 않는다', async () => {
    const opened: string[] = [];
    const rss = `<?xml version="1.0"?><rss><channel>
      <item><title>공개 기사</title><link>https://n.example/news/1</link></item>
      <item><title>막힌 기사</title><link>https://n.example/private/2</link></item></channel></rss>`;
    const fetchImpl = (async (url: string) => {
      if (url === 'https://n.example/robots.txt') return new Response('User-agent: *\nDisallow: /private/');
      if (url === 'https://blocked.example/robots.txt') return new Response('User-agent: *\nDisallow: /');
      opened.push(url);
      if (url.includes('feed')) return new Response(rss);
      return new Response(articleHtml);
    }) as typeof fetch;
    const r = await collect([src('n', 'T2', { url: 'https://n.example/feed' }), src('b', 'T2', { url: 'https://blocked.example/feed' })], {
      now: '2026-12-14T00:00:00Z',
      fetchImpl,
    });
    expect(opened).toEqual(['https://n.example/feed', 'https://n.example/news/1']);
    expect(r.articles.map((a) => a.access)).toEqual(['ok', 'blocked']);
    expect(r.disallowed).toEqual(['https://n.example/private/2', 'https://blocked.example/feed']);
    expect(r.attempts.map((a) => a.sourceId)).toEqual(['n']);
  });

  it('robots.txt를 확인할 수 없으면(5xx) 수집하지 않고 출처 실패로 남긴다 (FR-05)', async () => {
    const opened: string[] = [];
    const fetchImpl = (async (url: string) => {
      if (url.endsWith('/robots.txt')) return new Response('', { status: 503 });
      opened.push(url);
      return new Response('x');
    }) as typeof fetch;
    const r = await collect([src('n', 'T2', { url: 'https://n.example/feed' })], { now: '2026-12-14T00:00:00Z', fetchImpl });
    expect(opened).toEqual([]);
    expect(r.disallowed).toEqual([]);
    expect(r.attempts).toEqual([{ sourceId: 'n', at: '2026-12-14T00:00:00Z', ok: false, newItems: 0 }]);
  });
});
