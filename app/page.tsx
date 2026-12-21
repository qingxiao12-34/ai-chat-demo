'use client';

type DocSummary = {
  docId: string;
  fileName: string;
  chunkCount: number;
  createdAt: number;
}
type ChatSession = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: any[];
}
type PreviewDoc = {
  fileName: string;
  chunks: { id: string; index: number; text: string }[];
};
const STORAGE_KEY = 'ai_chat_sessions_v1';
const MAX_SESSIONS = 20;


import { useChat } from '@ai-sdk/react';
import { useState, useRef, useEffect } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // 忽略
    }
  };
  return (
    <div className="not-prose relative my-4 rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={handleCopy}
        className="absolute right-2 top-2 z-20 text-[11px] px-2 py-1 rounded bg-slate-600 text-white hover:bg-slate-500 border border-slate-500 shadow"
      >
        {copied ? '已复制' : '复制代码'}
      </button>

      <SyntaxHighlighter
        PreTag="div"
        language={language}
        style={vscDarkPlus}
        customStyle={{
          margin: 0,
          fontSize: '14px',
          paddingTop: '40px',
          paddingRight: '16px',
        }}
      >
        {code.replace(/\n$/, '')}
      </SyntaxHighlighter>
    </div>
  );
}

const HighlightText = ({ text, terms }: { text: string; terms?: string[] }) => {
  const list = (terms || []).filter(Boolean);
  if (!text) return null;
  if (list.length === 0) return <>{text}</>;

  const escaped = list.map(t =>
    t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  );
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);

  return (
    <>
      {parts.map((p, i) => {
        const isHit = list.some(t => t.toLowerCase() === p.toLowerCase());
        return isHit ? (
          <mark key={i} className="bg-yellow-200 text-slate-900 px-0.5 rounded">
            {p}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        );
      })}
    </>
  );
};

