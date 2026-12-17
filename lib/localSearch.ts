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