---
id: SUT-5
title: Alt oturumun docs yazma koruması jq kurulu olmadan da çalışır
status: done
tags: []
priority: normal
sprint:
created: 2026-12-02
closed: 2026-12-02
---

## Context
Worktree'deki alt oturumun `docs/` klasörüne ve kök `CLAUDE.md`'ye yazmasını engelleyen hook, araç çağrısının bilgisini okumak için `jq`'ya yaslanıyor. Makinede `jq` yoksa hook hiçbir şey söylemeden çıkıyor ve yazmaya izin veriyor: kullanıcı korumanın çalıştığını sanıyor, alt oturum ise iş durumunu, yorumları ve belgeleri serbestçe değiştirebiliyor. `jq` Linux'ta ve eski macOS sürümlerinde çoğu zaman elle kurulur; paket ise yalnız Bun'ı şart koşuyor.

Adımlar:
1. `jq` kurulu olmayan bir makinede (ya da `PATH`'ten çıkarılmışken) sütlaç kullanan bir repoda worktree oturumu aç.
2. Agent'a `docs/tasks/` altındaki bir iş dosyasını düzenlet.
3. Düzenleme engellenmeden yapılır; hiçbir uyarı görünmez.

## Acceptance
1. `jq` kurulu olmayan bir makinede, worktree oturumunda `docs/` altındaki bir dosyaya ya da kök `CLAUDE.md`'ye Edit/Write ile yazma engellenir ve agent bugünkü yönlendirme mesajını görür.
2. Aynı koşulda `docs/` altına yazan kabuk komutları (yönlendirme, `tee`, `sed -i`, `mv`/`cp`/`rm`, `git mv`/`git rm`) engellenir.
3. Worktree oturumunda `docs/` dışındaki yazmalar ve `docs/`'u yalnız okuyan komutlar engellenmez.
4. Ana checkout'ta hiçbir yazma engellenmez.
5. Koruma, paketin zaten şart koştuğu Bun dışında kurulu bir araca ihtiyaç duymaz.
6. Bun da bulunamıyorsa hook sessiz kalmaz: korumanın devre dışı olduğunu ve nedenini söyleyen bir satır basar.

## To-do
- [x] Araç çağrısı bilgisini `jq` yerine Bun ile ayrıştır
- [x] Engellenen ve engellenmeyen durumlar için test
- [x] README'de hook'un gereksinimini yaz

## Notes
- 2026-12-02: Bugünkü davranış `packages/sutlac/hooks/guard-docs.sh` içinde; `command -v jq ... || exit 0` satırı sessiz çıkışın kaynağı. `jq` üç yerde kullanılıyor: `tool_name`, `tool_input.command`, `tool_input.file_path` / `notebook_path`.
- 2026-12-02: Hook hem eklentiyle (`${CLAUDE_PLUGIN_ROOT}/hooks/`) hem `sutlac skills` kopyasıyla (`.claude/hooks/sutlac/`) çalışır; ikisinde de aynı dosya kullanılır. Her araç çağrısında çalıştığı için başlama süresi önemli: Bun'ı her çağrıda başlatmanın gecikmesi ölçülmeli.
- 2026-12-02: Hook dosyaları başka repolarda çalışır; içine bu repoya özgü yol ya da önek yazılmaz.

## Comments

### 2026-12-02 17:49

**What changed:** Korumanın kararı `jq` + bash deseninden Bun'da çalışan küçük bir betiğe taşındı; kabuk betiği yalnız "worktree mi, Bun var mı" diye bakıp ona devrediyor. Hook'larda `jq` artık hiç geçmiyor. Bun yoksa hook her çağrıda stderr'e korumanın kapalı olduğunu yazıyor; ayrıca oturum başlangıcı hook'u alt oturuma aynı uyarıyı basıyor (stderr'i agent her zaman görmediği için). `sutlac skills` artık hook klasöründeki `.ts` dosyasını da kopyalıyor. Başka alana etkisi: README'nin Hooks bölümü güncellendi.

Yolda bulunan ve aynı işte düzeltilen hata: eski desen komut adından hemen sonra gelen yolu kaçırıyordu; `rm docs/a.md` ve `touch docs/a.md` engellenmiyordu (`rm -rf docs/tasks` engelleniyordu). Eski hook'la doğrulandı, yeni testler ikisini de kapsıyor.

**Acceptance:**
1. ✓ `guard.test.ts` "worktree'de engeller ve yönlendirme mesajını basar": gerçek bir worktree'de hook betiği çalıştırıldı, çıkış kodu 2 ve mesaj aynı. `grep -c jq` hook dosyalarının hepsinde 0.
2. ✓ `guard.test.ts` "docs/ altına yazan kabuk komutları engellenir" (14 komut)
3. ✓ `guard.test.ts` "docs/'u yalnız okuyan ve dışına yazan komutlar engellenmez" (8 komut) ve dosya yolu testleri
4. ✓ aynı testte ana checkout: çıkış kodu 0, çıktı yok
5. ✓ Betik yalnız `node:path` ve `Bun` kullanıyor
6. ✓ `guard.test.ts` "bun yoksa sessiz kalmaz" (`PATH=/usr/bin:/bin`); oturum başlangıcı uyarısı deneme worktree'sinde görüldü

Süre: deneme worktree'sinde 10 çağrı 0,13 sn (çağrı başına yaklaşık 13 ms). Bun varken alt oturumun başlangıç mesajı eskisiyle `diff`'te aynı.

Denenmeyen: gerçek bir Claude Code alt oturumunda engelleme. Mekanizma (çıkış kodu 2 ve stderr) eski hook'la aynı; değişen yalnız kararı kimin verdiği.

Checks: `bun run check` yeşil (73 test). Commit atılmadı.
