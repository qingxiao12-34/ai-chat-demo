# RAG 离线评测报告

- 生成时间：2026-12-19T08:23:18.682Z
- Fixture：eval/fixtures/test.md
- 片段数：1
- 阈值 MIN_SCORE：0.12

## 汇总指标

- in-doc Top1 命中率：100.0%（6/6）
- in-doc Top3 命中率：100.0%（6/6）
- out-of-doc 拦截率：66.7%（2/3）
- 平均检索耗时：0.05 ms

## 明细

| ID | 类型 | 结果 | 关键词命中 | Top1 得分 | 耗时 | 问题 |
|---|---|---|---|---|---|---|
| q1 | in-doc | found | Top1 ✅ / Top3 ✅ | 0.383 | 0.2ms | 我们的项目代号是什么？前端主框架用什么？ |
| q2 | in-doc | found | Top1 ✅ / Top3 ✅ | 0.279 | 0.0ms | 廖晓青的幸运数字是多少？ |
| q3 | in-doc | found | Top1 ✅ / Top3 ✅ | 0.249 | 0.0ms | 项目什么时候上线？ |
| q4 | in-doc | found | Top1 ✅ / Top3 ✅ | 0.200 | 0.0ms | 图片加载有什么性能要求？ |
| q5 | in-doc | found | Top1 ✅ / Top3 ✅ | 0.338 | 0.0ms | 中大型项目用什么状态管理工具？ |
| q6 | in-doc | found | Top1 ✅ / Top3 ✅ | 0.276 | 0.0ms | 所有代码必须用什么语言编写？ |
| q7 | out-of-doc | blocked ✅ | - | 0.041 | 0.0ms | 文档里有没有提到 Kubernetes 部署？ |
| q8 | out-of-doc | blocked ✅ | - | 0.058 | 0.0ms | 文档里有没有提到数据库选型？ |
| q9 | out-of-doc | found(异常) | - | 0.127 | 0.0ms | 文档里有没有提到测试框架 Jest？ |

> 说明：本报告只评测本地检索与阈值逻辑，不包含 DeepSeek 端到端生成质量。端到端抽测见 README。