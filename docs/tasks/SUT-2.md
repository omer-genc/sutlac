---
id: SUT-2
title: Ana oturumun başında agent açık işlerin özetini görür
status: ready-for-test
tags: []
priority: normal
sprint:
created: 2026-12-02
closed:
---

## Context
Oturum başlangıcı hook'u bugün yalnız worktree'deki alt oturuma konuşuyor; ana checkout'ta açılan oturumda hiçbir şey basmıyor. Ana oturumdaki agent bu repoda iş takibinin dosyalarda tutulduğunu, hangi işin sürdüğünü ve hangi skill'in ne zaman kullanılacağını ancak kullanıcı `/task-start` yazarsa öğreniyor. Kullanıcı yazmayı unuttuğunda iş açılmadan kod yazılıyor, süren iş `in-progress`'te unutuluyor, `review`'da bekleyen işler görünmüyor.

Paket solo geliştiricinin agent'larla çalışması için; sistemin kullanıcının hatırlamasına bağlı olmaması gerekiyor.

## Acceptance
1. Sütlaç kullanan bir reponun ana checkout'unda yeni oturum açıldığında agent'ın bağlamına şunlar girer: aktif sprintin adı (yoksa "none"), `in-progress` ve `review` durumundaki işlerin numarası ve başlığı, backlog'daki açık iş sayısı.
2. Aynı çıktı, iş açarken, işe başlarken ve iş kapatırken hangi skill'in kullanılacağını birer satırla söyler.
3. Otuzdan fazla açık işi olan bir repoda çıktı yirmi satırı geçmez.
4. Hiç açık iş yoksa çıktı bunu tek satırla söyler; skill satırları yine basılır.
5. Sütlaç kullanmayan bir repoda (docs klasöründe yapılandırma dosyası yok) hook hiçbir şey basmaz ve oturumu geciktirmez.
6. Worktree'deki alt oturumun bugün gördüğü mesaj değişmez.
7. Bun ya da paket kurulu olmasa da (yalnız eklenti kurulmuş) hook hata vermez; özet yerine en azından skill satırlarını basar.

## To-do
- [x] Özeti üretmenin yolunu seç (aşağıdaki nota bak)
- [x] Hook'u ana checkout için genişlet
- [x] README'de hook'un ne bastığını anlat

## Notes
- 2026-12-02: Bugünkü davranış `packages/sutlac/hooks/session-start.sh` içinde; `.git` dosya değilse ilk satırlarda çıkıyor. Özet için iki yol var: `sutlac list` çıktısını kullanmak (eklentiyle kurulumda paket hedef repoda olmayabilir, `bunx` ilk çalıştırmada yavaş) ya da hook içinde `grep` ile frontmatter okumak (bağımlılık yok, ama durumların hangisinin kapalı sayıldığı `config.json`'da). Karar işe başlarken verilecek.
- 2026-12-02: Hook dosyaları başka repolarda çalışır; içine bu repoya özgü yol ya da önek yazılmaz.

## Comments

### 2026-12-02 17:47

**What changed:** Oturum başlangıcı hook'u ana checkout'ta kısa bir özet ve üç skill satırı basıyor. Özet için yeni `sutlac brief` komutu yazıldı (Notes'taki iki yoldan ilki): mantık test edilebilir kodda duruyor, hook yalnız çağırıyor. Hook CLI'ı önce kendi yanında (eklenti), sonra projenin `node_modules` klasöründe arıyor; Bun ya da CLI yoksa genel bir cümle ve skill satırlarıyla yetiniyor. Eklentiyle kurulumda skill adları `/sutlac:` önekiyle yazılıyor. Başlanmış işler (ilk durum dışındaki açık durumlar) en çok 10 satır, başlanmamışlar sayı olarak. Başka alana etkisi: README'ye Hooks bölümü eklendi.

**Acceptance:**
1. ⏳ Hook betiği bu repoda elle çalıştırıldı: aktif sprint, SUT-3 ve SUT-4, backlog sayısı basıldı (`brief.test.ts` "aktif sprint, başlanmış işler ve başlanmamışların sayısı yazılır"). Gerçek bir Claude Code oturumunda çıktının agent'ın bağlamına girdiği görülmedi. Denemek için: hook'ların kurulu olduğu bir repoda yeni oturum aç ve `/task-start` yazmadan "hangi işler sürüyor" diye sor; agent dosyalara bakmadan cevaplayabilmeli.
2. ✓ Hook çıktısının son üç satırı: `task-open`, `task-start`, `task-close`
3. ✓ 35 açık işli deneme reposunda hook çıktısı 17 satır; `brief.test.ts` "çok açık işte çıktı kısa kalır"
4. ✓ İşsiz deneme reposunda `No open tasks.` ve üç skill satırı
5. ✓ `docs/config.json` olmayan git reposunda çıktı 0 bayt
6. ✓ Deneme worktree'sinde eski ve yeni hook çıktısı `diff` ile aynı (5 satır)
7. ✓ `PATH=/usr/bin:/bin` ile (Bun yok) hook 0 ile çıktı, genel cümle ve skill satırlarını bastı

Checks: `bun run check` yeşil (68 test). Commit atılmadı.
