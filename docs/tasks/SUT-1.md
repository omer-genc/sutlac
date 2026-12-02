---
id: SUT-1
title: Paketi npm'e ilk kez yayınla
status: done
tags: []
priority: normal
sprint:
created: 2026-11-25
closed: 2026-12-02
---

## Context
Paket Keskin monoreposundaki `docs-viewer`'dan ayrıldı; başka repolarda `bunx sutlac` ile kullanılabilmesi için npm'de olması gerekiyor. `sutlac` adının npm'de boş olup olmadığına bakılmadı.

## Acceptance
1. Boş bir klasörde `bunx sutlac init --prefix DNM` docs iskeletini kurar.
2. Aynı klasörde `bunx sutlac` arayüzü açar; Board, Backlog ve Ayarlar yüklenir.
3. `bunx sutlac skills` altı skill'i `.claude/skills/` altına kopyalar.

## To-do
- [x] npm'de ad kontrolü (doluysa scope: `@<kullanıcı>/sutlac`)
- [x] `bun publish` (prepublishOnly: typecheck + test + build)

## Notes

## Comments

### 2026-12-02 17:41

**What changed:** Paket npm'de `sutlac` adıyla yayında (0.3.3, scope'a gerek kalmadı). Yayını kullanıcı yaptı; burada yalnız yayınlanan sürüm boş bir klasörde denendi. Başka alana etkisi yok.

**Acceptance:**
1. ✓ Boş klasörde `bunx sutlac@latest init --prefix DNM` → `docs/ set up: config.json, tasks/README.md, sprints/README.md, README.md`; `tasks`, `sprints`, `knowledge`, `decisions`, `images` klasörleri oluştu.
2. ✓ `bunx sutlac@latest --no-open --port 4471` → tarayıcıda Board ("No active sprint"), Backlog ("Backlog is empty.") ve Settings (Tags, Statuses) yüklendi; konsolda hata yok.
3. ✓ `bunx sutlac@latest skills` → altı skill `.claude/skills/` altında, hook'lar `.claude/hooks/sutlac/` altında, `settings.json`'a 2 kayıt.

`npm view sutlac version` → `0.3.3`.
