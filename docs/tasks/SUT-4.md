---
id: SUT-4
title: İş durumu ve yorum komut satırından yazılır
status: done
tags: []
priority: normal
sprint:
created: 2026-12-02
closed: 2026-12-02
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
- [x] `set` ve `comment` komutları, testleriyle
- [x] Skill metinlerini kısalt (tekrar oku / geri oku uyarıları komuta taşınır)
- [x] README ve şablonlardaki komut tablolarını güncelle

## Notes
- 2026-12-02: Arayüzün kullandığı yazma mantığı hazır: `packages/sutlac/src/edit.ts` içinde `setFields` ve `withClosed`, `packages/sutlac/src/body.ts` içinde `splitDoc`, `joinDoc`, `safeCommentBody`, `nowStamp`. Komutlar bunları çağırmalı; ikinci bir yazma yolu açılmamalı.
- 2026-12-02: `sutlac new` (iş dosyasını şablondan açar) ve `sutlac show SUT-N` (gövde, yorumlar ve anılan işler tek çıktıda) bilerek bu işin dışında bırakıldı; bu iş bittikten sonra ihtiyaç sürüyorsa ayrı iş olarak açılır.
- 2026-12-02: Sunucu tarafı kod yalnız `node:` ve `Bun` kullanır; komutlar için npm bağımlılığı eklenmez.

## Comments

### 2026-12-02 17:47

**What changed:** `sutlac set` ve `sutlac comment` eklendi. İkisi de arayüzün yazma yolunu çağırıyor (`setFields`, `withClosed`, `splitDoc`/`joinDoc`); yeni kod yalnız değerleri `config.json`'a göre doğruluyor. `set` eski ve yeni değeri basıyor, böylece ayrıca geri okumaya gerek kalmıyor. Yorum metni argüman olarak da verilebiliyor (standart girdiye ek). Başka alana etkisi: skill'ler, README'ler, şablonlar ve site aynı işte güncellendi.

**Acceptance:**
1. ✓ `write.test.ts` "durum değişince yalnız status satırı değişir" (satır satır karşılaştırma)
2. ✓ `write.test.ts` "geçersiz değer geçerlileri sayarak fırlatır" ve komut satırı testi: çıkış kodu 1, dosya aynı
3. ✓ `write.test.ts` "kapalı duruma geçiş closed'u bugünle doldurur, açığa dönüş boşaltır"
4. ✓ `write.test.ts` "priority, sprint ve tags yazılır; none boşaltır"
5. ✓ `write.test.ts` "comment metni standart girdiden okur"; bu yorum da komutla yazıldı
6. ✓ `write.test.ts` "var olan Türkçe başlık korunur"
7. ✓ `write.test.ts` "yorumdaki bölüm başlıkları ve tarih başlığı zararsızlaşır"
8. ✓ `write.test.ts` "olmayan iş için iki komut da hata verir, dosya oluşturmaz"
9. ✓ `task-start` Step 4, `task-dispatch` Step 3 ve `task-close` Step 4 komutları gösteriyor; üçünde de komut yoksa elle düzenleme anlatılıyor. `task-open` da yorum için komutu gösteriyor.

Checks: `bun run check` yeşil (68 test). Commit atılmadı. Skill'lerin gösterdiği komutlar yayınlanmış 0.3.3'te yok; yeni sürüm yayınlanana kadar hedef repolarda yedek yol (elle düzenleme) geçerli.
