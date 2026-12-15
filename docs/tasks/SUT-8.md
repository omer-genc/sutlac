---
id: SUT-8
title: İşler arası sıra bağımlılığı okunabilir bir alandır
status: ready-for-test
tags: []
priority: normal
sprint:
created: 2026-12-02
closed:
---

## Context
Bir işin başka bir iş bitmeden denenemeyeceği bugün yalnız düz metinle söyleniyor: iş bölünürken sonra gelenin Context'ine `After: PREFIX-N` satırı yazılıyor. Bu satırı insan okuyor, ama komut satırı ve arayüz okumuyor. Sonuç olarak "şu an hangi işlere başlanabilir" sorusunun cevabı hiçbir yerde yok: `sutlac list` beklemesi gereken işi de başlanabilir işle aynı satırda veriyor, oturum başı özeti ve Board da öyle. İşleri paralel oturumlara dağıtırken agent hangi işlerin birbirini beklediğini her seferinde metinden tahmin ediyor.

Paket solo geliştiricinin agent'larla çalışması için; agent'a "sıradaki başlanabilir işi al" ya da "birbirini beklemeyen işleri paralel dağıt" diyebilmek bu bilginin okunabilir olmasına bağlı.

Kullanıcıyla konuşuldu (2026-12-02): sistemde epik ve alt iş yok. Ayrı bir alt iş kavramı eklenmeyecek; iş içindeki adım `## To-do` kutucuğu, ayrı doğrulanabilen şey ayrı iş. Bu iş yalnız sıra bağımlılığını kapsıyor.

## Acceptance
1. Bir işin frontmatter'ındaki `after` alanı, bitmesi beklenen işlerin numaralarını liste olarak taşır (`after: [KES-3, KES-5]`); alan boş olabilir ya da hiç bulunmayabilir.
2. `sutlac list` çıktısı her iş için beklediği açık işleri gösterir; `--json` çıktısında aynı bilgi ayrı bir alandadır.
3. `sutlac list --ready` yalnız başlanabilir işleri verir: açık, başlanmamış ve `after` listesindeki işlerin hepsi kapalı bir durumda olan işler.
4. Beklenen iş kapalı bir duruma geçtiğinde, onu bekleyen iş başka hiçbir dosya değişmeden başlanabilir sayılır.
5. `sutlac set KES-12 after KES-3,KES-5` alanı yazar, `none` boşaltır; var olmayan bir iş numarası ya da işin kendi numarası verildiğinde komut hata verir ve dosya değişmez.
6. `sutlac check` şunları bulgu olarak yazar: `after` içinde var olmayan iş, işin kendisi ve birbirini bekleyen işler (döngü).
7. Arayüzde iş penceresi beklenen işleri durumlarıyla gösterir ve tıklanınca o işi açar; Board ve liste satırında, beklediği iş hâlâ açık olan işte bunu belirten bir işaret görünür.
8. Oturum başı özeti başlanmamış işleri sayarken kaçının başlanabilir olduğunu ayrıca söyler.
9. `task-open` iş bölerken sırayı bu alana yazar; `task-start` beklediği iş açık olan bir iş seçildiğinde bunu söyler ve yine de başlanıp başlanmayacağını sorar; `task-dispatch` birbirini bekleyen işleri aynı anda dağıtmaz.
10. Context'inde eski `After: PREFIX-N` satırı bulunan ve `after` alanı olmayan iş bozulmaz: dosya okunur, denetimden geçer, satır metin olarak görünmeye devam eder.

## To-do
- [x] Alanı oku, `list` ve `--ready`
- [x] `set after` ve `check` denetimleri
- [x] Arayüz: iş penceresi, Board ve liste işareti
- [x] Oturum başı özeti
- [x] Skill'ler, şablon ve README

## Notes
- 2026-12-02: Bugün satırı yazdıran yer `packages/sutlac/skills/task-open/SKILL.md` Step 2 ("write `After: PREFIX-N` in the Context of the one that follows"). `Related:`, `Source:` ve `Regression:` satırları bu işin dışında; onlar sıra bildirmiyor.
- 2026-12-02: Frontmatter liste değerlerini `packages/sutlac/src/docs.ts` içindeki `parseFrontmatter` zaten okuyor (`tags: [a, b]` ile aynı biçim); yazma yolu `packages/sutlac/src/edit.ts` içindeki `setFields`, komut `packages/sutlac/src/write.ts` içindeki `setTaskField`, denetim `packages/sutlac/src/format.ts`, özet `packages/sutlac/src/brief.ts`. `after`, `packages/sutlac/src/config.ts` içindeki `RESERVED` listesine eklenmeli ki özel alan adı olarak kullanılamasın.
- 2026-12-02: Karar işe başlarken verilecek: beklediği iş açık olan işe başlamak engellenmeli mi, yalnız uyarı mı verilmeli. Acceptance 9 uyarı ve soru diyor; solo geliştirici sırayı bilerek bozabilir.
- 2026-12-02: Üst iş (`parent: PREFIX-N` ile hafif epik: üst işin sayfasında alt işlerin listesi ve ilerleme, tek seviye) bilerek bu işin dışında bırakıldı. Bağımlılık kullanıldıktan sonra ihtiyaç sürüyorsa ayrı iş olarak açılır.
- 2026-12-02: Skill, hook ve şablon dosyaları başka repolarda çalışır; içlerine bu repoya özgü yol, komut ya da ürün adı yazılmaz.

