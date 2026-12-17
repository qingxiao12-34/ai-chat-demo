import fs from 'node:fs/promises';
import path from 'node:path';
import {
  KbState,
  getKbState,
  setKbState,
  isKbLoaded,
  markKbLoaded,
} from './store';

const DATA_DIR = path.join(process.cwd(), 'data');
const KB_FILE = path.join(DATA_DIR, 'kb.json');

async function ensureDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

// 从磁盘加载到内存（只在第一次调用时真正读盘）
export async function ensureKbLoaded(): Promise<KbState> {
  if (isKbLoaded()) {
    return getKbState();
  }

  try {
    await ensureDir();
    const raw = await fs.readFile(KB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as KbState;

    if (parsed && Array.isArray(parsed.docs)) {
      setKbState({
        docs: parsed.docs,
        updatedAt: parsed.updatedAt ?? null,
      });
    } else {
      setKbState({ docs: [], updatedAt: null });
    }
  } catch (e: any) {
    // 文件不存在或内容损坏时，初始化为空
    if (e?.code !== 'ENOENT') {
      console.error('⚠️ 读取 kb.json 失败，将初始化为空知识库:', e);
    }
    setKbState({ docs: [], updatedAt: null });
  }

  markKbLoaded();
  return getKbState();
}

// 把当前内存状态写回磁盘
export async function persistKb(): Promise<void> {
  try {
    await ensureDir();
    const state = getKbState();
    await fs.writeFile(KB_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch (e) {
    console.error('❌ 写入 kb.json 失败:', e);
  }
}