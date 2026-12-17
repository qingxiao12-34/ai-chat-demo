export type StoredChunk = {
  id: string;
  index: number;
  text: string;
};

export type StoredDoc = {
  docId: string;        // 用文件名做 docId，同名覆盖
  fileName: string;
  createdAt: number;
  chunks: StoredChunk[];
};

export type KbState = {
  docs: StoredDoc[];
  updatedAt: number | null;
};

const g = globalThis as unknown as {
  __aiChatKbStore?: KbState;
  __aiChatKbLoaded?: boolean;
};

if (!g.__aiChatKbStore) {
  g.__aiChatKbStore = { docs: [], updatedAt: null };
}

export function getKbState(): KbState {
  return g.__aiChatKbStore!;
}

export function setKbState(state: KbState) {
  g.__aiChatKbStore = state;
}

export function isKbLoaded(): boolean {
  return Boolean(g.__aiChatKbLoaded);
}

export function markKbLoaded() {
  g.__aiChatKbLoaded = true;
}

// 添加或覆盖一个文档（按文件名去重）
export function upsertDoc(doc: StoredDoc) {
  const state = getKbState();
  const filtered = state.docs.filter(d => d.docId !== doc.docId);
  g.__aiChatKbStore = {
    docs: [...filtered, doc],
    updatedAt: Date.now(),
  };
  return g.__aiChatKbStore;
}

// 删除指定文档
export function removeDoc(docId: string) {
  const state = getKbState();
  g.__aiChatKbStore = {
    docs: state.docs.filter(d => d.docId !== docId),
    updatedAt: Date.now(),
  };
  return g.__aiChatKbStore;
}

// 清空全部
export function clearAllDocs() {
  g.__aiChatKbStore = { docs: [], updatedAt: Date.now() };
  return g.__aiChatKbStore;
}

// 汇总所有文档的 chunk，用于检索
export function getAllChunks(): Array<{
  docId: string;
  fileName: string;
  id: string;
  index: number;
  text: string;
}> {
  return getKbState().docs.flatMap(doc =>
    doc.chunks.map(c => ({
      docId: doc.docId,
      fileName: doc.fileName,
      id: c.id,
      index: c.index,
      text: c.text,
    }))
  );
}

// 文档列表摘要，给前端和 status 工具用
export function listDocSummaries() {
  return getKbState().docs.map(d => ({
    docId: d.docId,
    fileName: d.fileName,
    chunkCount: d.chunks.length,
    createdAt: d.createdAt,
  }));
}