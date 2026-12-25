import { describe, it, expect } from 'vitest';
import { searchChunks } from './ragSearch';

const sampleChunks = [
  {
    fileName: 'test.md',
    index: 0,
    text: '我们的项目代号是【银河】。前端主框架必须使用 Next.js 15。',
  },
  {
    fileName: 'test.md',
    index: 1,
    text: '所有的图片必须加上懒加载属性（loading="lazy"）。',
  },
  {
    fileName: 'test.md',
    index: 2,
    text: '廖晓青的专属幸运数字是 88888，最终上线日期是 2027 年 1 月 31 日。',
  },
];

describe('searchChunks', () => {
  it('空 query 返回 found=false 且 reason=检索关键词为空', () => {
    const res = searchChunks({
      query: '   ',
      chunks: sampleChunks,
      minScore: 0.12,
    });

    expect(res.found).toBe(false);
    expect(res.reason).toBe('检索关键词为空');
    expect(res.chunks).toEqual([]);
    expect(res.threshold).toBe(0.12);
  });

  it('空 chunks 返回 found=false 且 reason=当前没有上传任何知识库文档', () => {
    const res = searchChunks({
      query: '项目代号是什么',
      chunks: [],
      minScore: 0.12,
    });

    expect(res.found).toBe(false);
    expect(res.reason).toBe('当前没有上传任何知识库文档');
    expect(res.chunks).toEqual([]);
  });

  it('文档内问题命中 Top1，并带 ref/source/index/score/matchedTerms', () => {
    const res = searchChunks({
      query: '我们的项目代号是什么？前端主框架用什么？',
      chunks: sampleChunks,
      minScore: 0.12,
      topK: 3,
    });

    expect(res.found).toBe(true);
    expect(res.chunks.length).toBeGreaterThan(0);

    const top = res.chunks[0];
    expect(top.ref).toBe(1);
    expect(top.source).toBe('test.md');
    expect(top.index).toBe(0);
    expect(top.text).toContain('银河');
    expect(top.text).toContain('Next.js 15');
    expect(typeof top.score).toBe('number');
    expect(Array.isArray(top.matchedTerms)).toBe(true);
    expect(top.matchedTerms.length).toBeGreaterThan(0);
  });

  it('阈值过高时返回 found=false，并带 bestScore 与 reason', () => {
    const res = searchChunks({
      query: '项目代号是什么',
      chunks: sampleChunks,
      minScore: 0.99,
    });

    expect(res.found).toBe(false);
    expect(res.chunks).toEqual([]);
    expect(res.bestScore).toBeGreaterThanOrEqual(0);
    expect(res.bestScore).toBeLessThan(1);
    expect(res.reason).toContain('低于阈值');
  });

  it('结果按 score 降序，ref 从 1 开始连续编号', () => {
    const res = searchChunks({
      query: '幸运数字是多少',
      chunks: sampleChunks,
      minScore: 0.01,
      topK: 3,
    });

    expect(res.found).toBe(true);
    expect(res.chunks[0].text).toContain('88888');
    expect(res.chunks.map(c => c.ref)).toEqual(
      res.chunks.map((_, i) => i + 1)
    );

    for (let i = 1; i < res.chunks.length; i++) {
      expect(res.chunks[i - 1].score).toBeGreaterThanOrEqual(res.chunks[i].score);
    }
  });

  it('不相关文档外问题被阈值拦截', () => {
    const res = searchChunks({
      query: 'Kubernetes 部署方案',
      chunks: sampleChunks,
      minScore: 0.12,
    });

    expect(res.found).toBe(false);
    expect(res.chunks).toEqual([]);
  });

  it('TopK 限制生效', () => {
    const res = searchChunks({
      query: '项目代号是什么',
      chunks: sampleChunks,
      minScore: 0.01,
      topK: 1,
    });

    expect(res.found).toBe(true);
    expect(res.chunks.length).toBeLessThanOrEqual(1);
  });
});