'use client';

type DocSummary = {
  docId: string;
  fileName: string;
  chunkCount: number;
  createdAt: number;
}

import { useChat } from '@ai-sdk/react';
import { useState, useRef, useEffect } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

export default function Chat() {
  const [input, setInput] = useState('');
  const [kbName, setKbName] = useState<string>("");
  const [chunkCount, setChunkCount] = useState<number>(0);
  const [docs, setDocs] = useState<DocSummary[]>([]);
  const [totalChunks, setTotalChunks] = useState<number>(0);
  const [kbLoading, setKbLoading] = useState<boolean>(false);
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
      alert("请求失败了：" + error.message);
    }
  }
  );

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isLoading = status === 'streaming' || status === 'submitted';

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    sendMessage({ text: input });
    setInput('');
  };
  const getMessageText = (message: any) =>
    message.parts
      ?.filter((part: any) => part.type === 'text')
      .map((part: any) => part.text)
      .join('') || '';

  return (
    <div className="flex flex-col w-full max-w-4xl py-6 mx-auto h-screen bg-gray-50">
      <button className="bg-red-100 text-red-600 px-3 py-1 rounded" onClick={() => setMessages([])}>
        清空对话
      </button>
      {/* <div className='px-4 text-xs text-gray-500'>
        当前知识库：{kbName? `${kbName}(${chunkCount}个片段)`: '尚未上传'}
      </div> */}
      <div className="px-4 pb-2 border-b bg-white">
        <div className="flex items-center justify-between py-2">
          <div className="text-xs text-gray-600">
            知识库：{docs.length} 个文档 / {totalChunks} 个片段
          </div>
          <div className="flex gap-2">
            <button
              onClick={refreshDocs}
              className="text-xs px-2 py-1 bg-slate-100 rounded hover:bg-slate-200"
            >
              刷新
            </button>
            <button
              onClick={handleClearAll}
              disabled={docs.length === 0}
              className="text-xs px-2 py-1 bg-red-100 text-red-600 rounded hover:bg-red-200 disabled:opacity-50"
            >
              清空知识库
            </button>
          </div>
        </div>

        {docs.length === 0 ? (
          <div className="text-xs text-gray-400 pb-2">尚未上传任何文档</div>
        ) : (
          <ul className="space-y-1 pb-2">
            {docs.map(d => (
              <li
                key={d.docId}
                className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 rounded px-2 py-1"
              >
                <span className="truncate mr-2">
                  {d.fileName}（{d.chunkCount} 个片段）
                </span>
                <button
                  onClick={() => handleDeleteDoc(d.docId)}
                  className="text-red-500 hover:text-red-700"
                >
                  删除
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex-1 overflow-y-auto mb-4 space-y-6 p-4">
        {messages.map(m => {
          const isUser = m.role === 'user';

          return (
            <div key={m.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] p-4 rounded-xl ${isUser
                ? 'bg-blue-600 text-white rounded-br-none'
                : 'bg-white border border-gray-200 text-black rounded-bl-none shadow-sm overflow-hidden'
                }`}>
                <div className="font-bold text-sm mb-2 opacity-70">
                  {isUser ? '你' : 'AI 导师'}
                </div>

                {/* 用户消息直接渲染文本 */}
                {isUser && <div className="whitespace-pre-wrap">{getMessageText(m)}</div>}

                {/* AI 消息使用 Markdown 和代码高亮 */}
                {/* AI 消息使用 Markdown、代码高亮和工具调用状态 */}
                {!isUser && m.parts?.map((part: any, index) => {
                  // 1. 普通文本 / Markdown
                  if (part.type === 'text') {
                    return (
                      <div key={index} className="prose prose-sm md:prose-base prose-blue max-w-none break-words">
                        <Markdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            code(props) {
                              const { children, className, node, ref, ...rest } = props
                              const match = /language-(\w+)/.exec(className || '')
                              return match ? (
                                <div className="rounded-lg overflow-hidden my-4">
                                  <SyntaxHighlighter
                                    {...rest}
                                    PreTag="div"
                                    language={match[1]}
                                    style={vscDarkPlus}
                                    customStyle={{ margin: 0, fontSize: '14px' }}
                                  >
                                    {String(children).replace(/\n$/, '')}
                                  </SyntaxHighlighter>
                                </div>
                              ) : (
                                <code {...rest} className={`${className} bg-gray-200 text-pink-600 px-1.5 py-0.5 rounded text-sm font-mono`}>
                                  {children}
                                </code>
                              )
                            }
                          }}
                        >
                          {part.text}
                        </Markdown>
                      </div>
                    );
                  }

                  // 2. 工具调用 part 识别
                  const isDynamicTool = part.type === 'dynamic-tool';
                  const isStaticTool = typeof part.type === 'string' && part.type.startsWith('tool-');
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
                    const isError =
                      state === 'output-error' || Boolean(errorText);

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
                        <div className="font-medium">{label}</div>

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

                        {/* 👇 这里就是截图里的代码：searchKnowledgeBase 的证据摘要 */}
                        {!isRunning && !isError && output && toolName === 'searchKnowledgeBase' && (
                          <div className="mt-1 space-y-1">
                            <div className="text-[11px] text-slate-500">
                              found: {String(output?.found)} · 阈值 {output?.threshold ?? '-'} · 最高分 {output?.bestScore ?? '-'}
                            </div>
                            {
                              output?.found === false && (
                                <div className='text-[11px] text-amber-600 break-all'>
                                  {String(output?.reason ?? '未命中')}
                                </div>
                              )
                            }
                            {(Array.isArray(output?.chunks) ? output.chunks : [])
                              .slice(0, 3)
                              .map((c: any, i: number) => (
                                <div key={i} className="rounded bg-white/70 border border-slate-200 p-2">
                                  <div className="text-[11px] text-slate-500">
                                    [{c.ref ?? i + 1}] 来源：{c.source ?? '未知'} · 片段 #{typeof c.index === 'number' ? c.index + 1 : '?'} · 得分 {c.score ?? '-'}（相似 {c.similarity ?? '-'} / 命中率 {c.keywordHitRatio ?? '-'}）
                                  </div>
                                  {
                                    Array.isArray(c.matchedTerms) && c.matchedTerms.length > 0 && (
                                      <div className='mt-1 flex flex-wrap gap-1'>
                                        {
                                          c.matchedTerms.map((t: string, j:number) =>{
                                            <span
                                              key={j}
                                              className="text-[10px] bg-blue-50 text-blue-600 border border-blue-200 rounded px-1">
                                                {t}
                                            </span>
                                          })
                                        }
                                      </div>
                                    )
                                  }

                                  <div className="text-[11px] text-slate-700 line-clamp-2 break-all">
                                    {String(c.text ?? '').slice(0, 160)}
                                  </div>
                                </div>
                              ))}
                          </div>
                        )}

                        {/* 其他工具的结果折叠展示 */}
                        {!isRunning && !isError && output && toolName !== 'searchKnowledgeBase' && (
                          <details className="mt-1">
                            <summary className="cursor-pointer opacity-80">查看工具结果摘要</summary>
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
                {
                  !isUser && (
                    <div className="text-xs text-gray-400 mt-3 border-t border-gray-100 pt-2">
                      {/* {kbName ?
                        `回答基于已上传文档《${kbName}》(共${chunkCount}个片段)检索生成` :
                        "回答基于通用知识库生成（尚未上传知识库）"} */}
                      {docs.length > 0
                        ? `回答基于知识库（${docs.length} 个文档 / ${totalChunks} 个片段）检索生成`
                        : '回答基于通用知识生成（尚未上传知识库）'}
                    </div>
                  )
                }
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>
      {/* 👇 终极修改 1：把上传组件放在 form 外面，靠右显示 👇 */}
      <div className="flex justify-end px-4 pb-2">
        <input
          type="file"
          id='file-upload'
          className='hidden'
          accept='.txt, .md, .pdf'
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            if (file.size > 2 * 1024 * 1024) {
              alert("文件不能超过2MB，请压缩后重试");
              e.target.value = "";
              return;
            }
            const formData = new FormData();
            formData.append("file", file);

            try {
              // 👇 使用原生 XMLHttpRequest 替代 fetch
              const data = await new Promise<{ chunksCount: number }>((resolve, reject) => {
                const xhr = new XMLHttpRequest();
                xhr.open("POST", "/api/upload");

                xhr.onload = () => {
                  if (xhr.status >= 200 && xhr.status < 300) {
                    try {
                      resolve(JSON.parse(xhr.responseText));
                    } catch (e) {
                      reject(new Error("解析响应失败: " + xhr.responseText));
                    }
                  } else {
                    reject(new Error(`请求失败 (HTTP ${xhr.status}): ` + xhr.responseText));
                  }
                };

                xhr.onerror = () => reject(new Error("网络错误"));
                xhr.send(formData);
              });
              setKbName(file.name);
              setChunkCount(data.chunksCount);
              // 成功后的逻辑
              alert(`上传成功！ 切分为：${data.chunksCount} 个知识片段。`);

            } catch (error: any) {
              console.error("🚨 上传崩溃了，真实原因是：", error.message);
              alert("上传失败，请按 F12 查看控制台或看终端报错");
            } finally {
              e.target.value = '';
            }
          }}
        />
        <label
          htmlFor="file-upload"
          className="flex items-center justify-center px-4 py-2 bg-gray-200 rounded-lg cursor-pointer hover:bg-gray-300 transition-colors text-sm text-gray-700 shadow-sm"
        >
          📎 点击上传知识库 (.txt/.md/.pdf)
        </label>
      </div>
      <form onSubmit={handleSubmit} className="flex gap-2 p-4 bg-white border-t">
        <input
          className="flex-1 p-3 border border-gray-300 rounded-lg shadow-sm text-black focus:outline-none focus:ring-2 focus:ring-blue-500"
          value={input}
          placeholder="问我任何前端问题，例如：用 TypeScript 写一个防抖函数..."
          onChange={(e) => setInput(e.target.value)}
          disabled={isLoading}
        />
        {isLoading ? (
          <button
            type="button"
            onClick={stop}
            className="bg-red-500 hover:bg-red-600 text-white px-6 py-2 rounded-lg transition-colors"
          >
            停止生成
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            className="bg-black hover:bg-gray-800 text-white px-6 py-2 rounded-lg transition-colors disabled:opacity-50"
          >
            发送
          </button>
        )}
      </form>
    </div>
  );
}