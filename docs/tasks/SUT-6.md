---
id: SUT-6
title: Sprint açılmadan da Board kullanılır
status: done
tags: []
priority: normal
sprint:
created: 2026-12-02
closed: 2026-12-02
---

## Context
Board bugün yalnız aktif sprintin işlerini gösteriyor. Sprint açılmamış bir repoda Board boş kalıyor ve "No active sprint" yazıp sprint başlatmaya yönlendiriyor; Backlog sayfası da "Start a sprint from the Board first" diyor. Dosya biçimi, komut satırı ve skill'ler ise sprintsiz çalışıyor: `sprint` alanı boş kalabiliyor, `sutlac list` bütün açık işleri veriyor.

Paket solo geliştiricinin agent'larla çalışması için. Tek kişi için dönem planlamak çoğu zaman gereksiz; ama sürükle-bırak pano en çok işe yarayan ekran ve bugün ona ulaşmanın tek yolu sprint açmak. Bu repo da öyle kullanılıyor: işler var, sprint yok, Board boş.

Sprint kaldırılmıyor; isteğe bağlı oluyor.

Adımlar:
1. Hiç sprint dosyası olmayan, birkaç açık işi bulunan bir repoda arayüzü aç.
2. Board sayfası boştur; işleri görmek için Backlog ya da All tasks sayfasına gitmek gerekir.

## Acceptance
1. Açık sprinti olmayan bir repoda Board, bütün açık işleri durum sütunlarında gösterir.
2. Aynı durumda bir kartı başka sütuna sürüklemek işin `status` alanını yazar; `sprint` alanına dokunmaz.
3. Açık sprint yokken kapalı bir duruma geçen iş, kapanış tarihinden sonraki 7 gün boyunca Board'da kendi sütununda görünür; sonra Board'dan düşer ve Archive sayfasında görünür.
4. Açık sprint yokken Board'da sprint başlatma seçeneği durur, ama sayfanın tamamını kaplayan boş durum olarak değil, ikincil bir düğme olarak.
5. Açık sprint yokken Backlog sayfası kullanıcıyı sprint başlatmaya yönlendirmez ve "Add to sprint" eylemlerini göstermez.
6. Açık sprinti olan bir repoda Board, Backlog ve Archive bugünkü gibi davranır.
7. Sprint kapatıldığında (açık sprint kalmadığında) Board boşalmaz; 1. maddedeki görünüme geçer.
8. Şablonla gelen `docs/README.md` ve `docs/sprints/README.md` sprintin isteğe bağlı olduğunu ve sprintsiz Board davranışını anlatır.

## To-do
- [x] Board ve sayaçlar: açık sprint yokken bütün açık işler
- [x] Sprintsiz arşiv kuralı (7 gün)
- [x] Backlog sayfasının sprintsiz hâli
- [x] Şablonlar, README ve site metni

## Notes
- 2026-12-02: Bugünkü davranış `packages/sutlac/src/App.tsx` içinde (Board için `tasks.filter((d) => d.sprint === active.num)`, sprint yoksa `StartSprintForm`), `packages/sutlac/src/components/views/BoardView.tsx` ve `packages/sutlac/src/components/views/BacklogPage.tsx` içinde. Yerleşim kuralı `packages/sutlac/src/lib/filter.ts` içindeki `placeOf` ve `activeSprint`'te.
- 2026-12-02: Bugünkü arşiv kuralı: kapalı durumdaki iş, sprinti yoksa ya da sprinti kapalıysa arşivdedir. 3. madde bunu sprintsiz işler için 7 gün geciktiriyor. Süre sabit başlıyor; `config.json`'da ayar yapılması bilerek kapsam dışı, ihtiyaç çıkarsa ayrı iş.
- 2026-12-02: Kullanıcıyla konuşuldu: sprint tamamen kaldırılmıyor (dosya biçimi ve sprint sayfaları duruyor, geriye dönük uyum korunuyor).
- 2026-12-02: Açık sprint varken sprinte alınmamış işlerin Board'da görünmesi bu işin konusu değil; o durumda Backlog ayrımı anlamını koruyor.

## Comments

### 2026-12-02 17:52

**What changed:** Açık sprint yokken Board bütün açık işleri ve son 7 günde kapanan sprintsiz işleri gösteriyor; tam sayfa "No active sprint" boş durumu kalktı, yerine başlıkta ikincil bir "Start sprint" düğmesi (açılır form) geldi. Backlog sayfası sprintsizken düz liste: yönlendirme yazısı, seçim kutuları ve "Add to sprint" görünmüyor. Kural tek yerde (`placeOf` ve yeni `onBoard`). Başka alana etkisi: dosya biçimi, CLI ve skill'ler değişmedi; şablonlar, bu reponun docs README'leri, kök README ve site metni güncellendi.

Acceptance'ın söylemediği iki karar:
- Sprintsizken açık işler hem Board'da hem Backlog'da görünüyor. Backlog'u boşaltmak sayfayı anlamsız kılardı; Backlog etikete göre gruplu liste olarak kalıyor.
- 7 gün kuralı yalnız `sprint` alanı boş işler için. Kapanmış bir sprintte biten iş, sprint bitince bugünkü gibi hemen arşive gidiyor; tarihi olmayan kapalı iş de beklemeden arşivde.

**Acceptance:**
1. ✓ Sprintsiz deneme reposunda Board: Todo 2, In Progress 1, Done 1 (tarayıcıda görüldü); `filter.test.ts` "bütün açık işler Board'dadır"
2. ✓ Tarayıcıda KES-1 Todo'dan In Progress'e sürüklendi; dosyada `status: in-progress`, `sprint:` boş kaldı
3. ✓ `filter.test.ts` "sprintsiz kapanan iş 7 gün Board'da kalır, sonra arşive düşer" (7. gün Board, 8. gün arşiv). Tarayıcıda bugün kapanan iş Done sütununda, 10 gün önce kapanan Archive'da görüldü
4. ✓ Board başlığında "4 tasks" ve "Start sprint" düğmesi; tıklayınca ad ve bitiş tarihi isteyen açılır form (ekran görüntüsü alındı)
5. ✓ Sprintsiz Backlog: yalnız "New task" ve liste; yönlendirme yazısı, seçim kutusu, "Add to sprint" yok
6. ✓ Aynı repoda sprint başlatıldı: Board yalnız sprintin işleri (0/0), Backlog'da seçim kutuları ve "Add selected to sprint", bugün kapanan sprintsiz iş arşivde (Archive 2). `filter.test.ts` "açık sprint varken Board yalnız sprintin işleridir"
7. ✓ Sprint "Finish sprint" ile bitirildi: Board boşalmadı, 4 işle 1. maddedeki görünüme döndü
8. ✓ Şablondaki `docs/README.md` (Board, Backlog, Archive satırları) ve `docs/sprints/README.md` (giriş paragrafı ve iki kural) güncellendi

Checks: `bun run check` yeşil (76 test), `bun run build` geçti, tarayıcı konsolunda hata yok. Commit atılmadı.
