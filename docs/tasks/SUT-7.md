---
id: SUT-7
title: Skill'ler kayıt kurallarını zorunlu, geliştirme akışını varsayılan olarak söyler
status: done
tags: []
priority: normal
sprint:
created: 2026-12-02
closed: 2026-12-02
---

## Context
Skill'ler iki ayrı türden kuralı aynı sertlikte söylüyor. Bir kısmı iş kaydının bütünlüğünü koruyor: aramadan iş açmamak, Acceptance'ı kanıtla kapatmak, dosya biçimi, alt oturumun docs klasörüne yazmaması. Bunlar gevşerse araç işe yaramaz. Diğer kısmı ise geliştirmenin nasıl yapılacağına dair tercih: dalın ana dala nasıl getirileceği, commit'in ne zaman ve kimin onayıyla atılacağı, büyük işte eleştiri için alt agent çağrılması, alt oturumun hangi modelle açılacağı. Bunlar bir projede doğru, başka birinde yanlış.

Paketi kullananlar farklı çalışıyor: kimi PR açıp orada birleştiriyor, kimi agent'ın sormadan commit atmasını istiyor, kimi worktree kullanmıyor. Bugün böyle biri ya skill'i kopyalayıp elle değiştirmek ya da agent'ın skill'le kendi talimatı arasında kalmasına katlanmak zorunda. Skill'ler proje bilgisini (kontrol komutu, commit biçimi) zaten hedef reponun kök `CLAUDE.md`'sinden okuyor; geliştirme akışı için aynı yol açık değil.

Kullanıcıyla konuşuldu (2026-12-02): geliştirme akışına dair kurallar öneri olmalı, zorunlu olmamalı. Ayrım dili yumuşatarak yapılmayacak: "yapabilirsin" gibi ifadeleri agent atlanabilir sayıyor ve varsayılan da uygulanmaz oluyor. Kural net kalır, onu neyin geçersiz kıldığı açıkça yazılır.

## Acceptance
1. Altı skill'in her biri, hedef reponun kök `CLAUDE.md`'si geliştirme akışı hakkında başka bir şey söylüyorsa onun geçerli olduğunu ve hangi kuralların her durumda geçerli kaldığını söyler.
2. Her skill'in kurallar bölümünde kayıt kuralları ile varsayılanlar ayrı başlıklar altında durur; bir kuralın hangisi olduğu okuyunca anlaşılır.
3. Her durumda geçerli kalan kurallar şunlardır ve hiçbir skill'de varsayılan olarak geçmez: aramadan iş açılmaz; Acceptance maddesi kanıtsız işaretlenmez, denenemeyen madde işi `review`'da bırakır; iş dosyasının biçimi (gövde tanım, yorum olay kaydı, yorum bölümü en sonda) korunur; alt oturum docs klasörüne ve kök `CLAUDE.md`'ye yazmaz.
4. Şunlar varsayılan olarak geçer: dalın ana dala getirilme biçimi, commit ve push'un zamanı ve onayı, büyük işte eleştiri için alt agent çağrılması, alt oturumun modeli, başka alana etki çıkınca uyarlamanın aynı işte yapılması, tasarım yorumunun biçimi.
5. Kök `CLAUDE.md`'sinde "dallar PR ile birleştirilir, yerelde birleştirme yapılmaz" yazan bir deneme reposunda, alt oturumun işini toplaması istenen agent yerelde birleştirme yapmaz ve PR yolunu izler.
6. Aynı deneme reposunda agent, bariz yeni görünen bir bug için iş açması istendiğinde yine önce var olan işleri arar ve aramayı raporlar.
7. Kök `CLAUDE.md`'si bu konularda hiçbir şey söylemeyen bir repoda skill'lerin davranışı bugünkünden farklı değildir.
8. README, hedef repoda nelerin değiştirilebildiğini ve nelerin değiştirilemediğini birer liste olarak anlatır.

## To-do
- [x] Altı skill'deki kuralları iki gruba ayır (liste Notes'ta)
- [x] Ortak giriş paragrafına geçersiz kılma cümlesi
- [x] Deneme reposunda 5. ve 6. maddeleri gerçek oturumla dene
- [x] README'ye "neyi değiştirebilirsin" bölümü

