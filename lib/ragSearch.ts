import { hybridScore } from './localSearch';

export type SearchChunkInput = {
  docId?: string;
  fileName?: string;
  source?: string;
  id?: string;
  index: number;
  text: string;
};

export type SearchResultChunk = {
  ref: number;
  source: string;
  index: number;
  score: number;
  similarity: number;
  keywordHitRatio: number;
  matchedTerms: string[];
  text: string;
};

export type SearchChunksResult = {
  found: boolean;
  threshold: number;
  bestScore: number;
  reason?: string;
  chunks: SearchResultChunk[];
};

export type SearchChunksParams = {
  query: string;
  chunks: SearchChunkInput[];
  minScore: number;
  topK?: number;
  maxTextLength?: number;
};

export function searchChunks({
  query,
  chunks,
  minScore,
  topK = 3,
  maxTextLength = 600,
}: SearchChunksParams): SearchChunksResult {
  const cleanQuery = (query || '').trim();

  if (!cleanQuery) {
    return {
      found: false,
      threshold: minScore,
      bestScore: 0,
      reason: '检索关键词为空',
      chunks: [],
    };
  }

  if (!chunks || chunks.length === 0) {
    return {
      found: false,
      threshold: minScore,
      bestScore: 0,
      reason: '当前没有上传任何知识库文档',
      chunks: [],
    };
  }

  const scored = chunks
    .map(item => {
      const h = hybridScore(cleanQuery, item.text);
      return {
        text: item.text,
        source: item.source || item.fileName || '未知文档',
        index: item.index,
        score: h.score,
        similarity: h.similarity,
        keywordHitRatio: h.keywordHitRatio,
        matchedTerms: h.matchedTerms,
      };
    })
    .sort((a, b) => b.score - a.score);

  const aboveThreshold = scored.filter(r => r.score >= minScore);
  const top = aboveThreshold.slice(0, topK);

  console.log(
    `🔧 searchChunks query=${JSON.stringify(cleanQuery)} topScores=${scored
      .slice(0, 5)
      .map(r => r.score.toFixed(2))
      .join(',')} passed=${top.length}`
  );

  if (top.length === 0) {
    return {
      found: false,
      threshold: minScore,
      bestScore: scored[0]?.score ?? 0,
      reason: `未检索到相关内容（最高分 ${scored[0]?.score?.toFixed(3) ?? 0} 低于阈值 ${minScore}）`,
      chunks: [],
    };
  }

  return {
    found: true,
    threshold: minScore,
    bestScore: top[0].score,
    chunks: top.map((r, i) => ({
      ref: i + 1,
      source: r.source,
      index: r.index,
      score: Number(r.score.toFixed(3)),
      similarity: Number(r.similarity.toFixed(3)),
      keywordHitRatio: Number(r.keywordHitRatio.toFixed(2)),
      matchedTerms: r.matchedTerms,
      text: r.text.slice(0, maxTextLength),
    })),
  };
}