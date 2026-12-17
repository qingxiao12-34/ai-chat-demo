// ++==============================++
// 改动之后
import { splitTextIntoChunks } from "@/lib/localSearch";
import { extractText, getDocumentProxy } from 'unpdf';
import { replaceKb } from "@/lib/store";
import { id } from "zod/locales";

// 👈 强制使用 Node.js 环境，防止 unpdf 在某些情况下报错
// export const runtime = 'nodejs';

// const globalForStore = globalThis as unknown as {
//   vectorStore?: { text: string }[];
//   kbName?: string;
//   chunkCount?: number;
// };
// if (!globalForStore.vectorStore) globalForStore.vectorStore = [];

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;
    if (!file) return Response.json({ error: "没有找到文件" }, { status: 400 });

    // 👇 替换的地方从这里开始 👇
    let text = "";
    
    if (file.name.toLowerCase().endsWith(".pdf")) {
      // 如果是 PDF，走 unpdf 解析
      const buffer = await file.arrayBuffer();
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const result = await extractText(pdf, { mergePages: true });
      text = Array.isArray(result.text) ? result.text.join("\n") : result.text;
    } else {
      // 如果是 txt 或 md，走普通文本读取
      text = await file.text();
    }
    // 👆 替换的地方到这里结束 👆

    const chunks = splitTextIntoChunks(text, 400, 50)
      .map(c => c.trim())
      .filter(c => c.length > 10);

    if (chunks.length === 0) {
      return Response.json({ error: "文件内容太短或格式不支持" }, { status: 400 });
    }

    // globalForStore.vectorStore = chunks.map(chunk => ({ text: chunk }));
    // globalForStore.chunkCount = chunks.length;
    // globalForStore.kbName = file.name;
    const kbChunks = chunks.map((chunk, index)=>({
      id: `${file.name} - ${index}`,
      text: chunk,
      source: file.name,
      index
    }))
    replaceKb(kbChunks,file.name)
   console.log(`✅ 文件解析成功：${file.name}，已入库 ${kbChunks.length} 个片段`);
    return Response.json({ success: true, chunksCount: chunks.length });
  } catch (error: any) {
    console.error("Upload Error:", error);
    return Response.json({ error: error.message || "未知错误" }, { status: 500 });
  }
}