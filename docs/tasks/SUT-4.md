---
id: SUT-4
title: İş durumu ve yorum komut satırından yazılır
status: todo
tags: []
priority: normal
sprint:
created: 2026-12-02
closed:
---

## Context
Agent bir işin durumunu değiştirirken ve yorum eklerken dosyayı elle düzenliyor. Skill'ler bu yüzden her yazmadan önce "dosyayı tekrar oku, yazdıktan sonra geri oku", "tarihi komuttan al, uydurma", "`## Comments` her zaman son bölüm" gibi uyarılar taşıyor; uyarı atlandığında biçim bozuluyor ya da başka bir oturumun değişikliği eziliyor. Arayüz aynı yazmaları tek adımda ve doğru biçimde yapıyor; komut satırında karşılığı yok (`sutlac list` ve `sutlac next` yalnız okuyor).

## Acceptance
1. `sutlac set SUT-N status in-progress` işin yalnız `status` satırını değiştirir; dosyanın geri kalanı bayt bayt aynı kalır.
2. Yapılandırmada olmayan bir değer verildiğinde komut geçerli değerleri yazar, sıfırdan farklı kodla çıkar ve dosyayı değiştirmez.
3. Kapalı sayılan bir duruma geçiş `closed` alanına o günün tarihini yazar; açık bir duruma dönüş alanı boşaltır.
4. `sutlac set` aynı biçimde `priority`, `sprint` ve `tags` alanlarını da yazar.
5. `sutlac comment SUT-N` standart girdiden okuduğu metni dosyanın sonundaki yorum bölümüne o anın tarih ve saat başlığıyla ekler; bölüm yoksa oluşturur.
6. Var olan `## Yorumlar` başlığı taşıyan bir dosyaya yorum eklendiğinde başlık Türkçe kalır.
7. Yorum metnindeki `## ` başlıkları ve tarih-saat biçimindeki `### ` satırları, arayüzden eklenen yorumda olduğu gibi zararsız hale getirilir.
8. Var olmayan bir iş numarası verildiğinde iki komut da hata yazar ve hiçbir dosya oluşturmaz.
9. `task-start`, `task-dispatch` ve `task-close` skill'leri durum değişimi ve yorum için bu komutları gösterir; komut yoksa elle düzenleme yedek yol olarak anlatılır.

## To-do
- [ ] `set` ve `comment` komutları, testleriyle
- [ ] Skill metinlerini kısalt (tekrar oku / geri oku uyarıları komuta taşınır)
- [ ] README ve şablonlardaki komut tablolarını güncelle

## Notes
- 2026-12-02: Arayüzün kullandığı yazma mantığı hazır: `packages/sutlac/src/edit.ts` içinde `setFields` ve `withClosed`, `packages/sutlac/src/body.ts` içinde `splitDoc`, `joinDoc`, `safeCommentBody`, `nowStamp`. Komutlar bunları çağırmalı; ikinci bir yazma yolu açılmamalı.
- 2026-12-02: `sutlac new` (iş dosyasını şablondan açar) ve `sutlac show SUT-N` (gövde, yorumlar ve anılan işler tek çıktıda) bilerek bu işin dışında bırakıldı; bu iş bittikten sonra ihtiyaç sürüyorsa ayrı iş olarak açılır.
- 2026-12-02: Sunucu tarafı kod yalnız `node:` ve `Bun` kullanır; komutlar için npm bağımlılığı eklenmez.
