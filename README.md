# Sur Ötesi

Tarayıcıda çalışan, üçüncü şahıs 3D dev avı oyunu. İnsanlık iç içe üç surun ardına sığınmış; sen kanca teçhizatınla surların dışına çıkıp devleri ensesinden avlıyorsun. Özgün bir dünya: tüm isimler, karakterler ve modeller bu proje için yapıldı. Modeller ve dokular kodla üretilir, harici asset yok: karakterler çizgi film gölgelendirmeli ve konturlu, eklemli (dirsek/diz) anime tarzı figürlerdir; ortamda güneş gölgeleri, taş ve cephe dokuları, çatılı evler, çimen, bulutlu gökyüzü ve ufukta dağlar bulunur.

**Tarayıcıda oyna:** <https://skoc10.github.io/game-attack-on-titan/>

## Çalıştırma

```bash
npm install
```

```bash
npm run dev
```

Açılan adresi (varsayılan `http://localhost:5173`) tarayıcıda aç. Diğer komutlar: `npm run build` (tip kontrolü + derleme), `npm test` (birim testleri).

`main` dalına giden her değişiklik [`.github/workflows/pages.yml`](.github/workflows/pages.yml) ile derlenip GitHub Pages'te yayınlanır.

## Oynanış

1. **Taç Suru**'nun kapısından çık. Surlar birbirinden çok uzak (yarıçap 560 m / 1900 m / 3400 m); **atınla** yol al. Haritanın düzeni aşağıda, [Dünya haritası](#dünya-haritası) bölümünde.
2. **Kanca Teçhizatı** ile ağaçlara, binalara, surlara ve devlere tutun.
3. Devler yalnızca **enseden** ölür ve keskin kılıçla **tek temiz kesik yeter**: dev sendeler, devrilir, yere çarpar ve buharlaşır. Bacağına vurursan yere düşer; yerdeki deve de tek ense kesiği yeter. Zırhlı devin ensesi yalnızca yerdeyken kesilir (bacağına iki kesik); bölüm sonu devi üç ense kesiği ister. Kılıç körelmişse kesmez.
   - **Göz kesiği:** devin yüzünün önündeyken gözlerine kılıç savurursan gözlerini kesersin. Dev 9 saniye **kör** kalır (gözleri kızarır, buhar tüter) ve 1,6 saniye sersemleyip ellerini yüzüne kapatır; elindeki av kurtulur. Körken seni ancak 12 m'den (artı boyunun üçte biri) yakındayken sezer, el yordamıyla sendeleyerek yürür, savurduğu darbelerin çoğu boşa gider. Kör devin önünden de enseye uzanabilirsin. Zırhlıların yüzü kapalıdır, dönüşümcüler ve bölüm sonu devleri yarı süre kör kalır.
4. **Gaz kendiliğinden dolmaz.** Mavi bayraklı **ikmal noktalarının** yanında durunca dolar (şehirde, sur kapılarında, her kapı kasabasında ve köylerde var); gaz kutuları da doldurur.
5. Renkli ışıklı **kutulardan dev iğnesi** çıkar. Dört tür iğne var, her biri başka bir deve dönüştürür; ışığın rengi türü gösterir. Gaz kutuları beyaz, kılıç kutuları gri ışıklıdır.
6. Dev öldürdükçe **dev barı** dolar. Bar **en az yarıya** gelmişse ve iğnen varsa `T` ile dönüşürsün; birden fazla türün varsa `Tab` ile seçersin. Dev formunda bar güç kaynağındır: **yalnızca hareket ederken** azalır (yerinde durursan dev dinlenir, bar yanmaz), her güç kendi bedeli kadar bar harcar, bar bitince insana dönersin. Erken çıkarsan (`T`) artan bar sende kalır.

