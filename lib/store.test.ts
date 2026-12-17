import { describe, it, expect, beforeEach } from 'vitest';
import { getKbState, replaceKb, resetKb } from './store';

beforeEach(() => {
  resetKb();
});

describe('kb store', () => {
  it('初始为空', () => {
    const s = getKbState();
    expect(s.chunks).toEqual([]);
    expect(s.chunkCount).toBe(0);
  });

  it('replaceKb 覆盖旧数据', () => {
    replaceKb([{ id: 'a-0', text: 'old', source: 'a.txt', index: 0 }], 'a.txt');
    replaceKb([{ id: 'b-0', text: 'new', source: 'b.pdf', index: 0 }], 'b.pdf');
    const s = getKbState();
    expect(s.kbName).toBe('b.pdf');
    expect(s.chunkCount).toBe(1);
    expect(s.chunks[0].text).toBe('new');
  });
});