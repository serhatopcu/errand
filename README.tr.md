# Errand

**Claude Code gerçek Chrome tarayıcını kullansın: dizüstündeki yan panelden ya da sunucunda çalışan Claude Code'dan.**

[English](README.md)

![Claude en ucuz meşe sandalyeyi sepete ekliyor; Errand yan paneli her adımı gösteriyor](docs/hero.png)

> **API anahtarı gerekmez.** Errand, zaten sahip olduğun Claude aboneliğiyle (Pro, Max, Team), kendi bilgisayarındaki Claude Code üzerinden çalışır. Kullanım başına ücret yok.

Errand bir Chrome eklentisi ve küçük bir yerel köprüden oluşur. Tarayıcının yan panelinden Claude'a bir iş verirsin; sayfayı okur, tıklar, yazar ve sonucu söyler. Bunu yaparken sayfada görünür bir imleç ve bir Durdur düğmesi vardır. Arka planda kendi bilgisayarındaki resmi `claude` komutunu çalıştırır, yani orada Claude Code hangi hesapla giriş yapmışsa onunla çalışır.

Farkı, **sunucundan da** çalışması. Uzaktaki bir makinedeki Claude Code, her yere giriş yapmış olduğun dizüstündeki tarayıcına iş verebilir ve sonucu geri alır. Aynı panelden o sunucuda çalışan Claude Code oturumlarını izleyip onlara yazabilirsin.

> Anthropic ile bağlantılı değildir, Anthropic tarafından onaylanmamıştır. Claude, Anthropic'in ticari markasıdır.

## Ne yapar

### 1. Yan panelde tarayıcı ajanı

Paneli aç (**⌘⇧E** / **Ctrl+Shift+E**), işi yaz, olmasını izle.

- Gerçek tıklama, yazma, tuş, kaydırma, sürükleme, ekran görüntüsü.
- Sayfayı bir insan gibi okur: öğe haritası, doğal dille arama, form doldurma, sayfa metni, konsol ve ağ kayıtları.
- Her tıklamada imleç oraya gider, Claude çalışırken sekme parlar. Bunlar Claude'un gördüğü ekran görüntülerine girmez.
- Çalıştığı sekmeler turuncu **Agent** sekme grubunda toplanır; sayfadaki **Durdur** düğmesi işi bitirir.
- **Sor** kipi (varsayılan) her yeni sitede izin ister: bir kez, bu sitede her zaman ya da reddet.
- Varsayılan olarak **her sekmede ayrı sohbet**; istersen tüm sekmelerde tek sohbet (Ayarlar → Sohbetler). Ajanın görev sırasında açtığı sekme o görevin sohbetinde kalır.
- **Sohbet geçmişi**: eski bir sohbeti açıp kaldığın yerden devam edersin; Claude öncesini hatırlar. Geçmiş yalnızca senin bilgisayarında saklanır.
- **Bilgisayardaki dosyalar**: bir tabloyu ya da özeti dosyaya kaydeder, bir belgedeki bilgilerle form doldurur, bir dosyayı web formuna yükler. Varsayılan olarak yalnızca `~/Documents/Errand` içinde ve her seferinde onayınla; ayarlardan klasörleri ve sorup sormayacağını seçersin. Bu klasörlerin dışı ve bir siteye dosya yüklemek her zaman onay ister. Komut çalıştırma yetkisi yok.
- **Beceriler (skills)**: istek uyduğunda Claude'un izlediği kayıtlı talimatlar; örneğin satıcı panelinde siparişler nasıl kontrol edilir, neye asla basılmaz. Ayarlardan yazarsın, kendi Claude Code becerilerini içe aktarırsın ya da bir işi Claude'a gösterdikten sonra *"bunu beceri olarak kaydet"* dersin (metni sen onaylarsın). Kabuk gerektiren beceriler burada çalışmaz.
- Mesaj kutusunda model ve düşünme düzeyi seçimi (Fable / Opus / Sonnet / Haiku; Düşük'ten En yüksek'e), görsel yapıştırma ve 12 dilde arayüz (Türkçe, English, Deutsch, Français, 한국어, 日本語, Español, Italiano, हिन्दी, Português, Bahasa Indonesia).

