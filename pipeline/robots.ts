// robots.txt 지키기: 사이트가 막아 둔 경로는 수집하지 않는다.
// 규칙: 우리 이름(ai-morning-brief) 그룹이 있으면 그것을, 없으면 '*' 그룹을 쓴다.
// 가장 긴 규칙이 이기고, 길이가 같으면 Allow가 이긴다. '*'(아무 글자)와 '$'(끝)를 지원한다.

export const BOT_NAME = 'ai-morning-brief';

interface Rule {
  allow: boolean;
  path: string;
}


export function parseRobots(text: string, bot = BOT_NAME): Rule[] {
  const groups: Array<{ agents: string[]; rules: Rule[] }> = [];
  let cur: { agents: string[]; rules: Rule[] } | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) groups.push((cur = { agents: [], rules: [] }));
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (!cur) continue;
      if (key === 'allow' || key === 'disallow') {
        if (key === 'disallow' && val === '') continue; // 빈 Disallow = 전부 허용
        cur.rules.push({ allow: key === 'allow', path: val });
      }
    }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && bot.toLowerCase().includes(a)));
  const chosen = mine.length ? mine : groups.filter((g) => g.agents.includes('*'));
  return chosen.flatMap((g) => g.rules);
}

function matches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith('$');
  const body = (anchored ? pattern.slice(0, -1) : pattern).split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`^${body.join('.*')}${anchored ? '$' : ''}`).test(path);
}

export function isAllowed(rules: Rule[], url: string): boolean {
  const u = new URL(url);
  const path = u.pathname + u.search;
  let best: Rule | null = null;
  for (const r of rules) {
    if (!matches(r.path, path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return !best || best.allow;
}

/**
 * 호스트마다 robots.txt를 한 번만 읽는다 (RFC 9309).
 * 없으면(4xx) 전부 허용. 서버 오류(5xx)나 연결 실패면 'unreachable': 수집하지 않고, 출처 상태에는 실패로 남긴다.
 */
export type RobotsVerdict = 'allowed' | 'disallowed' | 'unreachable';

export class RobotsCache {
  private cache = new Map<string, Promise<Rule[] | null>>();
  constructor(private fetchImpl: typeof fetch, private userAgent: string) {}

  async check(url: string): Promise<RobotsVerdict> {
    const origin = new URL(url).origin;
    let p = this.cache.get(origin);
    if (!p) {
      p = this.fetchImpl(`${origin}/robots.txt`, { headers: { 'user-agent': this.userAgent } })
        .then(async (r) => (r.ok ? parseRobots(await r.text()) : r.status >= 500 ? null : []))
        .catch(() => null);
      this.cache.set(origin, p);
    }
    const rules = await p;
    if (rules === null) return 'unreachable';
    return isAllowed(rules, url) ? 'allowed' : 'disallowed';
  }
}
