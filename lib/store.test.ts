import { describe, it, expect, beforeEach } from 'vitest';
import {
  getKbState,
  upsertDoc,
  removeDoc,
  clearAllDocs,
  getAllChunks,
  listDocSummaries,
} from './store';

beforeEach(() => {
  clearAllDocs();
});

describe('kb store (multi-doc)', () => {
  it('初始为空', () => {
    const s = getKbState();
    expect(s.docs).toEqual([]);
    expect(typeof s.updatedAt).toBe('number');
  });

  it('upsertDoc 可追加多个文档', () => {
    upsertDoc({
      docId: 'a.txt',
      fileName: 'a.txt',
      createdAt: Date.now(),
      chunks: [
        { id: 'a-0', index: 0, text: '旧内容' },
      ],
    });

    upsertDoc({
      docId: 'b.pdf',
      fileName: 'b.pdf',
      createdAt: Date.now(),
      chunks: [
        { id: 'b-0', index: 0, text: '新内容' },
      ],
    });

    const s = getKbState();
    expect(s.docs.length).toBe(2);

    const summaries = listDocSummaries();
    expect(summaries.map(d => d.fileName)).toContain('a.txt');
    expect(summaries.map(d => d.fileName)).toContain('b.pdf');
  });

  it('同名 docId 会覆盖旧文档', () => {
    upsertDoc({
      docId: 'a.txt',
      fileName: 'a.txt',
      createdAt: Date.now(),
      chunks: [{ id: 'a-0', index: 0, text: '旧内容' }],
    });

    upsertDoc({
      docId: 'a.txt',
      fileName: 'a.txt',
      createdAt: Date.now(),
      chunks: [{ id: 'a-0', index: 0, text: '新内容' }],
    });

    const s = getKbState();
    expect(s.docs.length).toBe(1);
    expect(s.docs[0].chunks[0].text).toBe('新内容');
  });

  it('removeDoc 删除指定文档', () => {
    upsertDoc({
      docId: 'a.txt',
      fileName: 'a.txt',
      createdAt: Date.now(),
      chunks: [{ id: 'a-0', index: 0, text: 'A' }],
    });

    upsertDoc({
      docId: 'b.pdf',
      fileName: 'b.pdf',
      createdAt: Date.now(),
      chunks: [{ id: 'b-0', index: 0, text: 'B' }],
    });

    removeDoc('a.txt');

    const s = getKbState();
    expect(s.docs.length).toBe(1);
    expect(s.docs[0].docId).toBe('b.pdf');
  });

  it('clearAllDocs 清空全部文档', () => {
    upsertDoc({
      docId: 'a.txt',
      fileName: 'a.txt',
      createdAt: Date.now(),
      chunks: [{ id: 'a-0', index: 0, text: 'A' }],
    });

    clearAllDocs();

    const s = getKbState();
    expect(s.docs).toEqual([]);
    expect(getAllChunks()).toEqual([]);
  });

  it('getAllChunks 汇总所有文档片段并带 fileName', () => {
    upsertDoc({
      docId: 'a.txt',
      fileName: 'a.txt',
      createdAt: Date.now(),
      chunks: [
        { id: 'a-0', index: 0, text: 'A0' },
        { id: 'a-1', index: 1, text: 'A1' },
      ],
    });

    upsertDoc({
      docId: 'b.pdf',
      fileName: 'b.pdf',
      createdAt: Date.now(),
      chunks: [
        { id: 'b-0', index: 0, text: 'B0' },
      ],
    });

    const all = getAllChunks();
    expect(all.length).toBe(3);
    expect(all.some(c => c.fileName === 'a.txt' && c.text === 'A0')).toBe(true);
    expect(all.some(c => c.fileName === 'b.pdf' && c.text === 'B0')).toBe(true);
  });
});