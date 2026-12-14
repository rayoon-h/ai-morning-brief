/* global process */
// 테스트용 가짜 로컬 TTS: 표준 입력 글과 화자를 출력 파일에 적는다. 글에 "실패"가 있으면 실패한다.
import { writeFileSync } from 'node:fs';
const arg = (k) => process.argv[process.argv.indexOf(k) + 1];
let text = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => (text += d));
process.stdin.on('end', () => {
  if (text.includes('실패')) {
    process.stderr.write('합성 실패');
    process.exit(3);
  }
  writeFileSync(arg('--out'), `RIFF:${arg('--speaker')}:${text}`);
});
