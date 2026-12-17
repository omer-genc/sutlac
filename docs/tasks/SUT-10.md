---
id: SUT-10
title: Aktif sprint sürerken gelecek sprintler planlanır
status: ready-for-test
tags: []
priority: normal
sprint:
created: 2026-12-17
closed:
---

## Context
Bugün sprint ya açık ya kapalı; aynı anda tek açık sprint olabildiği için sıradaki dönemin işleri sprint başlamadan ayrılamıyor. Sütlaç kullanan bir projede Sprint 2'ye girecek 15 iş bu yüzden geçici bir `sprint-2` etiketiyle tutuluyor. İstenen iki aktif sprint değil, gelecek sprintleri önceden planlayabilmek.

Related: SUT-6 (sprintin isteğe bağlı olması)

## Acceptance
1. Bir sprint `planned`, `active` ya da `closed` durumundadır; aynı anda yalnız bir sprint aktif olabilir.
2. Aktif sprint sürerken istenen sayıda gelecek sprint oluşturulabilir.
3. Aktif sprint kapanmadan gelecek sprinte iş atanabilir; işler sprintler ve backlog arasında tek tek ya da toplu taşınabilir.
4. Planlanan sprintin önceliği ve hangi sprintlerden sonra geldiği düzenlenebilir; liste bu sıraya göredir ve döngü kurulamaz.
5. Her sprint kendi board'unda açılabilir.
6. Aktif sprint kapatılırken bitmemiş işler backlog'a ya da seçilen planlanan sprinte gider.
7. Hiçbir sprint kendiliğinden başlamaz; kullanıcı başlatır.
8. Planlama, sıralama, iş taşıma, başlatma ve kapatma komut satırından da yapılır; skill'ler planlanan sprintteki işi başlanacak iş diye önermez.
9. `status` alanı olmayan eski sprint dosyaları değişiklik yapılmadan eskisi gibi çalışır.

## To-do
- [x] Sprint durumu, sırası ve işlemleri (arayüz ile CLI ortak)
- [x] `sutlac sprint` komutları, `list --sprint`, `brief`, `check`, `upgrade`
- [x] Board seçicisi, Sprints sayfası, toplu taşıma, kapatma ve başlatma akışı
- [x] Skill'ler, şablonlar, README'ler ve site

## Notes
- 2026-12-17: 0.7 ve öncesi `status: planned` alanını bilmez, planlanan sprinti ikinci bir açık sprint sayar. Sprint planlamadan önce repoyu kullanan her yerde paket güncellenmeli.

## Comments

### 2026-12-17 10:41

**What changed:** Sprint dosyasına isteğe bağlı `status`, `priority` ve `after` alanları geldi. Kurallar `packages/sutlac/src/sprints.ts` ve `packages/sutlac/src/sprint-ops.ts` içinde, arayüz ve CLI ortak kullanıyor. Başka alana etkisi: şablonlar, README'ler, site ve skill'ler güncellendi; `sutlac upgrade` elle değiştirilmemiş `sprints/README.md`'yi yeniler.

Kararlar:
- Planlanan sprintteki iş `list --ready`'de çıkmaz; `--sprint N` verilirse çıkar.
- `after`taki sprint bitmediyse başlatma engellenir, kullanıcı bilerek geçebilir (arayüzde "Start anyway", CLI'da `--force`).
- Aktif sprint yokken Board, SUT-6'daki gibi bütün açık işleri gösterir; planlananlar da dahildir.

Kanıt (`sprints.test.ts` ve geçici bir repoda tarayıcı denemesi):
1. ✓ "aktif sprint sürerken istenen sayıda sprint planlanır", `format.test.ts` birden fazla aktif sprinti bulur
2. ✓ Aynı test; tarayıcıda "Plan sprint" ile Sprint 5 açıldı
3. ✓ "işler sprintler ve backlog arasında taşınır"; tarayıcıda sprint sayfasından iki iş toplu taşındı
4. ✓ "planlanan sprintler önce beklenene, sonra önceliğe göre sıralanır", "geçersiz değer fırlatır"; döngü kuracak sprint seçicide çıkmıyor
5. ✓ Tarayıcıda Board seçicisi ve kenar çubuğundan açıldı
6. ✓ "bitmemiş işler seçilen planlanan sprinte ya da backlog'a gider"; tarayıcıda Sprint 1 kapatılıp iki iş Sprint 2'ye geçti
7. ✓ Sprint 1 kapanınca Sprint 2 planlı kaldı, "Start Sprint 2" ile başladı
8. ✓ "komut satırı" testi; skill metinleri güncellendi, gerçek bir agent oturumunda denenmedi
9. ✓ "status alanı olmayan eski dosyalar closed tarihine göre okunur"; tarayıcı denemesindeki Sprint 1 eski biçimdeydi

`bun run check` yeşil (114 test).
