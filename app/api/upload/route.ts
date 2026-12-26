import { splitTextIntoChunks } from '@/lib/localSearch';
import { extractText, getDocumentProxy } from 'unpdf';
import { upsertDoc } from '@/lib/store';
import { ensureKbLoaded, persistKb } from '@/lib/persistence';

export async function POST(req: Request) {
  try {
    await ensureKbLoaded();

    const formData = await req.formData();
    const file = formData.get('file') as File;
    if (!file) {
      return Response.json({ error: '没有找到文件' }, { status: 400 });
    }
    if(file.size === 0) {
      return Response.json({ error: '文件内容为空'}, { status: 400 })
    }

    let text = '';
    if (file.name.toLowerCase().endsWith('.pdf')) {
      const buffer = await file.arrayBuffer();
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const result = await extractText(pdf, { mergePages: true });
      text = Array.isArray(result.text) ? result.text.join('\n') : result.text;
    } else {
      text = await file.text();
    }

    const chunks = splitTextIntoChunks(text, 400, 50)
      .map(c => c.trim())
      .filter(c => c.length > 10);

    if (chunks.length === 0) {
      return Response.json(
        { error: '文件内容太短或格式不支持' },
        { status: 400 }
      );
    }

    const doc = {
      docId: file.name,
      fileName: file.name,
      createdAt: Date.now(),
      chunks: chunks.map((c, idx) => ({
        id: `${file.name}-${idx}`,
        index: idx,
        text: c,
      })),
    };

    upsertDoc(doc);
    await persistKb();

    console.log(`✅ 文件解析成功：${file.name}，已入库 ${chunks.length} 个片段`);
    return Response.json({ success: true, chunksCount: chunks.length });
  } catch (error: any) {
    console.error('Upload Error:', error);
    return Response.json(
      { error: error?.message || '未知错误' },
      { status: 500 }
    );
  }
}