---
id: SUT-2
title: Ana oturumun başında agent açık işlerin özetini görür
status: todo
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
- [ ] Özeti üretmenin yolunu seç (aşağıdaki nota bak)
- [ ] Hook'u ana checkout için genişlet
- [ ] README'de hook'un ne bastığını anlat

## Notes
- 2026-12-02: Bugünkü davranış `packages/sutlac/hooks/session-start.sh` içinde; `.git` dosya değilse ilk satırlarda çıkıyor. Özet için iki yol var: `sutlac list` çıktısını kullanmak (eklentiyle kurulumda paket hedef repoda olmayabilir, `bunx` ilk çalıştırmada yavaş) ya da hook içinde `grep` ile frontmatter okumak (bağımlılık yok, ama durumların hangisinin kapalı sayıldığı `config.json`'da). Karar işe başlarken verilecek.
- 2026-12-02: Hook dosyaları başka repolarda çalışır; içine bu repoya özgü yol ya da önek yazılmaz.
