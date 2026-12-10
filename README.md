# Futbol Elo · Next.js + Chakra UI

Bu klasör, var olan uygulamanın özelliklerini koruyarak hazırlanmış ayrı Next.js sürümüdür. Eski uygulama `Uygulama` klasöründe değişmeden durur.

## Başlatma

1. Eski uygulama açıksa eski siyah terminal penceresini kapat.
2. `Baslat_NextJS.bat` dosyasına çift tıkla. İlk çalıştırmada Next.js ve Chakra UI paketleri yüklenir; internet bağlantısı gerekir.
3. Uygulama `http://127.0.0.1:8765` adresinde açılış sayfasıyla başlar. **Hesap oluştur** ile kayıt olun; yerel kurulumda ilk oluşturulan hesap otomatik olarak yönetici olur. Giriş yaptıktan sonra dashboard `/dashboard` adresindedir. Aynı tarayıcı adresi ve portu kullanıldığından mevcut tarayıcı fikstür, sonuç ve tahmin kayıtları korunur.
4. Skorları Excel'e yazan yerel Python bağlantısı arka planda `8766` portunda çalışır.

## Korunan özellikler

- Dashboard, maç takvimi, maç analizi ve tahmin performansı sayfaları
- Takvim filtresi ve elle fikstür ekleme
- SportScore sonuçlarının maç takvimine alınması ve Elo puanlarının güncellenmesi
- Takım Elo puanları, son 5 genel/iç saha/deplasman maçları ve maç tahminleri
- Tahminin maç öncesi sabitlenmesi; sonuç SportScore veritabanından gelince tahminin otomatik değerlendirilmesi
- Tarih aralığı ve lig/turnuva performans filtreleri

## Teknoloji

- Next.js App Router
- Chakra UI v3
- Mevcut Elo verisi `lib/data.json` içinde; Excel kayıt köprüsü `server.py` olarak korunmuştur.
- Başlatma için Node.js 24.15+ gerekir. Yerel SQLite desteği için Node'un yerleşik `node:sqlite` modülü kullanılır.
- Skorların Excel'e yazılması için çalışan Python ortamı gerekir.

## Maçları SportScore'dan eşitleme

SportScore ücretsiz API anahtarı istemez. Veritabanı boşsa ilk eşitleme, başlangıç Elo tarihi (`2026-10-27`) ile bugünden 30 gün sonrası arasındaki günleri dokuz organizasyon için tarar. Sonraki hızlı eşitlemeler son 7 gün ile gelecek 3 günü (11 gün × 9 organizasyon) kontrol eder. Tüm dönemi yeniden taramak için `--full` seçeneği kullanılır.

1. VS Code terminalinde `npm.cmd run sync:football` çalıştırın. İsteğe bağlı `npm.cmd run sync:football -- --full` ile tam tarama, `npm.cmd run sync:football -- --from=2026-11-01 --to=2026-12-24` ile özel tarih aralığı seçebilirsiniz.
2. Kayıtlar `data/football.sqlite` dosyasına yazılır. Aynı karşılaşma tekrar geldiğinde güncellenir.
3. Dashboard'ı yenileyin. Sonuçlar ve gelecek fikstürler uygulamaya eklenir; maç saatleri Türkiye saatine çevrilir.
4. Windows Görev Zamanlayıcısı'nda günde bir kez `C:\Program Files\nodejs\npm.cmd` programını `run sync:football` bağımsız değişkeni ve repo klasörünü başlangıç dizini olarak çalıştıracak bir görev oluşturabilirsiniz.

Veri, SportScore tarafından sağlanır; doğruluk ve kesintisiz erişim garantisi yoktur. Sonuçları gerektiğinde TFF, ilgili lig veya UEFA'nın resmî maç kayıtlarıyla kontrol edin. Ücretsiz kullanımda, veri gösteren sayfalarda görünür SportScore bağlantısı şarttır; uygulamanın alt bilgisine eklenmiştir.

SportScore takım adları mevcut Elo takım adlarıyla eşleştirilir. Başlangıç listesinde hiç bulunmayan yeni kulüpler 1500 Elo ile başlar ve sonuçlar geldikçe puanları maç tarihine göre güncellenir. Sonucu gelmiş ancak daha önce maç önü tahmini kaydedilmemiş maçlar performans sayfasında ayrı bir geriye dönük model testi olarak gösterilir; bunlar maçtan önce gerçekten kaydedilmiş tahmin sayılmaz.

## Çevrim içi ortak kayıt kurulumu

