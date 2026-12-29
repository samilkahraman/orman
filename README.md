# Ahşaplar.com Ormanı

Müşteriler adına OGEM ve TEMA vakıflarına bağışlanan fidanların gezilebilir 3B ormanı. Her ağaç tablodaki bir kayıttır; en eskisi ortada, yeniler dışa doğru dizilir.

```bash
npm install
npm run dev      # geliştirme
npm test         # veri testleri
npm run build    # dist/
```

## Veri

Ağaçlar açılışta yayınlanmış Google Tablosu'ndan (CSV) okunur; başka tablo için `VITE_SHEET_URL` verin. Tablo 1,5 saniyede gelmezse `src/data/snapshot.json` gösterilir, tablo gelince güncellenir.

- `Status` değeri `Done` olan ve `Donation URL` dolu satırlar görünür.
- Tarihler ay önce yazılır: `2/20/2022`. `02.08.2021` de 8 Şubat'tır.
- Soyadı ilk harfe indirilir, sipariş numarası arayüze alınmaz. Tablonun kendisi yine herkese açıktır.
- Kampanya notları yorum sayılmaz, "Bağış nedeni" olarak görünür.

## Yapı

- `src/data`: tabloyu okuma, arama, tarih
- `src/forest`: Three.js sahnesi (`engine.ts`), ağaç biçimleri (`models.ts`), yerleşim (`layout.ts`)
- `src/ui`, `src/App.tsx`: arayüz. Adresler: `#agac=<kimlik>`, `#yorumlar`