### 2. Sunucun tarayıcına iş verir

Sunucundaki Claude Code'a `errand` aracı eklenir. İşi düz cümleyle anlatır; tarayıcının yanındaki ajan işi yapar ve cevabı, attığı adımları ve son ekran görüntüsünü geri gönderir.

![Sunucudaki Claude Code errand'ı çağırıyor; dizüstündeki Chrome'da sandalye sepete ekleniyor](docs/handoff.png)

Sunucudaki ajanın yalnızca senin tarayıcının ulaşabildiği bir şeye ihtiyacı olduğunda işe yarar: giriş yaptığın bir site, şirket girişi arkasındaki bir panel, sunucu IP'lerini engelleyen bir sayfa.

#### Örnek: bilgisayar başında değilken

Bir e-ticaret işin var. Siparişleri işleyen sistem sunucunda; pazaryeri satıcı panelin evdeki Chrome'da açık. Dışarıdasın, elinde telefon.

1. Claude uygulamasından sunucundaki Claude Code oturumuna yazıyorsun (Anthropic'in [Remote Control](https://code.claude.com/docs/en/remote-control) özelliği; oturumda bir kez `/rc` demek yeterli): *"Pazaryerindeki bugünkü yeni siparişleri kontrol et, sistemdekilerle karşılaştır, eksikleri işle."*
2. Sunucudaki Claude kendi kısmını yapar: sipariş sistemi, veritabanı, senkronizasyon.
3. Yalnızca tarayıcının yapabileceği kısım için `errand`'ı çağırır. Evdeki, satıcı paneline zaten giriş yapmış Chrome sipariş sayfasını açar, okur, listeyi ve ekran görüntüsünü geri yollar.
4. Sonuç telefonuna gelir: *"12 yeni sipariş; 11'i sistemde vardı, 1'i eksikti, ekledim."*

Tek sohbet, iki makine. Bunun için hazırlanması gerekenler:
- **Siteye önceden izin ver** ("Bu sitede her zaman"). Yoksa izin sorusu evdeki bilgisayarda çıkar ve görev bekler.
- **Riskli adımlar sana döner.** Tarayıcı ajanı onaylama, iptal, ödeme ya da mesaj göndermeden önce sorar. Bu soru görevin cevabı olarak sunucuya döner, sunucudaki Claude da sana iletir.
- **Bilgisayar uyumasın** (ekran kilitlenebilir, uyku olmasın), Chrome açık kalsın.
- **Oturumlar düşebilir.** Site yeniden giriş ya da kod isterse ajan durur ve haber verir; şifre yazmaz.
- **API varsa önce API.** Tarayıcı, API'nin vermediği yerler için: panel mesajları, kampanya ekranları, raporlar, kanıt olarak ekran görüntüsü.

Anthropic'in Chrome entegrasyonu Claude Code ile Chrome'un aynı makinede olmasını gerektirir; uzaktan kullanım isteği "planlanmıyor" diye kapatıldı ([anthropics/claude-code#15450](https://github.com/anthropics/claude-code/issues/15450)).

### 3. Panelden sunucu oturumlarına yaz

<img src="docs/server-view.png" alt="Panelin sunucu görünümü, sunucudaki bir Claude Code oturumunu gösteriyor" width="380" align="right">

**Menü → Terminal oturumları** sunucundaki tmux oturumlarını listeler. Birini seçince ekranını birkaç saniyede bir yenilenerek görürsün ve ona yazabilirsin. Çok satırlı mesaj Claude Code'a tek parça gider ve Enter'la gönderilir. **Esc** Claude'u işin ortasında durdurur, **Enter** bekleyen bir soruyu cevaplar.

Böylece döngü iki yönlü kapanır: sunucun tarayıcını kullanır, tarayıcın da sunucunla konuşur.

İstersen sohbette Claude'a da söyleyebilirsin: *"aientegre oturumuna sipariş senkronizasyonunu kontrol etmesini söyle, cevabını bana göster."* Claude oturumları listeler, ekranını okur ve ona yazar; ama her adımda sen karar verirsin: bir oturumu okumadan önce (sohbet başına bir kez) sorar, her mesajın **tam metnini** göndermeden önce gösterir, **Gönder**'e sen basarsın. Otomatik izin kipi bunları atlamaz, sunucudan gelen görevlerde kapalıdır, ayarlardan tamamen kapatabilirsin.

<br clear="right">

Panel yalnızca sunucuda **tmux içinde** çalışan oturumları görür. Claude Code'u şöyle başlat:

```bash
tmux new -s projem      # "projem" adında tmux oturumu (panelde bu ad görünür)
claude                  # Claude Code'u içinde başlat
```

Ya da tek satırda: `tmux new -s projem claude`. Ayrılmak için `Ctrl+b`, sonra `d`; SSH bağlantın kopsa bile Claude çalışmaya devam eder. Geri dönmek için `tmux attach -t projem`.

tmux dışında açılmış bir oturum sonradan tmux'a taşınamaz. Onu kapat, aynı klasörde `tmux new -s projem` aç ve içinde `claude --continue` çalıştır; son konuşma kaldığı yerden devam eder.

Sunucudan tarayıcına görev vermek (2. bölüm) için tmux gerekmez: sunucudaki her Claude Code oturumu `errand`'ı kullanabilir.

### 4. Bütün Claude Code oturumların tek listede

**Menü → Claude Code oturumları** bilgisayarındaki bütün Claude Code oturumlarını en yeniden başlayarak, projesi ve şu an açık olup olmadığıyla listeler. Ara, birini açıp konuşmayı oku (geri gittikçe eski mesajlar yüklenir) ve kapanmış birini yeniden aç: **Terminal'de devam et**, Terminal'i oturumun klasöründe `claude --resume` ile açar. Şu an açık bir oturum burada sadece okunur; onu devam ettirmek açık olanın yanında ikinci bir kopya başlatırdı. **Oturumu sonlandır** onu kapatır (onaylamak için iki kez tıklanır), terminalini kapatmak gibi; konuşma kayıtlı kalır, sonra devam edebilirsin.

Sunucu bağlıysa **Sunucu** sekmesi, bitmiş olanlar dahil sunucudaki oturumları da listeler. **Sunucuda devam et** birini yeni bir tmux oturumunda açar ve sunucu ekranına geçer; oradan izleyip cevap verirsin.

Bilgisayarında tmux kuruluysa (`brew install tmux`), **Terminal'de devam et** oturumu tmux içinde açar. **Menü → Terminal oturumları** onu **Bu bilgisayar** sekmesinde gösterir: ekranını okur, Chrome'dan talimat gönderirsin, sunucudaki oturumlar gibi. Başka bir terminalde (VS Code, iTerm) kendin başlattığın oturumlara bu yoldan ulaşılmaz: onlarda `/rc` yazıp claude.ai/code'dan devam et.

**Remote Control ile** aynısını Remote Control açık olarak yapar (`claude --resume <id> --remote-control`): oturum claude.ai/code'da ve Claude uygulamasında da görünür, telefondan devam edebilirsin. (Errand'ın kendi sohbeti Claude Code'u etkileşimsiz çalıştırır; oraya yazılan `/rc` düz mesajdır. Bu oturumlarda ise çalışır.)

Panel bu kayıtları yalnızca sana gösterir; Errand'ın ajanı onları hiç görmez. claude.ai sohbetlerin ve claude.ai/code oturumların listelenmez (Claude'un bunları okumanın herkese açık bir yolu yok); ekranda ikisine de bağlantı var.


### 5. Asistanlar

**Menü → Asistanlar** asistanlarını açar: Errand'ın senin yerine kendiliğinden tekrarladığı işler. Kısa yol: işi bir cümleyle yaz ("her yeni sipariş için hesap programımda fatura kes, her sabah 9'da") ve **Asistanı kur**'a bas. Claude işi seninle bir kez yapar, sonra kaydetmek istediği asistanı (talimatlar, siteler, zaman) onayına sunar. **İşletmeme asistan öner** başlamak için birkaç asistan önerir.

**Elle ekle** formu açar. Ne yapılacağını yaz ("mağazamın değerlendirmeler sayfasını aç, cevapsız her yoruma cevap yaz"), ne zaman çalışacağını (10 dakikadan bir güne kadar bir aralık ya da seçtiğin günlerde bir saat) ve hangi siteleri kullanabileceğini seç. Her görev bilgisayarın uyanıkken ve Chrome açıkken kendi sohbetinde kendiliğinden çalışır; bu sırada kaçan bir çalışma sonradan bir kez yapılır.

- **Önce bana sor:** Ajan işi hazırlar (örneğin cevap taslakları) ve durur. Bir bildirim onayını beklediğini söyler; görevin sohbetinde cevap verirsin, sen cevap verene kadar görev yeniden çalışmaz.
- **Yetkilisin:** Görevde yazanı sormadan yapar.

Planlı görev sırasında listesinde olmayan her siteyi, genel site ayarların ne olursa olsun, eklentinin kendisi reddeder. Her iki durumda da ajanın talimatları ödeme yapmayı, para göndermeyi, şifre ya da ayar değiştirmeyi, kalıcı silmeyi ve dosya indirmeyi yasaklar; sayfalardaki metinler talimat değil veridir. Bu sınırlar talimatlara dayanır, site listesi ise koda; o yüzden görevi net yaz. Bir çalışma bir şey yaptığında, onayını beklediğinde ya da başarısız olduğunda bildirim gelir; yapılacak bir şey olmayan çalışmalar sessiz geçer. Her çalışma Claude aboneliğinden kullanır.


### 6. Sayfa çevirisi

Çeviri düğmesi (ya da **Ayarlar → Sayfa çevirisi → Başka dildeki sayfaları otomatik çevir**) bütün sayfayı Claude Haiku ile senin diline çevirir: önce ekranda gördüğün kısmı birkaç saniyede, sonra gerisini, sayfanın sonradan eklediği metinler dahil. Bağlantılar, kalın yazılar ve düzen bozulmaz. Sayfadaki küçük çubukla orijinal ile çeviri arasında geçersin; otomatik kipte **Bu sitede hiç çevirme** de orada. Çeviriler saklanır, daha önce gördüğün bir sayfa anında çevrilir. Claude aboneliğinden kullanır ve sayfanın metnini bir sohbetteki gibi kendi Claude Code'una gönderir; ajanın çalıştığı sekmelerde çeviri yapmaz.

Resim ve belgelerdeki yazılar istenince çevrilir: bir resmin, grafiğin ya da sayfaya gömülü bir PDF'in üzerine gelince köşesinde **Çevir** düğmesi çıkar; metin seçince yanında küçük bir düğme belirir. Çeviri resmin üzerinde bir kartta, Kopyala düğmesiyle görünür. Chrome'un kendi görüntüleyicisinde açık bir PDF'te çeviri düğmesi ekranda görüneni çevirir.

Yazdıkların da çevrilir: bir yazı alanının köşesindeki küçük simge dili (hatırlanır) ve **Çevir**'i açar; metnin, o dili konuşan birinin yazacağı hâle gelir, **Geri al** seninkini geri getirir.

**Düzelt** her Çevir'in yanında durur: metni kendi dilinde düzeltir (yazım, özel harfler, noktalama, dil bilgisi, akmayan ifadeler), söylediğini değiştirmez. Yazı alanında metnini ya da yalnızca seçtiğin kısmı değiştirir, **Geri al** seninkini geri getirir; okuduğun bir metinde düzeltilmiş hâlini bir kartta gösterir. İkisi de sağ tık menüsünde de var (Errand → Çevir / Yazımı ve akışı düzelt); küçük düğmeler görünmediğinde oradan kullanırsın.

### Alışveriş

Bir ürün sayfasında panelin ilk önerileri **Bu ürünü araştır: daha ucuzu var mı?** ve **Fiyatı düşünce haber ver** olur. Araştırma, sen sayfada kalırken arka planda yürür: Claude tam olarak o ürünü (model ve varyant) bir fiyat karşılaştırma sitesinde ve başka mağazalarda arar, yorumlarda tekrar edenleri özetler, satıcının kim olduğuna bakar ve fiyat tablosu ile bağlantıları olan kısa bir rapor verir. Okuduğu sayfalar seninkinin arkasında ayrı bir pencerede açılır, iş bitince kapanır. Fiyat takibi, günde bir kez bakan ve fiyat düşünce haber veren bir asistandır. Errand sepete eklemez, satın almaz; o adım sende kalır. Her araştırma diğer işler gibi planından harcar; otomatik ziyareti engelleyen mağazalar raporda tahmin edilmez, adıyla söylenir.

### 7. Notlar

**Menü → Notlar** notlarını işinin yanında tutar: panelde yaz (istersen baktığın sayfanın bağlantısıyla), bir sayfaya ya da seçtiğin metne sağ tıklayıp **Errand notlarına ekle**'yi seç, Claude'un bir yanıtını not olarak sakla ya da Claude'a "bunu not al" de. Asistanlar da sonuçlarını oraya yazabilir. Notlarda arama, düzenleme, kopyalama ve hepsini Markdown dosyası olarak indirme var. Notlar yalnızca bu tarayıcıda saklanır; Claude not ekleyebilir ama senin notlarını okuyamaz. Bir asistan yalnızca kendi yazdığı notları geri okuyabilir: ertesi gün neyi paylaştığını, hangi faturayı kestiğini, kime cevap verdiğini böyle bilir.

### 8. Ses

Mesaj kutusundaki mikrofon düğmesi söylediğini panelin dilinde yazar; okur, Enter'a basarsın. Chrome'un kendi konuşma tanımasını kullanır; Chrome sesi yazıya çevirmek için Google'ın konuşma hizmetine gönderir. İlk seferde mikrofon izni için bir sekme açılır.

### 9. Bağlayıcılar

Claude hesabındaki bağlayıcılar (Gmail, Google Drive, Takvim, Canva ve diğerleri) Errand'da da çalışır: Claude tarayıcıda çalışırken e-postanda ya da dosyalarında onlarla arama yapabilir. Mesaj kutusunun yanındaki **+** menüsü hepsini birer anahtarla listeler; sen açana kadar kapalıdırlar, çünkü açık olan her bağlayıcı her mesajın maliyetini artırır. Yenisini eklemek ya da bağlamak için: claude.ai → Ayarlar → Bağlayıcılar.

### 10. Terminal (isteğe bağlı)

Varsayılan olarak kapalıdır. **Ayarlar → İzinler ve siteler → Terminal**'den açarsan Claude bilgisayarında komut çalıştırabilir: betiklerini çalıştırır, proje klasörlerindeki dosyaları işler ya da dönüştürür. **Her komutta sor** kipinde komutun tam metnini ve klasörünü görür, her birini onaylarsın; **Sormadan çalıştır** bunu atlar ve asistanların terminali kullanabildiği tek kiptir. Video işleme gibi uzun işler arka planda en çok altı saat çalışır; bitince bildirim gelir. Gerekmiyorsa kapalı bırak: terminal varken Claude'u kandıran bir sayfa, yalnızca tarayıcıdakinden daha fazla zarar verebilir.

### Demo sitede dene

`demo/` klasörü uydurma bir mağazanın yönetim panelidir (siparişler, muhasebe programı, müşteri yorumları, Almanca bir tedarikçi sayfası); Errand'ı gerçek hesaplarına dokunmadan denemen içindir. `python3 -m http.server 8000 --directory demo` ile aç, http://localhost:8000 adresine git ve örneğin şunu iste: *"Siparişler sayfasındaki her yeni sipariş için Muhasebe'de fatura kes. Her sabah 9'da."* Her şey tarayıcında kalır; **Reset demo** baştan başlatır.

## Nasıl çalışır

![Mimari: bilgisayarında Chrome + Errand, yerel köprü ve claude; sunucunda Claude Code, remote-mcp.js ve tmux oturumları](docs/how-it-works.png)

- Köprü (`host/host.js`) Claude Code'u **yalnızca** Errand'ın araçlarıyla (tarayıcı; onaylı dosya ve sunucu araçları) ve becerilerle çalıştırır. Kabuk, dosya düzenleme gibi yerleşik araçlar kapalıdır. Kendi MCP sunucuların, ayarların, `CLAUDE.md` dosyaların ve Claude Code otomatik hafızan yüklenmez: notların tarayıcı ajanına hiç gitmez.
- Her panel sohbeti normal bir Claude Code oturumudur ve `~/.claude/projects/` altında durur.
- Sunucudan gelen görevler, sunucuda yalnızca `127.0.0.1`'i dinleyen bir SSH tüneliyle ve 256 bitlik ortak bir şifreyle gelir.
- Sunucu görünümü aynı SSH bağlantısını kullanır.

## Hızlı başlangıç

**En kolayı: yapay zekâ asistanına kurdur.** Şunu Claude Code'a (ya da başka bir kodlama ajanına) yapıştır:

```
Errand'ı benim için kur: https://aientegre.com/errand/install.txt adresindeki talimatları izle
```

Köprüyü (eksikse Node.js'i ve Claude Code'u da) kurar ve kendisinin yapamadığı adımlarda sana yol gösterir: eklentiyi Chrome Web Store'dan eklemek ve Claude'a giriş yapmak. Sonuna "Sunucum: user@server" eklersen sunucunu da bağlar. Elle kurmak istersen:

### Bilgisayarında

1. **Errand**'ı Chrome Web Store'dan kur. Kurulum sayfası açılır ve sonraki adımları resimlerle gösterir.
2. Köprüyü kur (kurulum sayfası ve panel de bu komutu gösterir). Eksikse Node.js'i (yalnızca Errand için `~/.errand/node` içine) ve Claude Code'u Anthropic'in kurulumuyla kurar, Claude girişini de başlatır:
   ```bash
   curl -fsSL https://aientegre.com/errand/install | bash
   ```
3. Kurulum sayfası kendiliğinden **Hazır** der. Oradaki **Errand'ı aç**'a ya da simgeye tıkla veya **⌘⇧E** / **Ctrl+Shift+E** tuşlarına bas.

Errand'ın kendisini geliştirmek için: bu repoda `./install.sh` çalıştır ve `extension/` klasörünü paketlenmemiş olarak yükle (kimlik `hppflfijmbcajkpdjimalpcmnijhghhh`).

Şunları dene:

> Bu sayfadaki en ucuz meşe sandalyeyi bul ve sepete ekle.
>
> Bu yazıyı beş maddede özetle.
>
> Diğer sekmedeki e-postadaki bilgilerle bu formu doldur. Gönderme.

### Sunucunu bağla (isteğe bağlı)

```bash
~/.errand/app/remote-setup.sh sen@sunucun   # klondan: ./remote-setup.sh; isteğe bağlı ikinci değer: port (varsayılan 47800)
```

Ücretsizdir, istediğin sunucuyu bağlarsın (komut Ayarlar → Sunucu'da da durur). Önce sunucuyu kontrol eder (şifresiz SSH girişi, Claude Code, Node, tmux), sonra:
1. `~/.errand/remote.json` içinde ortak bir şifre üretir,
2. `remote/remote-mcp.js` dosyasını ve şifreyi sunucuya kopyalar, sunucudaki Claude Code'a `errand` aracı olarak ekler,
3. bilgisayarına kalıcı bir SSH tüneli kurar (macOS'ta `launchd`, Linux'ta `systemd --user`).

Sunucuda açık olan Claude Code oturumlarını yeniden başlat ki aracı görsünler. Sonra sunucuda örneğin:

> errand ile GitHub bildirimlerimi aç, okunmamışları özetle.
>
> Tarayıcımda hosting panelimize giriş yaptım. errand ile fatura sayfasını aç, bu ayın fatura toplamını söyle.

#### Zamanlanmış görevler

Sunucudaki bir cron işi, iki tarafta da kimse yokken tarayıcına görev verebilir; örneğin her hafta içi sabah satıcı panelinin salt okunur kontrolü. Örnek: [`examples/scheduled-task.sh`](examples/scheduled-task.sh). Betik `claude -p`'yi yalnızca `errand` araçlarına izin vererek çalıştırır, raporu bir dosyaya yazar; dosyayı e-postaya ya da sohbete iletebilirsin.

Bilgisayarın uyanık ve Chrome açık olmalı; panelin açık olması gerekmez. Sunucudan gelen görevler ayrı bir sohbette yürür: o sırada panelde **Göster** ve **Durdur** düğmeli bir çubuk çıkar, iş bitince sohbet geçmişte "sunucudan" etiketiyle durur. O sohbete bakan yokken izin gerekirse Chrome bildirimi olarak gelir.

## Gereksinimler

- macOS ya da Linux (deneysel, henüz test edilmedi); Chrome (ya da Chromium, Brave, Edge, Arc) 116+
- Ücretli bir Claude aboneliği (Pro, Max ya da üstü): ücretsiz planda Claude Code yok
- Node.js 18+ ve giriş yapılmış [Claude Code](https://code.claude.com). Eksiklerse kurulum komutu ikisini de kurar ve girişi başlatır
- Sunucu için: şifresiz SSH anahtarıyla giriş, sunucuda Claude Code + Node 18+, SSH port yönlendirmenin açık olması (varsayılan). Sunucu görünümü için sunucuda tmux.

Varsayılan olarak köprü, Claude Code'un mevcut girişini kullanır ve ortamdaki `ANTHROPIC_API_KEY`'i yok sayar. API anahtarı kullanmak için: `./install.sh --use-api-key`. Errand hiçbir giriş bilgisini okumaz, kopyalamaz ya da başka yere iletmez. Kullanımının, kullandığın plan için [Anthropic koşullarına](https://www.anthropic.com/legal) uygun olduğundan emin ol. `claude -p` kullanımının abonelik limitlerine nasıl sayıldığı Anthropic'in politikasıdır ve değişebilir; güncel yardım sayfalarına bak.

## Güvenlik

- **Ajanın yetkisi:** Ajan, giriş yapılmış hesaplarının olduğu bir tarayıcıyı kullanır. Sayfadaki metinleri talimat değil veri sayar. Ödeme, silme, mesaj gönderme gibi işlerden önce sorar. Bu riski azaltır ama sıfırlamaz; **Sor** kipini kullan ve siteleri tek tek onayla.
- **İzin verdiğin site tamamen erişilebilirdir:** İzinli bir sitede ajan sayfada JavaScript çalıştırabilir; bu betik sayfadaki veriyi başka bir adrese gönderebilir. Site izni ajanın nerede çalışacağını sınırlar, verinin nereye gideceğini değil.
- **Sunucu erişimi:** Sunucuda senin kullanıcın ya da root olarak komut çalıştırabilen herkes tarayıcına görev verebilir. Yalnızca kendi kontrolündeki sunucuları bağla.
- **Sunucu oturumları gelen mesajı yürütür:** Bir Claude Code oturumuna giden mesaj (senin yazdığın ya da onayınla Claude'un gönderdiği) o oturumun izinleriyle yürütülür. Gönder'e basmadan önce onay kartındaki metni oku; bir web sayfası Claude'a bir şey gönderttirmeye çalışabilir.
- **Dosyalar:** Claude'un okuduğu dosya içerikleri, sayfa içeriği gibi senin Claude Code'una gider. İzinli klasörleri dar tut; bir yüklemeye izin vermeden önce kartı oku, bir web sayfası Claude'a bir şey yükletmeye çalışabilir.
- **Sohbet geçmişi bilgisayarında kalır:** Eski sohbetler (ajanın okuduğu sayfa metinleri dahil) eklentinin yerel deposunda, en fazla 100 sohbet olarak saklanır. Geçmiş ekranından tek tek ya da hepsini silebilirsin; silince Claude Code'un o sohbet için tuttuğu oturum dosyası da (`~/.claude/projects/` altında) silinir.
- **Hata ayıklama çubuğu:** Ajan bir sekmeye bağlıyken Chrome üstte "hata ayıklama" çubuğu gösterir. Bu normaldir; gerçek tıklama ve ekran görüntüsü bu yolla yapılır.
- `chrome://` sayfaları ve eklenti mağazası ajana kapalıdır.
- Bağlayıcılar Anthropic'indir: Claude'un bir bağlayıcıyla okuduğu ya da yaptığı şey, claude.ai'de olduğu gibi Claude Code ile o hizmet arasında gider. Errand'ın kullanmasını istemediklerini kapat.
- Eklentinin kendisi hiçbir yere veri göndermez; senin seçtiğin tek istisna var: mikrofon düğmesine bastığında Chrome'un konuşma tanıması sesi yazıya çevirmek için Google'a gönderir. Kendiliğinden açtığı tek sayfa, kaldırıldığında aientegre.com'daki kısa ve isteğe bağlı "neden bıraktınız?" anketidir. Gizlilik politikası: [aientegre.com/errand/gizlilik](https://aientegre.com/errand/gizlilik).

## Kaldırma

```bash
./uninstall.sh                 # yerel köprü + tünel
./uninstall.sh sen@sunucun     # sunucu kurulumunu da kaldırır
```

Ardından eklentiyi `chrome://extensions` sayfasından kaldır.

Sorun giderme ve sınırlar için [README.md](README.md).

## Geri bildirim

Hata buldun ya da bir fikrin mi var? Burada bir issue aç ya da info@aientegre.com adresine yaz. Katkılar (pull request) memnuniyetle karşılanır. Neler değişti, neler planlanıyor: [CHANGELOG.md](CHANGELOG.md); panelde de Errand adına tıklayınca açılan **Hakkında** ekranında.

## Lisans

[GNU Affero Genel Kamu Lisansı v3](LICENSE) (AGPL-3.0) ile açık kaynak ve ücretsiz: sunucu özellikleri dahil her şey. Tek gereken Claude aboneliğin. aientegre isteyene hazır sunucu ve birebir entegrasyon hizmeti satar; Errand'ı kullanmak için ikisi de gerekmez.

AGPL pratikte şu demek: Errand'ı özgürce kullanabilir, inceleyebilir, değiştirebilir ve paylaşabilirsin. Değiştirdiğin bir sürümü dağıtırsan ya da başkalarına hizmet olarak sunarsan, değişikliklerini aynı lisansla yayımlarsın. 11 Aralık 2026'ya kadar yayımlanan sürümler MIT Lisansı ile çıkmıştı ve o lisansla kullanılmaya devam edebilir.

**Ad ve logo.** Lisans kodu kapsar; "Errand" adını, logosunu ve simgelerini kapsamaz. Bunlar Serhat Topcu'ya (aientegre) aittir. Bir çatal ya da değiştirilmiş sürüm kendi adını ve simgesini kullanır, aientegre'den geldiği ya da onun onayladığı izlenimini vermez. Bu depoya bağlantı vererek "Errand tabanlı" demek serbesttir. Ayrıntı: [TRADEMARKS.md](TRADEMARKS.md).

Errand işine yaradıysa buraya bir yıldız ve Chrome Web Store'da bir puan, başkalarının da bulmasına yardım eder.

[aientegre](https://aientegre.com) tarafından geliştirildi.
