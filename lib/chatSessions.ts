export type ChatSession = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: any[];
};

export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export const STORAGE_KEY = 'ai_chat_sessions_v1';
export const MAX_SESSIONS = 20;

export function getMessageText(message: any): string {
  return (
    message?.parts
      ?.filter((part: any) => part.type === 'text')
      .map((part: any) => part.text)
      .join('') || ''
  );
}

export function createSessionId(): string {
  return `s-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createSession(now = Date.now()): ChatSession {
  return {
    id: createSessionId(),
    title: '新会话',
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

export function getSessionTitle(messages: any[], fallback = '新会话'): string {
  const firstUser = messages.find((m: any) => m.role === 'user');
  const text = getMessageText(firstUser).trim();
  if (!text) return fallback;
  return text.slice(0, 18) + (text.length > 18 ? '…' : '');
}

export function loadSessionStore(storage?: StorageLike): {
  sessions: ChatSession[];
  activeId: string | null;
} {
  try {
    if (!storage) return { sessions: [], activeId: null };

    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { sessions: [], activeId: null };

    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.sessions)) {
      return { sessions: [], activeId: null };
    }

    return {
      sessions: parsed.sessions,
      activeId: parsed.activeId ?? null,
    };
  } catch (e) {
    console.error('读取会话历史失败', e);
    return { sessions: [], activeId: null };
  }
}

export function saveSessionStore(
  storage: StorageLike | undefined,
  sessions: ChatSession[],
  activeId: string | null
): void {
  try {
    if (!storage) return;
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        sessions: sessions.slice(0, MAX_SESSIONS),
        activeId,
      })
    );
  } catch (e) {
    console.error('保存会话历史失败', e);
  }
}

export function initializeSessionStore(storage?: StorageLike): {
  sessions: ChatSession[];
  activeId: string;
  messages: any[];
} {
  const { sessions: loaded, activeId } = loadSessionStore(storage);

  if (loaded.length === 0) {
    const initial = createSession();
    const sessions = [initial];
    saveSessionStore(storage, sessions, initial.id);
    return {
      sessions,
      activeId: initial.id,
      messages: [],
    };
  }

  const targetId =
    activeId && loaded.some(s => s.id === activeId)
      ? activeId
      : loaded[0].id;

  const active = loaded.find(s => s.id === targetId);

  return {
    sessions: loaded,
    activeId: targetId,
    messages: active?.messages || [],
  };
}

export function addSession(
  sessions: ChatSession[],
  now = Date.now()
): { sessions: ChatSession[]; newSession: ChatSession; activeId: string } {
  const newSession = createSession(now);
  const nextSessions = [newSession, ...sessions].slice(0, MAX_SESSIONS);
  return {
    sessions: nextSessions,
    newSession,
    activeId: newSession.id,
  };
}

export function switchSession(
  sessions: ChatSession[],
  activeId: string,
  targetId: string
): { activeId: string; messages: any[]; changed: boolean } {
  if (targetId === activeId) {
    const current = sessions.find(s => s.id === activeId);
    return { activeId, messages: current?.messages || [], changed: false };
  }

  const target = sessions.find(s => s.id === targetId);
  if (!target) {
    const current = sessions.find(s => s.id === activeId);
    return { activeId, messages: current?.messages || [], changed: false };
  }

  return {
    activeId: targetId,
    messages: target.messages || [],
    changed: true,
  };
}

export function deleteSession(
  sessions: ChatSession[],
  activeId: string,
  targetId: string,
  now = Date.now()
): { sessions: ChatSession[]; activeId: string; messages: any[] } {
  const remaining = sessions.filter(s => s.id !== targetId);

  if (remaining.length === 0) {
    const fresh = createSession(now);
    return {
      sessions: [fresh],
      activeId: fresh.id,
      messages: [],
    };
  }

  const nextActive =
    targetId === activeId ? remaining[0].id : activeId;
  const target = remaining.find(s => s.id === nextActive);

  return {
    sessions: remaining,
    activeId: nextActive,
    messages: target?.messages || [],
  };
}

export function clearSessionMessages(
  sessions: ChatSession[],
  activeId: string,
  now = Date.now()
): ChatSession[] {
  return sessions.map(s =>
    s.id === activeId
      ? { ...s, messages: [], title: '新会话', updatedAt: now }
      : s
  );
}

export function updateActiveSessionMessages(
  sessions: ChatSession[],
  activeId: string,
  messages: any[],
  now = Date.now()
): ChatSession[] {
  return sessions.map(s => {
    if (s.id !== activeId) return s;

    const nextTitle =
      messages.length === 0
        ? '新会话'
        : getSessionTitle(messages, s.title || '新会话');

    return {
      ...s,
      title: nextTitle,
      updatedAt: now,
      messages,
    };
  });
}