export default function Chat() {
  const [input, setInput] = useState('');
  const [kbName, setKbName] = useState<string>("");
  const [chunkCount, setChunkCount] = useState<number>(0);
  const [docs, setDocs] = useState<DocSummary[]>([]);
  const [totalChunks, setTotalChunks] = useState<number>(0);
  const [kbLoading, setKbLoading] = useState<boolean>(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const requestStartRef = useRef<number>(0);
  const timingMapRef = useRef<Record<string, number>>({});
  const [timingTick, setTimingTick] = useState(0);
  const prevStatusRef = useRef<string>('');
  const shouldAutoScrollRef = useRef(true);
  const [copiedId, setCopiedId] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<PreviewDoc | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const refreshDocs = async () => {
    try {
      const res = await fetch('/api/documents', { cache: 'no-store' });
      const data = await res.json();
      setDocs(data.docs || []);
      setTotalChunks(data.totalChunks || 0);
    } catch (e) {
      console.error('获取知识库文档列表失败', e);
    }
  };

  useEffect(() => {
    refreshDocs();
  }, []);

  const handleDeleteDoc = async (docId: string) => {
    if (!confirm(`确认删除文档 ${docId}？`)) return;
    try {
      const res = await fetch(`/api/documents?docId=${encodeURIComponent(docId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error(await res.text());
      await refreshDocs();
    } catch (e: any) {
      alert('删除失败：' + e.message);
    }
  };

  const handleClearAll = async () => {
    if (!confirm('确认清空全部知识库？')) return;
    try {
      const res = await fetch('/api/documents?all=true', { method: 'DELETE' });
      if (!res.ok) throw new Error(await res.text());
      await refreshDocs();
    } catch (e: any) {
      alert('清空失败：' + e.message);
    }
  };


  const { messages, sendMessage, status, stop, setMessages } = useChat({
    onError: (error) => {
      setErrorMsg("请求失败了：" + error.message);
    }
  }
  );

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isLoading = status === 'streaming' || status === 'submitted';

  // useEffect(() => {
  //   messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  // }, [messages]);

  // const handleSubmit = (e: React.FormEvent) => {
  //   e.preventDefault();
  //   if (!input.trim() || isLoading) return;
  //   setErrorMsg('');
  //   shouldAutoScrollRef.current = true;
  //   sendMessage({ text: input });
  //   setInput('');
  // };
  const submitInput = () => {
    if (!input.trim() || isLoading) return;
    setErrorMsg('');
    shouldAutoScrollRef.current = true;
    requestStartRef.current = performance.now();
    sendMessage({ text: input });
    setInput('');
  }
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitInput();
  };

  const getMessageText = (message: any) =>
    message.parts
      ?.filter((part: any) => part.type === 'text')
      .map((part: any) => part.text)
      .join('') || '';

  const loadSessionStore = (): { sessions: ChatSession[]; activeId: string | null } => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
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
  };

  const saveSessionStore = (nextSessions: ChatSession[], nextActiveId: string | null) => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          sessions: nextSessions.slice(0, MAX_SESSIONS),
          activeId: nextActiveId,
        })
      );
    } catch (e) {
      console.error('保存会话历史失败', e);
    }
  };

  const createSessionId = () => `s-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const getSessionTitle = (messages: any[], fallback = '新会话') => {
    const firstUser = messages.find((m: any) => m.role === 'user');
    const text = getMessageText(firstUser || {}).trim();
    if (!text) return fallback;
    return text.slice(0, 18) + (text.length > 18 ? '…' : '');
  };

  const handlePreviewDoc = async (docId: string) => {
    setPreviewLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch(
        `/api/documents?docId=${encodeURIComponent(docId)}`,
        { cache: 'no-store' }
      );
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setPreviewDoc({
        fileName: data.fileName,
        chunks: data.chunks || [],
      });
    } catch (e: any) {
      setErrorMsg('预览片段失败：' + e.message);
    } finally {
      setPreviewLoading(false);
    }
  };
  useEffect(() => {
    const { sessions: loaded, activeId } = loadSessionStore();

    if (loaded.length === 0) {
      const id = createSessionId();
      const initial: ChatSession = {
        id,
        title: '新会话',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: [],
      };
      setSessions([initial]);
      setActiveSessionId(id);
      saveSessionStore([initial], id);
      return;
    }

    const targetId =
      activeId && loaded.some(s => s.id === activeId)
        ? activeId
        : loaded[0].id;

    setSessions(loaded);
    setActiveSessionId(targetId);

    const active = loaded.find(s => s.id === targetId);
    if (active?.messages?.length) {
      setMessages(active.messages);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!activeSessionId) return;

    setSessions(prev => {
      const next = prev.map(s => {
        if (s.id !== activeSessionId) return s;
        return {
          ...s,
          title: getSessionTitle(messages, s.title || '新会话'),
          updatedAt: Date.now(),
          messages,
        };
      });
      saveSessionStore(next, activeSessionId);
      return next;
    });
  }, [messages, activeSessionId]);
  const handleNewSession = () => {
    const id = createSessionId();
    const newSession: ChatSession = {
      id,
      title: '新会话',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
    };

    const nextSessions = [newSession, ...sessions].slice(0, MAX_SESSIONS);
    setSessions(nextSessions);
    setActiveSessionId(id);
    setMessages([]);
    setInput('');
    saveSessionStore(nextSessions, id);
  };
  const handleSwitchSession = (id: string) => {
    if (id === activeSessionId) return;
    const target = sessions.find(s => s.id === id);
    if (!target) return;

    setActiveSessionId(id);
    setMessages(target.messages || []);
    setInput('');
    saveSessionStore(sessions, id);
  };
  const handleDeleteSession = (id: string) => {
    if (!confirm('确认删除这个会话？')) return;

    const remaining = sessions.filter(s => s.id !== id);

    if (remaining.length === 0) {
      const newId = createSessionId();
      const fresh: ChatSession = {
        id: newId,
        title: '新会话',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: [],
      };
      setSessions([fresh]);
      setActiveSessionId(newId);
      setMessages([]);
      saveSessionStore([fresh], newId);
      return;
    }

    const nextActive =
      id === activeSessionId ? remaining[0].id : activeSessionId;

    setSessions(remaining);
    setActiveSessionId(nextActive);
    saveSessionStore(remaining, nextActive);

    const target = remaining.find(s => s.id === nextActive);
    setMessages(target?.messages || []);
  };
  const handleClearCurrent = () => {
    setMessages([]);
    setSessions(prev => {
      const next = prev.map(s =>
        s.id === activeSessionId
          ? { ...s, messages: [], title: '新会话', updatedAt: Date.now() }
          : s
      );
      saveSessionStore(next, activeSessionId);
      return next;
    });
  };

  const handleRegenerate = () => {
    if (isLoading) return;

    // 找最后一条 user 消息
    let lastUserIndex = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        lastUserIndex = i;
        break;
      }
    }
    if (lastUserIndex === -1) return;

    const lastUserText = getMessageText(messages[lastUserIndex]).trim();
    if (!lastUserText) return;

    shouldAutoScrollRef.current = true;
    setErrorMsg('');
    requestStartRef.current = performance.now();

    // 先截断到最后一条 user 之前，再重新发送，避免出现两条一样的 user 消息
    setMessages(messages.slice(0, lastUserIndex));

    // 用 setTimeout 等 React 把 setMessages 提交给 useChat 后再发送
    setTimeout(() => {
      sendMessage({ text: lastUserText });
    }, 0);
  };
  useEffect(() => {
    if (!shouldAutoScrollRef.current) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const prev = prevStatusRef.current;
    const curr = status;

    if ((prev === 'streaming' || prev === 'submitted') && curr === 'ready') {
      const duration = performance.now() - requestStartRef.current;

      for (let i = messages.length - 1; i >= 0; i--) {
        if (messages[i].role === 'assistant') {
          timingMapRef.current[messages[i].id] = duration;
          setTimingTick(t => t + 1);
          break;
        }
      }
    }

    prevStatusRef.current = curr;
  }, [status, messages]);

  const uploadFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    if (
      !lower.endsWith('.txt') &&
      !lower.endsWith('.md') &&
      !lower.endsWith('.pdf')
    ) {
      setErrorMsg('仅支持 .txt / .md / .pdf 文件');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setErrorMsg('文件不能超过 2MB，请压缩后重试');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setKbLoading(true);
    setErrorMsg('');
    try {
      const data = await new Promise<{ chunksCount: number }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/upload');

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              resolve(JSON.parse(xhr.responseText));
            } catch {
              reject(new Error('解析响应失败: ' + xhr.responseText));
            }
          } else {
            reject(new Error(`请求失败 (HTTP ${xhr.status}): ` + xhr.responseText));
          }
        };

        xhr.onerror = () => reject(new Error('网络错误'));
        xhr.send(formData);
      });

      await refreshDocs();
      setKbName(file.name);
      setChunkCount(data.chunksCount);
    } catch (error: any) {
      setErrorMsg('上传失败：' + error.message);
    } finally {
      setKbLoading(false);
    }
  };
  const handleExportCurrent = () => {
    const current = sessions.find(s => s.id === activeSessionId);
    if (!current || messages.length === 0) {
      setErrorMsg('当前会话没有可导出的消息');
      return;
    }

    const lines: string[] = [];
    lines.push(`# ${current.title || 'AI 会话'}`);
    lines.push('');
    lines.push(`导出时间：${new Date().toLocaleString()}`);
    lines.push('');

    for (const m of messages) {
      if (m.role === 'user') {
        lines.push('## 你');
        lines.push('');
        lines.push(getMessageText(m));
        lines.push('');
      } else {
        lines.push('## AI');
        lines.push('');
        lines.push(getMessageText(m));
        lines.push('');
      }
    }

    const blob = new Blob([lines.join('\n')], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(current.title || 'ai-chat').replace(/[\\/:*?"<>|]/g, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="relative flex flex-col w-full max-w-4xl mx-auto h-[100dvh] bg-gray-50 border-x border-gray-200"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDragging(false);
      }}
      onDrop={async (e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) await uploadFile(file);
      }}
    >
      {/* 拖拽蒙层 */}
      {isDragging && (
        <div className="absolute inset-0 z-50 bg-blue-600/10 border-2 border-dashed border-blue-500 rounded-lg flex items-center justify-center pointer-events-none">
          <div className="bg-white px-4 py-2 rounded-lg shadow text-sm text-blue-700">
            松开鼠标上传知识库（.txt / .md / .pdf）
          </div>
        </div>
      )}

      {/* 顶部：会话栏 + 知识库管理 */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 space-y-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handleNewSession}
              className="text-xs px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              + 新建会话
            </button>
            <button
              onClick={handleClearCurrent}
              className="text-xs px-3 py-1.5 bg-red-100 text-red-600 rounded-lg hover:bg-red-200"
            >
              清空当前对话
            </button>
            <button
              onClick={handleExportCurrent}
              className="text-xs px-3 py-1.5 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
            >
              导出 Markdown
            </button>
            <span className="text-xs text-gray-400 ml-auto truncate max-w-[220px]">
              当前会话：{sessions.find(s => s.id === activeSessionId)?.title || '新会话'}
            </span>
          </div>

          <div className="flex gap-2 overflow-x-auto mt-2 pb-1">
            {sessions.map(s => (
              <div
                key={s.id}
                className={`flex items-center gap-1 shrink-0 text-xs px-2 py-1 rounded-lg border cursor-pointer ${s.id === activeSessionId
                    ? 'bg-blue-50 border-blue-300 text-blue-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                onClick={() => handleSwitchSession(s.id)}
              >
                <span className="max-w-[120px] truncate">{s.title || '新会话'}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteSession(s.id);
                  }}
                  className="text-red-400 hover:text-red-600"
                  title="删除会话"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-gray-100 pt-3">
          <div className="flex items-center justify-between">
            <div className="text-xs text-gray-600">
              知识库：{docs.length} 个文档 / {totalChunks} 个片段
            </div>
            <div className="flex gap-2">
              <button
                onClick={refreshDocs}
                className="text-xs px-2 py-1 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                刷新
              </button>
              <button
                onClick={handleClearAll}
                disabled={docs.length === 0}
                className="text-xs px-2 py-1 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 disabled:opacity-50"
              >
                清空知识库
              </button>
            </div>
          </div>

          {docs.length === 0 ? (
            <div className="text-xs text-gray-400 mt-2">尚未上传任何文档</div>
          ) : (
            <ul className="space-y-1 mt-2">
              {docs.map(d => (
                <li
                  key={d.docId}
                  className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 py-1"
                >
                  <button
                    type="button"
                    onClick={() => handlePreviewDoc(d.docId)}
                    className="truncate mr-2 text-left hover:text-blue-600 hover:underline underline-offset-2"
                    title="查看分片"
                  >
                    {d.fileName}（{d.chunkCount} 个片段）
                  </button>
                  <button
                    onClick={() => handleDeleteDoc(d.docId)}
                    className="text-red-500 hover:text-red-700 shrink-0"
                  >
                    删除
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* 错误提示 */}
      {errorMsg && (
        <div className="mx-4 mt-2 text-xs bg-red-50 border border-red-200 text-red-600 rounded-lg px-3 py-2 flex items-center justify-between">
          <span className="break-all">{errorMsg}</span>
          <button
            onClick={() => setErrorMsg('')}
            className="ml-2 underline shrink-0"
          >
            关闭
          </button>
        </div>
      )}

      {/* 聊天记录区 */}
      <div
        ref={scrollContainerRef}
        onScroll={() => {
          const el = scrollContainerRef.current;
          if (!el) return;
          const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
          shouldAutoScrollRef.current = distance < 80;
        }}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-6"
      >
        {messages.length === 0 && (
          <div className="text-center text-gray-400 mt-16 space-y-3">
            <p className="text-sm">
              可以直接提问，或先上传知识库文档（.txt / .md / .pdf）
            </p>
            <div className="flex flex-wrap justify-center gap-2 max-w-2xl mx-auto px-4">
              {[
                '我们的项目代号是什么？前端主框架用什么？',
                '现在几点了？',
                '当前知识库有多少片段？',
                '用 TypeScript 写一个防抖函数',
              ].map(q => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    if (isLoading) return;
                    shouldAutoScrollRef.current = true;
                    setErrorMsg('');
                    requestStartRef.current = performance.now();
                    sendMessage({ text: q });
                  }}
                  disabled={isLoading}
                  className="text-xs px-3 py-1.5 bg-white border border-slate-200 rounded-full hover:bg-slate-50 text-slate-600 disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, msgIndex) => {
          const isUser = m.role === 'user';
          const isLastAssistant = !isUser && msgIndex === messages.length - 1;

          return (
            <div key={m.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[90%] sm:max-w-[85%] p-4 rounded-xl ${isUser
                    ? 'bg-blue-600 text-white rounded-br-none'
                    : 'bg-white border border-gray-200 text-black rounded-bl-none shadow-sm overflow-hidden'
                  }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="font-bold text-sm opacity-70">
                    {isUser ? '你' : 'AI 导师'}
                  </div>
                  {!isUser && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const text = getMessageText(m);
                          if (!text) return;
                          try {
                            await navigator.clipboard.writeText(text);
                            setCopiedId(m.id);
                            setTimeout(() => setCopiedId(''), 1500);
                          } catch {
                            setErrorMsg('复制失败，请手动选择文本复制');
                          }
                        }}
                        className="text-[11px] text-slate-400 hover:text-slate-600"
                      >
                        {copiedId === m.id ? '已复制' : '复制'}
                      </button>
                      {isLastAssistant && !isLoading && (
                        <button
                          type="button"
                          onClick={handleRegenerate}
                          className="text-[11px] text-slate-400 hover:text-slate-600"
                        >
                          重新生成
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isUser && (
                  <div className="whitespace-pre-wrap">{getMessageText(m)}</div>
                )}

                {!isUser &&
                  m.parts?.map((part: any, index) => {
                    if (part.type === 'text') {
                      return (
                        <div
                          key={index}
                          className="prose prose-sm md:prose-base prose-blue max-w-none break-words"
                        >
                          <Markdown
                            remarkPlugins={[remarkGfm]}
                            components={{
                              code(props) {
                                const { children, className, node, ref, ...rest } = props;
                                const match = /language-(\w+)/.exec(className || '');
                                return match ? (
                                  <CodeBlock
                                    language={match[1]}
                                    code={String(children)}
                                  />
                                ) : (
                                  <code
                                    {...rest}
                                    className={`${className} bg-gray-200 text-pink-600 px-1.5 py-0.5 rounded text-sm font-mono`}
                                  >
                                    {children}
                                  </code>
                                );
                              },
                            }}
                          >
                            {part.text}
                          </Markdown>
                        </div>
                      );
                    }

                    const isDynamicTool = part.type === 'dynamic-tool';
                    const isStaticTool =
                      typeof part.type === 'string' && part.type.startsWith('tool-');
                    const isLegacyTool = part.type === 'tool-invocation';

                    if (isDynamicTool || isStaticTool || isLegacyTool) {
                      const toolName =
                        part.toolName ||
                        part.toolInvocation?.toolName ||
                        (isStaticTool ? part.type.replace(/^tool-/, '') : '未知工具');

                      const state =
                        part.state ||
                        part.toolInvocation?.state ||
                        'input-available';

                      const input = part.input || part.toolInvocation?.args;
                      const output = part.output ?? part.toolInvocation?.result;
                      const errorText = part.errorText;

                      const isRunning =
                        state === 'input-streaming' || state === 'input-available';
                      const isError = state === 'output-error' || Boolean(errorText);

                      const label = isRunning
                        ? `正在调用工具：${toolName}`
                        : isError
                          ? `工具调用失败：${toolName}`
                          : `已调用工具：${toolName}`;

                      return (
                        <div
                          key={index}
                          className={`my-2 text-xs rounded-lg border px-3 py-2 ${isError
                              ? 'bg-red-50 border-red-200 text-red-600'
                              : isRunning
                                ? 'bg-blue-50 border-blue-200 text-blue-600'
                                : 'bg-slate-50 border-slate-200 text-slate-600'
                            }`}
                        >
                          <div className="font-medium flex items-center gap-2">
                            {isRunning && (
                              <span className="inline-block w-3 h-3 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                            )}
                            {label}
                          </div>

                          {input && Object.keys(input).length > 0 && (
                            <div className="mt-1 opacity-80 break-all">
                              参数：{JSON.stringify(input)}
                            </div>
                          )}

                          {isError && errorText && (
                            <div className="mt-1 opacity-80 break-all">
                              {String(errorText)}
                            </div>
                          )}

                          {!isRunning &&
                            !isError &&
                            output &&
                            toolName === 'searchKnowledgeBase' && (
                              <div className="mt-1 space-y-1">
                                <div className="text-[11px] text-slate-500">
                                  found: {String(output?.found)} · 阈值{' '}
                                  {output?.threshold ?? '-'} · 最高分{' '}
                                  {output?.bestScore ?? '-'}
                                </div>

                                {output?.found === false && (
                                  <div className="text-[11px] text-amber-600 break-all">
                                    {String(output?.reason ?? '未命中')}
                                  </div>
                                )}

                                {(Array.isArray(output?.chunks) ? output.chunks : [])
                                  .slice(0, 3)
                                  .map((c: any, i: number) => (
                                    <div
                                      key={i}
                                      className="rounded bg-white/70 border border-slate-200 p-2"
                                    >
                                      <div className="text-[11px] text-slate-500">
                                        [{c.ref ?? i + 1}] 来源：{c.source ?? '未知'} · 片段 #
                                        {typeof c.index === 'number' ? c.index + 1 : '?'} ·
                                        得分 {c.score ?? '-'}（相似 {c.similarity ?? '-'} /
                                        命中率 {c.keywordHitRatio ?? '-'}）
                                      </div>

                                      {Array.isArray(c.matchedTerms) &&
                                        c.matchedTerms.length > 0 && (
                                          <div className="mt-1 flex flex-wrap gap-1">
                                            {c.matchedTerms.map(
                                              (t: string, j: number) => (
                                                <span
                                                  key={j}
                                                  className="text-[10px] bg-blue-50 text-blue-600 border border-blue-200 rounded px-1"
                                                >
                                                  {t}
                                                </span>
                                              )
                                            )}
                                          </div>
                                        )}

                                      <div className="text-[11px] text-slate-700 break-all">
                                        <HighlightText
                                          text={String(c.text ?? '').slice(0, 160)}
                                          terms={c.matchedTerms}
                                        />
                                      </div>

                                      {c.text && String(c.text).length > 160 && (
                                        <details className="mt-1">
                                          <summary className="text-[11px] text-blue-600 cursor-pointer select-none">
                                            查看完整片段
                                          </summary>
                                          <div className="mt-1 text-[11px] text-slate-700 whitespace-pre-wrap break-all bg-white border border-slate-200 rounded p-2 max-h-60 overflow-y-auto">
                                            <HighlightText
                                              text={String(c.text)}
                                              terms={c.matchedTerms}
                                            />
                                          </div>
                                        </details>
                                      )}
                                    </div>
                                  ))}
                              </div>
                            )}

                          {!isRunning &&
                            !isError &&
                            output &&
                            toolName !== 'searchKnowledgeBase' && (
                              <details className="mt-1">
                                <summary className="cursor-pointer opacity-80">
                                  查看工具结果摘要
                                </summary>
                                <pre className="mt-1 whitespace-pre-wrap break-all text-[11px]">
                                  {JSON.stringify(output, null, 2).slice(0, 500)}
                                </pre>
                              </details>
                            )}
                        </div>
                      );
                    }

                    return null;
                  })}

                {!isUser && (
                  <div className="text-xs text-gray-400 mt-3 border-t border-gray-100 pt-2 space-y-1">
                    {(() => {
                      const toolCount = (m.parts || []).filter(
                        (part: any) =>
                          part.type === 'dynamic-tool' ||
                          (typeof part.type === 'string' && part.type.startsWith('tool-')) ||
                          part.type === 'tool-invocation'
                      ).length;

                      const duration = timingMapRef.current[m.id];

                      if (!duration && toolCount === 0) return null;

                      return (
                        <div
                          className="text-[11px] text-slate-400 flex items-center gap-2"
                          data-tick={timingTick}
                        >
                          {duration && <span>耗时 {(duration / 1000).toFixed(2)}s</span>}
                          {toolCount > 0 && <span>调用 {toolCount} 个工具</span>}
                        </div>
                      );
                    })()}

                    <div>
                      {docs.length > 0
                        ? `回答基于知识库（${docs.length} 个文档 / ${totalChunks} 个片段）检索生成`
                        : '回答基于通用知识生成（尚未上传知识库）'}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* 底部：上传 + 输入框 */}
      <div className="bg-white border-t border-gray-200 px-4 py-3 space-y-2">
        <div className="flex justify-end">
          <input
            type="file"
            id="file-upload"
            className="hidden"
            accept=".txt,.md,.pdf"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) await uploadFile(file);
              e.target.value = '';
            }}
          />
          <label
            htmlFor="file-upload"
            className={`flex items-center justify-center px-4 py-2 bg-gray-200 rounded-lg text-sm text-gray-700 shadow-sm transition-colors ${kbLoading
                ? 'opacity-50 pointer-events-none'
                : 'cursor-pointer hover:bg-gray-300'
              }`}
          >
            {kbLoading ? '解析中…' : '📎 点击上传知识库 (.txt/.md/.pdf)'}
          </label>
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <textarea
            rows={1}
            className="flex-1 min-w-0 p-3 border border-gray-300 rounded-lg shadow-sm text-black focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none max-h-32 overflow-y-auto"
            value={input}
            placeholder="输入问题，Enter 发送，Shift+Enter 换行"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submitInput();
              }
            }}
            disabled={isLoading}
          />
          {isLoading ? (
            <button
              type="button"
              onClick={stop}
              className="shrink bg-red-500 hover:bg-red-600 text-white px-6 py-2 rounded-lg transition-colors"
            >
              停止生成
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="shrink bg-black hover:bg-gray-800 text-white px-6 py-2 rounded-lg transition-colors disabled:opacity-50"
            >
              发送
            </button>
          )}
        </form>
      </div>

      {/* 文档分片预览弹窗 */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
              <div className="text-sm font-bold truncate">
                {previewDoc.fileName} 的分片
              </div>
              <button
                onClick={() => setPreviewDoc(null)}
                className="text-sm text-slate-500 hover:text-slate-700"
              >
                关闭
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3">
              {previewDoc.chunks.length === 0 ? (
                <div className="text-xs text-gray-400">暂无分片</div>
              ) : (
                previewDoc.chunks.map(c => (
                  <div
                    key={c.id}
                    className="text-xs bg-slate-50 border border-slate-200 rounded p-2"
                  >
                    <div className="text-slate-500 mb-1">
                      片段 #{c.index + 1}
                    </div>
                    <div className="text-slate-700 whitespace-pre-wrap break-all">
                      {c.text}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}