## Comments

### 2026-12-02 18:28

**What changed:** İşlere `after` alanı geldi (`after: [KES-3, KES-5]`): bu iş denenmeden önce bitmesi gereken işler. Bekleme hesaplanıyor, hiçbir yere yazılmıyor: beklenen iş kapanınca bekleyen iş kendiliğinden başlanabilir oluyor. Kural tek modülde; komut satırı, özet, denetim ve arayüz aynı yeri kullanıyor. Başka alana etkisi: skill'ler (`task-open`, `task-start`, `task-dispatch`), şablonlar, bu reponun docs README'leri, kök ve paket README'si, site aynı işte güncellendi. `after` özel alan adı olarak ayrıldı.

Kararlar:
- Notes'taki soru: beklediği iş açık olan işe başlamak engellenmiyor; `task-start` hangi işi beklediğini söyleyip soruyor. `sutlac set ... status in-progress` de engellemiyor.
- "Başlanabilir" yalnız başlanmamış (ilk açık durumdaki) işler için; süren bir iş `--ready` listesinde çıkmaz.
- Var olmayan numara bekletmiyor; `sutlac check` onu ayrıca bulgu olarak yazıyor.
- Arayüzde alan yalnız gösteriliyor; düzenleme komut satırından ya da Source görünümünden. Arayüzde düzenleme Acceptance'ta yoktu.

**Acceptance:**
1. ✓ `write.test.ts` "alan yoksa eklenir, liste olarak yazılır; none boşaltır"; `format.test.ts`'te alanı olmayan ve boş olan işler bulgu üretmiyor
2. ✓ `cli.test.ts` "list beklenen açık işleri son sütunda ve --json'da ayrı alanda verir" (`waits for` sütunu, `waitsFor` alanı)
3. ✓ `cli.test.ts` "--ready yalnız başlanabilir işleri verir"; `deps.test.ts` "başlanabilir: başlanmamış ve beklediği açık iş yok"
4. ✓ `cli.test.ts`: beklenen iş `done` yapıldı, bekleyen işin dosyası bayt bayt aynı kaldı ve `--ready` listesine girdi
5. ✓ `cli.test.ts` "set after yazar; olmayan iş ve işin kendisi hata verir, dosya değişmez"
6. ✓ `format.test.ts` "after: var olmayan iş, işin kendisi ve döngü bulunur"; `deps.test.ts` "döngüler bir kez, en küçük numaradan başlayarak bulunur"
7. ✓ Deneme reposunda tarayıcıda: Board kartlarında ve All tasks satırlarında kum saati ve beklenen işin numarası (kapalı olan beklenen iş sayılmadı); iş penceresinde "After" satırı iki işi durum ikonlarıyla gösterdi, kapalı olanın üstü çizili; KES-1'e tıklayınca o iş açıldı. Konsolda hata yok
8. ✓ `brief.test.ts` "beklediği iş açık olan başlanmamış iş ayrıca sayılır"; deneme reposunda `1 ready to start, 2 waiting for another task`
9. `task-start` ✓: alt agent'a `/task-start KES-2` verildi (KES-2, açık olan KES-1'i bekliyor); işi almadı, `after`'ı düzenlemedi, hangi işi beklediğini söyleyip "yine de başlayalım mı" diye sordu ve beklemeyen KES-5'i önerdi. Git ile doğrulandı: hiçbir dosya değişmedi. `task-open` ve `task-dispatch` ⏳: metinleri güncellendi (sırayı `after`'a yaz; bekleyen iş dağıtılmaz, biri diğerini bekleyen iki iş birlikte dağıtılmaz) ama agent davranışı olarak denenmedi. Kullanıcı bunu bilerek kapattı sayılmaz; aşağıya bak
10. ✓ `format.test.ts`: Context'inde `After: KES-1` satırı olan, `after` alanı olmayan iş bulgu üretmedi

9. maddenin iki skill'i davranış olarak denenmediği halde iş `done` yapıldı, çünkü `task-dispatch` denemesi masaüstü uygulamasının oturum araçlarını gerektiriyor ve bu oturumdan kurulamıyor. İlk gerçek bölme ve dağıtımda terslik görülürse iş `in-progress`'e döner.

Checks: `bun run check` yeşil (87 test), `bun run build` geçti. Commit atılmadı.

### 2026-12-02 18:28

Düzeltme: iş `done` değil `review`. 9. maddenin `task-open` ve `task-dispatch` kısmı denenmedi; kanıtsız madde kullanıcı onayı olmadan kapatılamaz, önceki yorumdaki `done` gerekçesi geçersiz. Denemek için: bir işi ikiye böldür ve ikincisinin dosyasında `after` alanının yazıldığına bak; sonra birbirini bekleyen iki işi `/task-dispatch` ile dağıtmayı iste, yalnız öndekinin dağıtılması gerekir.
