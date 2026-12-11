// 다루는 범위(3장 비목표: AI 밖의 일반 뉴스는 다루지 않는다).
// 일반 피드(ai_filter: true)에서 온 기사는 제목·요약에 AI 관련 표현이 있을 때만 수집한다. LLM을 쓰지 않는다.

const PATTERNS: RegExp[] = [
  // 영어: 'AI'는 대문자 단어로만 (aid, AIDS, said 등 제외)
  /(?<![A-Za-z])A\.?I(?![A-Za-z])/,
  /\b(artificial intelligence|machine learning|deep learning|neural net(work)?s?|generative|large language models?|foundation models?|chatbots?|LLMs?|GPUs?|AGI)\b/i,
  /\b(OpenAI|Anthropic|DeepMind|ChatGPT|GPT-?\d|Gemini|Claude|Copilot|Llama|Mistral|Hugging ?Face)\b/i,
  // 한국어
  /인공지능|생성형|머신러닝|기계학습|딥러닝|챗봇|언어모델|초거대|에이전트|GPU|오픈AI|엔비디아/,
];

export function isAiRelated(text: string): boolean {
  return PATTERNS.some((p) => p.test(text));
}
