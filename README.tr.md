# Errand

**Claude Code gerçek Chrome tarayıcını kullansın: bilgisayarındaki yan panelden ya da uzaktaki bir sunucuda çalışan Claude Code'dan.**

[English](README.md)

Errand bir Chrome eklentisi ve küçük bir yerel köprüden oluşur. Tarayıcının yan panelinde Claude ile konuşursun; Claude sekmelerini görür, okur, tıklar ve yazar. Arka planda kendi bilgisayarındaki resmi `claude` komutunu çalıştırır, yani orada Claude Code hangi hesapla giriş yapmışsa onunla çalışır.

Farkı **sunucudan görev devri**: sunucuda çalışan Claude Code, dizüstü bilgisayarındaki tarayıcıya görev verebilir. İki makine kalıcı bir SSH tüneliyle bağlanır ve sunucuya `browser_task` aracı eklenir. Sunucudaki Claude *"GitHub bildirimlerimi aç ve özetle"* der, tarayıcının yanında çalışan tam bir ajan işi yapar; cevap, atılan adımlar ve son ekran görüntüsü sunucuya döner. Anthropic'in Chrome entegrasyonu, Claude Code ile Chrome'un aynı makinede olmasını gerektirir. Uzaktan destek talebi de "planlanmıyor" diye kapatıldı: [anthropics/claude-code#15450](https://github.com/anthropics/claude-code/issues/15450).

Başka açık kaynak projeler de var. Örneğin [reliefeai/browser-relay](https://github.com/reliefeai/browser-relay), uzaktaki ajanın Chrome'u alt seviye komutlarla doğrudan yönetmesini sağlıyor. Errand'ın yaklaşımı farklı: ajan tarayıcının yanında çalışır; kendi yan paneli, görünür imleci ve site izinleri vardır. Sunucu ona işin tamamını doğal dille devreder.

> Anthropic ile bağlantılı değildir, Anthropic tarafından onaylanmamıştır. Claude, Anthropic'in ticari markasıdır.

## Kurulum

```bash
git clone https://github.com/serhatopcu/errand.git
cd errand
./install.sh
```

1. `chrome://extensions` adresini aç ve **Geliştirici modu**nu aç.
2. **Paketlenmemiş öğe yükle**'ye bas ve `extension` klasörünü seç. Eklenti kimliği `hppflfijmbcajkpdjimalpcmnijhghhh` olmalı.
3. Simgeye tıkla ya da **⌘⇧E** / **Ctrl+Shift+E** tuşlarına bas.

Gereksinimler:
- macOS ya da Linux (Linux deneysel, henüz test edilmedi)
- Chrome 116+
- Node 18+
- Giriş yapılmış Claude Code

Varsayılan olarak köprü, Claude Code'un mevcut girişini kullanır ve ortamdaki `ANTHROPIC_API_KEY`'i yok sayar. API anahtarı kullanmak için: `./install.sh --use-api-key`. Kullanımının, kullandığın plan için [Anthropic koşullarına](https://www.anthropic.com/legal) uygun olduğundan emin ol.

## Sunucudan görev vermek

```bash
./remote-setup.sh sen@sunucun
```

Sonra sunucudaki Claude Code'a örneğin şunu de: *"errand ile Trendyol siparişlerim sayfasını aç, son 5 siparişi listele."* Bilgisayarın uyanık ve Chrome açık olmalı; panelin açık olması gerekmez.

## Güvenlik

- **Ajanın yetkisi:** Ajan, giriş yapılmış hesaplarının olduğu bir tarayıcıyı kullanır. Sayfadaki metinleri talimat değil veri sayar. Ödeme, silme, mesaj gönderme gibi işlerden önce sorar. Yine de **"Her yeni sitede sor"** kipini kullanman önerilir.
- **Sunucu erişimi:** Sunucuda senin kullanıcın ya da root olarak komut çalıştırabilen herkes tarayıcına görev verebilir. Yalnızca kendi kontrolündeki sunucuları bağla.
- **Hata ayıklama uyarısı:** Ajan bir sekmeye bağlıyken Chrome üstte "hata ayıklama" çubuğu gösterir. Bu normaldir.

## Kaldırma

`./uninstall.sh` (ya da sunucu kurulumunu da kaldırmak için `./uninstall.sh sen@sunucun`). Ardından eklentiyi `chrome://extensions` sayfasından kaldır.

Ayrıntılar ve sorun giderme için [README.md](README.md).

## Lisans

[AGPL-3.0](LICENSE)