Vercel dağıtımında fikstür ve sonuçların kalıcı olması için Supabase projesi gerekir. Supabase SQL Editor'da `supabase/setup.sql` dosyasını bir kez çalıştırın. Ardından Vercel > Project > Settings > Environment Variables bölümüne `.env.example` içindeki dört değişkeni ekleyin. `SUPABASE_SECRET_KEY` yalnızca Vercel sunucu ayarı olarak kalmalı; istemciye veya GitHub'a koymayın. `APP_ADMIN_PASSWORD` için güçlü, benzersiz bir parola; `APP_SESSION_SECRET` için en az 32 karakterlik rastgele bir değer kullanın. Değişkenleri ekledikten sonra Vercel'de yeniden dağıtım yapın.

Dağıtım tamamlanınca `/settings` sayfasından yönetici parolasıyla giriş yapın. Eski bilgisayardaki `http://127.0.0.1:8765/settings` sayfasında **Yedek dosyasını indir** seçeneğiyle fikstür, skor ve tahmin yedeği alın; sonra Vercel sitesinin `/settings` sayfasında **Yedek dosyasını içeri aktar** ile yükleyin. Bu işlem çevrim içi kayıtların yerini alır. İlk aktarım sırasında mevcut çevrim içi kayıtlar boşsa sorun olmaz.

Supabase bağlantısı tamamlanmadan uygulama eski biçimde yalnızca o tarayıcıya kayıt yapmayı sürdürür.

## Hesaplar, giriş ve yönetim paneli

Uygulama artık herkese açık bir açılış sayfası (`/`) ve üyelik sistemiyle çalışır. Dashboard, maçlar, maç analizi, Elo sıralaması, tahmin performansı, veri yönetimi ve hesap sayfaları yalnızca giriş yapmış kullanıcılara açıktır. Yetki kontrolü sunucuda yapılır: `proxy.js` oturum çerezi olmayan ziyaretçiyi giriş sayfasına yönlendirir; her korumalı sayfa ve API ayrıca imzalı oturumu, hesabın etkin olup olmadığını ve rolünü veritabanından doğrular.

| Sayfa | Açıklama |
| --- | --- |
| `/` | Açılış sayfası; gerçek Elo ilk 6 ve seçili modelin gerçek bir maç çıktısını gösterir |
| `/login`, `/register` | Giriş ve kayıt |
| `/forgot-password`, `/reset-password` | Parola sıfırlama |
| `/account` | Profil, parola değiştirme, çıkış |
| `/admin` | Yalnızca yönetici rolü: genel bakış, kullanıcılar, veri akışı ve kalite, model/lig/pazar performansı, geri bildirim, denetim kaydı, dışa aktarma |

**Kayıtların tutulduğu yer**

