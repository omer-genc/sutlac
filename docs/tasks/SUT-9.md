---
id: SUT-9
title: Editörde Mermaid diyagramları çizilir, kod blokları renklendirilir
status: ready-for-test
tags: []
priority: normal
sprint:
created: 2026-12-14
---

## Context
Belgelerde ve işlerde ` ```mermaid ` blokları (`erDiagram`, `flowchart`, `sequenceDiagram`...) düz metin olarak görünüyor; diyagramı görmek için dosyayı GitHub'da ya da başka bir araçta açmak gerekiyor. Diğer dillerdeki kod blokları da renksiz.

## Acceptance
1. Dili `mermaid` olan bir kod bloğu, imleç içinde değilken diyagram olarak görünür; yorumlar gibi salt okunur gösterimlerde de.
2. Diyagrama tıklamak (ya da ok tuşlarıyla bloğa girmek) kaynağı düzenlemeye açar; imleç bloktan çıkınca diyagram güncel kaynaktan yeniden çizilir.
3. Hatalı Mermaid kaynağında diyagram yerine hata mesajı görünür, kaynak kaybolmaz.
4. Diyagram açık ve koyu temaya uyar.
5. `ts`, `json`, `bash`, `sql`, `yaml` gibi yaygın dillerdeki kod blokları sözdizimine göre renklendirilir.
6. Mermaid bloğu ya da renklendirilmiş bir kod bloğu içeren belge editörde açılıp kaydedildiğinde dosya değişmez.
7. Mermaid bloğu olmayan bir belge açılırken diyagram kütüphanesi indirilmez.

## To-do
- [x] Kod bloğu eklentisi (lowlight) ve Mermaid görünümü
- [x] Derlemede kod bölme, Mermaid'in ayrı parça olarak yüklenmesi
- [x] Gidiş-dönüş testine mermaid ve dilli kod bloğu örneği

## Notes
- 2026-12-14: Mermaid ve lowlight yalnız arayüzde kullanılır, `devDependencies`'e girer ve `dist/`e paketlenir; sunucu tarafı etkilenmez.
- 2026-12-14: Denemek için örnek (gidiş-dönüş testlerinin de girdisi):

```mermaid
erDiagram
  TASK ||--o{ COMMENT : has
  TASK }o--o{ TASK : after
  TASK {
    string id
    string status
  }
```

```ts
const done = task.status === "done"; // kapalı mı
```

## Comments

### 2026-12-14 04:39

**What changed:** Kod blokları `@tiptap/extension-code-block-lowlight` (highlight.js'in yaygın dilleri) ile renkleniyor; dili `mermaid` olan blok kendi düğüm görünümüyle diyagram olarak çiziliyor (`src/components/markdown/codeblock.ts`). `build.ts`'e `splitting: true` eklendi: mermaid ayrı parçalarda, yalnız mermaid bloğu görününce iniyor. Giriş paketi 1469 → 1652 kB (lowlight). Başka alana etkisi: yok; sunucu tarafı ve markdown biçimi değişmedi.

**Acceptance:**
1. ✓ Tarayıcıda SUT-9: imleç dışındayken diyagram çiziliyor; salt okunurda da aynı görünüm kullanılıyor.
2. ✓ Diyagrama tıklayınca kaynak açıldı (`is-editing`), dışarı tıklayınca kapanıp yeniden çizildi; `markdown.test.ts` "imleç mermaid bloğuna girince kaynak açılır, çıkınca kapanır".
3. ✓ Kaynağa geçersiz satır yazılınca diyagram yerine mermaid'in hata mesajı göründü, kaynak yerinde kaldı.
4. ✓ `dark` sınıfı kaldırılınca diyagram açık temayla yeniden çizildi.
5. ✓ `markdown.test.ts` "dilli blok renklendirilir..." (`ts` bloğunda `.hljs-keyword`); tarayıcıda da renkli.
6. ✓ `markdown.test.ts` "mermaid ve dilli bloklar düz serileştirmede de aynen çıkar"; bu dosyadaki örnek gidiş-dönüş testinden geçiyor; tarayıcıda düzenle-geri al sonrası dosya aynı.
7. ✓ Board açıkken yalnız giriş parçası (`chunk-z4dbeqxe.js`) indi; mermaid parçaları SUT-9 açılınca indi.

Checks: `bun run check` yeşil. Commit atılmadı. Yalnız `dist/` (yayın) yoluyla denendi; `bun run docs` (HMR) yolunda denenmedi.
