import { createOpenAI } from '@ai-sdk/openai';
import { streamText, tool, stepCountIs } from 'ai';
import { z } from 'zod';
import { localSimilarity, hybridScore } from '../../../lib/localSearch';
import { getAllChunks, listDocSummaries } from '@/lib/store';
import { searchChunks } from '@/lib/ragSearch';


const deepseek = createOpenAI({
  baseURL: process.env.OPENAI_BASE_URL,
  apiKey: process.env.OPENAI_API_KEY,
});

// const globalForStore = globalThis as unknown as {
//   chunkCount: number;
//   kbName: string;
//   vectorStore?: { text: string }[];
// };

export const maxDuration = 30;
const MIN_SCORE = 0.12; // 阈值
const getCurrentTime = tool({
  description: '获取当前日期、时间和星期。当用户询问现在几点、今天几号、今天星期几、当前时间等时间相关问题时调用此工具。',
  inputSchema: z.object({}), // 无参数
  execute: async () => {
    const now = new Date();  // 得到的当前时间对象。
    const local = now.toLocaleString('zh-CN', {
      timeZone: "Asia/Shanghai",  // 强制按北京时间（东八区）计算。
      hour12: false  // 使用 24 小时制，避免出现“下午 2 点”这种歧义，直接输出 14:30:00
    });
    const weekday = now.toLocaleString('zh-CN', {
      timeZone: "Asia/Shanghai",
      // weekday: 'long'：输出完整的星期名称，中文环境下是：星期一、星期二……星期日
      //  如果写 'short' 会是“周二”，'narrow' 是“二”。
      weekday: 'long'
    });
    console.log('🔧 getCurrentTime 被调用');
    return {
      iso: now.toISOString(),
      local,
      weekday
    }
  }

})

