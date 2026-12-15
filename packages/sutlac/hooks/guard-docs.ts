/**
 * PreToolUse hook'unun kararı: worktree'deki alt oturum docs/ klasörüne ve kök CLAUDE.md'ye yazamaz.
 * guard-docs.sh yalnız worktree'de ve Bun varsa bunu çalıştırır; araç çağrısı standart girdiden JSON gelir.
 * Yalnız `node:` ve `Bun` kullanır: hook başka repolarda, bağımlılık kurulmadan çalışır.
 */
import { isAbsolute, resolve } from "node:path";

export const MESSAGE =
  "A sub-session (worktree) does not write to docs/ or root AGENTS.md or CLAUDE.md: task status, comments, new tasks, knowledge and decisions belong to the main session. Write this to .worktree/report.md instead (Findings / Doc suggestions).";

type Input = { tool_name?: string; cwd?: string; tool_input?: { command?: string; file_path?: string; notebook_path?: string } };

// Komutun aynı parçasında (`|`, `;`, `&` ile bölünmeden) geçen docs/ yolu ya da kök CLAUDE.md.
const TARGET = String.raw`[^|;&]*(?:(?:^|[ /"'])docs/|(?:^|[ "'])(?:\./)?(?:CLAUDE|AGENTS)\.md)`;
// Yalnız yazan biçimler: yönlendirme, tee, sed/perl -i, mv/cp/rm/touch, git mv/rm. Okuyan komutlar (cat, grep) geçer.
const WRITES = [
  String.raw`(?:>>?|tee(?: -a)?)\s*["']?(?:\./)?(?:AGENTS|CLAUDE)\.md\b`,
  String.raw`(?:>>?|tee(?: -a)?)\s*[^|;&\s]*docs/`,
  // Komut adından sonraki boşluk tüketilmez (`(?=\s)`): hemen ardından gelen `docs/` de TARGET'a uyar.
  String.raw`(?:sed|perl)\s+-[a-zA-Z]*i${TARGET}`,
  String.raw`(?:^|[;&|\s])(?:mv|cp|rm|touch)(?=\s)${TARGET}`,
  String.raw`git\s+(?:mv|rm)(?=\s)${TARGET}`,
].map((p) => new RegExp(p));

/** `root`: oturumun proje klasörü (worktree'nin kökü). Engellenecekse true. */
export function blocks(input: Input, root: string): boolean {
  if (input.tool_name === "apply_patch") {
    const patch = input.tool_input?.command ?? "";
    for (const match of patch.matchAll(/^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/gm)) {
      if (blocks({ cwd: input.cwd ?? root, tool_input: { file_path: match[1]!.trim() } }, root)) return true;
    }
    return false;
  }
  if (input.tool_name === "Bash") {
    const cmd = input.tool_input?.command ?? "";
    return WRITES.some((re) => re.test(cmd));
  }
  const f = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
  if (!f) return false;
  const abs = isAbsolute(f) ? resolve(f) : resolve(input.cwd ?? root, f);
  const base = resolve(root);
  return abs === `${base}/AGENTS.md` || abs === `${base}/CLAUDE.md` || abs.startsWith(`${base}/docs/`);
}

if (import.meta.main) {
  const root = process.env.CLAUDE_PROJECT_DIR ?? "";
  let input: Input;
  try {
    input = JSON.parse(await Bun.stdin.text());
  } catch {
    console.error("sutlac: the docs guard could not read the tool call; nothing was checked.");
    process.exit(0);
  }
  if (root && blocks(input, root)) {
    console.error(MESSAGE);
    process.exit(2);
  }
}
