import { describe, it, expect } from 'vitest';
import { splitTextIntoChunks, localSimilarity, hybridScore, extractQueryTerms } from './localSearch';

describe('splitTextIntoChunks', () => {
  it('空文本返回空数组', () => {
    expect(splitTextIntoChunks('')).toEqual([]);
  });

  it('短文本返回单个片段', () => {
    const res = splitTextIntoChunks('银河项目前端规范内容', 400, 50);
    expect(res.length).toBe(1);
  });

  it('长文本会被切成多个片段且每块不超过 chunkSize', () => {
    const text = '前端规范。'.repeat(200);
    const chunks = splitTextIntoChunks(text, 100, 20);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(100);
    }
  });

  it('相邻片段存在重叠', () => {
    const text = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.repeat(10);
    const chunks = splitTextIntoChunks(text, 100, 20);
    expect(chunks.length).toBeGreaterThan(1);
    const tail = chunks[0].slice(-20);
    expect(chunks[1].startsWith(tail)).toBe(true);
  });
});

describe('localSimilarity', () => {
  it('相同文本相似度为 1', () => {
    expect(localSimilarity('项目代号银河', '项目代号银河')).toBeCloseTo(1, 5);
  });

  it('完全不相关文本相似度为 0', () => {
    expect(localSimilarity('项目代号银河', '西红柿炒鸡蛋')).toBeLessThan(0.1);
  });

  it('包含关键词的问题得分更高', () => {
    const query = '项目代号是什么';
    const relevant = '我们的项目代号是【银河】';
    const irrelevant = '图片必须加懒加载';
    expect(localSimilarity(query, relevant)).toBeGreaterThan(
      localSimilarity(query, irrelevant)
    );
  });
});

describe('extractQueryTerms', () => {
  it('过滤停用词并提取中英文 token' ,() =>{
    const terms = extractQueryTerms('我们的项目代号是什么？ Next.js15');
    expect(terms).toContain("next");
    expect(terms).toContain("项目");
    expect(terms).not.toContain("什么");
  });
});

describe('hybridScore', () => {
  it('命中关键词时综合分高于不相关文本',() => {
    const q = '项目代号是什么';
    const rel = hybridScore(q, '我们的项目代号是【银河】');
    const irr = hybridScore(q, '图片必须懒加载');
    expect(rel.score).toBeGreaterThan(irr.score);
    expect(rel.matchedTerms.length).toBeGreaterThan(0);
    expect(rel.keywordHitRatio).toBeGreaterThan(0);
  });

  it('空 query 时返回 similarity兜底', () =>{
    const r = hybridScore('', '任意文本');
    expect(r.score).toBe(0);
    expect(r.matchedTerms).toEqual([])
  })
})