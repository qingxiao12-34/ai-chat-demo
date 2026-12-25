import { describe, it, expect } from 'vitest';
import {
  STORAGE_KEY,
  MAX_SESSIONS,
  getMessageText,
  getSessionTitle,
  loadSessionStore,
  saveSessionStore,
  initializeSessionStore,
  addSession,
  switchSession,
  deleteSession,
  clearSessionMessages,
  updateActiveSessionMessages,
  type ChatSession,
  type StorageLike,
} from './chatSessions';

function createMockStorage(): StorageLike & { dump: () => Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key, value) {
      map.set(key, value);
    },
    dump() {
      return Object.fromEntries(map);
    },
  };
}

function makeSession(id: string, messages: any[] = []): ChatSession {
  return {
    id,
    title: '新会话',
    createdAt: 1000,
    updatedAt: 1000,
    messages,
  };
}

describe('getMessageText / getSessionTitle', () => {
  it('从 parts 提取 text', () => {
    const msg = {
      role: 'user',
      parts: [
        { type: 'text', text: '你好' },
        { type: 'tool-getCurrentTime', toolName: 'getCurrentTime' },
        { type: 'text', text: '世界' },
      ],
    };
    expect(getMessageText(msg)).toBe('你好世界');
  });

  it('空消息返回空字符串', () => {
    expect(getMessageText({})).toBe('');
    expect(getMessageText(null)).toBe('');
  });

  it('取第一条 user 消息并截断到 18 字符', () => {
    const messages = [
      { role: 'assistant', parts: [{ type: 'text', text: '欢迎' }] },
      { role: 'user', parts: [{ type: 'text', text: '这是一个超过十八个字符的用户问题用来测试截断效果' }] },
    ];
    const title = getSessionTitle(messages);
    expect(title.endsWith('…')).toBe(true);
    expect(title.length).toBeLessThanOrEqual(19);
  });

  it('没有 user 消息返回 fallback', () => {
    expect(getSessionTitle([], '新会话')).toBe('新会话');
    expect(getSessionTitle([{ role: 'assistant', parts: [] }], '新会话')).toBe('新会话');
  });
});

describe('load / save / initialize', () => {
  it('无 storage 或空数据返回空', () => {
    expect(loadSessionStore(undefined)).toEqual({ sessions: [], activeId: null });
    const storage = createMockStorage();
    expect(loadSessionStore(storage)).toEqual({ sessions: [], activeId: null });
  });

  it('非法 JSON 返回空', () => {
    const storage = createMockStorage();
    storage.setItem(STORAGE_KEY, '{bad json');
    expect(loadSessionStore(storage)).toEqual({ sessions: [], activeId: null });
  });

  it('initializeSessionStore 首次创建初始会话并落盘', () => {
    const storage = createMockStorage();
    const res = initializeSessionStore(storage);

    expect(res.sessions.length).toBe(1);
    expect(res.activeId).toBe(res.sessions[0].id);
    expect(res.messages).toEqual([]);

    const saved = JSON.parse(storage.getItem(STORAGE_KEY)!);
    expect(saved.activeId).toBe(res.activeId);
    expect(saved.sessions.length).toBe(1);
  });

  it('initializeSessionStore 恢复上次 active 会话消息', () => {
    const storage = createMockStorage();
    const s1 = makeSession('s1', [{ role: 'user', parts: [{ type: 'text', text: '问题1' }] }]);
    const s2 = makeSession('s2', [{ role: 'user', parts: [{ type: 'text', text: '问题2' }] }]);
    saveSessionStore(storage, [s1, s2], 's2');

    const res = initializeSessionStore(storage);
    expect(res.activeId).toBe('s2');
    expect(res.messages[0].parts[0].text).toBe('问题2');
  });

  it('initializeSessionStore 在 activeId 不存在时回退到第一条', () => {
    const storage = createMockStorage();
    const s1 = makeSession('s1');
    const s2 = makeSession('s2');
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({ sessions: [s1, s2], activeId: 'not-exist' })
    );

    const res = initializeSessionStore(storage);
    expect(res.activeId).toBe('s1');
  });

  it('saveSessionStore 最多保留 MAX_SESSIONS 条', () => {
    const storage = createMockStorage();
    const sessions = Array.from({ length: MAX_SESSIONS + 5 }, (_, i) => makeSession(`s${i}`));
    saveSessionStore(storage, sessions, 's0');

    const saved = JSON.parse(storage.getItem(STORAGE_KEY)!);
    expect(saved.sessions.length).toBe(MAX_SESSIONS);
  });
});

