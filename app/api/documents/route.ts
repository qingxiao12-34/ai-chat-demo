import {
  listDocSummaries,
  removeDoc,
  clearAllDocs,
  getAllChunks,
} from '@/lib/store';
import { ensureKbLoaded, persistKb } from '@/lib/persistence';

export async function GET() {
  await ensureKbLoaded();
  const docs = listDocSummaries();
  const totalChunks = getAllChunks().length;
  return Response.json({ docs, totalChunks });
}

export async function DELETE(req: Request) {
  try {
    await ensureKbLoaded();
    const url = new URL(req.url);
    const all = url.searchParams.get('all');
    const docId = url.searchParams.get('docId');

    if (all === 'true') {
      clearAllDocs();
      await persistKb();
      return Response.json({ success: true, clearedAll: true });
    }

    if (!docId) {
      return Response.json({ error: '缺少 docId' }, { status: 400 });
    }

    removeDoc(docId);
    await persistKb();
    return Response.json({ success: true, docId });
  } catch (error: any) {
    console.error('Documents DELETE Error:', error);
    return Response.json(
      { error: error?.message || '未知错误' },
      { status: 500 }
    );
  }
}