- Supabase ayarlıysa (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`) hesaplar Supabase'de tutulur. SQL Editor'da `supabase/setup.sql` dosyasından sonra **`supabase/auth-setup.sql`** dosyasını bir kez çalıştırın. Bu dosya yalnızca yeni tablolar ekler (`app_users`, `app_audit_log`, `app_feedback`, `app_password_resets`); `app_state` tablosuna dokunmaz.
- Supabase yoksa hesaplar yerel `data/app.sqlite` dosyasında tutulur (git'e gönderilmez). Oturum sırrı `.env` yoksa bir kez üretilip `data/.auth-secret` dosyasına yazılır.

**Yönetici hesabı**

- Yerel kurulumda ilk kayıt olan hesap yönetici olur.
- Supabase/Vercel kurulumunda `APP_ADMIN_EMAILS` değişkenine yazılan e-posta adresleri kayıt veya girişte yönetici rolü alır. Diğer yöneticiler panelden atanabilir. Sistem son etkin yöneticinin rolünün kaldırılmasına izin vermez.
- Yönetici rolündeki hesaplar, eski `APP_ADMIN_PASSWORD` girişine gerek kalmadan ortak kayıtları düzenleyebilir. Eski parola girişi de çalışmaya devam eder.

**Parola sıfırlama**

`RESEND_API_KEY` ve `APP_MAIL_FROM` ayarlıysa kullanıcıya 60 dakika geçerli bir bağlantı e-postayla gönderilir. Ayarlı değilse talep yönetim panelindeki **Geri bildirim** bölümüne düşer; yönetici oradan 24 saat geçerli, tek kullanımlık bir bağlantı oluşturup kullanıcıya iletir.

**Yeni ortam değişkenleri** (`.env.example`): `APP_ADMIN_EMAILS`, `APP_ALLOW_REGISTRATION`, `APP_BASE_URL`, `RESEND_API_KEY`, `APP_MAIL_FROM`. `APP_SESSION_SECRET` artık kullanıcı oturumlarını da imzalar.

**Korunan altyapı:** Elo hesaplama, eski/yeni/hibrit modeller, ana tahmin ve zor alternatif seçimi, SportScore eşitlemesi, SQLite şeması, takım adı eşleme ve tahmin değerlendirme kodu (`lib/football.js`, `lib/model-comparison.js`, `lib/server/football-db.mjs`, `lib/server/sportscore.mjs`, `scripts/sync-football.mjs`, `components/store.jsx`) değiştirilmedi. Yönetim paneli bu verileri yalnızca okur.

**Testler:** `npm.cmd test` tüm testleri (futbol + hesap) çalıştırır; `npm.cmd run test:auth` yalnızca hesap testlerini çalıştırır.

## Üyelik planları (Ücretsiz / Premium)

- **Ücretsiz:** temel Elo sıralaması; gün içinde oynanacak Süper Lig maçlarından günde 3 analiz (ana tahmin + zor alternatif, ısı haritası hariç); tahmin performansının genel özeti (başarı oranı, örnek sayısı, dönem; maç önü kayıtlar ve geriye dönük test ayrı); SportScore kaynak bilgisi.
- **Premium (99 TL/ay):** tüm ligler, skor olasılık ısı haritası, takım/lig takip listeleri, tuttuğun takımın maç günü e-postası, tarih aralığına göre Elo ve form, performansta lig/pazar/dönem filtresi, karşılaştırma grafikleri ve CSV raporları, Kişisel Tahminlerim ve Topluluk Tahminleri.
- Her yeni hesap **7 gün Premium deneme** ile başlar; süre bitince otomatik olarak ücretsiz plana döner. Kayıtta Premium seçenler “Premium” rozetiyle görünür ve yönetici paneline bir Premium talebi düşer.
- **Ödeme altyapısı henüz bağlı değil.** “Premium'a geç” bir talep oluşturur; yönetici *Yönetim → Premium talepleri* bölümünden süre seçip onaylar. Ödeme sağlayıcısı eklendiğinde yalnızca bu onay adımı otomatikleşir (`adminSetPlan`).
- Tüm kararlar sunucuda verilir (`lib/plans.mjs`, `lib/server/premium/service.mjs`). Not: maç verisi ve tahmin modeli tarayıcıda çalıştığı için arayüz kilitleri teknik bilgisi olan birinin ham veriden hesaplama yapmasını engellemez; kesin koruma için tahminlerin sunucuda üretilmesi gerekir.

**Supabase kullanıyorsanız** `supabase/auth-setup.sql` sonrasında `supabase/premium-setup.sql` dosyasını SQL Editor'da bir kez çalıştırın (eklemeli; `app_state`'e dokunmaz). Yerel SQLite modunda tablolar otomatik oluşur.

### Kişisel Tahminlerim ve Topluluk Tahminleri (Premium)

- Maç analizinde ana tahmin ve zor alternatif ayrı ayrı “Tahminlerime ekle” ile kaydedilir; kendi tahmin ve not alanı ayrıdır (not yalnızca sahibine görünür). MatchLens seçimleri sunucuda aynı modelle yeniden hesaplanarak kaydedilir.
- Kayıt maç saatinde kapanır; sonuç varsa, maç başlamışsa veya “sonuç kaynağı bekleniyor” durumundaysa yeni kayıt, değişiklik ve silme yapılamaz. Saat bilinmiyorsa maç günü başladığında kapanır.
- Sonuç geldiğinde kayıtlar mevcut `evaluateMarket` kuralıyla bir kez değerlendirilir (birleşik tahminde tüm koşullar gerekir). Bekleyen ve serbest metin kayıtlar başarı oranına girmez; 10 sonuçlanmış kayıttan azsa “yeterli veri yok” uyarısı gösterilir.
- Kullanıcıların kendi tahminleri ayrı bir topluluk havuzunda ölçülür; MatchLens modeline, Elo hesabına veya MatchLens başarı oranına katılmaz. Bu özellik bahis/para takibi değildir.

### Maç günü e-postası

Premium kullanıcı giriş yaptıktan sonra tuttuğu takımı seçer (Hesabım'dan değiştirilebilir). `vercel.json` içindeki zamanlanmış görev her gün 09:00'da (İstanbul) `/api/cron/match-day` adresini çağırır; `CRON_SECRET` ve Resend ayarları (`RESEND_API_KEY`, `APP_MAIL_FROM`) gerekir. Aynı maç için ikinci e-posta gönderilmez. Yönetici panelindeki “Şimdi gönder” düğmesiyle elle de tetiklenebilir.

### Yönetim paneli

Panel menüde görünmez; yöneticiler `/admin` adresinden veya *Hesabım → Yönetim paneli* düğmesinden girer, diğer kullanıcılar 404 görür. Kullanıcı düzenleme penceresinden Premium verme/geri alma (süreli veya süresiz), en fazla 2 özel rozet (Kurucu Üye, Erken Destekçi, Beta Katılımcısı, Topluluk Elçisi, Fikir Ortağı, MatchLens Onur Üyesi; yalnızca Premium ve yöneticiler), engelleme ve kalıcı silme yapılır. Veri yönetimi sayfası `/admin/settings` altına taşındı. Tüm işlemler denetim kaydına yazılır.

## Dil desteği (Türkçe / İngilizce)

- Varsayılan dil Türkçedir. Üst menüdeki, giriş ekranlarındaki ve Hesabım sayfasındaki **TR / EN** düğmesiyle dil değişir. İngilizce sayfaların adresi `/en` ile başlar (`/en/matches` gibi); Türkçe sayfalarda önek yoktur. `proxy.js` `/en/...` isteklerini aynı sayfaya yönlendirir ve isteği İngilizce olarak işaretler; İngilizceyi seçmiş bir ziyaretçi öneksiz bir adresi açarsa `/en` sürümüne gönderilir.
- Seçim `ml_lang` çerezinde (1 yıl) ve tarayıcının localStorage alanında saklanır; sunucu sayfaları ve sayfa başlıkları da bu çereze göre çizilir.
- Bütün metinler `lib/i18n/messages/*.mjs` dosyalarında `anahtar: ["Türkçe", "English"]` biçiminde tutulur. Bileşenler `useI18n()` ile `t("bolum.anahtar")` çağırır.
- Sunucudan gelen Türkçe hata mesajları `lib/i18n/messages/server.mjs` üzerinden ekranda çevrilir; tahmin etiketleri (`MS1`, `2.5 Üst` …) yalnızca gösterimde çevrilir, model ve değerlendirme kodu değişmez.
- Premium fiyatı `lib/plans.mjs` içindeki `PREMIUM_PRICES` yapılandırmasından gelir: Türkçe **99 TL / aylık**, İngilizce **$1.99 / month**. İki fiyat birbirine dönüştürülmez; Premium talebinde tutar sunucuda seçilip denetim kaydına yazılır.
- `npm run test:i18n` her anahtarın iki dilde de dolu olduğunu ve yer tutucuların eşleştiğini kontrol eder.

## Canlıya alma (Vercel gibi sunucusuz ortamlar)

Yerel `data/football.sqlite` dosyası depoya girmez (`.gitignore`) ve Vercel'de disk yazılamaz; bu yüzden canlı sitede maç verisi Supabase'deki `football_matches` aynasından okunur. Uygulama önce yerel SQLite'a, yoksa Supabase'e bakar (`lib/server/football-source.mjs`).

1. Supabase SQL Editor'da sırasıyla çalıştırın: `supabase/auth-setup.sql`, `supabase/premium-setup.sql`, `supabase/football-setup.sql`.
2. Vercel → Settings → Environment Variables: `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `APP_SESSION_SECRET` (en az 32 karakter), `APP_ADMIN_EMAILS`, `CRON_SECRET` (en az 16 karakter), isteğe bağlı `RESEND_API_KEY`, `APP_MAIL_FROM`, `APP_BASE_URL`. Ardından yeniden deploy edin.
3. Mevcut yerel verileri bir kez aktarın: `.env.local` içinde `SUPABASE_URL` ve `SUPABASE_SECRET_KEY` varken `npm run push:football`.
4. Güncel tutma: `.github/workflows/football-sync.yml` her 15 dakikada `/api/cron/sync-football` adresini çağırır. GitHub deposunda Settings → Secrets and variables → Actions altına `SITE_URL` (ör. `https://site.vercel.app`) ve `CRON_SECRET` ekleyin. Vercel Hobby planı zamanlanmış görevleri günde bir kez çalıştırdığı için `vercel.json` içindeki görev yalnızca yedektir. Yönetim → Veri akışı sayfasındaki “Şimdi eşitle” düğmesi aynı eşitlemeyi elle başlatır.
