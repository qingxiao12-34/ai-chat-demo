import fs from 'node:fs/promises';
import path from 'node:path';
import { splitTextIntoChunks, hybridScore } from '../lib/localSearch';

type QA = {
  id: string;
  type: 'in-doc' | 'out-of-doc' | 'time-tool' | 'kb-status-tool' | 'general';
  question: string;
  expectedKeywords: string[];
  expectedFound: boolean | null;
  expectedTool: string;
};

const MIN_SCORE = 0.12; // 与 chat/route.ts 保持一致

async function main() {
  const root = process.cwd();
  const fixturePath = path.join(root, 'eval/fixtures/test.md');
  const qaPath = path.join(root, 'eval/qa.json');
  const reportPath = path.join(root, 'eval/report.md');

  const text = await fs.readFile(fixturePath, 'utf-8');
  const qa: QA[] = JSON.parse(await fs.readFile(qaPath, 'utf-8'));

  const rawChunks = splitTextIntoChunks(text, 400, 50)
    .map(c => c.trim())
    .filter(c => c.length > 10);

  const chunks = rawChunks.map((c, idx) => ({
    source: 'test.md',
    index: idx,
    text: c,
  }));

  const lines: string[] = [];
  lines.push(`# RAG 离线评测报告`);
  lines.push('');
  lines.push(`- 生成时间：${new Date().toISOString()}`);
  lines.push(`- Fixture：eval/fixtures/test.md`);
  lines.push(`- 片段数：${chunks.length}`);
  lines.push(`- 阈值 MIN_SCORE：${MIN_SCORE}`);
  lines.push('');

  let inDocTotal = 0;
  let inDocTop1Hit = 0;
  let inDocTop3Hit = 0;
  let outDocTotal = 0;
  let outDocBlocked = 0;
  let totalLatency = 0;
  let totalQueries = 0;

  const detailRows: string[] = [];

  for (const item of qa) {
    if (item.type !== 'in-doc' && item.type !== 'out-of-doc') continue;

    const start = performance.now();

    const scored = chunks
      .map(c => {
        const h = hybridScore(item.question, c.text);
        return {
          ...c,
          score: h.score,
          matchedTerms: h.matchedTerms,
        };
      })
      .sort((a, b) => b.score - a.score);

    const above = scored.filter(r => r.score >= MIN_SCORE);
    const top = above.slice(0, 3);
    const found = top.length > 0;

    const latency = performance.now() - start;
    totalLatency += latency;
    totalQueries++;

    if (item.type === 'in-doc') {
      inDocTotal++;

      const top1Text = top[0]?.text ?? '';
      const top3Text = top.map(t => t.text).join('\n');

      const hit1 = item.expectedKeywords.some(k =>
        top1Text.toLowerCase().includes(k.toLowerCase())
      );
      const hit3 = item.expectedKeywords.some(k =>
        top3Text.toLowerCase().includes(k.toLowerCase())
      );

      if (hit1) inDocTop1Hit++;
      if (hit3) inDocTop3Hit++;

      detailRows.push(
        `| ${item.id} | in-doc | ${found ? 'found' : 'not-found'} | Top1 ${hit1 ? '✅' : '❌'} / Top3 ${hit3 ? '✅' : '❌'} | ${top[0]?.score?.toFixed(3) ?? '-'} | ${latency.toFixed(1)}ms | ${item.question} |`
      );
    } else {
      outDocTotal++;
      const blocked = !found;
      if (blocked) outDocBlocked++;

      detailRows.push(
        `| ${item.id} | out-of-doc | ${found ? 'found(异常)' : 'blocked ✅'} | - | ${scored[0]?.score?.toFixed(3) ?? '-'} | ${latency.toFixed(1)}ms | ${item.question} |`
      );
    }
  }

  const inDocTop1Rate =
    inDocTotal > 0 ? (inDocTop1Hit / inDocTotal) * 100 : 0;
  const inDocTop3Rate =
    inDocTotal > 0 ? (inDocTop3Hit / inDocTotal) * 100 : 0;
  const outDocBlockRate =
    outDocTotal > 0 ? (outDocBlocked / outDocTotal) * 100 : 0;
  const avgLatency = totalQueries > 0 ? totalLatency / totalQueries : 0;

  lines.push(`## 汇总指标`);
  lines.push('');
  lines.push(`- in-doc Top1 命中率：${inDocTop1Rate.toFixed(1)}%（${inDocTop1Hit}/${inDocTotal}）`);
  lines.push(`- in-doc Top3 命中率：${inDocTop3Rate.toFixed(1)}%（${inDocTop3Hit}/${inDocTotal}）`);
  lines.push(`- out-of-doc 拦截率：${outDocBlockRate.toFixed(1)}%（${outDocBlocked}/${outDocTotal}）`);
  lines.push(`- 平均检索耗时：${avgLatency.toFixed(2)} ms`);
  lines.push('');
  lines.push(`## 明细`);
  lines.push('');
  lines.push(`| ID | 类型 | 结果 | 关键词命中 | Top1 得分 | 耗时 | 问题 |`);
  lines.push(`|---|---|---|---|---|---|---|`);
  lines.push(...detailRows);
  lines.push('');
  lines.push(
    `> 说明：本报告只评测本地检索与阈值逻辑，不包含 DeepSeek 端到端生成质量。端到端抽测见 README。`
  );

  const report = lines.join('\n');
  await fs.writeFile(reportPath, report, 'utf-8');

  console.log(report);
  console.log(`\n📄 报告已写入：${reportPath}`);
}

main().catch(err => {
  console.error('评测脚本执行失败:', err);
  process.exit(1);
});