// const searchKnowledgeBase = tool({
//   // 工具描述 description
//   description: '检索用户已上传的文档/知识库内容。当用户询问项目规范、项目代号、主框架、配置、PDF 内容等与已上传文件相关的问题时调用此工具。',
//   inputSchema: z.object({
//     // query 由模型生成，可以是原问题，也可以是提炼后的关键词
//     query: z.string().describe('用于检索文档的关键词或用户原始问题')
//   }),
//   execute: async ({ query }) => {
//     // const store = globalForStore.vectorStore;
//     if (!query || !query.trim()) {
//       return {
//         found: false,
//         reason: '检测关键词为空',
//         chunks: [],
//       }
//     }
//     // // if (!store || store.length === 0) {
//     // if (!chunks || chunks.length === 0) {
//     //   console.log('🔧 searchKnowledgeBase 被调用，但知识库为空')
//     //   return {
//     //     found: false,
//     //     reason: '当前没有上传任何知识库文档',
//     //     chunks: [],
//     //   };
//     // }
//     const all = getAllChunks();
//     if (all.length === 0) {
//       console.log('🔧 searchKnowledgeBase 被调用，但知识库为空');
//       return {
//         found: false,
//         reason: '当前没有上传任何知识库文档',
//         chunks: [],
//       }
//     }
//     try {
//       const scored = all.map(item => {
//         const h = hybridScore(query, item.text);
//         return {
//           text: item.text,
//           source: item.fileName,
//           index: item.index,
//           score: h.score,
//           similarity: h.similarity,
//           keywordHitRatio: h.keywordHitRatio,
//           matchedTerms: h.matchedTerms
//         }
//       })
//         .sort((a, b) => b.score - a.score);
//       const aboveThreshold = scored.filter(r => r.score >= MIN_SCORE)
//       const top = aboveThreshold.slice(0, 3);
//       console.log('🔧 searchKnowledgeBase query:', query);
//       console.log(
//         '✅ top scores:',
//         scored.slice(0, 5).map(r => r.score.toFixed(2))
//       );
//       console.log('✅ 阈值过滤后命中数:', top.length);
//       if (top.length === 0) {
//         return {
//           found: false,
//           reason: `未检索到相关内容（最高分 ${scored[0]?.score?.toFixed(3) ?? 0} 低于阈值 ${MIN_SCORE}）`,
//           threshold: MIN_SCORE,
//           bestScore: scored[0]?.score ?? 0,
//           chunks: [],
//         }
//       }
//       return {
//         found: true,
//         threshold: MIN_SCORE,
//         bestScore: top[0]?.score,
//         chunks: top.map((r, i) => ({
//           ref: i + 1, // 引用编号1，2，3
//           source: r.source,
//           index: r.index,
//           score: Number(r.score.toFixed(3)),
//           similarity: Number(r.similarity.toFixed(3)),
//           keywordHitRatio: Number(r.keywordHitRatio.toFixed(2)),
//           matchedTerms: r.matchedTerms,
//           text: r.text.slice(0, 600)
//         })),
//       };
//     } catch (e: any) {
//       console.error('❌ searchKnowledgeBase 执行出错:', e);
//       return {
//         found: false,
//         reason: '检索过程发生错误',
//         chunks: []
//       }
//     }
//     // try {
//     //   const results = all.map(item => ({
//     //     text: item.text,
//     //     source: item.fileName,
//     //     index: item.index,
//     //     score: localSimilarity(query, item.text)
//     //   }))
//     //     .sort((a, b) => b.score - a.score);
//     //   const top = results.slice(0, 3);
//     //   console.log('🔧 searchKnowledgeBase 被调用，query:', query);
//     //   console.log('✅ 检索命中得分:', top.map(r => r.score.toFixed(2)));
//     //   return {
//     //     found: true,
//     //     bestScore: top[0]?.score ?? 0,
//     //     chunks: top.map(r => ({
//     //       source: r.source,
//     //       index: r.index,
//     //       score: Number(r.score.toFixed(3)),
//     //       text: r.text.slice(0,600)
//     //     })),
//     //   };
//     // } catch (e: any) {
//     //   console.error('❌ searchKnowledgeBase 执行出错:', e);
//     //   return {
//     //     found: false,
//     //     reason: '检索过程发生错误',
//     //     chunks: []
//     //   }
//     // }
//   }
// })
const searchKnowledgeBase = tool({
  description: '检索用户已上传的文档/知识库内容。当用户询问项目规范、项目代号、主框架、配置、PDF内容等与已上传文件相关的问题时调用此工具。',
  inputSchema: z.object({
    query: z.string().describe('用于检索文档的关键词或用户原始问题')
  }),
  execute: async({query})=>{
    const all = getAllChunks();
    const chunks = all.map(c=>({
      docId: c.docId,
      fileName: c.fileName,
      index: c.index,
      text: c.text
    }));
    return searchChunks({
      query,
      chunks,
      minScore: MIN_SCORE,
      topK: 3
    })
  }
})
const getKnowledgeBaseStatus = tool({
  description:
    '获取当前已上传知识库的文档名和片段数量。当用户询问当前上传了什么文档、知识库有多少片段、知识库状态时调用此工具。',
  inputSchema: z.object({}),
  execute: async () => {
    // const store = globalForStore.vectorStore;
    // const {chunks, kbName,chunkCount} = getKbState();
    // const count = chunks?.length ?? 0;
    const docs = listDocSummaries();
    const totalChunks = getAllChunks().length;
    if (docs.length === 0) {
      console.log('🔧 getKnowledgeBaseStatus 被调用：知识库为空');
      return {
        uploaded: false,
        // kbName: null,
        docCount: 0,
        chunkCount: 0,
        docs: []
      };
    }
    const result = {
      uploaded: true,
      // kbName: kbName || '未知文档',
      // chunkCount: chunkCount ?? count,
      docCount: docs.length,
      chunkCount: totalChunks,
      docs: docs.map(d => ({
        fileName: d.fileName,
        chunkCount: d.chunkCount
      }))
    }
    console.log('🔧 getKnowledgeBaseStatus 被调用:', result);
    return result;
  }
})
export async function POST(req: Request) {
  try {
    const { messages } = await req.json();
    const coreMessages = messages.map((m: any) => ({
      role: m.role,
      content: m.content || m.parts?.[0]?.text || '',
    }));

    const result = await streamText({
      model: deepseek.chat('deepseek-chat'),
      messages: coreMessages,
      tools: {
        getCurrentTime,
        searchKnowledgeBase,
        getKnowledgeBaseStatus
      },
      // system: `你是一个拥有10年经验的资深前端架构师。
      // 请优先根据以下提供的文档上下文来回答用户的问题。
      // 如果上下文中没有答案，请直接回答“文档中未提及”，绝对不要自己编造。

      // <文档上下文>
      // ${contextText}
      // </文档上下文>

      // 规则：语言简短犀利。`,
      // system: `你是资深前端架构师。
      //         如果用户问的是当前时间/日期/星期，必须调用 getCurrentTime 工具，不要自己猜。
      //         如果用户问的是已上传文档/知识库里的内容，优先严格依据文档上下文回答；上下文没有就回答“文档中未提及”。
      //         普通前端问题直接简短回答。`,
      // system: `你是拥有10年经验的资深前端架构师。
      // 你可以使用以下工具：
      // 1. getCurrentTime：获取当前时间、日期、星期。
      // 2. searchKnowledgeBase：检索用户上传的文档/知识库内容。

      // 规则：
      // 1. 当用户询问当前时间、日期、星期时，必须调用 getCurrentTime，禁止自己猜测。
      // 2. 当用户询问已上传文档、知识库、项目规范、PDF内容、项目代号、框架选型等与文档相关的问题时，必须先调用 searchKnowledgeBase 检索，再严格依据检索结果回答。
      // 3. 如果 searchKnowledgeBase 返回 found=false，或者返回的片段与问题无关/无法回答，请直接回答“文档中未提及”，禁止编造。
      // 4. 普通前端技术问题直接简短回答。
      // 5. 语言简短犀利。`,
      system: `你是拥有10年经验的资深前端架构师。
你可以使用以下工具：
1. getCurrentTime：获取当前时间、日期、星期。
2. searchKnowledgeBase：检索用户上传的文档/知识库内容。
3. getKnowledgeBaseStatus：获取当前已上传知识库的文档名和片段数量。

规则：
1. 询问当前时间、日期、星期时，必须调用 getCurrentTime，禁止猜测。
2. 询问已上传文档、项目规范、PDF内容、项目代号、框架选型等文档相关问题时，必须先调用 searchKnowledgeBase，再严格依据结果回答。
3. 回答文档问题时，如果工具返回了 chunks，必须在对应句末标注引用编号，如 [1]、[2]、[3]，编号对应 chunks 里的 ref 字段。
4. 如果 searchKnowledgeBase 返回 found=false，或检索结果与问题无关/无法回答，直接回答“文档中未提及”，禁止编造。
5. 询问当前上传了什么文档、知识库有多少片段、知识库状态时，调用 getKnowledgeBaseStatus。
6. 普通前端技术问题直接简短回答。
7. 避免重复调用同一工具；语言简短犀利。`,

      // 关于 stopWhen: stepCountIs(3) 拆解
      // 允许：模型调用工具（第 1 步）→ 拿到工具结果 → 生成最终答案（第 2 步）。
      // 上限 3 步，防止模型反复调用同一个工具死循环，浪费 Token。
      // v5 用 stopWhen: stepCountIs(n)，不是旧版 maxSteps。
      stopWhen: stepCountIs(5),   // 最多 5 步，防止工具死循环
    });

    return result.toUIMessageStreamResponse();
  } catch (error) {
    console.error("Chat API Error:", error);
    return new Response("Error connecting to AI", { status: 500 });
  }
}