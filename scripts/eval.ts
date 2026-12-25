import fs from 'node:fs/promises';
import path from 'node:path';
import { splitTextIntoChunks } from '../lib/localSearch';
import { searchChunks } from '../lib/ragSearch';

type QA = {
  id: string;
  type: 'in-doc' | 'out-of-doc' | 'time-tool' | 'kb-status-tool' | 'general';
  question: string;
  expectedKeywords: string[];
  expectedFound: boolean | null;
  expectedTool: string;
};

const THRESHOLD_CANDIDATES = [0.08, 0.1, 0.12, 0.16];
const DEFAULT_MIN_SCORE = 0.12;

function containsAny(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase();
  return keywords.some(k => lower.includes(k.toLowerCase()));
}

async function main() {
  const root = process.cwd();
  const fixturePath = path.join(root, 'eval/fixtures/test.md');
  const qaPath = path.join(root, 'eval/qa.json');
  const reportPath = path.join(root, 'eval/report.md');

  const text = await fs.readFile(fixturePath, 'utf-8');
  const qa: QA[] = JSON.parse(await fs.readFile(qaPath, 'utf-8'));

  const rawChunks = splitTextIntoChunks(text, 400, 50)
    .map(c => c.trim())
    .filter(c => c.length >= 10);

  const chunks = rawChunks.map((c, idx) => ({
    fileName: 'test.md',
    index: idx,
    text: c,
  }));

  const lines: string[] = [];
  lines.push('# RAG 离线评测报告');
  lines.push('');
  lines.push(`- 生成时间：${new Date().toISOString()}`);
  lines.push('- Fixture：`eval/fixtures/test.md`');
  lines.push(`- 片段数：${chunks.length}`);
  lines.push(`- 测试集：${qa.length} 条`);
  lines.push('');

  // 阈值对比
  lines.push('## 阈值对比');
  lines.push('');
  lines.push('| MIN_SCORE | in-doc Top1 | in-doc Top3 | out-of-doc 拦截 | 平均耗时 |');
  lines.push('|---|---|---|---|---|');

  for (const threshold of THRESHOLD_CANDIDATES) {
    const stats = runOfflineEval(qa, chunks, threshold);
    lines.push(
      `| ${threshold} | ${(stats.top1Rate * 100).toFixed(1)}% (${stats.top1Hit}/${stats.inDocTotal}) | ${(stats.top3Rate * 100).toFixed(1)}% (${stats.top3Hit}/${stats.inDocTotal}) | ${(stats.blockRate * 100).toFixed(1)}% (${stats.blocked}/${stats.outDocTotal}) | ${stats.avgLatency.toFixed(2)}ms |`
    );
  }
  lines.push('');

  // 当前阈值明细
  const current = runOfflineEval(qa, chunks, DEFAULT_MIN_SCORE);
  lines.push('## 当前阈值汇总');
  lines.push('');
  lines.push(`- 当前 MIN_SCORE：${DEFAULT_MIN_SCORE}`);
  lines.push(`- in-doc Top1 命中率：${(current.top1Rate * 100).toFixed(1)}%（${current.top1Hit}/${current.inDocTotal}）`);
  lines.push(`- in-doc Top3 命中率：${(current.top3Rate * 100).toFixed(1)}%（${current.top3Hit}/${current.inDocTotal}）`);
  lines.push(`- out-of-doc 拦截率：${(current.blockRate * 100).toFixed(1)}%（${current.blocked}/${current.outDocTotal}）`);
  lines.push(`- 平均检索耗时：${current.avgLatency.toFixed(2)} ms`);
  lines.push('');

  lines.push('## 明细');
  lines.push('');
  lines.push('| ID | 类型 | 检索结果 | 命中 | Top1 得分 | 耗时 | 问题 |');
  lines.push('|---|---|---|---|---|---|---|');
  lines.push(...current.detailRows);
  lines.push('');
  lines.push('> 说明：本报告只评测本地检索 + 阈值逻辑，不包含 DeepSeek 端到端生成质量。端到端手工抽测见文末。');
  lines.push('');
  lines.push('## 端到端手工抽测');
  lines.push('');
  lines.push('- 待手工补充：q1 / q2 / q11 / q16 / q22 的实际页面回答结果');
  lines.push('');

  const report = lines.join('\n');
  await fs.writeFile(reportPath, report, 'utf-8');

  console.log(report);
  console.log(`\n📄 报告已写入：${reportPath}`);
}

function runOfflineEval(
  qa: QA[],
  chunks: { fileName: string; index: number; text: string }[],
  minScore: number
) {
  let inDocTotal = 0;
  let top1Hit = 0;
  let top3Hit = 0;
  let outDocTotal = 0;
  let blocked = 0;
  let totalLatency = 0;
  let totalQueries = 0;
  const detailRows: string[] = [];

  for (const item of qa) {
    if (item.type !== 'in-doc' && item.type !== 'out-of-doc') continue;

    const start = performance.now();
    const result = searchChunks({
      query: item.question,
      chunks,
      minScore,
      topK: 3,
    });
    const latency = performance.now() - start;

    totalLatency += latency;
    totalQueries++;

    if (item.type === 'in-doc') {
      inDocTotal++;

      const top1Text = result.chunks[0]?.text ?? '';
      const top3Text = result.chunks.map(c => c.text).join('\n');

      const hit1 = result.found && containsAny(top1Text, item.expectedKeywords);
      const hit3 = result.found && containsAny(top3Text, item.expectedKeywords);

      if (hit1) top1Hit++;
      if (hit3) top3Hit++;

      detailRows.push(
        `| ${item.id} | in-doc | ${result.found ? 'found' : 'not-found'} | Top1 ${hit1 ? '✅' : '❌'} / Top3 ${hit3 ? '✅' : '❌'} | ${result.bestScore?.toFixed(3) ?? '-'} | ${latency.toFixed(1)}ms | ${item.question} |`
      );
    } else {
      outDocTotal++;
      const isBlocked = !result.found;
      if (isBlocked) blocked++;

      detailRows.push(
        `| ${item.id} | out-of-doc | ${result.found ? 'found(异常)' : 'blocked ✅'} | - | ${result.bestScore?.toFixed(3) ?? '-'} | ${latency.toFixed(1)}ms | ${item.question} |`
      );
    }
  }

  return {
    inDocTotal,
    top1Hit,
    top3Hit,
    outDocTotal,
    blocked,
    top1Rate: inDocTotal > 0 ? top1Hit / inDocTotal : 0,
    top3Rate: inDocTotal > 0 ? top3Hit / inDocTotal : 0,
    blockRate: outDocTotal > 0 ? blocked / outDocTotal : 0,
    avgLatency: totalQueries > 0 ? totalLatency / totalQueries : 0,
    detailRows,
  };
}

main().catch(err => {
  console.error('评测脚本执行失败:', err);
  process.exit(1);
});