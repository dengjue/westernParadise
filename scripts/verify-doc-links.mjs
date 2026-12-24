/** 零外部依赖：核对入口文档与 02-方案 中的本地 Markdown 链接与图片引用。 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const root = process.cwd();
const roots = ['AGENT.md', 'AGENT_TODO.md', 'README.md', 'CHANGELOG.md'];
const plansDir = '02-方案';
const docs = [
  ...roots,
  ...readdirSync(plansDir)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => `${plansDir}/${name}`),
];
const linkPattern = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const failures = [];
let checked = 0;

for (const doc of docs) {
  const lines = readFileSync(resolve(root, doc), 'utf8').split(/\r?\n/);
  lines.forEach((rawLine, index) => {
    // 忽略行内代码中的链接语法示例，避免把文档说明当真实链接。
    const line = rawLine.replace(/`[^`]*`/g, '');
    for (const match of line.matchAll(linkPattern)) {
      const raw = match[1];
      if (!raw || /^(https?:|mailto:|data:|javascript:)/i.test(raw)) continue;
      const target = decodeURI(raw.split('#')[0]);
      if (!target) continue;
      checked++;
      const full = resolve(root, dirname(doc), target);
      if (!existsSync(full))
        failures.push(`${doc}:${index + 1} → ${raw}（目标不存在：${full.slice(root.length + 1)}）`);
    }
  });
}

console.log(`[check:links] ${docs.length} 份文档，${checked} 处本地链接`);
if (failures.length) {
  console.error(`[check:links] 未通过（${failures.length} 处）：\n- ${failures.join('\n- ')}`);
  process.exitCode = 1;
} else {
  console.log('[check:links] OK：全部本地链接目标存在');
}