| Dev | İğne (ışık) | Özelliği | Sol tık | `Q` | `E` | `Space` |
|---|---|---|---|---|---|---|
| **Öfke Devi** 15 m | Kor (turuncu) | Dengeli | Yumruk −1,5 | Kükreme −15: sersemletir | Taş Yumruk −25: zırh kırar | Ezme −10 |
| **Fırtına Devi** 11 m | Rüzgâr (mavi) | Çok hızlı, yüksek sıçrar; barı çabuk yakar, darbeye dayanıksız | Pençe −1 | Atılım −10: ileri fırlar | Girdap −16: çevresini biçer | Dalış −8 |
| **Kaya Devi** 17 m | Taş (yeşil) | Yavaş, darbelere çok dayanıklı; her vuruşu zırh kırar | Ağır Yumruk −2,5 | Koç Hücumu −18: yolundakini ezer | Deprem −22: geniş alanı sarsar | Ezme −10 |
| **Zirve Devi** 26 m | Doruk (mor) | En büyüğü; çok yavaş, zıplayamaz, ağaçları ezip geçer | Süpürme −3 | Kaya Fırlat −14: nişana kaya atar | Sarsıntı −25: çok geniş alanı sersemletir | Tepinme −10 |
| **Hücum Devi** 18 m | Hücum (deniz yeşili) | Dağınık uzun saçlı, sıradan devler gibi çıplak tenli iri dövüşçü. **Asıl özelliği Hücum Ruhu** (aşağıda) | Yumruk −1,5 | Sertleşme −22: yumruk taşlaşır, zırh kırar | Kükreme −5 (60 sn'de bir): 80 m içini sersemletir, **dev barını sonuna kadar doldurur**, 450 m içindeki devler sesini duyup gelir | Ezme −9 |

   **Hücum Ruhu (Hücum Devi'nin asıl özelliği):**
   - Yumruk, tekme ve ısırık her zaman %30 sert vurur.
   - Gardda ya da bir darbeyi gardla karşıladıktan hemen sonra atılan yumruk, tekme ve ısırık bir de 1,5 kat sert vurur (toplam ~2 kat, gard serisinin artışı da üstüne eklenir).
   - Gard darbelerin %90'ını tutar (öbür formlarda %75).
   - **Çıldırma:** dev formundayken bar yarıya inince Hücum Devi çıldırır ve dönüşüm bitene dek öyle kalır (kükreyiş barı doldursa da sürer). Gözleri kızıla döner, teni kızarır, gövdesinden kızıl buhar tüter. Bütün darbeleri %40 sert, yumrukları %25 kısa sürede çıkar, %25 hızlı koşar; buna karşılık bar %25 hızlı yanar.
   - **Ağızda taşıma:** `F` ile ısırırken tuşu basılı tutarsan ısırdığın dev ağzına alınır (en çok kendi boyunun %80'i kadar devler; bölüm sonu devleri ve dönüşümcüler alınamaz). Dev ağzında çırpınır, kaçamaz; her 0,7 saniyede bir çiğnenir. Taşımak saniyede 2 bar yakar. `F`'yi bırakınca (ya da 8 saniye dolunca) dev baktığın yöne fırlatılır, yere çakılıp devrilir ve canının %15'ini kaybeder; ensesi bir süre açıktır.
   - Her yakın dövüş isabeti bir **hücum yükü** ekler (en çok 6). Her yük bütün güçleri (yumruk, tekme, ısırık, ezme, kükreme dışı tüm darbeler) %8 güçlendirir; 4 saniye isabet olmazsa yükler söner. Yükler dev formu panelinde görünür.

7. Büyük devler (7 m ve üzeri) seni **eliyle yakalayıp ağzına götürür**. Ağza varmadan kurtulma barını doldur: sol tıkla seri basıp parmakları kes, `Space` ile gaz patlaması yap (12 gaz) ya da barın ve iğnen yetiyorsa `T` ile elinin içinde deve dönüş. Dev ne kadar büyükse kurtulmak o kadar zor; kurtulamazsan ağır bir ısırık yersin.
8. Demir Sur kapısındaki **Kapı Kıran**'ı yen, Kalkan Suru'nu aş.

Karakter fareyle yönlendirilir. Tarayıcı izin verirse fare kilitlenir ve fareyi hareket ettirmek bakışı çevirir (nişan ekranın ortasıdır). Fare kilitlenemezse imleç serbest kalır: imleci ekranın sağına ya da soluna götürmek kamerayı o yöne döndürür, nişan imlecin olduğu yerdir.

| Girdi | İnsan | Dev formu |
|---|---|---|
| Fareyi hareket ettir | Yönünü ve bakışını çevir | Aynı |
| Sağ tık | Basılı tut: baktığın yöne koş, bırakınca dur. Kısa tık: nişan alınan yere git | Aynı |
| Sol tık | Nişana kanca at (basılı tut: çekil); dev yakınken kılıç savur; yakalanınca parmakları kes | Formun vuruşu |
| Fare tekerleği | Sağa/sola bak (`Shift` ile yukarı/aşağı) | Aynı |
| `Shift` | Koş · havada gaz itişi | Koş |
| `Space` | Zıpla · kancadan fırla · yakalanınca gaz patlaması | Sıçra, inişte ez · çene devlerinde kırmızı imlecin gösterdiği yere atla · Kanat Devi'nde basılı tut: uç |
| `E` | Kutu aç · ata bin/in | Formun ikinci gücü |
| `Q` | — | Formun birinci gücü |
| `X` | — | Formun özel gücü (Dev Güçleri sayfasında açılır) |
| `L` | Dev Güçleri sayfası | Özel görünüşle çıktıysan görünüşü al; yoksa Dev Güçleri sayfası |
| `F` | Atı çağır | Isırık: önündeki devi dişle |
| `R` | Sınıf yeteneği | Buhar: çevrendeki devleri haşla |
| `G` | Çift kanca: sağına ve soluna birden kanca at (basılı tut: iki halatla çekil) | Gard (basılı tut): önden gelen darbeleri karşıla; gardda sol tık basılı tutulursa yumruklar seri çıkar |
| `V` | — | Tekme: devi iter, sersemletir, gardını kırar |
| `I` | Envanter modu (alttaki eşya şeridi) | — |
| `H` | Sargı sar | — |
| `Tab` | Dev çarkı: tıkla ve seç; bir devi öbürünün üstüne sürükle, gücünü aktar | Aktarılmış güçler arasında geç |
| `T` | Seçili deve dönüş | İnsan formuna dön |
| `M` | Büyük harita: kaydır, yakınlaş, tıklayıp işaret koy | Aynı |
| `Esc` / `P` | Duraklat, menü | |

İsteğe bağlı: `W A S D` ile de yürünür, ok tuşları ya da orta tuşla sürükleme de kamerayı çevirir.

**Sınıflar:** Nefer (dengeli), As (hız, Sv 2), Muhafız (güç, Sv 4), Taktisyen (destek, Sv 6).
**Devler:** sıradan, Koşucu, Sıçrayan, Zırhlı (önce düşürülmeli) ve bölüm sonu Kapı Kıran.
İlerleme (seviye, yükseltmeler, sınıf, görev) tarayıcıda `localStorage`'a kaydedilir.

## Dünya haritası

İç içe üç halka sur var; oyun ortadaki şehirde başlar:

| Sur | Yarıçap | İçindeki bölge | Kapı kasabaları (+Z, +X, −Z, −X) |
| --- | --- | --- | --- |
| Taç Suru | 560 m | Şehir — güvenli bölge | Mühürhane, Çanlıkapı, Kandilli, Sancaktepe |
| Demir Sur | 1900 m | Demir Ova | Örsköy, Karakule, Değirmenli, Taşhan |
| Kalkan Suru | 3400 m | Kalkan Ormanları | Sınırboyu, Kuzgunkapı, Yelkovan, Sonkale |
| — | 3400 m ötesi | Sur Ötesi | — |

- Her surun dört yönünde (ön, arka, sağ, sol) birer **kapı**, her kapının önünde de surdan dışarı taşan, tam yuvarlak, kendi suruyla çevrili bir **kapı kasabası** vardır. Kasabaya surun iç kapısından girilir, dış kapısından ovaya çıkılır. Kasabanın ortasındaki meydanda şato yoktur, yalnızca bir demirci durur.
- Taç Suru'nun dört kasabası da şehir gibi **güvenli bölgedir**: devler giremez, orada can ve kılıç dolar. Dış surların kasabalarına devler kapıdan girebilir.
- Dört **ana yol** kapılardan geçip şehirde kesişir ve Kalkan Suru'nun ötesine kadar uzanır.
- Surların arasındaki ovalara **köyler** dağılmıştır: Demir Ova'da 12, Kalkan Ormanları'nda 18, Sur Ötesi'nde 22 (oradakiler çoğunlukla yıkık). Her köyde bir ikmal noktası ve bir sandık vardır.
- Dünyanın kenarı merkezden yaklaşık 6820 m uzaktadır. Mini harita `M` ile (dokunmatikte haritaya dokunarak) yakın ve geniş görünüm arasında geçer; geniş görünümde surlar, kasabalar, yollar ve köyler (kahverengi kareler) görünür.

### Taç Şehri

- **Taç Şatosu** şehrin tam ortasındadır: kuleleri, avlusu ve büyük salonu vardır. Kılıçlarını burada da yenilersin.
- Dört ana cadde şatoda birleşir; caddelerin arası sokak sokak evle doludur.
- Her çeyrekte büyük bir yapı durur: **Belediye Sarayı**, **Büyük Çarşı**, **Taç Kütüphanesi** ve **Muhafız Kışlası**; iki de şapel vardır.
- Cadde kenarlarında ve mahalle aralarında altı **demirci** çalışır.

## Üç kılıç ve ikmal

- Elinde bir çift, belindeki kınlarda iki yedek olmak üzere **üç kılıcın** olur. Bir kılıç sekiz kesikte kırılır; kırılınca belinden sıradakini çekersin. Üçü de kırılırsa elinde yalnızca kabza kalır.
- **Kılıç kutuları** şatoda, her demircide, sur kapılarında ve karakollarda durur. Üst üste kapalı kutuların önünde ağzı açık bir kutu vardır: içindeki kılıçlar görünür. Yanına gidip `E` ile alırsın; alındıkça azalır, zamanla dolar. Haritada kılıç işaretiyle görünür.
- **Fırlatma bıçağı:** envanterde seçip sol tıkla fırlatırsın. Devin gözüne gelirse onu kör eder, gövdesine gelirse bir an sendeletir. Demirciden, kılıç kutusundan ve Nuran'dan alınır.

## Hazine haritası

1. Haritayı Nuran'dan alırsın ya da sandıklardan bulursun; envanterden kullanınca büyük haritada bir yer işaretlenir.
2. İşarete gidince nöbetçi devler çıkar: hepsini öldür.
3. Çevredeki üç işaret taşını `E` ile yak.
4. Sıcak–soğuk ipucuyla gömülü sandığın yerini bul ve kaz.
5. Sandığı aç: içinden **üç ganimet** çıkar (av puanı, tecrübe, iğne, bıçak, sargı, mızrak, fişek, teçhizat, yeni bir harita ya da güç puanı).

## Sur topları

Surların tepesinde, yürüme yolunun dış kenarında aralıklarla **toplar** durur (halka surlarda yaklaşık 110 m, kasaba surlarında 70 m arayla; kapıların önü boş). Mini haritanın yakın görünümünde gri noktalarla görünürler. Sura kancayla çık, topun yanına gel ve `E` ile (dokunmatikte **TOP**) başına geç.

- **Nişan:** İmleci (fare kilitliyken ya da dokunmatikte ekranın ortasındaki nişangâhı) bir deve doğrult. Top deve **kilitlenir**: devin üstünde kırmızı bir işaret çıkar, namlu açısını kendi ayarlar ve devin gidişini hesaba katar. Güllenin düşeceği yer halkayla, yolu kesikli çizgiyle gösterilir. Dev yoksa top imlecin gösterdiği yere atar.
- **Ateş:** Tıkla (dokunmatikte **ATEŞ**). Gülle kilitli deve doğru yönünü düzeltir. Yaklaşık 10 m yarıçaplı patlamanın içinde kalan **sıradan devler ölür** (zırhlılar dahil). Bölüm sonu devi ölmez: ensesine yakın isabet ense kesiği sayılır, gövdeye isabet onu sendeletir. Top 1,6 saniyede yeniden dolar.
- **Menzil:** yaklaşık 550 m. Top dışa bakan yönünden en çok 83° döner; daha yandaki hedef için yandaki topa geç.
- **Ayrılmak:** `E` ya da `Space` (dokunmatikte **İN**).

## Büyük harita ve işaret

**Büyük harita (`M`, dokunmatikte küçük haritaya dokun):** tüm dünya tam ekranda açılır, oyun bu sırada durur. Sürükleyerek (ya da `W A S D` / ok tuşlarıyla) kaydırılır, tekerlekle, `+`/`-` ile ya da iki parmakla yakınlaştırılır. Surlar, kapılar, kasabalar, köyler, yollar, gaz ikmal noktaları, yakındaki devler, atın, görev hedefi ve sürmekte olan baskın görünür. `Bana dön` haritayı sana ortalar.

**İşaret:** haritada bir yere tıkla (dokun), oraya mavi bir iğne düşer; senden işarete kesikli bir çizgi ve uzaklık çıkar. Oyunda o noktanın üstünde dönen mavi bir ok ve ince bir ışık sütunu durur (uzaklaştıkça büyür, ufukta da seçilir). Küçük haritanın altında işaretin yönünü gösteren ok ve uzaklık yazar; küçük haritada da mavi iğne görünür. İşarete varınca kendiliğinden kalkar. Sağ tık, işaretin üstüne tıklamak ya da `İşareti kaldır` onu siler; başka bir yere tıklamak taşır.

## Baskınlar

Menüde (oyunun başında ya da `Esc` ile) **BASKINLAR** düğmesi üç baskını listeler. Birini seçince savunacağın yere götürülürsün; atın da yanına gelir. Baskın sürerken ekranın üstünde adı, aşaması ve savunulan yerin **sağlamlığı** görünür. Haritada ve ışık sütununda hedef baskın yeridir, olağan devler bu sırada doğmaz. Ölürsen baskın yerinde yeniden doğarsın. Savunulan yerden 760 m'den fazla uzaklaşırsan 10 saniye içinde dönmezsen baskın kaybedilir; menüden **Baskından çekil** de denebilir.

**Zorluk:** BASKINLAR menüsünün üstündeki **ZORLUK** satırından seçilir; seçim kaydedilir. Kartlar dev sayısını ve ödülü seçilen zorluğa göre gösterir.

| Zorluk | Dev sayısı | İri dev | Can | Vuruş | Yıkım hızı | Hazırlık | Ödül |
|---|---|---|---|---|---|---|---|
| **C** Kolay | ×0,7 | ×0,5 | ×0,8 | ×0,75 | ×0,7 | ×1,25 | ×0,6 |
| **B** Orta | ×1 | ×1 | ×1 | ×1 | ×1 | ×1 | ×1 |
| **A** Zor | ×1,35 | ×1,7 | ×1,35 | ×1,25 | ×1,3 | ×0,8 | ×1,7 |
| **S** En zor | ×1,75 | ×2,6 | ×1,8 | ×1,5 | ×1,6 | ×0,65 | ×2,8 |

S zorlukta köy baskınlarının son dalgasına, yoksa, bir dönüşümcü katılır. Sur baskınında yıkıcıya eşlik eden dev sayısı da zorlukla değişir. Her baskında püskürttüğün en zor zorluk kartta harfiyle görünür; baskın sürerken adının yanında zorluğu yazar.

| Baskın | Yer | Akış | Ödül |
|---|---|---|---|
| **Değirmen Baskını** | Demir Ova'da bir köy | 3 dalga: 7 → 9 → 12 dev (koşucular, çığlıkçılar; son dalgada üç iri dev) | ◆ 450 · 400 XP |
| **Kuzgun Ormanı Baskını** | Kalkan Ormanları'nda bir köy | 3 dalga: 9 → 12 → 14 dev (zırhlılar, sıçrayanlar, taşçılar); son dalgada bir Öfke dönüşümcüsü | ◆ 800 · 700 XP |
| **Sur Yıkan** | Kalkan Suru | 64 m'lik tek bir Muazzam Dev; 22 sn'de bir beşer eşlikçi gelir | ◆ 1400 · 1200 XP |

**Köy savunması:** devler köyle aynı sur bölgesinde, köyden 200–280 m uzakta doğar ve köye yürür. Varınca iki kolunu başının üstünde birleştirip evleri yumruklar: çatılardan toz ve tahta parçaları savrulur, köyün sağlamlığı düşer (iri devler daha çok yıkar). Sağlamlık her %12 düştüğünde bir ev alev alır. Yakınlarındaysan sana saldırırlar, uzaklaşınca köye dönerler. Dalga temizlenince birkaç saniye nefes alırsın; üçüncü dalga da düşerse baskın püskürtülür.

**Sur savunması:** gelen dev, senin dönüştüğün Muazzam Dev'in aynısıdır; surdan uzundur, gövdesinden buhar tüter. Surun dışından ağır adımlarla gelir ve suru elleriyle bastırıp tekmeler: her darbede taşlar kopup düşer, surun yüzünde çatlaklar açılır, sağlamlık %4,5 azalır. Ensesi açıktır ama **beş temiz kesik** ister. Bacaklarına dört kesik onu yere serer; o sırada suru dövemez. Surun üstündeki **toplar** (`E`) ona kilitlenir, enseye yakın isabet iki kesik sayılır. Sağlamlık biterse sur yıkılır: dev bir toz bulutu, düşen taşlar ve yarık.

Kazanınca av puanı, XP ve dev barına +40 gelir; püskürtülen baskınlar menüde ✓ ile işaretlenir ve yeniden oynanabilir.

## Büyük dünya ve dev ağaçlar ormanı

Dünya 12,4 km'ye büyüdü: Sur Ötesi artık Kalkan Suru'nun 3 km dışına uzanır, daha çok köy, ağaç ve sandık var. Dört ana yol, güneyde ormanın ortasına dek uzanır. Ufuktaki dağlar dünyanın her yerinden aynı uzaklıkta görünür.

**Dev Ağaçlar Ormanı:** dünyanın güney ucunda, 900 m yarıçaplı bir orman. Yaklaşık 470 dev ağacın gövdesi 90–140 m boyunda ve 11–17 m kalınlığında. Kök payandaları, dışa açılan kalın dalları ve iri yaprak kümeleri var. Gövdelere ve dallara kanca atılır, gövdelerin arası atla geçilecek kadar geniştir. Ortasından orman yolu geçer. Orman tabanı koyu ve yosunludur. Girişte, ortada ve iki yanda birer gaz ikmal noktası var. Haritada koyu yeşil bir daire olarak görünür.

**Ağaçların üstü:** dev ağaçların dallarında ve yaprak kümelerinin üstünde durabilirsin. Kancayla çık, yaprak kümesinin tepesine ya da ağacın tepesindeki taca (90–140 m) in. Dalların üst yüzünde yürünür; kenardan yürürsen düşersin.

**Kız Dev:** ormana girince derinlikten biri seni fark eder.
- **Doğuşu ve görünüşü:** yıldırım düşer, buharın içinden 22 m'lik bir dişi dev yükselir. Gövdesi derisizdir, kasları dışarıdadır: koyu kızıl kas lifleri, belirgin kas kütleleri (omuz, pazı, ön kol, uyluk, baldır, karın, sırt) ve aralarında açık renkli kirişler. Yüzü ve elleri ten rengidir, koyu kısa at kuyruğu vardır, gözleri yeşil yanar.
- **Kovalaması:** ormanın her yerinden seni görür ve öne eğilip kolları geride koşar. Yayanken kaçamazsın. Attayken dörtnala neredeyse yetişir: aradaki mesafe saniyede ancak bir metre açılır.
- **Saldırıları:** **Av Atılımı** ile ileri fırlayıp çarpar, **Kök Sarsıntısı** ile yeri döver, tekme atar.
- **Öldürmek:** ensesine üç temiz kesik gerekir. Bacaklarına üç kesik onu yere serer. Ağaçlara kanca atıp tepesine çıkmak en iyi yol.
- **Ödülü ve yeniden doğuşu:** öldürünce +800 puan ve dolu dev barı. Beş dakika sonra yeniden doğar. Ormandan çok uzaklaşırsan peşini bırakır.

## Canavar Dev

Kalkan Suru'nun dışında (orman dışında) dolaşırken bir süre sonra 300–420 m uzakta, beş devlik sürüsüyle birlikte belirir.

- **Görünüşü:** 24 m'lik, uzun kollu bir dev. Omuzlarını, sırtını, göğsünü, kollarını ve uyluklarını sarkık, iki tonlu kalın bir kürk örter. Başının arkasında yele, çenesinde uzun bir sakal var; başının iki yanından geriye ve aşağı kıvrılan koç boynuzları çıkar.
- **Dev kaya:** 45–280 m'deki avına yerinde durup kaya atar. Önce çömelip yerden kocaman bir kaya kaldırır, başının üstüne çıkarır, geriye gerilip fırlatır. Kaya yüksek bir yayla ve dönerek uçar; düşeceği yer kırmızı bir halkayla görünür. Düştüğü yerde geniş bir alanı ezer, toz bulutu kaldırır, etrafa taş saçar.
- **Parça yağmuru:** kayayı göğsünün önünde iki eliyle sıkar; kolları titrer, avucundan toz dökülür. Sonra kaya ezilir ve 26 parça senin çevrene, her biri kendi yayıyla yağar. Tek parça az vurur ama yerinde durursan birkaçı birden isabet eder: yana koş.
- **Sürüyü yönetmek:** başını geriye atıp kollarını iki yana açarak kükrer. 320 m içindeki devler 22 saniye onun buyruğuna girer; başlarının üstünde kızıl kıvılcımlar çıkar. Buyruktaki dev %30 hızlı koşar, kapşonu ve uzaklığı umursamadan sana gelir, kolay vazgeçmez. 26–34 saniyede bir yeniden kükrer.
- **Öldürmek:** zırhsızdır; bacaklarına dört kesik onu yere serer, ensesine üç temiz kesik gerekir. Öldürünce dev barın dolar. Sürüsü sıradan devler gibi dağılır. 7 dakika sonra yeniden doğar.

**Duman ve toz:** duman parçacıkları artık düzensiz kenarlı yumuşak bulutlar. Kameranın dibine gelip ekranı kaplayacak kadar büyüyen bir parçacık söner, boyutu da sınırlıdır.

## Zırhlı Dev ve surdaki gedik

**Zırhlı Dev:** sur ötesinde (Kalkan Suru'nun dışında) dolaşan 19 m'lik zırhlı bir dev.
- **Doğuşu:** oyuncu Demir Sur'un dışına çıkınca bir süre sonra, oyuncunun yönünde bir yerde belirir.
- **Görünüşü:** baştan aşağı metal plakalarla kaplıdır:
  - Gövde: göğüs ve sırt plakaları, bölümlü karın bantları, boyunluk ve kalça plakası.
  - Kollar ve bacaklar: iki katlı omuzluklar, pazı ve önkol zırhı, dizlik, baldırlık ve ayak zırhı.
  - Baş: tepesi sırtlı miğfer ve yüzü kapatan siper.
  - Plakalar ortamı yansıtan parlak metaldir, kenarları pirinç süslüdür. Göz yarıkları ve plaka araları kor rengi parlar.
- **Toslayışı:** oyuncu 700 m yakınındayken bir süre sonra surdan 260 m geri çekilip koşu yolu alır. Sonra kollarını yüzünün önünde çaprazlayıp başını eğer ve saniyede 44 m hızla Kalkan Suru'na toslar. Yolundakini savurur; önünden çekil.
- **Gedik:** sura çarptığı yerde 34 m'lik bir gedik açılır. Taşlar savrulur, toz bulutu yükselir, gediğin iki yanına moloz yığılır, oradaki toplar yıkılır. Gediğin hizasında sur ne engeldir ne kalkan: devler de sen de geçebilirsin, üstü yürünmez. Gedik kapılardan ve kasabalardan uzakta açılır.
- **İçeri dolanlar:** gediğin dışında dokuz dev (sıradan, koşucu, zırhlı, sıçrayan, toslayan) belirir. Önce gediğin ortasından geçer, sonra surun içine dağılırlar. Zırhlı Dev de gedikten içeri girip surun içinde dolaşır.
- **Öldürmek:** zırhlıdır, ensesi ancak yere düşünce kesilir. Bacaklarına dört kesik, patlar mızrak ya da sur topu onu yere serer; yerdeyken ensesine üç temiz kesik gerekir.
- **Onarım:** Zırhlı Dev düşünce gedik 45 saniye sonra onarılır, toplar yerine gelir. Kendisi 8 dakika sonra yeniden doğar. Büyük haritada gedik kırmızı bir işaretle görünür.

### Oyuncunun Zırhlı Dev formu surları yıkar

Zırhlı Dev formundayken `Q` (**Sur Delen**) hücumuyla herhangi bir halka sura toslarsan orada 26 m'lik bir gedik açılır; gövden gedikten geçip koşusunu sürdürür. Kapı kasabalarının hizasında ve zaten gedik olan yerde açılmaz. Gedik 90 saniye sonra onarılır. Gediğin dışındaki devler (500 m içindekiler) gedikten içeri yürür, dışarıda beş dev daha belirip onlara katılır (Taç Suru'nda değil: içi şehirdir). Muazzam Dev ve Dağ Devi formlarının ve düşman dev yıkıcıların tekmeyle açtığı gediklerde de böyledir. Büyük haritada kırmızıyla görünür.

## Sur içi ve sur ötesi yapılar

Özgün yapılar ovalara dağılmıştır. Hepsinin üstünde durulur, kanca atılır; büyük haritada işaretlidir.

- **Gözcü kuleleri:** 29 taş kule, tepeleri dişli ve sancaklıdır. Sur ötesindekilerin çoğu yıkıktır.
- **Yel değirmenleri:** köylerin yanında, kanatları döner. Sur ötesindekiler çoğunlukla yıkıktır.
- **Çan kuleli şapeller:** şehirde iki tane, sur içindeki köylerin yanında ayrıca var.
- **Ahşap karakollar:** yedi tane, Kalkan Suru'nun ötesinde ve Demir–Kalkan arasında. Kazık çitlidir, köşelerinde gözetleme kuleleri, içinde kışla, çadırlar ve erzak bulunur.
- **Eski Kale:** Dev Ağaçlar Ormanı yolunun kenarında yıkık bir kale. Burcu ve kuleleri durur, perde surları yer yer gediklidir.
- **Su Kemeri:** Taç ile Demir Sur arasındaki ovada kemerli, uzun bir köprü. Altından geçilir, üstünde yürünür.
- **Sur asansörleri:** her surun her kapısının iç yanında ahşap iskele, vinç ve yük kafesi. Tepesi sur hizasındadır.
- **Talim alanları:** Taç Suru kasabalarının dışında çitli alanlar. İçlerinde ensesi kırmızı işaretli ahşap dev kuklaları vardır.

### Doğuş noktaları

Her yapının yanında gri bir sancak durur. Yapıya yaklaşınca (kale 70 m, karakol 45 m, diğerleri 26–32 m) sancak sararır ve orası **doğuş noktan** olur. Ölünce en son uğradığın yapının yanında doğarsın; baskın sürerken baskın yerinde doğarsın. Uğradığın yapılar kaydedilir ve büyük haritada sarı sancakla gösterilir, seçili olan **DOĞUŞ** yazısıyla işaretlenir.

## Ses ve görüntü

- **Rüzgâr:** alçak bir uğultu ve ıslıklı bir esinti sürekli çalar, esinti dalga dalga sertleşir. Ormanın içinde rüzgâr gürleşir; iki yandan yaprak hışırtısı, sert esintide gıcırdayan gövdeler duyulur. Sakin anlarda kuşlar öter.
- **Yankı:** iki kanalda ayrı, erken yansımalı ve tizleri sönümlenen bir açık hava yankısı.
- **Savaş müziği:** davul ve basın üstüne her ölçüde yaylı bir akor çalar.
- **Ağaçlar ve otlar** rüzgârda sallanır; sallanış rüzgâr sesiyle aynı esintiyi izler.
- **Renk:** ton eşlemeden sonra hafif keskinleştirme, yumuşak kontrast eğrisi ve sıcak–serin renk dengesi uygulanır.

## Ev ve yapı yıkma

- **Dev formunda:** tekme, yumruk, ezme (`Space`) ve atılım değdiği evleri ve yapıları yıkar. Gözcü kuleleri, değirmenler, şapeller, karakolların çitleri ve kuleleri, kalenin burç ve surları, sur asansörleri ve su kemerinin ayakları yıkılabilir. Su kemerinin uzun köprüsü tek darbeyle çökmez.
- **Devler:** 8 m'den uzun devler yürürken yollarındaki evleri ezip geçer. 15 m'den uzunlar ve atılan (toslayan) devler kuleleri ve öbür yapıları da yıkar.
- **Görünüş:** yıkılan ev ya da yapı düzensiz kenarlı, alçak bir yığına iner, çatı çöker, değirmen kanatları düşer. Sıva, kiremit, taş ve kiriş parçaları darbenin yönünde savrulup yere yığılır; toz kalkar, çöküş sesi duyulur.
- Yıkılan yerin içinden geçilir. Oyuncu 520 m'den uzaktayken 150 saniyedir yıkık duran evler ve yapılar onarılır.

### Devler çevreyi silah olarak kullanır

- **Göğe sıçrayıp çakılma:** Kanatlı Anormal, Anormal Dev, Kapan Anormali, Trol Dev, Sıçrayan ve Dağ Yarması önce çömelir, göğe sıçrar ve üstüne çakılır. Düşeceği yer kızıl halkayla gösterilir; indiği yerdeki evler, yapılar ve ağaçlar kırılır. Kanatlı Anormal ile Anormal Dev seni görmeden de çevredeki evlere çakılır.
- **Ağaç fırlatma:** 9 m'den iri devler yanlarındaki ağacı söküp kaldırır ve fırlatır. Düşeceği yer kızarır; hareket eden kurtulur.
- **Ev yumruklama:** 7 m'den iri devler yanlarındaki evi yumruklayıp molozunu sana savurur.
- **Devrilen ağaçlar:** 13 m'den iri devler kovalarken önlerindeki ağaçları devirir. Devrilen ağaca kancalıysan kancan boşa çıkar. Dev formunda `Space` (Ezme) da ağaç devirir. Sen uzaktayken ağaçlar yeniden biter; Dev Ağaçlar Ormanı'nın ağaçları devrilmez.
- Baskınlarda ve antrenman denemelerinde bu kırma işleri kapalıdır. Kurallar: `src/systems/rampage.ts`, ağaçlar: `src/world/timber.ts`.

## Devlerin boyu, hızı ve adımları

- Devler eskisinden %15 hızlı yürür ve kovalar.
- Sıradan devler 17 m'ye kadar doğar. Devlerin %24'ü türünün 1,4–2 katı iri doğar; böylece bazı devler dev formların boyuna (15–30 m) ulaşır.
- **Yer sarsıntısı:** yaklaşan devin her adımı yeri sarsar; dev ne kadar iri ve yakınsa sarsıntı o kadar güçlüdür. 9 m'den uzun devlerin ayağından toz ve kırıntı kalkar, 16 m'den uzunların adımında yerde halka yayılır.

## İşaret fişeği

Kızıl ışıklı **fişek sandıklarından** ikişer işaret fişeği çıkar (en çok 5 taşınır, oyuna 1 fişekle başlarsın). `J` ile nişan aldığın yere (en çok 160 m) atılır; yay çizerek uçar, düştüğü yerde 14 saniye kızıl yanar ve göğe kızıl duman yükselir. Yandığı yerin 320 m çevresindeki devler oraya yürür ve orada dolanır; sen 28 m'den yakına gelirsen sana dönerler. Yanına atarsan devleri yanına çekersin, uzağa atarsan peşindekileri oraya saptırırsın. Bölüm sonu devleri ve dönüşümcüler kanmaz.

## Beceri ağacı

Her öldürdüğün dev **beceri puanı** verir: sıradan dev 1, seçkin dev ya da dönüşümcü 2, bölüm sonu devi 5. `K` beceri ağacını açar; açıkken `1`–`5` ile beceri alınır (dokunmatikte satıra dokun). Yürürken de açık kalır.

| Dal | Beceri | Bedel | Önce | Etkisi |
|---|---|---|---|---|
| Hareket | **Çevik Adım** | 3 | — | Koşu, gaz itişi ve en yüksek hız %12 artar |
| Hareket | **Derin Nefes** | 4 | Çevik Adım | Gaz %20 az tükenir |
| Hareket | **Kaçış** (`X`) | 5 | Çevik Adım | Gittiğin yöne (tuş yoksa baktığın yöne) fırlarsın, 0,45 sn hiçbir darbe değmez; havadaysan 3 gaz harcar; 1,4 sn bekleme |
| Kılıç | **Kol Kesme** | 4 | — | Devin önkoluna değen savruş kollarını koparır: dev sendeler, elindeki avı bırakır; 12 saniye seni tutamaz, vuramaz, kaya atamaz (kopan yerden buhar tüter, sonra kollar yeniden çıkar). Bölüm sonu devleri ve dönüşümcülerde işlemez |
| Kılıç | **Girdap** (`Z`) | 6 | Kol Kesme | Yerinde dönerek 3,4 m çevrendeki her devin ensesini, bacağını ve kolunu kesersin; 3,5 sn bekleme |

## Köylüler

Şehirde (iç sur) 16, her semtte 6, yakınındaki köylerde (aynı anda en çok dört köy) köy başına 3–5 köylü yaşar. Köylüler iş yapar: kimi çekiçle çakar, kimi sandık taşır, kimi süpürür, kimi tarlada çapa sallar, kimi evlerin arasında dolaşır. Şehirde ve köylerde ek evler de var. Bir dev görünce köylüler kaçar. Köyün dışındaki köylüyü gören dev peşine düşer; yetişirse eline alıp ağzına götürür ve yer. Dev yerken öldürürsen köylü kurtulur. Köylüler mini haritada açık renkli noktalarla görünür.

**Dönüşümcü köylüler.** Bazı köylüler (şehirde nadir, uzak köylerde daha sık) gizli birer dönüşümcüdür. Kılıçla vurursan kaçar, birkaç saniye sonra kendi devine dönüşür. O devi enseden keserek öldürürsen iğnesi senin olur.

**Gözcü Gözlüğü** (fıstık yeşili ışıklı **teçhizat sandıklarından** çıkar ya da tüccardan 350 altına alınır): dönüşümcü köylülerin gözleri parlar ve mini haritada kırmızı halkayla görünürler.

**Kızıl Atkı** (teçhizat sandıklarından çıkar ya da tüccardan 220 altına alınır): boynuna sarılan kırmızı atkı; bir devin elinden kurtulmak %30 daha kolay olur.

## Çift kanca ve kamera yatışı

Yürürken `G` ile bakış yönünün sağına ve soluna birden iki kanca atarsın. Tutunacak yer bulunan her yana bir halat saplanır. `G` basılı kaldıkça iki halat birlikte çeker; iki halat arasından sapan gibi ileri fırlarsın. `G`'yi bırakınca ya da `Space` ile ikisi de bırakılır. Bu yetenek her karakterde açıktır.

Kancayla savrulurken kamera, ipin olduğu yana ve yanlamasına kayışına doğru yatar; dönüşlerde ekran sağa sola eğilir.

**Uçuş sineması:**

- Yerden kancayla kalkınca zaman kısa bir an ağırlaşır ve kamera, önünden geçip gittiğin yan bir çekime geçer; sonra kesintisiz olarak sana döner. En sık 6 saniyede bir gelir (havada kanca değiştirirken 18 saniyede bir), 32 m içinde düşman dev varken hiç gelmez. `Space`, kılıç ya da kancayı bırakmak çekimi hemen bitirir.
- Kanca belden fırlar, teli önce kırbaç gibi dalgalanır, saplanınca gerilir; bırakınca geri sarılır. Kalçadaki memelerden gaz püskürür.
- Hızlandıkça görüş açısı açılır, kamera hafifçe geride kalır ve ekranın kenarları akar; ortası hep net kalır, nişan değişmez.
- Kurallar: `src/systems/flight.ts`, kamera: `src/player/flight.ts`, tel: `src/player/grapple.ts`.

## Envanter modu

`I` ile açılır: eşyaların ekranın altında bir şeritte dizilir, oyun sürer ve yürümeye devam edersin. Rakam ya da fare tekerleğiyle seçer, sol tıkla kullanırsın; `I` ya da `Esc` kapatır.

- **Kullanılanlar:** kılıçlar, fırlatma bıçağı, sargı, hazine haritası, işaret fişeği.
- **Kıyafetler:** Orman Kapşonu, Gözcü Gözlüğü ve Kızıl Atkı; seçip kullanınca takılır ya da çıkar.
- **Taşıdıkların:** patlar mızrak, mermi, dev iğneleri, bulunan hazine ve av puanı şeridin altında yazar.

Fıstık yeşili ışıklı **teçhizat sandıkları** (yaklaşık her 12 sandıktan biri): sende olmayan gözlüğü ya da atkıyı verir ve hemen takılır. İkisi de sendeyse yedek av puanına çevrilir.

## Eriyen devler ve kemikler

Ölen dev yere serildikten sonra hemen kaybolmaz: yaklaşık 6,5 saniye boyunca gür buhar çıkararak yavaşça erir. Eti inceldikçe altından iskeleti belirir (kafatası, kaburgalar, omurga, kol ve bacak kemikleri). İskelet yaklaşık yarım dakika yerde tüter, sonra o da buharlaşıp kaybolur. Dev formundan çıktığında geride bıraktığın boş gövde de aynı biçimde erir ve kemiklerini bırakır. Aynı anda en çok 12 iskelet kalır. Kan da yerde kalmaz: düştüğü yerde tüter, 2–3 saniyede buharlaşıp uçar.

## Dönüşüm hareketi

Dönüşüm tuşuna bastığında kamera yüzüne yaklaşır. Hücum Devi (ve diğer devlerin çoğu) için karakter elini ısırır; kan fışkırır. Kız Dev için yüzüğündeki bıçakla parmağını keser. Ardından yıldırım düşer ve dönüşürsün. Bir devin elindeyken hareket atlanır ve anında dönüşürsün.

## Arayüz

Can, gaz, kılıç ve mızrak barları sol altta, biraz yukarıda durur; bildirimler barların hemen altında, küçük yazıyla çıkar (en çok üç tane). Tuş yazıları ekranın alt ortasında, dev barının altında küçük bir şerittir. Hikâye konuşmaları barların üstünde, ekranın ortasında görünür. Dar ekranda dev barı ve tuş şeridi biraz sağa kayar, bildirimlere yer kalır.

## Beş yeni dev

Hepsi hem haritada düşman olarak çıkar hem de yeni bir karakterin kendi formudur (bar tamamen dolunca iğnesiz dönüşülür).

| Dev | Boy | Sahibi (◆ · Sv) | Görünüş | Özellikleri |
|---|---|---|---|---|
| **Anormal Dev** | 7–13 m (form 14 m) | Cem (12500 · 15) | İri başlı, sıska | Sıradan devlerin arasında çıkar. Sarsak ve düzensiz koşar, ani yana kırar, birden hızlanır; kolları gelişigüzel savrulur. Form: çok hızlı, kısa aralıklı vuruşlar, çılgın atılış |
| **Pençe Devi** | 13 m | Arda (14000 · 16) | Yüzünde kemik plakalar, uzun yele, uzun pençeler | Dört ayak üstünde koşar, çok yükseğe sıçrar (düşman olarak havadaki avına atılır). Form: barı çok yavaş biter, pençeleri hızlı ve keskin, zırh delen sıçrayış |
| **Taşıyıcı Dev** | 20 m | Poyraz (600 · 1; listede Aybüke'den sonra) | İri, dört ayak üstünde; sırtında koşum, uzun namlulu tüfek ve odun fıçısı | Yalnızca kol savurur (sol tık) ve ısırır (`F`): tekme, gard, tepinme ve buhar yoktur; darbeleri zayıftır ama `Space` ile ağaçların üstünden sıçrar. `Q` **Sırt Tüfeği**: baktığı hattaki ilk devi 420 m'ye kadar vurur (hafif hasar), zırh deler; dönüşüm başına 6 mermi. `E` önce **fıçıyı takar**, sonra yakındaki ağacı söküp fıçıya koyar (en çok 6 kütük; dev ağaçlar sökülmez). Formdan çıkınca her kütük 60 av puanı eder. Barı yavaş biter |
| **Kristal Dev** | 18 m | Elif (16000 · 17) | Bembeyaz; ağzının iki yanında beyaz çizgiler, aralarında kızıllık | Dönüştüğü yerde kristal bir koza kalır, gövde ona 150 m'lik kabloyla bağlıdır ve kablonun yettiği yerden öteye gidemez. Q: yerden çok sayıda kristal diken; Space: önünde dev bir kristal diken; E: elde kristal çekiç (yumruk geniş savuruş olur, devleri savurur, gardı kırar) |
| **Muazzam Dev** | 45 m | Toprak (19000 · 18) | Kastan gövde, ciğerlerin üstünde dışarı çıkmış kaburgalar, kafatası kemiği, iri ayaklar | Ayak izi bırakır, tekmesi suru yıkar. Buharı kendiliğinden çalışmaz: yalnızca `R` ile fışkırır ve diğer formlardakinden 2,5 kat güçlüdür |
| **Dağ Devi** | 60 m | Bulut (22000 · 20) | Kastan gövde, dev ayaklar | En irisi. Ayak izi bırakır, tekmesi suru yıkar. Buharı kendiliğinden çalışmaz: yalnızca `R` ile fışkırır ve diğer formlardakinden 2,5 kat güçlüdür |

**Buz Âlemi ve Büyük Yürüyüş:** Dev formundan çıktığında bazen (%35; ilk 20 saniyeden sonra, ardından dört dakikada bir) zamanın donduğu **Buz Âlemi** açılır: her yan buz, gökte kutup ışıkları, dünya aşağıda kıpırtısız bekler. Karşında duran **Ayaz**'ın yanına gidip `E` ile konuşursun: `1` **Büyük Yürüyüş**'ü başlatır, `2` hiçbir şey olmadan geri döndürür. Yürüyüşte **Koruyucu Dev** üstüne yürür: yarım kilometreden uzun, 150 m yüksekliğinde, buzdan ve kemikten bir gövde; başı minicik, saçları uzun ve beyazdır. Çevresinde ve ardında on dört **Muazzam Dev** dizilir; buharları yakar, tekmeleri suru yıkar ama havadaki sana el uzatmazlar. Kaburgaların arasından içeri girebilirsin: göğsünde yürünen bir kemik tabla, üstünde dalga dalga gelen **Kemik Nöbetçiler** ve ortada asılı **Buz Yürek** vardır. Yüreğe her darbe canından %4,5 götürür, her dördüncüsü onu sersemletir. Surlardaki toplara da geçebilirsin. Koruyucu Dev ölürse ardındakiler de yıkılır (+1500 av puanı, +2500 XP, bar dolar); beş dakika sağ kalırsan yürüyüş geçip gider (+600 av puanı, +500 XP); ölürsen ödül yok. Baskın sırasında açılmaz; her iki modda da çıkar.

**Dağ Devi ve Muazzam Dev (düşman):** Çok iri oldukları için seni ancak gözlerinin önünden (yaklaşık 30°'lik bir açı) geçersen ve 1,6 saniye baktıktan sonra fark ederler; arkalarından ve yanlarından yaklaşabilirsin. Buharları seni yalnızca ayaklarının dibindeyken yakar. Sırtlarına ya da omuzlarına çıktıysan hiçbir dev (yanındaki öbür dev yıkıcılar da) sana vuramaz, seni ezemez, yakamaz ya da yakalayamaz.
- Kalkan Suru'nun ötesinde sırayla, uzun aralıklarla doğarlar. Yalnızca %15'i saçlıdır; çoğu kel olur.
- Çevrelerindeki kaynar buhar seni (55 / 45 m içinde) ve yakındaki devleri yakar; yaklaşmak zordur.
- Sura takılınca ya da sen dibindeyken ayağını kaldırıp tekme atarlar. Tekme sura değerse **sur yıkılır** ve gedik açılır.
- Tekme çok geniş alana vurur. Dibindeysen ölürsün. Sur yıkılırken surun dibindeysen sen de yaralanırsın, çok yakınsan ölürsün.
- Formları da tekmeyle suru deler, çevresindeki devleri buharla haşlar ve ayak izi bırakır.

## Kükreme animasyonları

- **Dev formunda kükreyince** (Kükreme gücü olan formlar): önce gövde öne eğilip derin nefes alır, omuzlar kalkar. Sonra göğüs dışarı, baş geride, çene sonuna kadar açık, kollar iki yana gergin kükrer ve gövde titrer. Ağzından ileri buhar fışkırır, ağız hizasından ses halkaları ve ayaklarının çevresinden toz halkaları yayılır, ekran sarsılır. Çıldırmışken halkalar kızıldır.
- **Canavar Dev'in buyruğu:** önce eğilip nefes alır, sonra geriye yaslanıp kollarını iki yana açar ve 1,8 saniye kükrer; o sırada yerinden kımıldamaz. Düşman dönüşümcülerin kükremesi de aynı duruşla 1,3 saniye sürer.

## Kan soyları

Bazı karakterlerin kanında özgün bir soy vardır (karakter kartında yazar):

- **Çelik Soyu** (Kuzey, İdil): `B` ile **uyanış**. 12 saniye boyunca %30 hızlı koşarsın, gaz itişin %35, kanca çekişin %25 güçlenir, en yüksek hızın %20 artar ve gazın **%55 az** tükenir. Gövdenden kızıl kıvılcımlar savrulur. 40 saniyede bir kullanılır.
- **Taç Soyu** (Yiğit, Oğuz): dev formunda **kükreyince** %45 olasılıkla yanında iki **dost dönüşümcü** belirir (yıldırımla, buharın içinden yükselerek). 30 saniye boyunca en yakın düşman devlere yürüyüp onları yumruklarlar, sonra buhar olup kaybolurlar. Senin darbelerin, toplar ve mızraklar onlara değmez; mini haritada yeşil görünürler.

## Fare ve nişangâh

Fare kilitliyken nişangâh ekranın ortasındaki bir alanda fareyle birlikte kayar; alanın kenarını itince bakışın döner. Nişangâh yavaşça ortaya döner, bakış da onu izler: nişan aldığın yer ekranda yerinde kalır. Fare kilitli değilse fareyi kaydırmak bakışı çevirir, imleç ekranın kenarına gelince dönmeye devam eder.

## Sınır Ormanı

Haritanın dış kenarını baştan sona sık bir orman sarar. Kuşak dünyanın sınırından yaklaşık 480 m içeride seyrek başlar, sınıra yaklaştıkça sıklaşır. Sınırda uzun çamlar ve geniş yapraklılar gövde gövdeye durur, dışarısı görünmez. Orman yalnızca yakındayken çizilir.

## Yeni dev türleri

| Tür | Boy | Özelliği | Nerede |
|---|---|---|---|
| **Tırmanıcı** | 3,5–5,5 m | Küçük ve çevik, kolları uzun. Dalda ya da yaprakların üstündeysen dev ağacın gövdesine koşar, sarılıp saniyede 8 m tırmanır; yetişince sana atılır, vurursa seni ağaçtan düşürür. Sersemlerse ya da bacağı kesilirse tutunamayıp düşer. İndiğinde ya da uzaklaştığında gövdeyi bırakır. | En çok Dev Ağaçlar Ormanı'nda (doğanların üçte biri) |
| **Toslayan** | 11–16 m | Kalın, kısa boyunlu, iri omuzlu. 25–90 m'deki avına başını eğip toprağı eşeler, sonra hızla toslar; yolundakini savurur. Ağaca ya da binaya çarparsa sersemler: kaçarken arana ağaç al. | Demir Sur dışı ve ötesi, orman |
| **Sürü Devi** | 4–6 m | Tek başına zayıf ama dörder dörder gelir. | Her yerde |
| **Uzunkol** | 13–18 m | Sırık gibi uzun, kolları dizlerini geçer: eli sıradan bir devin ~1,5 katı uzağa yetişir. Kancayla yaklaşanı havada kapar. | Her yerde |

| **Çeneli Dev** | 5–9 m | İri dişli, sıradan görünüşlü. | Her yerde |
| **Kapan Anormali** | 7–11 m | Dört ayak üstünde yerde çok hızlı koşar. | Demir Sur dışı ve ötesi |
| **Kanatlı Anormal** | 7–10 m | Uçar: tepende dolanır, göğe sıçrayıp üstüne çakılır, evleri ve ağaçları kırar. Çakıldığı an ensesi açıktır. | Demir Sur dışı ve ötesi (dışta daha sık). Surların dışında biri hep yakınlarda gezer (Taç Suru'nun hemen dışında 3. seviyeden sonra) |
| **Trol Dev** | 9–13 m | Sıradan devlerin en hızlısı. Üstüne kanca atarsan halatı tutup **kancanı kırar**: 5 saniye kanca atamazsın. Kılıçla yaya yaklaş, mızrak at ya da topla vur. | Demir Sur dışı ve ötesi, orman |

Devlerin yüz ifadeleri de değişir: kovalarken kızar, yaralanınca yüzü buruşur; kimi hep öfkeli, kimi hep sırıtkandır.

Tırmanıcı ve Sürü Devi iri doğmaz; diğerleri bazen türünün 1,35–1,8 katı iri doğar.

## Surlar ve çarpışma

- **Sur üstü:** yürüme yolu iç ve dış korkuluğun arasındadır; korkulukların içinden geçilmez. Dış korkuluğun (1,3 m) üstüne zıplayan aşıp aşağı atlayabilir.
- **Devler sura gömülmez:** omuzları ve kollarıyla birlikte gövdelerinin genişliği kadar surdan uzak durur. Kapı kemerinden (24 m) uzun devler kapıdan geçemez.
- **Sur kalkandır:** surun ardındaki (içindeki) oyuncuya devlerin yumruğu, tekmesi, ısırığı, eli, atılımı, sarsıntısı ve ışını ulaşmaz. Kapı geçidinden ya da surun üstünden geçen hatta ulaşır; surun üstündeysen yalnızca surdan uzun devlerin eli yetişir. Atılan kayalar surun üstünden aşıp düştüğü yere vurur.

## Gard, seri yumruk ve tekme

**Gard (dev formunda `G` basılı, dokunmatikte GARD):** kollar çenenin önüne kalkar, gövde nişan yönüne döner, yavaş yürürsün. Önden (yaklaşık 100° içinden) gelen darbelerin %75'i engellenir; bar çok daha az düşer. Arkadan ya da yandan gelen darbeye gard işlemez. Tekme gardı yarı yarıya deler.

**Seri yumruk:** gardda atılan yumruklar daha kısa sürer ve birbirine bağlanır. Sol tık basılı tutulursa kendiliğinden sağlı sollu çıkar. Serideki her yumruk bir öncekinden %15 sert vurur; her dördüncüsü bir **aparkattır**: yukarı doğru savrulur, ek ×1,4 vurur, gardı kırar ve devi sersemletir. Bir darbeyi gardla karşıladıktan sonraki 1,5 saniyede yumruklar ×1,5 vurur (karşı saldırı). Seri, yumruklar arasında 0,9 saniyeden fazla ara verirsen sıfırlanır.

**Tekme (dev formunda `V`):** diz göğse çekilir, bacak ileri açılır. Yumruktan uzağa uzanır, yumruğun 1,5 katı vurur, devi geri iter, sersemletir ve gardını kırar. 2 bar harcar, 1,3 saniyede bir atılır.

**Devlerin gardı ve tekmesi:** dev formundayken önüne yumruk savurduğunda devler gardını alabilir: ağır devler ve dönüşümcüler en sık, zırhlılar sık, çevik devler seyrek, sürünenler hiç. Gardlı dev önden gelen yumruğun %75'ini engeller (taş yumruk gardı kısmen deler), gardı indirince hemen karşılık verir. Gardı tekme ya da aparkat kırar. Devler de tekme atar: diz göğse çekilir, sonra bacak ileri açılır. Yerdeki insanı fırlatır, dev formunu iter ve gardını yarı yarıya deler.

## Dönüşüm, buhar ve dönüşümcüler

**Dönüşüm patlaması:** Her dönüşümde çevrene bir patlama yayılır; form ne kadar iriyse o kadar geniş ve sert (15 m'lik formda yaklaşık 38 m, 22 m'likte 47 m). Yakındaki devler hasar alır, savrulur ve sersemler. Muazzam Dev ve Dağ Devi'nde patlama devasadır (yaklaşık 185 m ve 230 m; yapıları da yıkar) ve dört dönüşümden birinde **dev patlama** olur: yarıçap 330–415 m'yi bulur, yani bir sur halkası kadar.

**Dönüşümcü yemek:** Dev formundayken yendiğin bir düşman dönüşümcünün gövdesi erimeden (yaklaşık 7 saniye) yanına gidip `F`'ye basarsan onu yersin: dev barın dolar, 20 saniye boyunca darbelerin 1,5 kat sert vurur ve o formun iğnesinden bir tane daha kazanırsın (iğnesi olmayan formlarda +800 av puanı). Dost dönüşümcüler yenmez.

**Dönüşüm:** `T`'ye basınca gökten zikzaklı bir yıldırım düşer, gök bir an aydınlanır. Dev buharın içinden yaklaşık bir saniyede büyüyerek yükselir, ardından göğsünü şişirip kükrer; bu sırada hareket edemez ve güç kullanamazsın. Ses katmanlıdır: çakma, gök gürültüsü, kabaran buhar, kalp atışı gibi gümbürtüler, çatırdayan et ve kemik, en sonda kükreyiş. Dönüştükten sonra devin ağzından sürekli duman sızar; her soluk verişte bir bulut çıkar, dinlenirken soluğu da duyulur.

**Buhar (dev formunda `R`, dokunmatikte üst tuş):** gövdenin her yerinden 3,5 saniye kaynar buhar fışkırır. Dev boyunun 1,5 katı + 8 m içindeki devler haşlanır (merkeze yakın olan daha çok), geri itilir ve sersemler. 12 bar harcar, 9 saniyede bir kullanılır.

**Dönüşümcüler:** oyuncunun girebildiği dev formlarına giren düşmanlar. Oyuncu şehir dışındayken ilki yaklaşık 75 saniye sonra, sonrakiler 2–4 dakika arayla, 220–370 m uzakta doğar; aynı anda yalnızca biri dolaşır. Doğdukları yere yıldırım düşer, buharın içinden büyüyüp kükrerler. Hangi sur bölgesinde olduğuna göre farklı formlar çıkar: Demir Sur içinde Öfke, Fırtına ve Buz; Kalkan Suru içinde Kaya, Işın, Buz ve Öfke; sur ötesinde Zirve, Kaya, Işın ve Fırtına. Kendi formlarının güçlerini sana karşı kullanırlar: kükreyip savurur, atılır, çevresini sarsar, ağzından ışın atar, kaya fırlatır, kollarını taşlaştırır. Her gücün öncesinde duruşları değişir, kıvılcım saçarlar; ışından önce ağızlarında ışık toplanır. Ekranın üstünde can barları görünür. Ensede iki temiz kesik ya da dev gücüyle düşerler; düşen dönüşümcünün **iğnesi senin olur** ve dev barın dolar.

## Devler, at ve görüntü

- **Daha güçlü devler:** canları %40, vuruşları %30 arttı. Devlerin yaklaşık altıda biri türünün boyundan 1,35–1,8 kat iri doğar (canları da 1,6 kat); 20 m'yi aşan taşçılar ve zırhlılar görülebilir.
- **Daha gerçekçi devler:** deri artık yumuşak, fiziksel gölgeyle çizilir: lekeli ve damarlı deri dokusu, ince kabartma, gökten yansıyan hafif parıltı, deri altından sızan sıcak kenar ışığı. Gövde tek parçadır: göğüs, karın, omuz ve kalça kasları birbirine yumuşakça karışır, çizgi film konturu yoktur. Her devin ten rengi biraz farklı; bazıları şişman ve göbekli, bazıları sıska, kol boyları değişir. Yürürken her adımda gövdeleri iner kalkar ve yükü taşıyan bacağa doğru yana yatar, başları avlarına döner.
- **At:** yeniden yapıldı. Derin göğüslü, dolgun sağrılı, kavisli boyunlu bir doru at: yele, dökülen kuyruk, alında beyaz akıtma, iki bacakta beyaz çorap, yular, dizgin, eyer ve üzengiler. Adım, tırıs ve dörtnalda bacaklar gerçek sırasıyla basar; ön bacakta diz geriye, arka bacakta sıçrama eklemi öne kırılır. Dururken ara sıra otlanır, kuyruğunu sallar.
- **Sur tepeleri:** yürüme yolunda üst üste binen taşların titreşmesi giderildi; dış kenarda kesintisiz mazgallı korkuluk, iç kenarda alçak bir korkuluk var.
- **Görüntü:** masaüstünde güneş, yıldırım ve parlak ışıklar hafifçe parıldar; renkler biraz daha doygun, gölgeler serin, ışıklar sıcak; ekran kenarları hafifçe kararır. Dokunmatik cihazlarda bu işlem kapalıdır; masaüstünde adrese `?nopost` eklenerek kapatılabilir.

## Hikâye modu

Menüden **Hikâye Modu** ya da **Serbest Av** seçilir; seviye, sınıf ve yükseltmeler iki modda ortaktır.

Hikâye modunda Öncü Birliği'nin çaylağını oynarsın: başlangıçta **Aras**, başka bir karakter seçtiysen o karakter (konuşmalarda adı geçer). Hikâye bu oyuna özgüdür ve altı sezona bölünmüş 26 görevden oluşur:

| Sezon | Başlık | Konu |
| --- | --- | --- |
| 1 | Kapı | İlk çıkış, ikmal, ilk av, ilk iğne ve ilk dönüşüm; kapıya yürüyen sürü |
| 2 | Demir Sur | Koşucular, sıçrayanlar, zırhlılar ve Kapı Kıran |
| 3 | Dört Miras | Fırtına ve Kaya iğneleri; Demir Sur ötesindeki karakolun kuşatması |
| 4 | Kalkan Suru | Doruk iğnesi, son düzlük ve Sur Bekçisi |
| 5 | Sur Ötesi | Çağrı Kulesi ve Kadim Dev |
| Final | Kırık Gök | Kule susunca kanatlılar uyanır: gökten düşenler, kanca kıran troller, ağaç yağmuru, anormal sürüsü ve Gök Yıkan |

- **Gök Yıkan** (21 m) son sezonun sonundaki kanatlı devdir. Gövdesi erimeden dev formunda `F` ile yersen Kanat Devi formu kalıcı olarak senin olur.
- Son sezonun açılışı ve son görevi canlı ara sahnedir: devler köyü sahnede gerçekten yıkar.
- Bazı görevlerde bir yerde belli bir süre dayanman gerekir; uzaklaşırsan süre durur.
- Beşinci sezonu daha önce bitirdiysen oyun yeni sezondan sürer.
- Görev adımları sol üstte sırayla listelenir; hedef haritada sarı elmasla, dünyada sarı ışık sütunuyla gösterilir.
- Komutan Sare, Usta Behram ve Yel telsizden konuşur; satırlar kendiliğinden ilerler, `Enter` ile geçilir. Oyun konuşma sırasında durmaz.
- Görev devleri görevle birlikte doğar; ölürsen ya da uzaklaşırsan görev kaldığı adımdan sürer.
- Bir adım iğne istiyorsa ve elinde yoksa en yakın sandık yeniden doldurulup işaretlenir.
- Ulaştığın sezonlar menüden yeniden oynanabilir (ilerleme o sezonun başına döner).

## Av puanı ve karakterler

Her dev, XP'sinin yanında **av puanı** (◆) düşürür (XP'nin yarısı kadar); hikâye görevleri ve sezon sonları da av puanı verir. Av puanıyla menüden karakter alınır. Karakterler bu oyuna özgüdür; her biri sınıfın değerlerini kendi çarpanlarıyla değiştirir ve kendi görünümüne sahiptir. Sınıf (yetenek) ve karakter birbirinden bağımsız seçilir.

| Karakter | Unvan | ◆ / seviye | Özellik | Kendi dev formu |
| --- | --- | --- | --- | --- |
| Aras | Çaylak | 0 | Dev barı %10 hızlı dolar | — |
| Defne | Hat Öncüsü | 150 | Hız +%8, kanca çekişi +%12 | — |
| Bora | Kalkan | 300 | Can +%35 | — |
| İlkim | Tüpçü | 450 | Gaz +%40 | — |
| Kuzey | Kılıç Ustası | 650 | Kılıç erişimi +%15, dayanımı +%50 | — |
| Baran | Değirmenci | 900 | Can +%10 | Saf Dev (10 m): orta boy, sıradan bir dev; `Q` böğürme, `E` kapaklanma |
| Zeren | Gölge | 1250 · Sv 5 | Hız +%5 | Gölge Devi (9 m): en hızlı form, seri atılım ve sersemleten sis |
| Tuğrul | Demirci | 1300 | Can +%20 | Örs Devi (19 m): zırh kıran çekiç, güçlenme ve alan darbesi |
| Ece | Gök Gözcüsü | 1700 | Bar %20 hızlı dolar | Şimşek Devi (13 m): kısa aralıklı yıldırım, geniş sersemletme |
| Mete | Mancınıkçı | 2200 | Gaz +%15 | Mancınık Devi (21 m): seri kaya atışı, zırh kıran yer darbesi |
| Aybüke | Son Simyacı | 3200 | Bar %15 hızlı dolar, formda %15 yavaş biter | Şafak Devi (22 m): büyük, hızlı, barı en yavaş yakan form |
| Nehir | Boğa Güreşçisi | 4000 · Sv 6 | Can +%15, kanca çekişi +%10 | Toslayan Devi (15 m): kalın omuzlu; zırh delen uzun tos, yer tepip sersemletme |
| Kaan | Uzak Nişancı | 5200 · Sv 8 | Kılıç erişimi +%20, gaz +%10 | Uzunkol Devi (20 m): kolları dizini geçer; uzaktan savuruş, kapan (sersemletme), taş fırlatma |
| İdil | İz Sürücü | 6800 · Sv 10 | Hız +%12, gaz +%15 | Kız Dev (22 m): derisiz, kasları dışarıda; en hızlı büyük form, av atılımı, kök sarsıntısı |
| Alp | Sur Demircisi | 8800 · Sv 12 | Can +%40, kılıç dayanımı +%30 | Zırhlı Dev (19 m): metal plakalı, darbelere en dayanıklı form; zırh delen yumruk, sur delen tos, kızgın plaka |
| Yiğit | Vadi Haykırığı | 10000 · Sv 13 | Can +%10, keskin kılıç (dayanımı +%50), bar %15 hızlı dolar, formda %5 yavaş biter. Saçı düzgün, taranmış | Hücum Devi (18 m): dağınık saçlı; Hücum Ruhu ile yakın dövüşte en sert form, sertleşen yumruk, barı dolduran kükreyiş. Hücum İğnesi varsa yarım barla da dönüşür |
| Oğuz | Dağ Çobanı | 11500 · Sv 14 | Bar %25 hızlı dolar, formda %10 yavaş biter | Canavar Dev (24 m): kürklü, boynuzlu; dev kaya fırlatma, geniş buyruk kükreyişi |

Son altı karakter yeni devlerin formlarına sahiptir ve almak için **hem av puanı hem seviye** gerekir: seviye XP ile yükselir, menüde eksik kalan şart kırmızı görünür. Yalnızca av puanı harcanır; seviye düşmez.

Kendi dev formu olan karakterler **iğne harcamadan** dönüşür, ama bunun için dev barının **tamamen dolması** gerekir (iğneyle dönüşüm yarım barda olur). İğne de taşıyorsan `Tab` ile iğne formları ve kendi formun arasında geçersin; HUD'da kendi formun ★ ile gösterilir.

## Patlar mızrak, sandıklar ve yeni devler

Eldeki patlar mızraklar ön kollarına bağlı kızaklarda görünür (en çok dördü: sağ, sol, sağ, sol; fazlası kılıfta durur). `Q` ile atınca fırlatma hareketi olmaz: mızrak koldaki kızağından alev ve dumanla çıkıp nişan aldığın yere gider, koldaki mızrak da eksilir.

**Patlar mızrak** teçhizata takılı patlayıcı bir kargıdır; `Q` ile nişan alınan yere fırlatılır (en çok 6 tane taşınır, 2 taneyle başlanır).

- Patlama **enseye yakınsa** devi öldürür; zırhı da deler, bölüm sonu devlerinde iki kesik sayılır.
- **Gövdeye yakınsa** devi yere serer (bölüm sonu devlerini sendeletir).
- Patlamaya 6,5 metreden yakınsan sen de hasar alırsın; fırlatırken hafif bir geri tepme olur.
- Mızrak **sarı ışıklı sandıklardan** çıkar; köylerdeki sandıkların yarıya yakını mızrak sandığıdır.

**Sandık renkleri:** her içeriğin kendi ışığı vardır. Sandığa yaklaşınca ne olduğu yazıyla da görünür.

| Işık | İçerik |
| --- | --- |
| Turuncu, açık mavi, yeşil, mor, pembe-mor, koyu mavi, nane yeşili | Dev iğneleri: Kor, Rüzgâr, Taş, Doruk, Işık, Kırağı, Hücum |
| Sarı | Patlar mızrak (+2) |
| Beyaz | Gaz |
| Gri | Kılıç |
| Gül pembesi | Sargı (envantere girer) |
| Koyu yeşil | Orman Kapşonu |
| Zümrüt yeşili | Ganimet (60 av puanı) |
| Kızıl | İşaret fişeği (+2) |
| Fıstık yeşili | Teçhizat: Gözcü Gözlüğü ya da Kızıl Atkı |

**Yeni iğne formları:** Işın Devi (16 m; ağzından çıkan ışın 120 metrelik hattaki her şeyi deler, zırh kırar) ve Buz Devi (14 m, buz zırhlı; geniş alanı 7 saniye dondurur, koçbaşı hücumu zırh kırar).

**Yeni düşman devler:**

| Tür | Davranış |
| --- | --- |
| Sürüngen | Dört ayak üstünde, çok hızlı koşar. Ensesi alçaktadır; yerden bile vurulabilir. |
| Taşçı | Menzile girince durur ve kaya fırlatır. Kayanın düşeceği yer kırmızı halkayla önceden görünür. |
| Çığırtkan | Seni görünce çığlık atar: yakındaki devler üstüne yürür, çevrede üç yeni dev belirir. Önce onu sustur. |

**Öldürme serisi:** 9 saniye içinde gelen her yeni öldürme seriyi uzatır; seri uzadıkça av puanı çarpanı artar (her öldürmede +0,25, en çok ×3).

**Görünüm:** insan ve dev modellerine yüz ayrıntıları (göz kapağı, kirpik, burun, dudak, dişler), el parmakları, eklemler, giysi dikişleri ve çizme eklendi. Devlerin göğüs, karın ve sırt kasları belirgin; dört ayrı yüz tipi var. Gölgelendirme altı basamaklı.

## Sur içindeki kişiler, sözleşmeler ve koza

**Sur içindeki kişiler** kapıya giden yolun kenarında, tezgâhlarının başında durur; yanlarına gidip `E` ile konuşulur. Pencere açıkken rakam tuşları seçim yapar, `E` ya da `Esc` kapatır. Haritada satıcı yeşil, görev verenler sarı kareyle görünür.

| Kişi | Ne yapar |
| --- | --- |
| Levazımcı Nuran | Av puanına eşya satar: patlar mızrak ×2 (45), sargı (25), kılıç takımı (15), fırlatma bıçağı ×3 (20), hazine haritası (140), gaz (10), rastgele mühürlü iğne (160), Gözcü Gözlüğü (350), Kızıl Atkı (220) |
| Avcıbaşı Kağan | Av sözleşmeleri: belirli sayıda ya da türde dev, dalış kesiği, kesip geçme, öldürme serisi |
| Usta Behram | Teçhizat denemeleri: mızrakla öldürme, sandık açma, dev formunda av |

- Her görev verenden aynı anda bir sözleşme alınır; etkin sözleşmeler sol üstte ilerlemeleriyle listelenir.
- Sözleşme tamamlanınca ödül (av puanı, mızrak ya da iğne) kendiliğinden verilir; geri dönmek gerekmez. Sıradaki sözleşme için kişiyle yeniden konuşulur, liste bitince baştan döner.

**Billur koza** (`C`): kendini 6 saniyeliğine sert bir kabuğa kapatırsın. İçindeyken hasar almaz, yakalanmaz, devler seni görmez ve yavaşça iyileşirsin; kıpırdayamazsın. Devin elindeyken kurarsan parmaklarını açtırır. Süre dolunca ya da `C` ile erken kırınca kabuk parçalanır ve 16 metre içindeki devleri sersemletir. Sonra 25 saniye yeniden kurulamaz.

**Vuruş biçimleri:** ekranda kısa bir yazıyla bildirilir ve kendi efekti vardır.

| Biçim | Ne zaman | Efekt |
| --- | --- | --- |
| Kesip geçtin | Yatayda hızla geçerken ense kesiği | Çapraz iki iz (X), yol boyunca beyaz iz |
| Dalış kesiği | Ensenin üstünden hızla alçalırken | Dikey ve yatay iz (artı), aşağı fışkıran kan, yerde toz halkası |
| Son darbe | Yerdeki devin ensesine | Kasılma, buhar sütunu |
| Bacak kesiği | Ayak bileğine | Yere paralel iz, yana saçılan kan ve toz; dev düşerse "Diz çöktü" |

**Yıkılış:** ayakta ölen dev önce sendeler, dizlerinin üstüne çöker, sonra gövdesi öne devrilir; yerde seker, kolları ve bacakları dağınık kalır, hafifçe yana yatar. Önden yumruk yiyen dev sırtüstü düşer. Dev formundan çıktığında terk ettiğin gövde de aynı biçimde yıkılıp buharlaşır.

**Karakter hareketleri:** koşarken dirsekler kırılır, gövde öne eğilir ve her adımda omuzdan döner; dururken nefes alıp ağırlık aktarır; havada dönüşlere yatar, inişte dizleri çöker; baş nişan alınan yere bakar.

## Orman Kapşonu ve sargı

- **Orman Kapşonu:** envanterden giyilir ve çıkarılır. Giyiliyken devler seni %55 daha yakından fark eder (sıradan bir dev 130 m yerine 58 m'den), kovalayan dev de seni daha çabuk kaybeder. Bir deve kılıç savurursan ya da mızrak atarsan 4 saniye görünür olursun. Dev formunda işe yaramaz.
- **Sargı:** canın %60'ını doldurur. En çok 3 tane taşınır; `H` envanter kapalıyken de çalışır.
- **Kapşon** koyu yeşil ışıklı **Kapşon sandığından** çıkar. İlki kapının ötesindeki ilk ormanın kenarındadır; başka sandıklardan da nadiren çıkar. İkinci bir kapşon bulursan av puanına çevrilir. Giyince pelerinin rengi koyu yeşile döner ve başına kapşon gelir; armasızdır.
- **Sargılar** envantere girer; envanter doluysa hemen sarılır.
- HUD'da yetenek satırında sargı sayısı ve kapşon durumu (GİZLİ ya da GÖRÜNÜRSÜN) yazar.

## Isırık, dinlenen dev ve görsel yenilemeler

**Dev formunda bar:** bar artık zamanla değil **hareketle** yanar. Yerinde duran dev dinlenir: nefes alır, ensesinden buhar sızar, HUD'da "DİNLENİYOR" yazar ve bar azalmaz. Yürümek, koşmak, sıçramak ve atılmak barı eskisi gibi yakar; darbe almak da barı düşürür. Yumrukların bedeli yarıya indi (Öfke Devi'nde 3 yerine 1,5).

**Isırık (dev formunda `F`):** önündeki en yakın deve atılıp dişlerini geçirirsin. Tek hedefe yumruğun 2,6 katı, zırh delen hasar verir; 4 bar harcar, 2,5 saniyede bir kullanılır. Hedef ölürse 8 bar geri kazanırsın.

**Devlerin ısırığı:** düşman devler artık yalnızca vurup yakalamaz, ısırır da. Başını geri çekip çenesini sonuna kadar açar, sonra gövdesiyle ava atılır; çenenin açıldığını görünce yana kaç. Isırık yumruktan %40 sert vurur. Sürüngenler hep ısırır; diğer devler yerdeki avı üçte bir, dev formundaki oyuncuyu beşte iki olasılıkla ısırır. Beline göre yukarıdaysan ısıramaz.

**Karakter görünümü:**

- Pelerin tek parça değil, omuzdan menteşeli üç parça: hızlandıkça kalkar, dalga omuzdan uca doğru ilerler, dönüşlerde yana savrulur. Astarı koyu, eteğinde açık renk bir şerit var; göğüste pirinç tokayla tutturulur.
- Teçhizat: kalçalarda kınlar, bel hizasında kanca fırlatıcısı, uyluk kayışları, dizlikler, eldivenler, kemer tokası; kılıçların keskin ağzı parlar.
- İki yeni saç biçimi: at kuyruğu (Defne, Ece; koşarken savrulur) ve küt kesim (İlkim). Kaşlar saç renginde, yanaklarda hafif pembelik var.
- Tüm figürlerde (insanlar, devler, dev formları) **kenar ışığı**: siluetin kenarında ince bir parlama figürü arka plandan ayırır.
- Dev formları ısırırken ve dinlenirken başını ve çenesini oynatır.

**Efektler:**

- **Şok dalgaları:** ezme, tepinme, kükreme, patlama, kaya çarpması, kozanın kırılması, dönüşüm ve devrilen gövdelerin yere çarpışı zeminde genişleyip sönen bir halka bırakır.
- **Parçacıklar:** her parçacığın kendi boyutu var. Buhar ve toz yayıldıkça büyür, kıvılcım ve kan damlaları küçülerek söner.
- **Darbe parlaması:** vurulan dev bir an parlar.
- **Kılıç izi:** her savuruş havada soluk bir hilal bırakır; ağır darbede iz altın rengidir. Dev formunun yumruğu hedefe değince formun renginde bir darbe izi çıkar.
- **Isırık:** üstten ve alttan kapanan iki diş izi, kıvılcım ve kan; kendine özgü bir çene sesi.

## Tablette oynamak

Oyun dokunmatik ekranı kendiliğinden tanır: tablette ya da telefonda açınca ekran kontrolleri çıkar. Masaüstünde dokunmatik ekrana dokununca da açılırlar, fare hareket edince gizlenirler. Cihazı **yatay** tut; dik tutarken oyun durur ve "yatay çevir" uyarısı çıkar. Başlayınca tarayıcı izin veriyorsa tam ekrana geçilir.

| Dokunuş | Ne yapar |
| --- | --- |
| Ekranın sol tarafı | Parmağını koyduğun yerde sanal çubuk açılır: sürükleyerek yürü, sonuna kadar itince koşarsın (atlıyken dörtnala). |
| Ekranın sağ tarafı | Kaydırarak yönünü ve bakışını çevir. Nişangâh ekranın ortasındadır. |
| **KANCA / KILIÇ** (büyük tuş) | Nişangâh tutunacak bir yerdeyse "KANCA" yazar: basılı tuttukça çekilirsin, bırakınca kanca kopar. Değilse kılıç savurur. Yakalanınca "KES" olur, seri bas. |
| **ZIPLA** | Zıpla; kancadayken "FIRLA", atlıyken "İN", yakalanınca "GAZ" olur. |
| **MIZRAK**, sınıf yeteneği, **KOZA** | Patlar mızrak, sınıf yeteneği, billur koza. Bekleme süresi tuşun üstünde sayılır. |
| **AÇ / KONUŞ / BİN / İN** | Yalnızca bir kutunun, kişinin ya da atın yanındayken çıkar. |
| **DÖNÜŞ**, **ÇARK**, **SARGI**, **AT** | Dönüşme, dev çarkı (dokun: seç · sürükle: gücünü aktar), sargı sarma, atı çağırma; işe yaradıklarında görünürler. |
| Dev formunda | Tuşlar formun güçlerine (yumruk, iki güç, ezme), **ISIRIK** ve **ÇIK** tuşlarına döner; bar yetmeyen güç soluk görünür. Aktarılmış güçler ekranın altında yazar: adına dokununca o devin güçlerine geçilir. |
| **ENVANTER**, **❚❚** | Sağ üstte: eşya şeridini aç, duraklat. |
| Harita | Sağ üstteki haritaya dokununca geniş görünüme geçer, tekrar dokununca yakına döner. |
| Pencereler | Telsiz satırına dokununca sonraki satıra geçilir; Nuran'ın tezgâhında satırlara dokunarak seçilir, **KAPAT** ile kapanır. |

Dokunmatikte görev ve bildirim yazılarındaki klavye tuşları ekran tuşlarının adlarıyla yazılır ("Q ile fırlat" yerine "MIZRAK tuşuyla fırlat"). Tablette çözünürlük ve gölge kalitesi biraz düşürülür; oyun uygulama değiştirilince ya da ekran kilitlenince duraklar. Dokunmatik düzeni masaüstünde denemek için adrese `?touch` ekle.

## Efektler ve sesler

- **Kesip geçme:** öldürücü ense kesiğinde çapraz iki kılıç izi parlar, kan gidiş yönüne fışkırır ve zaman kısa süre yavaşlar. Ne kadar hızlı geçersen iz o kadar büyür; yüksek hızda yol boyunca beyaz bir iz ve kısa bir parlama eklenir. Dev formundaki öldürmelerde formun renginde tek büyük darbe izi çıkar.
- **Yerde ölüm:** yere düşmüş dev ensesinden vurulunca gövdesi kasılıp yaylanır, kolları bacakları çırpınır, sonra yığılır; ensesinden buhar sütunu fışkırır.
- **Dev sesleri:** her devin kendi sesi vardır ve boyu büyüdükçe kalınlaşır. Çoğu iniltiyle ya da hırıltıyla seslenir; yaklaşık üçte biri tuhaf sesler çıkarır (kıkırtı, gurultu, üç notalı mırıltı). Seni fark edince, saldırmadan önce, bacağı kesilince ve ölürken ayrı sesler duyulur; büyük devlerin adımları yaklaştıkça işitilir. Sesler uzaklığa göre kısılır ve geldikleri yandan duyulur.
- **Müzik ve ortam:** devler kovalamaya başlayınca savaş davulu girer, yoğunluk arttıkça üst davul ve bas eklenir; bölüm sonu devinde ve yakalandığında en üst düzeye çıkar. Rüzgâr sesi hızınla birlikte yükselir. Art arda öldürmelerde zafer akoru her seferinde yarım ses tizleşir.
- Tüm sesler tarayıcıda sentezlenir; ses dosyası yoktur.

## Geliştirme

- `src/data/config.ts` — denge sayıları; `src/data/titans.ts` — dev formları (boy, hız, güçler, bar bedelleri).
- `src/enemies/humanoid.ts` — eklemli karakter modeli; `src/enemies/anatomy.ts` — gövde, yüz, el ve ayakların biçimi; `src/core/sculpt.ts` — bu biçimleri tek parça yüzeye çeviren yontma aracı; `src/systems/gait.ts` — yürüme ve koşma eğrileri.
- `src/core/paint.ts` — kodla çizilen dokular (çimen, taş, cephe, kiremit, deri, duman…); `src/core/masonry.ts` — yapı malzemeleri; `src/core/jobs.ts` ve `worker.ts` — yontma ve doku çizimini arka planda yapan iş sırası.
- `src/world/` arazi, surlar, orman, harabeler, kutular, ikmal noktaları, dev üretici; dünyanın yerleşimi (sur yayları, kapılar, kasabalar, köyler, çarpışma) saf ve testli olarak `src/world/layout.ts` içinde · `src/player/` oyuncu, kanca, at, dev formu · `src/enemies/` devler · `src/systems/` saf oyun mantığı (testli) · `src/ui/` HUD, menü, mini harita, dokunmatik kontroller (`touch.ts`; düzen kuralları `src/systems/touchLayout.ts`).
- `?debug` parametresi: `1` barı doldur, `2` her türden iğne ver, `3` Demir Sur'a ışınlan, `4` dev üret, `5` XP ver; `window.__game` konsoldan erişilir.

## Büyük Baskınlar

Oyunda `O` tuşuyla (dokunmatikte **⚔ BASKINLAR** düğmesiyle) Büyük Baskınlar sayfası açılır. Rakamla baskın başlatılır, `6` ile sandık açılır, `7` ile sürmekte olan baskından çekilinir.

| # | Baskın | Zorluk | Ne olur |
|---|--------|--------|---------|
| 1 | Sürü Baskını | En kolay | Taç Suru'nun içine üç sürü art arda girer, her sürüde 2–3 dev var. |
| 2 | Kız Dev Baskını | Kolay | Taç Suru'nun içinde geçer. Kız Dev'in canı yarıya inince sura tırmanır (orada hasar almaz), Hücum Devi gelir; o düşünce Kız Dev surdan inip yarı canla dövüşe döner. |
| 3 | Zırhlı Dev Baskını | Orta | Gemi bir gölden geçip karşı kıyıdaki yeşil ışığa yol alır; önce sıradan devler, sonra Zırhlı Dev gemiye saldırır. Gemi batarsa kaybedilir. |
| 4 | Muazzam Dev Baskını | Zor | Kalkan Suru'nun tepesinden toplarla dövülür; canı yarıya inince dev barı dolar ve deve dönüşülür. Sur yıkılırsa kaybedilir. |
| 5 | Hücum Devi Baskını | En zor | Taç Suru'nun içinde, olağanın beş katı canlı Hücum Devi'yle dövüşülür. |

**Baskın açılışları:** Dokuz baskının her biri kendi kısa sahnesiyle açılır, sonra bir kaçış gelir: tehlike hangi yandan gelirse ekranda o harf parlar. `A` sola kaçar, `S` altından kayar, `D` sağa kaçar; dokunmatikte harfe dokunulur. Yanlış ya da geç basmak can götürür ama seni öldürmez. Kaçış bitince dövüş başlar. `Esc` (dokunmatikte **GEÇ**) açılışı atlar.

- **Kız Dev:** bir asker sana elini uzatır; eski sarnıcın tüneline kaçarsın, asker ardında Kız Dev'e dönüşür. Elleri duvarlardan ve tavandan, beklemediğin yerlerden çıkar.
- **Öbürleri:** sürü kapıdan dalar, Zırhlı Dev'in gemisine iskeleden koşulur, Muazzam Dev surun ardında belirir, Hücum Devi caddede kovalar; köy ve sur savunmalarının da kendi sahneleri vardır.
- Kurallar: `src/systems/escape.ts`, sahneler: `src/data/intros.ts`, oynatan: `src/world/intro/`.

**Havadaki oyuncu:** 24 m ve üstü devler (Muazzam Dev gibi) ellerini başlarının üstüne kaldırıp havadaki avcıya vurmaz.

- Sürülerdeki sıradan devler dışındaki baskın devleri aşırı güçlüdür (olağanın 2,5–5 katı can, 1,4–1,8 katı vuruş). Üç kez düşen baskını kaybeder.
- Puan: %40 bitirmek, %35 hız (hedef süreye göre), %25 korunan şeyin (gemi, sur) sağlamlığı; her düşüş %12 götürür.
- Derece (S, A, B, C) av puanı ve XP ödülünü belirler; S üç, A iki, B ve C bir sandık verir.
- Sandıklar (tahta, demir, altın) baskının zorluğuna göre gelir; içinden patlar mızrak, sargı, işaret fişeği, av puanı ve dev iğnesi çıkar. Altın sandıktan iğne mutlaka çıkar.
- Devler ölürken artık kimi zaman sırtüstü, kimi zaman yana yatarak devrilir.

## Yeni dövüş hareketleri

- **Kapaklanma:** 5,5 m ve üstü devler, yaya oyuncu kollarının erişiminin biraz ötesindeyken öne doğru kapaklanır; altında kalan ağır hasar alır. Dev yaklaşık 3 saniye yerde kalır, ensesi açıktadır.
- **Tüfek (`N`):** kılıçla tüfek arasında geçilir. Sol tık nişan çizgisindeki deve ateş eder (dev yoksa kanca atar): arkadan ense öldürür, önden göz kör eder, gövde kısa süre sersemletir. 12 mermi; kılıç yenilenen her yerde dolar.
- **İpli yıldırım mızrağı (`Q`):** mızrak deve ya da yere saplanır, ipi oyuncuda kalır. `Q`'ya yeniden basınca pim çekilir ve patlar; 7 saniye beklenirse, ip 110 m'den fazla gerilirse ya da dev ölürse kendiliğinden patlar.
- **Yumrukla yere serme:** dev formunda her yumruk %40 olasılıkla, seri sonu yumruğu her zaman devi 3 saniye yere serer.
- **Ağza alma:** Hücum Devi formunda `F` basılı tutulursa ağza sığan dev zarar görmeden dişlerin arasında taşınır; tuş bırakılınca fırlatılır.
- **Canavar Dev:** kükreyince yakındaki dönüşebilen köylüler 60 saniyeliğine deve dönüşüp müttefik olur ve gösterilen deve saldırır. Sura dayanıp `Space` basılı tutulursa surun üstüne tırmanır.
- **Koruyucu Dev'in muazzam formu:** Büyük Yürüyüş'te canı yarıya inince uzun gövdesi kemik tozuna döner ve yerinde 100 m'lik, beyaz saçlı bir Muazzam Dev yükselir: daha yavaş yürür, daha sert vurur, surları yıkabilir; kalan canı ve ense kesikleri bitince yürüyüş kazanılır.

## Özellikler sayfası (`U`)

Av puanıyla açılan geniş sayfa: teknikler, soğukkanlılık ve kostümler. Rakamla ya da tıklayarak alınır/seçilir; alınan teknikler ekranın altındaki barda görünür. `Y` seçili tekniği kullanır, `L` sıradakine geçer.

| # | Teknik | ◆ | Gaz | Kılıç | Ne yapar |
|---|--------|---|-----|-------|----------|
| 1 | İleri Kesiş | 300 | 14 | 2 | Bakılan yöne atılır, yoldaki devlerin ensesini ya da bacağını keser |
| 2 | Sırt Kancası | 250 | 1 | 0 | Kanca devin sırtına saplanır ve tuş bırakılsa da kalır (`Space`: bırak) |
| 3 | Çifte Kesik | 400 | 0 | 3 | Yakındaki enseye zırh delen çift kesik |
| 4 | Gaz Fırlatması | 200 | 16 | 0 | Göğe doğru fırlatır |
| 5 | Sessiz Süzülüş | 350 | 2 | 0 | 8 sn devler ancak dibindeyken fark eder |
| 6 | Bıçak Fırlatma | 300 | 0 | 4 | Nişandaki devi kör eder |
| 7 | Kasırga | 600 | 10 | 3 | Çevredeki devlerin bacağını keser, yere serer |
| 8 | Yedek Tüp | 250 | 0 | 0 | Gazın üçte birini doldurur |

- **Soğukkanlılık (`9`, ◆ 120):** devler yaklaştıkça yaya avcının ekranı titrer (yakın ve iri dev daha çok); alınınca titreme durur.
- **Kostümler (`0` ya da tıkla):** Özgün, Gece Nöbeti, Kar Öncüsü, Orman İzcisi, Kızıl Sancak, Mor Şafak, Altın Kanat. Pelerin ve üstlük rengini değiştirir; alınan kostümler arasında ücretsiz geçilir.

## Denge ve dünya ayarları

- **Tüfek:** 24 mermi, atış aralığı 0,32 sn, menzil 230 m; tık basılı tutulursa seri ateş eder. Gövdeye isabet can götürür ve sersemletir; ense ve göz için nişan payı geniştir.
- **Çift kanca (`G`):** iki halat da gerginken avcıyı bakılan yöne iter; en yüksek hız 1,4 katına çıkar.
- **Dev boyları:** sıradan devler 3–15 m; iri doğanlar daha seyrek ve en çok 1,5 kat. Oyuncu dev formundayken doğan anormal devler 1,8 kat iridir.
- **İri devlerin görüşü:** 12 m ve üstü sıradan devler uzağı %60 oranında görür; yaya avı gözünün önündeki açının dışındaysa ancak yakınındayken sezer.
- **Koruyucu Dev'in ikinci formu:** 100 m boyunda, beyaz saçlı bir Muazzam Dev.
- **Evler** taban olarak %12, boy olarak %30 iridir. **Sınır ormanı** sık kuşağında ve haritanın dışında 80–130 m'lik dev ağaçlardan oluşur.

## Ara sahneler, takla ve dev huyları

- **Ara sahneler:** her sezon (ve son görev) açılırken kısa bir "film" oynar: üstte ve altta siyah şerit, kamera surların ve ovanın üstünde süzülür, altta anlatıcının yazısı görünür. `Enter` sıradaki çekime geçer, `Esc` sahneyi atlar. Hepsi oyunun kendi hikâyesidir.
- **Takla:** 0,7 saniyeden uzun havada kalıp hızla inen avcı yere değince takla atar ve hızını korur.
- **Yeni türler:** Dağ Yarması (16–20 m, ağır ve dayanıklı; yere sermek için iki bacak kesiği) ve Obur (9–12 m, şiş göbekli).
- **Görünüş:** devlerin saçı kara, kahve, kumral, kır ya da sarı olabilir; bir bölümü sakallıdır (kel ve sakallı olanlar da var).
- **Huylar:** kimi dev önce yürüyerek gelir, yaklaşınca koşar; kimi doğrudan koşar; kimi hep ağır, kimi hep çeviktir. Bazıları oturarak bekler, avını fark edince kalkar.
- **Kükreme:** dev kükreyişleri daha gür; Canavar Dev'inki en gür ve yankılı olanıdır.
- **Kapılar:** devler artık Taç Suru'nun 40 m açığındaki görünmez çizgide durmaz; surun dibine, kapı kemerinin ağzına kadar gelir.

## Kapılar, talim ve yetenekler

- **Kapı kanatları:** Taç Suru'nun dört kapısında ve kapı kasabalarının dış kapılarında demir kuşaklı kanat var. Yanındaki kırmızı düğmeye `E` ile basınca kalkar; uzaklaşınca kendiliğinden iner. Kapalı kanattan dev de geçemez. Sefer ve baskın sırasında kapılar açık tutulur.
- **E tuşu:** yakında etkileşecek bir şey (düğme, sandık, at, top) yoksa sıradaki tekniği seçer. `L` artık kullanılmıyor.
- **Talim:** hikâye, şehrin caddesine dikilmiş üç tahta dev maketiyle başlar. Talim bitene kadar Serbest Av ve Baskınlar (`O`) kilitlidir.
- **Dev tavırları:** kimi dev uysaldır, dokunulmadıkça saldırmaz; kimi uzaktan yalnızca izler; oturanların bir bölümü sırtüstü yatar.
- **Karakter yetenekleri:** Kuzey'in göze inen keskin kesiği ense kesiği sayılır. Defne Kızıl Atkı'yla doğar; atkı takılıyken daha hızlıdır, kancası daha sert çeker ve 5 saniyede bir gelen darbeden kendiliğinden sıyrılır; Çelik Soyu'ndandır. Zeren'in Gölge Devi sıradan devleri iki yumrukta öldürür.
- **Uyanış:** Çelik Soyu uyanınca ekranın kenarları kararır, altta kalan süreyi gösteren bar belirir.
- **Gözsüz:** 18–23 m boyunda, göz çukurlarını deri örtmüş dev. Göremez; yalnızca dibine gireni sezer, gözleri kesilemez. Orta ve dış halkada, hikâyenin üçüncü, dördüncü ve final sezonu görevlerinde çıkar.
- **Sırıtkan yüz:** sıradan devlerin bir bölümü kulaktan kulağa sırıtır.
- **Teknik talimi:** talim, maketlerden önce dört tekniği sırayla öğretir (Gaz Fırlatması, Sessiz Süzülüş, İleri Kesiş, Kasırga). O adımda teknik ödünç verilir: `Y` bedelsiz ve beklemesiz çalışır.
- **Dev çarkı:** `Tab` çarkı açar, oyun o sırada durur. Dönüşebileceğin her dev baş harfiyle çemberde durur; harfe tıklayınca ya da numarasına basınca seçilir, `T` seçili deve dönüştürür. Çark, elindeki dev sayısı arttıkça büyür.
- **Güç aktarma:** çarkta bir devi sol ya da sağ tıkla tutup öbürünün üstüne bırakırsan güçleri ona geçer; veren dev bir şey yitirmez. Alan deve dönüşünce `Tab` ile güçler arasında geçersin: `Q`, `E` ve (o devde açıksa) `X` seçili devin güçleri olur, her takımın beklemesi ayrı işler. Hücum Ruhu, ağza alma, enseye atlama ve uçuş da geçer; ağır gövdeler uçamaz. Taşınan her güç darbeleri %8 sertleştirir, dayanıklı devin gücü deriyi de kalınlaştırır. Bir dev en çok üç güç taşır; bir devi çarkın ortasına bırakınca aldıklarını geri verir. Aktarmalar kayda yazılır.
- **Avcılar:** Öncü Birliği'nden üç avcı yanında koşar; yakındaki devlerin ensesine manevra teçhizatıyla dalar, yarı yarıya keserler. Görev devlerine, bölüm sonu devlerine ve maketlere dokunmazlar.
- **Karşı birlik:** dev formundayken ara sıra iki avcı ensene gelir, her biri dört kez vurup çekilir; yumruk ya da tekmeyle savrulurlar.
- **Dev formunda insanlar:** dev yumruğu köylüleri ezer; gizli dönüşümcü o anda deve dönüşür. `F` yakındaki insanı yer: dev barı dolar, yenen dönüşümcüyse iğnesi sana geçer.
- **Sakatlanma:** dev formunda alınan darbe ayağını koparabilir (30 sn sonra yeniden çıkar; o sürede koşu ve sıçrama yok) ya da gözlerini vurabilir (10 sn ekranın bölümleri kararır). Bacağı kesilen devin ayağı da kopar, kalkarken yeniden çıkar.
- **İri devler:** 16 m ve üstü devler avcıyı eline alıp havada tutmaz.
- **Dev yetenek satırı:** dev formunda ekranın altında ortalı ve tamamı görünür durur.

## Dev kostümleri

Özellikler sayfasının (`U`) en altında. Önce **Dev Kostüm Paketi** (◆ 600) açılır (sayfa açıkken `P` ya da karta tıkla); sonra kostümler tek tek alınır. Kostüm yalnızca görünüşü değiştirir; karta yeniden tıklamak çıkarır. Değişiklik bir sonraki dönüşümde görünür.

| Form | Kostüm |
|---|---|
| Hücum Devi | Goblin, Bıyıklı |
| Kız Dev | Kurt |
| Muazzam Dev | İş Adamı |
| Dağ Devi | Patron |
| Öfke Devi | Şövalye |
| Zırhlı Dev | Altın Zırh |
| Canavar Dev | Kar Canavarı |
| Kaya Devi | İskelet |
| Buz Devi | Gece |
| Fırtına Devi | Korsan |
| Zirve Devi | Yeti |
| Işın Devi | Güneş |
| Gölge Devi | Ninja |
| Örs Devi | Kor Zırh |
| Şimşek Devi | Kedi |
| Mancınık Devi | Oduncu |
| Şafak Devi | Sabah Yıldızı |
| Toslayan Devi | Boğa |
| Uzunkol Devi | Palyaço |
| Anormal Dev | Zombi |
| Pençe Devi | Kaplan |
| Kristal Dev | Yakut |
| Taşıyıcı Dev | Postacı |
| Kapan Devi | Çelik Kapan |
| Kanat Devi | Kızıl Kanat |
| Ulu Dev | Altın Saçlı |
| Saf Dev | Köylü |
| Trol Dev | Soytarı |

## Şansla çıkan özel görünüşler

Bunlar parayla alınmaz ve listeden seçilmez. Her dönüşümde zar atılır: Nadir %12, Destansı %6, Efsane %2,5 (her görünüş için ayrı). Dev özel görünüşle çıkarsa ekranda adı yazılır; o sırada `L`'ye basarsan görünüş kalıcı olarak senin olur. Sonra Dev Güçleri sayfasından giyer, her dönüşümde onunla çıkarsın. Almadıkların sayfada **ŞANSLA ÇIKAR** diye durur. Görünüş gücü değiştirmez, bazıları devi biraz büyütür ya da küçültür.

En çok çeşit Pençe Devi'ndedir: Kemik Çene, Bataklık, Gece Avcısı, Alev Yele, Buz Diş, Altın Çene, Yaşlı Pençe. Öbür formların her birinde en az bir tane vardır. Kurallar ve liste: `src/data/rareSkins.ts`.

## Dev Güçleri sayfası (`L`) ve ustalık

Her devin ustalığı ayrıdır. O devle ısırdıkça (+10), ense atlayışı tutturdukça (+12), dev öldürdükçe (+12), güç kullandıkça (+5), tekme (+3) ve yumruk (+2) attıkça puanı dolar; yenilmiş bir dönüşümcüyü yemek +60 verir. Her seviye (en çok 15) o devin darbelerini %3 sertleştirir ve bir güç puanı kazandırır.

| Tuş | Güç | Puan | Ne yapar |
|---|---|---|---|
| `1` | Özel Güç | 2 | Formun kendine özgü üçüncü gücü (`X`) |
| `2` | Sert Darbe | 1 | Yumruk, tekme, ısırık ve ezme %15 sert |
| `3` / `4` | Q / E Ustalığı | 2 | O güç %35 kuvvetli, beklemesi %30 kısa (önce Sert Darbe) |
| `5` | Kalın Deri | 2 | Gelen darbeler barı %20 az azaltır |
| `6` | Uzun Soluk | 3 | Bar %22 yavaş biter (önce Kalın Deri) |

`9` ve `0` önceki ve sonraki deve geçer; sekmelere ve satırlara tıklanır. Formların `Q` ve `E` güçleri baştan açıktır.

**Boylar:** Her devin kendi boy aralığı vardır ve aynı dev her seferinde biraz başka boyda çıkar. İri çıkan sert vurur ama ağırdır, ufak çıkan çeviktir (`src/data/formTraits.ts`).

**Güç yeme:** Yenilen dönüşümcüyü ya da Canavar, Zırhlı, Muazzam, Dağ ve Ulu Dev patronlarını gövdeleri erimeden dev formunda `F` ile yersen o form kalıcı olarak senin olur: bar dolunca iğnesiz seçilir (`Tab`).

## Çene devleri ve Ulu Dev

| Dev | Boy | Sahibi (◆ · Sv) | Özelliği |
|---|---|---|---|
| **Kapan Devi** | 11 m | Tuna (13200 · 15) | Yerde deli gibi koşan çene anormali |
| **Kanat Devi** | 12 m | Şahin (17500 · 18) | Yarasa kanatlı uçan anormal. `Space` basılı: yükselir, bırakınca süzülür; `G` kanatları kapatıp dalar |
| **Trol Dev** | 13 m | Efe (15000 · 17) | Sivri kulaklı, yeleli. Çok hızlı koşar ve tokat atar; `X` ile ağacı mızrak gibi fırlatır (**Kütük Mızrağı**) |
| **Ulu Dev** | 85 m | Ural (27000 · 22) | Uzun saçlı, sakallı; yıkıcıların en büyüğü |

**Nişanlı ense atlayışı:** Pençe, Kapan ve Kanat Devi'nde baktığın devin ensesinde ya da yerde kırmızı bir imleç belirir (12–95 m). `Space` oraya atlar, tepeden enseye iner ve %50 tutturur. Tutmazsa savrulursun. Kurallar: `src/systems/napeLeap.ts`.

**Sur kırma sahnesi:** Muazzam, Dağ ve Ulu Dev (baskınlardaki de) suru yıkarken önce iki elini sura dayayıp bastırır (taş kırıntıları dökülür), sonra bacağını geriye gerer ve tekmeyi indirir. Hem senin formunda (`V`) hem düşman devlerde aynıdır (`src/systems/wallScene.ts`).

## Fareyle alışveriş

Özellikler (`U`), Baskınlar (`O`), Beceriler (`K`), dev çarkı (`Tab`) ve konuşma sayfaları açılınca fare kilidi bırakılır ve imleç görünür: satırlara ve kartlara tıklayarak alınır, fare tekerleğiyle kaydırılır. Sayfa kapanınca fare yeniden oyuna kilitlenir.

## Dev formuna saldırı kuralı

Devler yalnızca **Hücum Devi**'ne kendiliğinden saldırır. Başka bir forma dönüştüğünde sıradan devler sana dokunmaz; ama vurduğun dev karşılık verir, bölüm sonu devleri, görev devleri ve baskın devleri de her forma saldırır.

## Görüntü kalitesi

Oyun ekranın tam çözünürlüğüne (2 kata) kadar net çizilir. Kare süresi uzayıp oyun takılmaya başlarsa çözünürlük kendiliğinden düşer, akıcılık geri gelir; takıldığı düzeye bir daha çıkmaz. Yer, sur ve ev dokuları eğik açıdan bakınca da net kalır.

Güneş gölgesi masaüstünde oyuncunun 200 m çevresini kapsar (önceden 110 m): uzaktaki devler, ağaçlar ve evler de gölge düşürür.

- **Doğa:** ağaçların dalları ve yaprakları vardır, rüzgârda sallanır; çimen öbekleri, başaklı otlar ve çiçekler bölge bölge değişir, rüzgâr çayırın üstünden dalga dalga geçer. Hava uzakta puslanır, güneşe bakarken ısınır. Göldeki su dalgalanır, gökyüzünü yansıtır.
- **Yapılar:** sur, ev, çatı, kaldırım ve tahtaların kabartması vardır; ışık yandan gelince taşların arası gölgelenir. Duvarlarda yağmur izi, yosun ve sıvası dökülmüş yerler görülür. Baskındaki yıkık evler örme taştır, duvar derzlerinden kırılır.
- **Gövdeler:** insanlar ve devler tek parça yontulur, eklemleri kırılmadan bükülür. Canavar Dev'in kürkü, oyuncunun savrulan bir pelerini vardır.
- **Hareket:** adım boyu hıza bağlıdır, ayak yerde kaymaz; kalça, bel, omuz ve ayak bileği ayrı ayrı çalışır. Oyuncu, devler, dönüştüğün formlar, askerler ve köylüler aynı yürüyüşü kullanır. Köylüler çekiç sallar, çapa yapar, süpürür, kasayı iki elle taşır.
- **Efektler:** duman ve toz güneşten ışık alır; patlamada alev, duman, taş parçası ve şok halkası birlikte çıkar. Yıldırım dallanır, yerde çatlak, yanık ve kan izi kalır; kılıç ve kancanın ardında iz akar.
- **Hız:** gövdeler ve dokular arka planda hazırlanır, yeni bir dev doğarken oyun beklemez. Telefon ve tablette ağaç ve gövde ayrıntısı daha azdır.

## Taş Sur Baskını

Baskınlar sayfasındaki dördüncü baskın, Demir Suru'nun içinde geçer.

1. **Temizlik:** delik deşik yıkık evlerin arasında 8 sıradan, 2 anormal dev belirir; askerlerin de onlara dalar.
2. **İhanet:** hepsi ölünce askerlerinden biri kendini ısırıp surdan uzun bir Muazzam Dev'e dönüşür ve sura yürür. Surdaki topun başına geçersin.
3. **Elle nişan:** bu baskında top deve kilitlenmez, gülle yön düzeltmez, düşeceği yer ve yörünge gösterilmez; yalnızca nişangâh vardır ve namlu ağır döner. Göğse inen gülle devin canından %7, başka yere inen %1,2 götürür.
4. **Göz atışı:** devin canı yarıya inince tetiği çek: gülle gözüne gider, kamera ardından izler.
5. **Yumruk dövüşü:** dev suru bırakır; ayaklarının dibine inersin, dev barın dolar (formun yoksa Öfke Devi iğnesi verilir). Yumruk ve tekmeyle bitir.

Yıkık evlerin duvarları tek tek tuğladır: bir darbe yalnızca değdiği yeri söker, güçlü darbe daha büyük delik açar. Yaya hâlde tuğlalardan geçemezsin, deliklerden geçersin; devler ve dev formu yürürken önündeki tuğlaları devirir.

## Askerler ve dev gücü

Dev formundayken kendi askerlerini de yumrukla öldürebilirsin. Aralarından biri gizli dev gücü taşır: vurulunca o deve dönüşür. Onu yenip gövdesini F ile yersen gücü (iğnesi) sana geçer. Eksilen askerlerin yerine 45 sn sonra yenileri gelir.

## Devlerin hareketleri

- **İnsansı yürüyüş:** savrulan bacağın dizi bükülür, yere basan bacak düz kalır; öne giden kolun dirseği kapanır, gövde hıza göre öne eğilir, dönerken dönüşün içine yatar.
- **Dururken:** nefes alır, ağırlığını bir bacaktan öbürüne verir.
- **Etrafına bakma:** dolaşan dev ara sıra durur, başını iki yana çevirip bakınır, sonra çoğu kez yerinde dönüp arkasına yürür.
- **Tepinme:** dev olduğu yerde 2-4 kez zıplar; her inişte yer sarsılır, toz kalkar. Avı başının üstünde ulaşamayacağı yerdeyse altında tepinir; dibindeki yaya avcı inişten hasar alır. Ağır devler, sürüngenler ve maketler tepinmez.
- **Dönüştüğün dev de böyle yürür:** yürürken dizleri ve dirsekleri bükülür, her adımda gövdesi inip kalkar, omuzları kalçasının tersine döner. Koşarken öne eğilir, kollarını bükerek pompalar, topukları daha çok kalkar. Dururken ağırlığını bir bacaktan öbürüne verir ve çevresine bakınır; yere inince dizleriyle karşılar. Yumruk, tekme, ısırık, gard, atılım ve kükreme sırasında bu hareketler devreye girmez; dört ayaklı formlar eski yürüyüşünü korur.

