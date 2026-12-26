# 架构与数据流

## 上传链路
选择/拖拽 → uploadFile 校验 → POST /api/upload → 解析 txt/md/pdf → splitTextIntoChunks(400,50) → 过滤 → StoredDoc → upsertDoc → persistKb(data/kb.json) → 返回 chunksCount → refreshDocs 更新面板

## 检索链路
问题 → searchKnowledgeBase({query}) → getAllChunks → hybridScore(0.7*similarity + 0.3*keywordHitRatio) → sort → score>=MIN_SCORE → Top3 → 返回 {found,threshold,bestScore,chunks[{ref,source,index,score,similarity,keywordHitRatio,matchedTerms,text}]} → 有结果带[1][2]回答；无结果“文档中未提及”

## Agent + 流式链路
sendMessage → POST /api/chat → streamText({model: deepseek.chat('deepseek-chat'), messages, system, tools, stopWhen: stepCountIs(5)}) → 模型选工具 → execute → tool result 回传 → 最终文本 → toUIMessageStreamResponse → useChat 更新 parts → text/tool 分别渲染 → timingMapRef 记耗时

## 模块职责
- lib/localSearch.ts：特征提取、切块、混合打分
- lib/ragSearch.ts：检索纯函数 searchChunks
- lib/store.ts：多文档内存状态
- lib/persistence.ts：data/kb.json 懒加载与落盘
- lib/chatSessions.ts：会话状态纯函数
- app/api/upload/route.ts：解析、切块、入库
- app/api/chat/route.ts：工具、System Prompt、streamText
- app/api/documents/route.ts：列表、分片预览、删除、清空
- app/page.tsx：多会话、知识库面板、工具状态、证据高亮、导出

## 关键字段
- StoredDoc: { docId, fileName, createdAt, chunks }
- StoredChunk: { id, index, text }
- searchKnowledgeBase 返回: { found, threshold, bestScore, reason?, chunks: [{ ref, source, index, score, similarity, keywordHitRatio, matchedTerms, text }] }

## 安全与边界
- 输入上限 2000 字符
- 上传 2MB 限制、格式校验、空文件拦截
- 工具异常返回结构化对象，不抛 500
- System Prompt 防泄露/防越权
- API 错误统一 JSON { error: string }

## 已知限制
- 本地 JSON 单进程存储
- 本地 bigram 相似度为离线兜底
- 未做鉴权、限流、观测平台