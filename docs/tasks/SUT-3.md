---
id: SUT-3
title: sutlac check iş ve sprint dosyalarının biçimini de denetler
status: todo
tags: []
priority: normal
sprint:
created: 2026-12-02
closed:
---

## Context
İş dosyalarını çoğunlukla agent elle düzenliyor: durumu değiştiriyor, yorum ekliyor, yeni iş yazıyor. `sutlac check` bugün yalnız belgelerde anılan yolların ve resim bağlantılarının repoda var olduğuna bakıyor; iş dosyasının kendisi bozuk olsa da yeşil dönüyor. Yanlış yazılmış bir durum değeri işi panodan düşürüyor, kapanış tarihi olmayan kapalı iş arşivde yanlış sıralanıyor, `## Comments` bölümünden sonra eklenen bir başlık yorumun parçası sayılıyor. Bunların hiçbiri bugün bir sonraki oturuma kadar fark edilmiyor.

## Acceptance
1. `status`, `priority` ya da `tags` alanında yapılandırmada olmayan bir değer taşıyan iş için `sutlac check` dosyayı, satırı ve geçerli değerleri yazar ve sıfırdan farklı kodla çıkar.
2. Kapalı sayılan bir durumda olup `closed` tarihi boş olan iş ve açık bir durumda olup `closed` tarihi dolu olan iş bulgu olarak yazılır.
3. `id` alanı dosya adıyla uyuşmayan iş ve aynı `id`'yi taşıyan iki dosya bulgu olarak yazılır.
4. `in-progress` ya da `review` durumunda olup en az bir numaralı maddesi olan `## Acceptance` bölümü bulunmayan iş bulgu olarak yazılır; `todo` durumundaki iş için yazılmaz.
5. `sprint` alanı var olmayan bir sprinti gösteren iş bulgu olarak yazılır.
6. `closed` alanı boş olan birden fazla sprint dosyası varsa bulgu olarak yazılır.
7. `## Comments` bölümünden sonra başka bir `## ` başlığı gelen iş bulgu olarak yazılır.
8. 0.3 öncesinin Türkçe başlıklarını taşıyan dosyalar (`## Yorumlar`, `## Devredilenler`) bu denetimlerden bulgu üretmeden geçer.
9. Bu reponun kendi `docs/` klasöründe `bun run check` yeşil kalır.

## To-do
- [ ] Denetimleri yaz, her biri için test
- [ ] Bulgu çıktısını yol bulgularıyla aynı biçimde ver (`dosya:satır`)
- [ ] README ve şablondaki `sutlac check` açıklamasını güncelle

## Notes
- 2026-12-02: Bugünkü denetim `packages/sutlac/src/check.ts` içinde (`runCheck`, `checkPaths`, `checkImages`). Frontmatter'ı `packages/sutlac/src/docs.ts` içindeki `parseFrontmatter`, bölümleri `packages/sutlac/src/body.ts` içindeki `splitDoc` zaten ayrıştırıyor; yeni ayrıştırıcı yazmaya gerek yok.
- 2026-12-02: Özel alanlar (`config.json` > `fields`, `select` türü) için de değer denetimi düşünülebilir; kapsam dışında bırakıldı, istenirse bu işe madde olarak eklenir.
