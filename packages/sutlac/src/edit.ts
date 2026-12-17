/**
 * Görüntüleyiciden dosya düzenleme: frontmatter alanı güncelleme ve yeni iş şablonu.
 * Dosyanın geri kalanına (sıra, yorumlar, gövde) dokunulmaz.
 */

export type FieldValue = string | string[] | null;

function format(v: FieldValue): string {
  if (v == null) return "";
  if (Array.isArray(v)) return `[${v.join(", ")}]`;
  return v;
}

/** Frontmatter'da `key:` satırlarının değerini değiştirir; satır sonu `# yorum` korunur, olmayan alan (boş değilse) sona eklenir. */
export function setFields(src: string, updates: Record<string, FieldValue>): string {
  const m = src.match(/^---(\r?\n)([\s\S]*?)\r?\n---/);
  if (!m) throw new Error("no frontmatter");
  const nl = m[1]!;
  const lines = m[2]!.split(/\r?\n/);
  for (const [key, value] of Object.entries(updates)) {
    if (!/^[\w-]+$/.test(key)) throw new Error(`invalid field: ${key}`);
    const text = format(value).replace(/[\r\n]+/g, " ").trim();
    const i = lines.findIndex((l) => l.startsWith(`${key}:`));
    if (i < 0) {
      // Olmayan alanı boşaltmak dosyaya boş satır eklemez.
      if (text) lines.push(`${key}: ${text}`);
      continue;
    }
    const comment = lines[i]!.match(/^[\w-]+:\s*[^"'#\n]*?(\s+#\s.*)$/)?.[1] ?? "";
    lines[i] = (text ? `${key}: ${text}` : `${key}:`) + comment;
  }
  return `---${nl}${lines.join(nl)}${nl}---${src.slice(m[0].length)}`;
}

export const today = () => new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD, yerel saat

/** Durum değişince `closed`: kapanırken boşsa bugünle dolar, yeniden açılınca temizlenir. */
export function withClosed(
  updates: Record<string, FieldValue>,
  currentClosed: string | null,
  closedStatuses: ReadonlySet<string>,
): Record<string, FieldValue> {
  const status = updates.status;
  if (typeof status !== "string" || "closed" in updates) return updates;
  if (closedStatuses.has(status)) return currentClosed ? updates : { ...updates, closed: today() };
  return { ...updates, closed: null };
}

/** İş şablonundaki gövde (docs/tasks/README.md > Şablon); açıklama yazılmadıysa kullanılır. */
export const TASK_TEMPLATE_BODY = "## Context\n\n\n## Acceptance\n1.\n\n## To-do\n- [ ]\n\n## Notes\n";

export function newTaskSource(
  prefix: string,
  num: number,
  t: {
    title: string;
    status: string;
    tags: string[];
    priority: string;
    sprint?: number | null;
    /** Açıklama (markdown); boşsa şablon gövdesi */
    body?: string;
  },
): string {
  let title = t.title.replace(/[\r\n]+/g, " ").trim();
  // Tırnak ya da `[...]` ile başlayan başlık okunurken dizi/tırnaklı değer sanılmasın.
  if (/^["'[]/.test(title)) title = JSON.stringify(title);
  const body = t.body?.trim() ? `${t.body.trim()}\n` : TASK_TEMPLATE_BODY;
  return `---
id: ${prefix}-${num}
title: ${title}
status: ${t.status}
tags: [${t.tags.join(", ")}]
priority: ${t.priority}
sprint: ${t.sprint ?? ""}
created: ${today()}
closed:
---

${body}`;
}

/** Yeni sprint kaydı. Öncelik ve sıra yalnız doluysa yazılır; değerler doğrulanmış gelir (sprint-ops.ts). */
export function newSprintSource(status: "planned" | "active", f: Record<string, FieldValue>): string {
  const line = (key: string) => `${key}: ${format(f[key] ?? null)}`.trimEnd();
  const optional = ["priority", "after"].filter((key) => f[key]).map((key) => `${line(key)}\n`).join("");
  return `---
${line("name")}
status: ${status}
${optional}${line("start")}
${line("end")}
closed:
---

## Goal

`;
}

/** Yeni doküman: H1 başlık; kararlarda numara öneki ve alan bloğu. */
export function newDocSource(title: string, decisionNum: number | null): string {
  const t = title.replace(/[\r\n]+/g, " ").trim();
  if (decisionNum == null) return `# ${t}\n\n`;
  return `# ${String(decisionNum).padStart(4, "0")} · ${t}

- **Date:** ${today()}
- **Status:** proposed

## Context

## Decision

## Consequences
`;
}

/** Dosya adı: Türkçe harfler sadeleşir, küçük harf, tire. */
export function slugify(title: string): string {
  const map: Record<string, string> = { ç: "c", ğ: "g", ı: "i", İ: "i", ö: "o", ş: "s", ü: "u", Ç: "c", Ğ: "g", Ö: "o", Ş: "s", Ü: "u" };
  return (
    title
      .replace(/[çğıİöşüÇĞÖŞÜ]/g, (c) => map[c]!)
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "doc"
  );
}