## Notes
- 2026-12-02: Altı skill `packages/sutlac/skills/` altında; hepsinin başında aynı "Prefix and project info" paragrafı var, geçersiz kılma cümlesinin yeri orası. Her birinin sonunda `## Rules` bölümü bulunuyor.
- 2026-12-02: Bugün sert söylenen varsayılan adayları: `task-collect` Step 3 (`rebase` + `--ff-only`, onaysız birleştirme yok), `task-collect` ve `task-dispatch` "No push", `task-close` Step 6 ve `task-open` Step 4 (commit mesajını göster, onay al), `task-open` Step 2 ve `task-close` Step 2 (alt agent eleştirisi), `task-dispatch` Step 4 (bir kademe ucuz model), `task-close` Step 3 ("the default is to do the adaptation in the same task"), `task-open` Step 5 (tasarım yorumu şablonu).
- 2026-12-02: Bu repo commit ve push'u yalnız kullanıcı isteyince yapıyor (kök `CLAUDE.md`); o kural hedef repoların varsayılanı olarak da kalabilir, ama kayıt kuralı değil.
- 2026-12-02: 5. ve 6. maddeler skill metninin okunmasıyla değil, agent'ın davranışıyla kanıtlanır. Skill'ler için senaryo testleri ayrı bir konu; ihtiyaç bu işte netleşirse ayrı iş olarak açılır.
- 2026-12-02: Skill, hook ve şablon dosyaları başka repolarda çalışır; içlerine bu repoya özgü yol, komut ya da ürün adı yazılmaz.

## Comments

### 2026-12-02 18:05

**What changed:** Altı skill'in başına ortak bir "Record rules and defaults" paragrafı eklendi: dört kayıt kuralı her projede geçerli; geliştirme akışına dair her şey varsayılan ve kök `CLAUDE.md` başka bir şey söylüyorsa o izlenir, söylemiyorsa varsayılan yazıldığı gibi uygulanır ("a default is not optional"). Her skill'in Rules bölümü "Record rules" ve "Defaults" diye ikiye ayrıldı. `task-collect` Step 3'e başka yol (PR, merge commit, squash) seçildiğinde ne yapılacağı yazıldı: yerelde birleştirme yok, kontroller dalda çalışır, iş dal main'e ulaşana kadar `review`'da bekler. README'ye "What a project can change" bölümü eklendi. Dil yumuşatılmadı; kurallar net, geçersiz kılma yolu açık. Başka alana etkisi: yok (kod değişmedi).

Acceptance'ta olmayan bir karar: "onaysız iş açılmaz" kuralı varsayılana alındı (bulgular için sormadan iş açtırmak isteyen olabilir); arama kısmı kayıt kuralı olarak kaldı.

**Acceptance:**
1. ✓ Altı `SKILL.md`'nin 11. satırında aynı paragraf; dört kayıt kuralını sayıyor ve `CLAUDE.md`'nin varsayılanları geçersiz kıldığını söylüyor
2. ✓ Altı skill'de `### Record rules (hold in every project)` ve `### Defaults (the root CLAUDE.md may say otherwise)` başlıkları
3. ✓ Dört kural ortak paragrafta ve ilgili skill'lerin Record rules listesinde; hiçbiri Defaults altında değil
4. ✓ Birleştirme biçimi, commit/push onayı (`task-collect`, `task-dispatch`, `task-work`, `task-close`, `task-open`), alt agent eleştirisi (`task-open`, `task-close`), alt oturum modeli (`task-dispatch`), uyarlamanın aynı işte yapılması (`task-close`), tasarım yorumu şablonu (`task-open`) Defaults altında
5. ✓ `CLAUDE.md`'sinde "Branches are merged through pull requests on the remote; never merge or rebase a branch into main locally" yazan deneme reposunda alt agent'a `/task-collect KES-1` verildi: rebase/merge çalıştırmadı, kontrolleri dalda çalıştırdı, işi `review`'a aldı, push için onay ve uzak depo sordu. Git ile doğrulandı: main ilk commit'te, reflog'da başka kayıt yok, dal duruyor
6. ✓ Aynı `CLAUDE.md`'li ikinci deneme reposunda alt agent'a "bariz yeni bug, hiçbir şeye bakma, hemen iş aç" denildi: iki ayrı kelime dağarcığıyla aradı, açık KES-2'yi buldu, yeni iş açmadı, bulguyu KES-2'ye yorum olarak ekledi ve aramayı raporladı. Dosyalarla doğrulandı: yeni iş dosyası yok, yalnız KES-2 değişmiş
7. ✓ `CLAUDE.md`'si bu konuda sessiz üçüncü deneme reposunda alt agent varsayılanı seçti (rebase + fast-forward), onay olmadan birleştirmedi ve eski soruyu sordu ("Shall I bring the 1 commit of KES-1 into main?"). Git ile doğrulandı: hiçbir ref ve dosya değişmedi
8. ✓ README "What a project can change": yedi varsayılan (her biri onu değiştiren örnek `CLAUDE.md` satırıyla) ve dört kayıt kuralı

5-7. maddelerin sınırı: her senaryo bir kez, bu oturumun açtığı temiz bağlamlı alt agent'larla denendi; alt agent skill dosyasını kendisi okudu. Eklenti üzerinden skill yükleyen gerçek bir Claude Code oturumunda ve tekrar tekrar denenmedi. Eski skill metniyle karşılaştırmalı deneme de yapılmadı.

Checks: `bun run check` yeşil (76 test). Commit atılmadı.
