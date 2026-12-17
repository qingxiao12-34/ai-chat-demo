export type KbChunks = {
    id: string;
    text: string;
    source: string;
    index: number;
}

type KbStatus = {
    chunks: KbChunks[];
    kbName: string | null;
    chunkCount: number;
    updateAt: number | null;
}

const g = globalThis as unknown as {
    _aiChatKbStore?: KbStatus
};

if (!g._aiChatKbStore) {
    g._aiChatKbStore = {
        chunks: [],
        kbName: null,
        chunkCount: 0,
        updateAt: null,
    }
}
export function getKbState(): KbStatus {
    return g._aiChatKbStore!;
}
export function replaceKb(chunks: KbChunks[], kbName: string) {
    g._aiChatKbStore = {
        chunks,
        kbName,
        chunkCount: chunks.length,
        updateAt: Date.now(),
    };
    return g._aiChatKbStore
}
export function resetKb() {
    g._aiChatKbStore = {
        chunks: [],
        kbName: null,
        chunkCount: 0,
        updateAt: null,
    }
}