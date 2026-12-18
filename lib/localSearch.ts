// 把文本转成轻量本地特征向量（无需外部 API）
function getFeatures(text: string): Map<string, number> {
  const features = new Map<string, number>();
  const clean = text.toLowerCase();

  // 英文/数字按单词切分
  const words = clean.match(/[a-z0-9]+/g) || [];
  for (const w of words) {
    features.set(w, (features.get(w) || 0) + 1);
  }

  // 中文按二元组切分（bigram）
  const chinese = clean.match(/[\u4e00-\u9fa5]+/g) || [];
  for (const seg of chinese) {
    for (let i = 0; i < seg.length - 1; i++) {
      const bigram = seg.slice(i, i + 2);
      features.set(bigram, (features.get(bigram) || 0) + 1);
    }
    if (seg.length === 1) {
      features.set(seg, (features.get(seg) || 0) + 1);
    }
  }

  return features;
}

export function localSimilarity(a: string, b: string): number {
  const fa = getFeatures(a);
  const fb = getFeatures(b);
  if (fa.size === 0 || fb.size === 0) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;

  fa.forEach((v, k) => {
    normA += v * v;
    if (fb.has(k)) dot += v * (fb.get(k) || 0);
  });
  fb.forEach(v => { normB += v * v; });

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
// 固定长度 + 重叠的滑动窗口切块
export function splitTextIntoChunks(
  text: string,
  chunkSize = 400,
  overlap = 50
): string[] {
  const clean = text.replace(/\r\n/g, "\n").trim();
  if (!clean) return [];

  const chunks: string[] = [];
  let start = 0;

  while (start < clean.length) {
    const end = Math.min(start + chunkSize, clean.length);
    const piece = clean.slice(start, end).trim();
    if (piece.length >= 10) chunks.push(piece);
    if (end === clean.length) break;
    start = end - overlap; // 往后退 overlap 个字符，保证上下文连贯
  }
  return chunks;
}

// 简单停用词表，避免"的、了、是、什么"等把命中率拉低
const STOP_WORDS = new Set([
  '的', '了', '是', '在', '和', '与', '及', '或', '也', '就', '都',
  '什么', '怎么', '如何', '请问', '一下', '这个', '那个', '我们', '你们',
]);

// 提取 query 的有效 token：中文 bigram + 英文/数字词
export function extractQueryTerms(query: string): string[] {
  const clean = query.toLowerCase();
  const terms = new Set<string>();
  // 英文/数字
  const words = clean.match(/[a-z0-9]+/g) || [];
  for (const w of words) {
    if (w.length >= 2) terms.add(w);
  }
  // 中文bigram
  const chinese = clean.match(/[\u4e00-\u9fa5]+/g) || []
  for (const seg of chinese) {
    if (seg.length === 1) {
      if (!STOP_WORDS.has(seg)) terms.add(seg);
      continue
    }
    for (let i = 0; i < seg.length; i++) {
      const bg = seg.slice(i, i+2);
      if(!STOP_WORDS.has(bg)) terms.add(bg)
    }
  }
  return Array.from(terms);
}

export type HybridScoreResult = {
  score: number;          // 综合分 0-1
  similarity: number;     // 原 bigram 余弦
  keywordHitRatio: number;// 关键词命中率 0-1
  matchedTerms: string[]; // 命中的词
};

export function hybridScore(query: string, text: string): HybridScoreResult {
  const similarity = localSimilarity(query, text);
  const terms = extractQueryTerms(query);

  if (terms.length === 0) {
    return { score: similarity, similarity, keywordHitRatio: 0, matchedTerms: [] };
  }

  const lower = text.toLowerCase();
  const matchedTerms: string[] = [];
  for (const t of terms) {
    if (lower.includes(t)) matchedTerms.push(t);
  }

  const keywordHitRatio = matchedTerms.length / terms.length;
  const score = similarity * 0.7 + keywordHitRatio * 0.3;

  return {
    score,
    similarity,
    keywordHitRatio,
    matchedTerms: matchedTerms.slice(0, 8),
  };
}