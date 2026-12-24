# Başlangıç kılavuzu

## Uygulamayı çalıştırma

VS Code'da `D:\dev\cabinet-studio` klasörünü açın, terminalde şunu çalıştırın:

```powershell
pnpm dev
```

Tarayıcıda http://localhost:5173 adresini açın. Cabinet Studio uygulaması gelir.

`apps/designer/private` klasöründe LineCraft alış fiyatlarınız ve projelerinizin bir kopyası durur. Bu
klasörü ve uygulamanın derlenmiş halini kimseye göndermeyin, ama projelerin bir yedeğini alın. Fiyatlar
GitHub'da ve Windows programında da vardır, bu yüzden GitHub projesi gizli (private) kalmalıdır. Kod kaydedildikçe sayfa kendini yeniler. Durdurmak
için terminalde Ctrl+C'ye basın.

## Windows uygulaması

Cabinet Studio'yu tarayıcısız, normal bir Windows programı gibi kurmak için:
[Masaüstü uygulaması](masaustu.md).

## Bir değişikliği kontrol etme

```powershell
pnpm check
```

Tipleri, kod kurallarını, biçimi, paket sınırlarını ve birim testlerini aynı anda çalıştırır.

```powershell
pnpm e2e
```

Uygulamayı gerçek tarayıcıda, bir kullanıcı gibi dener. İki komut da geçmeden bir iş bitmiş sayılmaz.

## Claude ile adım adım geliştirme

1. [Yol haritasından](../roadmap.md) tek bir madde seçin.
2. Ne istediğinizi sektördeki karşılığıyla anlatın. Bir örnek ölçü ve beklenen sonuç çok yardımcı olur:
   "36 inç lavabo dolabının yanına 3 inç dolgu parçası koyunca toplam 39 inç olmalı."
3. Bu örnekler teste dönüşür. Böylece aynı kural ileride yanlışlıkla bozulmaz.
4. Sonucu uygulamada deneyin, uygunsa commit atılmasını isteyin.

`CLAUDE.md` dosyası Claude'un her oturumda uyacağı kuralları içerir. Kalıcı bir tercihiniz olursa oraya
eklenmesini isteyin.

## Belgeler

- [Mimari](../architecture.md): parçaların nasıl bir araya geldiği ve bilinen sınırlar
- [Yol haritası](../roadmap.md): sıradaki işler
- [Kararlar](../decisions/): neden böyle yapıldığı
