# Masaüstü uygulaması

Cabinet Studio'yu normal bir Windows programı gibi kurabilirsiniz. Windows 10 ve 11 (64 bit) içindir.

## Kurma

1. GitHub'da projenin **Releases** sayfasından en yeni `Cabinet-Studio-Setup` dosyasını indirip çift
   tıklayın.
2. Windows "Windows bilgisayarınızı korudu" diye uyarabilir, çünkü dosya henüz imzalı değil.
   **Ek bilgi**ye, sonra **Yine de çalıştır**a basın. Bunu yalnızca dosyayı kendiniz yaptıysanız veya
   güvendiğiniz birinden aldıysanız yapın.
3. **Next** ve **Install** düğmelerine basın. Yönetici şifresi gerekmez.

Program Başlat menüsünde "Cabinet Studio" adıyla durur.

## Fiyatlar ve projeler

LineCraft alış fiyatlarınız kurulum dosyasının **içindedir**. Dosyayı alan kişi onları görebilir, bu
yüzden yalnızca güvendiğiniz kişilere verin. Projeleriniz içinde **yoktur**. Onları getirmek için kendi
bilgisayarınızda bir kere şunu yapın:

1. Cabinet Studio'yu bir kere açıp kapatın.
2. Klavyede **Windows + R** tuşlarına basın, şunu yapıştırıp Enter'a basın:

   ```text
   %APPDATA%\com.cabinetstudio.desktop\private
   ```

3. Açılan klasöre `D:\dev\cabinet-studio\apps\designer\private` içindeki `projects.json`
   dosyasını kopyalayın.
4. Cabinet Studio'yu yeniden açın. Projeler gelir.

LineCraft fiyatları değişirse yeni sürümü kurun ya da yeni `linecraft-prices.txt` dosyasını aynı yere
koyup programı yeniden açın. Dosyadaki fiyatlar eskilerin yerine geçer. Programda elle değiştirdiğiniz fiyatlar, siz yeni bir
dosya koyana kadar kalır. `projects.json` yalnızca programda olmayan projeleri ekler, var olanı
değiştirmez.

Tarayıcıda yaptığınız yeni projeler buraya kendiliğinden gelmez. Tarayıcıda **Projects**, **Save this
project to a file** ile kaydedin, programda **Open from file** ile açın.

## Yeni sürüm ve kaldırma

- Yeni sürümü eskisinin üstüne kurun. Projeleriniz ve fiyatlarınız kalır.
- Kaldırırken **Delete the application data** kutusunu işaretlemeyin. İşaretlerseniz bu bilgisayardaki
  projeleriniz ve fiyatlarınız silinir.
- Önemli projeleri ara sıra **Save this project to a file** ile dosyaya da kaydedin.

## İnternet yoksa

Çizim, fiyat, teklif ve 3D çalışır. Malzeme fotoğrafları, dekor ve fotoğraf temizleme internetten gelir,
o yüzden internetsiz görüntüler daha sade olur.

## Kurulum dosyasını yeniden yapma

```powershell
pnpm package
```

Dosya `apps\desktop\dist` klasörüne gelir. Komut, içine proje karışırsa durur ve dosyayı siler.

Bunu elle yapmanız gerekmez: `main` dalına her gönderimde (push) GitHub testleri çalıştırır, kurulum
dosyasını yapar ve sıradaki sürüm numarasıyla **Releases** sayfasına koyar. Test geçmezse yeni sürüm
çıkmaz.
