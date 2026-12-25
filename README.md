# AI 全栈知识库助手（RAG + Agent）

基于 Next.js (App Router) + TypeScript + Vercel AI SDK v5 + DeepSeek 的全栈 AI 应用。

## 功能
- 流式对话、多轮上下文、停止生成、清空对话、错误兜底
- 上传 .txt/.md/.pdf，解析文本并按滑动窗口切块（400 字符 / 50 重叠）
- 本地轻量相似度检索 Top3，回答附溯源提示
- Agent 工具调用：
  - getCurrentTime：当前北京时间/日期/星期
  - searchKnowledgeBase：检索已上传文档（RAG as a Tool）
  - getKnowledgeBaseStatus：当前知识库文档名与片段数
- 防幻觉：未上传或检索无答案时回答“文档中未提及”
- 边界：2MB 上传限制、最大 5 步工具调用防死循环、工具异常兜底、工具状态前端展示

## 架构流程
用户提问
→ Next.js /api/chat
→ streamText(tools, stopWhen: stepCountIs(5))
→ 模型选择工具 / 直接回答
→ 工具执行（时间 / 本地知识库检索 / 知识库状态）
→ 结果回传模型
→ 流式返回 + 前端展示工具状态与溯源

上传流程：
/api/upload → 解析 txt/md/pdf → splitTextIntoChunks(400, 50) → 写入内存知识库 → 返回片段数

## 技术选型说明
- 前端：复用 5 年 React/Next.js 经验，useChat + Markdown + 代码高亮
- 检索：MVP 阶段用本地二元组特征 + 余弦相似度，避免外部 Embedding 配额阻塞；接口可替换为 pgvector/向量库
- Agent：AI SDK v5 tool + zod，最大 5 步
- 模型：DeepSeek（Chat Completions 兼容）

## 启动
npm install
# .env.local
OPENAI_API_KEY=...
OPENAI_BASE_URL=https://api.deepseek.com/v1
npm run dev

## 已知限制
- 知识库存内存，重启 dev 服务后需重新上传
- 尚未接持久化向量数据库（下一阶段可替换 Supabase/pgvector）
本地持久化：data/kb.json，重启服务知识库不丢
多文档：上传追加、同名覆盖、列表、删除、清空
新增 API：GET /api/documents、DELETE /api/documents?docId=、DELETE /api/documents?all=true
已知限制：单进程本地文件存储；Docker 部署时需挂载 ./data 卷
## 评测

- 离线评测：`npm run eval`
  - 测试集：`eval/qa.json`（15 条，覆盖 in-doc / out-of-doc / time-tool / kb-status-tool / general）
  - Fixture：`eval/fixtures/test.md`
  - 只评测本地检索 + 阈值逻辑，不调用 DeepSeek
  - 指标：in-doc Top1/Top3 命中率、out-of-doc 拦截率、平均检索耗时
  - 报告：`eval/report.md`
- 当前指标（2026-12-17）：
  - in-doc Top1 命中率：xx%
  - in-doc Top3 命中率：xx%
  - out-of-doc 拦截率：xx%
  - 平均检索耗时：x.xx ms
  - `MIN_SCORE = 0.xx`
- 端到端抽测：手工记录在 `eval/report.md` 末尾
# AI 全栈知识库助手（RAG + Agent）

基于 Next.js (App Router) + TypeScript + Vercel AI SDK v5 + DeepSeek 的全栈 AI 应用。

## 功能
- 多会话管理 + 对话历史 localStorage 持久化 + 导出 Markdown
- 流式对话、停止生成、重新生成、复制回答、耗时与工具调用统计
- 上传 .txt/.md/.pdf（点击/拖拽，2MB 限制），滑动窗口切块（400/50 重叠）
- 本地 JSON 多文档持久化，文档列表、分片预览、删除、清空
- 混合检索：bigram 余弦 × 0.7 + 关键词命中率 × 0.3 + 阈值过滤 Top3
- 回答带 [1][2][3] 引用，前端展示来源/片段号/得分/命中词高亮/完整片段
- Agent 工具：
  - getCurrentTime：北京时间/日期/星期
  - searchKnowledgeBase：RAG as a Tool
  - getKnowledgeBaseStatus：文档数/片段数
- 防幻觉：未上传或检索无结果答“文档中未提及”
- 工程：Vitest 单测、离线评测 `npm run eval`、TypeScript 检查、生产构建

## 架构流程
用户提问
→ /api/chat
→ streamText(tools, stopWhen: stepCountIs(5))
→ 模型判断是否调用工具
→ 工具执行（时间 / 知识库检索 / 状态）
→ 结果回传模型
→ 流式返回 + 前端渲染工具状态与检索证据

上传流程：
/api/upload → 解析 txt/md/pdf → splitTextIntoChunks(400,50) → upsertDoc → persistKb(data/kb.json)

## 目录
- app/page.tsx：聊天 UI、多会话、知识库面板、工具/证据渲染
- app/api/chat/route.ts：Agent 工具定义、System Prompt、流式响应
- app/api/upload/route.ts：文件解析、切块、入库
- app/api/documents/route.ts：文档列表/预览/删除/清空
- lib/localSearch.ts：特征相似度、切块、混合打分
- lib/store.ts：多文档内存状态
- lib/persistence.ts：data/kb.json 懒加载与落盘
- scripts/eval.ts + eval/qa.json：离线评测

## 启动
npm install
cp .env.example .env.local
# 填 DeepSeek Key
npm run dev

生产模式：
npm run build
npm run start

## 测试与评测
npm run test
npm run eval
当前指标：（填 Day 4 report 的真实数值：Top1/Top3 命中率、out-of-doc 拦截率、平均耗时、MIN_SCORE）

## 已知限制
- 本地 JSON 单进程持久化，适合 MVP；生产可替换 pgvector/Supabase
- 本地检索为离线兜底，接口可插拔替换 Embedding
- 尚未做鉴权、限流、观测日志