describe('addSession / switchSession', () => {
  it('addSession 前置新会话并切换 active', () => {
    const sessions = [makeSession('old')];
    const res = addSession(sessions, 2000);

    expect(res.sessions[0].id).toBe(res.activeId);
    expect(res.sessions.length).toBe(2);
    expect(res.newSession.createdAt).toBe(2000);
  });

  it('addSession 超过上限会截断', () => {
    const sessions = Array.from({ length: MAX_SESSIONS }, (_, i) => makeSession(`s${i}`));
    const res = addSession(sessions);
    expect(res.sessions.length).toBe(MAX_SESSIONS);
  });

  it('switchSession 切到已有会话并返回其消息', () => {
    const s1 = makeSession('s1');
    const s2 = makeSession('s2', [{ role: 'user', parts: [{ type: 'text', text: 'hi' }] }]);
    const res = switchSession([s1, s2], 's1', 's2');

    expect(res.changed).toBe(true);
    expect(res.activeId).toBe('s2');
    expect(res.messages.length).toBe(1);
  });

  it('switchSession 相同 id 或不存在 id 不改变', () => {
    const s1 = makeSession('s1');
    expect(switchSession([s1], 's1', 's1').changed).toBe(false);
    expect(switchSession([s1], 's1', 'missing').changed).toBe(false);
    expect(switchSession([s1], 's1', 'missing').activeId).toBe('s1');
  });
});

describe('deleteSession', () => {
  it('删除非当前会话，active 不变', () => {
    const s1 = makeSession('s1');
    const s2 = makeSession('s2');
    const res = deleteSession([s1, s2], 's1', 's2');

    expect(res.activeId).toBe('s1');
    expect(res.sessions.length).toBe(1);
  });

  it('删除当前会话，切到剩余第一条', () => {
    const s1 = makeSession('s1');
    const s2 = makeSession('s2', [{ role: 'user', parts: [{ type: 'text', text: 's2msg' }] }]);
    const res = deleteSession([s1, s2], 's1', 's1');

    expect(res.activeId).toBe('s2');
    expect(res.messages[0].parts[0].text).toBe('s2msg');
  });

  it('删除最后一个会话时自动创建新会话', () => {
    const s1 = makeSession('s1');
    const res = deleteSession([s1], 's1', 's1', 3000);

    expect(res.sessions.length).toBe(1);
    expect(res.activeId).toBe(res.sessions[0].id);
    expect(res.messages).toEqual([]);
  });
});

describe('clearSessionMessages / updateActiveSessionMessages', () => {
  it('清空当前会话只清当前，其他会话不变', () => {
    const s1 = makeSession('s1', [{ role: 'user', parts: [{ type: 'text', text: 'a' }] }]);
    const s2 = makeSession('s2', [{ role: 'user', parts: [{ type: 'text', text: 'b' }] }]);

    const next = clearSessionMessages([s1, s2], 's1', 4000);
    const target = next.find(s => s.id === 's1')!;
    const other = next.find(s => s.id === 's2')!;

    expect(target.messages).toEqual([]);
    expect(target.title).toBe('新会话');
    expect(other.messages.length).toBe(1);
  });

  it('更新当前会话消息并生成标题', () => {
    const s1 = makeSession('s1');
    const s2 = makeSession('s2');

    const next = updateActiveSessionMessages(
      [s1, s2],
      's1',
      [{ role: 'user', parts: [{ type: 'text', text: '项目代号是什么' }] }],
      5000
    );

    const target = next.find(s => s.id === 's1')!;
    expect(target.title).toBe('项目代号是什么');
    expect(target.messages.length).toBe(1);
    expect(target.updatedAt).toBe(5000);
  });

  it('更新当前会话为空消息时标题重置为新会话', () => {
    const s1 = { ...makeSession('s1'), title: '旧标题' };
    const next = updateActiveSessionMessages([s1], 's1', [], 6000);
    expect(next[0].title).toBe('新会话');
  });
});