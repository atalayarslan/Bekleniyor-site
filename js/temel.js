// Ortak altyapı: Firebase bağlantısı, Google girişi, küçük yardımcılar ve pencereler.

const AYARLAR = window.AYARLAR || {};
const $ = (id) => document.getElementById(id);
const YONETICI_EPOSTA = (AYARLAR.yoneticiEposta || "").toLowerCase();
const ANA_ODA = "ana";
const ODA_HAKKI = 2;

let db = null;
let auth = null;
let sunucuFarki = 0;          // yerel saat ile Firebase saati arasındaki fark (ms)
let kullanici = null;         // Google ile giriş yapmış kullanıcı (yoksa null)
let yonetici = false;
let yasakli = false;
const oturumDinleyicileri = [];

// ---------- Yardımcılar ----------

function sunucuZamani() {
  return Date.now() + sunucuFarki;
}

function gecerliId(id) {
  return typeof id === "string" && /^[\w-]{11}$/.test(id);
}

function gecerliOdaId(id) {
  return typeof id === "string" && /^[a-z0-9-]{3,40}$/.test(id);
}

const BOS_KAPAK = "data:image/svg+xml," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#2e2e2e"/>' +
  '<text x="32" y="42" font-size="28" text-anchor="middle" fill="#888">♪</text></svg>');

function kapakAdresi(id) {
  return gecerliId(id) ? "https://i.ytimg.com/vi/" + id + "/mqdefault.jpg" : BOS_KAPAK;
}

// ---------- Spotify şarkılarının kapakları ----------
// YouTube karşılığı henüz bilinmeyen (Spotify'dan gelen) şarkılar için kapak: önce odalarda daha önce
// bulunmuş YouTube videosunun resmi ("eslesmeler"), yoksa Apple Music aramasından albüm kapağı.
// Sadece ekranda görünen satırlar sorulur; sonuç tarayıcıda saklanır, aynı şarkı bir daha sorulmaz.

// "~" öneki: eski eşleşmeler ilk sonucu körü körüne alıyordu (yanlışları vardı) ve kurallar gereği
// üzerine yazılamıyor; yenileri ayrı anahtarda tutulur. Arama sonuçları önbellekte olduğundan kota harcanmaz.
function eslesmeAnahtari(metin) {
  // Ön ek, eşleştirme kuralları değişince eski (yazıldıktan sonra değiştirilemeyen) eşleşmeleri devre dışı bırakır.
  // "~2": canlı/konser kayıtlarını ve süre farkını ayırt eden eşleştirme (v57)
  // "~3": önce YouTube Music'teki resmî kayıt; karaoke ve cover seçilmez (v111)
  return "~3" + (guvenliAnahtar(String(metin).toLocaleLowerCase("tr").replace(/\s+/g, " ").trim()) || "_").slice(0, 98);
}

function kapakResmi(sarki, ozellikler) {
  const resim = el("img", Object.assign({ src: kapakAdresi(sarki.videoId), alt: "", loading: "lazy" }, ozellikler));
  if (!gecerliId(sarki.videoId) && sarki.arama && "IntersectionObserver" in window) {
    resim.dataset.arama = sarki.arama;
    kapakGozlemcisi().observe(resim);
  }
  return resim;
}

let kapakGozlemci = null;
function kapakGozlemcisi() {
  if (!kapakGozlemci) {
    kapakGozlemci = new IntersectionObserver((girdiler) => girdiler.forEach((g) => {
      if (!g.isIntersecting) return;
      kapakGozlemci.unobserve(g.target);
      kapakBul(g.target.dataset.arama).then((adres) => { if (adres) g.target.src = adres; });
    }), { rootMargin: "200px" });
  }
  return kapakGozlemci;
}

const kapakOnbellegi = new Map();

function kapakBul(arama) {
  const anahtar = eslesmeAnahtari(arama);
  if (kapakOnbellegi.has(anahtar)) return kapakOnbellegi.get(anahtar);
  const is = (async () => {
    const kayitli = hafizadanOku("kapak:" + anahtar);
    if (kayitli !== null) return kayitli || null;
    let adres = null;
    try {
      const videoId = db ? (await db.ref("eslesmeler/" + anahtar).get()).val() : null;
      if (gecerliId(videoId)) adres = kapakAdresi(videoId);
    } catch (e) { }
    if (!adres) adres = await itunesKapagi(arama);
    // undefined: istek başarısız oldu, sonra yeniden denensin
    if (adres === undefined) { kapakOnbellegi.delete(anahtar); return null; }
    hafizayaYaz("kapak:" + anahtar, adres || "");
    return adres;
  })();
  kapakOnbellegi.set(anahtar, is);
  return is;
}

// Apple'ın arama hizmeti dakikada ~20 istek kabul ettiği için istekler sırayla, aralıklı gider.
const itunesKuyrugu = [];
let itunesCalisiyor = false;
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

function itunesKapagi(arama) {
  return new Promise((coz) => {
    itunesKuyrugu.push({ arama, coz });
    itunesKuyrugunuIsle();
  });
}

async function itunesKuyrugunuIsle() {
  if (itunesCalisiyor) return;
  itunesCalisiyor = true;
  while (itunesKuyrugu.length) {
    const { arama, coz } = itunesKuyrugu.shift();
    try {
      const yanit = await fetch("https://itunes.apple.com/search?entity=song&limit=1&country=TR&term=" +
        encodeURIComponent(arama.replace(/\s+-\s+/g, " ")));
      if (!yanit.ok) throw new Error(yanit.status);
      const sonuc = ((await yanit.json()).results || [])[0];
      const adres = sonuc && String(sonuc.artworkUrl100 || "");
      coz(adres && adres.startsWith("https://") ? adres.replace("100x100bb", "200x200bb") : null);
    } catch (e) {
      coz(undefined);
      await bekle(20000); // sınır aşılmış olabilir, biraz dinlen
    }
    await bekle(900);
  }
  itunesCalisiyor = false;
}

function sureYaz(saniye) {
  if (!isFinite(saniye) || saniye < 0) saniye = 0;
  return Math.floor(saniye / 60) + ":" + String(Math.floor(saniye % 60)).padStart(2, "0");
}

function tarihYaz(ms) {
  if (!ms) return "";
  const t = new Date(ms);
  const bugun = new Date();
  const saat = t.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  if (t.toDateString() === bugun.toDateString()) return "bugün " + saat;
  return t.toLocaleDateString("tr-TR", { day: "numeric", month: "short" }) + " " + saat;
}

function htmlCoz(metin) {
  return new DOMParser().parseFromString(metin, "text/html").documentElement.textContent;
}

function rastgeleKimlik(uzunluk) {
  const harfler = "abcdefghijkmnpqrstuvwxyz23456789";
  let sonuc = "";
  const sayilar = crypto.getRandomValues(new Uint32Array(uzunluk));
  for (const s of sayilar) sonuc += harfler[s % harfler.length];
  return sonuc;
}

function slugYap(metin) {
  const harita = { ç: "c", ğ: "g", ı: "i", İ: "i", ö: "o", ş: "s", ü: "u" };
  return metin.toLocaleLowerCase("tr")
    .replace(/[çğıİöşü]/g, (h) => harita[h] || h)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24) || "oda";
}

// Firebase anahtarlarında . # $ [ ] / kullanılamaz.
function guvenliAnahtar(metin) {
  return metin.replace(/[.#$[\]/]/g, "_").slice(0, 100);
}

// Şarkı kaydı. Spotify'dan gelen şarkıların henüz YouTube karşılığı yoktur; onlarda videoId yerine
// "arama" (Sanatçı - Şarkı) bulunur ve şarkı ilk çalınacağı zaman YouTube'da aranır.
// Veritabanı kuralları "sure" alanını tanımıyorsa (kurallar güncellenmemişse) şarkı yazmak reddedilir.
// O zaman süre bir daha yazılmaz ve aynı yazma süresiz tekrarlanır; şarkı eklemek hiçbir durumda bozulmaz.
let sureYazilir = true;
async function sureliYaz(yaz) {
  try {
    return await yaz();
  } catch (e) {
    if (!sureYazilir || !/permission/i.test(String((e && (e.code || e.message)) || e))) throw e;
    sureYazilir = false;
    return yaz();
  }
}

function sarkiKaydi(s) {
  const kayit = {
    baslik: String(s.baslik || "Bilinmeyen şarkı").slice(0, 200),
    kanal: String(s.kanal || "").slice(0, 100)
  };
  if (gecerliId(s.videoId)) kayit.videoId = s.videoId;
  else {
    kayit.arama = String(s.arama || ((s.kanal ? s.kanal + " - " : "") + kayit.baslik)).slice(0, 200);
    // Spotify'daki süre (saniye): YouTube'da aynı kaydı (canlı ya da uzatılmış sürüm değil) bulmaya yarar
    const sure = Math.round(Number(s.sure));
    if (sureYazilir && sure > 0 && sure <= 36000) kayit.sure = sure;
  }
  return kayit;
}

// ---------- Şarkının sanatçısı ----------
// YouTube'da şarkıyı çoğu zaman sanatçı değil bir firma ya da başka biri yükler; kanal adı sanatçı
// olmayabilir. Sırayla:
//  1) YouTube'un kendi "Bu videodaki müzik" bilgisi (Cloudflare aracısından, varsa) — ama sadece o isim
//     başlıkta ya da kanal adında da geçiyorsa. YouTube cover'ları bazen şarkıyı yeniden yayınlayan
//     başka birine bağlıyor (ör. Tuanna'nın cover'ı → "westside"); öyleyse aşağıdaki tahmine geçilir,
//  2) "Sanatçı - Topic" otomatik kanalları → sanatçı,
//  3) cover'lar → söyleyen kişi (kanal),
//  4) başlık "Sanatçı - Şarkı" ise: kanal başlıkta geçiyorsa kanal sanatçının kendisidir,
//     geçmiyorsa (firma, sözler/lyrics kanalı) başlıktaki sanatçı alınır,
//  5) hiçbiri yoksa kanal.
// Spotify'dan gelen şarkılarda "kanal" zaten sanatçıdır.
const resmiSanatcilar = new Map(); // videoId -> sanatçı (YouTube'un müzik bilgisinden)
const BASLIK_AYIRICI = /\s+[-–—]\s+/;

function kanaliTemizle(kanal) {
  return String(kanal || "").replace(/\s*-\s*Topic$/i, "").replace(/\s*VEVO$/i, "").replace(/\s+(Official|Resmi)$/i, "").trim();
}

function sadeMetin(metin) {
  return String(metin || "").toLocaleLowerCase("tr").replace(/[^\p{L}\p{N}]/gu, "");
}

// Resmî sanatçı adı (ya da "A, B & C" gibi birden çok isimden biri) başlıkta ya da kanal adında geçiyor mu?
function resmiDogrulanir(resmi, baslik, kanal) {
  if (!baslik && !kanal) return true;
  const sadeBaslik = sadeMetin(baslik);
  const sadeKanal = sadeMetin(kanal);
  return [resmi, ...resmi.split(/\s*(?:,|&|\bfeat\.?|\bft\.?|\bve\b|\bx\b)\s*/i)].some((ad) => {
    const sade = sadeMetin(ad);
    return sade.length >= 2 && (sadeBaslik.includes(sade) || (sadeKanal && (sadeKanal.includes(sade) || sade.includes(sadeKanal))));
  });
}

function sanatciBul(sarki) {
  if (!sarki) return "";
  const kanalHam = String(sarki.kanal || "");
  const kanal = kanaliTemizle(kanalHam);
  const baslik = String(sarki.baslik || "");
  const resmi = gecerliId(sarki.videoId) ? resmiSanatcilar.get(sarki.videoId) : "";
  if (resmi && resmiDogrulanir(resmi, baslik, kanal)) return resmi;
  if (!gecerliId(sarki.videoId) || /\s-\s*Topic$/i.test(kanalHam)) return kanal;
  if (/\bcover\b/i.test(baslik)) return kanal ? kanal + " (cover)" : "";
  const parcalar = baslik.split(BASLIK_AYIRICI);
  if (parcalar.length >= 2) {
    const sol = parcalar[0].replace(/^["'“”]+|["'“”]+$/g, "").trim().slice(0, 60);
    const sadeKanal = sadeMetin(kanal);
    const sadeSol = sadeMetin(sol);
    if (sadeKanal && sadeSol && (sadeSol.includes(sadeKanal) || sadeKanal.includes(sadeSol))) return sol;
    if (sadeKanal && sadeMetin(baslik).includes(sadeKanal)) return kanal;
    if (sol) return sol;
  }
  return kanal;
}

// YouTube'un "Bu videodaki müzik" bilgisini Cloudflare aracısından toplu sorar (?sanatci=id1,id2,...).
// Cevap tarayıcıda saklanır; ekrandaki ".sanatci[data-video]" etiketleri ve çalan şarkı yerinde güncellenir.
const sanatciKuyrugu = new Set();
const sanatciSarkilari = new Map(); // videoId -> şarkı (cevap gelince başlık/kanalla doğrulamak için)
let sanatciZamanlayici = null;
let sanatciAracisiBekle = 0; // aracı cevap vermezse bir süre sorulmaz

function resmiSanatciSor(sarki) {
  const videoId = sarki && sarki.videoId;
  if (gecerliId(videoId)) sanatciSarkilari.set(videoId, sarki);
  if (!AYARLAR.spotifyAraci || !gecerliId(videoId) || resmiSanatcilar.has(videoId) || Date.now() < sanatciAracisiBekle) return;
  const kayitli = hafizadanOku("sanatci:" + videoId);
  if (kayitli !== null) {
    resmiSanatcilar.set(videoId, kayitli);
    return;
  }
  resmiSanatcilar.set(videoId, ""); // soruldu; cevap gelene kadar tahmin gösterilir
  sanatciKuyrugu.add(videoId);
  clearTimeout(sanatciZamanlayici);
  sanatciZamanlayici = setTimeout(sanatcilariGetir, 300);
}

async function sanatcilariGetir() {
  const idler = [...sanatciKuyrugu].slice(0, 20);
  idler.forEach((id) => sanatciKuyrugu.delete(id));
  if (!idler.length) return;
  if (sanatciKuyrugu.size) sanatciZamanlayici = setTimeout(sanatcilariGetir, 300);
  let veri = null;
  try {
    veri = await (await araciIstegi("sanatci=" + idler.join(","))).json();
  } catch (e) { }
  // Aracı bu özelliği bilmiyorsa (eski sürüm) ya da ulaşılamadıysa sonuç saklanmaz; 10 dk sonra tekrar sorulur
  if (!veri || !veri.sanatcilar) {
    sanatciAracisiBekle = Date.now() + 10 * 60 * 1000;
    sanatciKuyrugu.clear();
    return idler.forEach((id) => resmiSanatcilar.delete(id));
  }
  let calanDegisti = false;
  for (const id of idler) {
    const sanatci = String(veri.sanatcilar[id] || "").slice(0, 80);
    resmiSanatcilar.set(id, sanatci);
    hafizayaYaz("sanatci:" + id, sanatci);
    if (!sanatci) continue;
    const ad = sanatciBul(sanatciSarkilari.get(id) || { videoId: id });
    document.querySelectorAll('.sanatci[data-video="' + id + '"]').forEach((e) => { e.textContent = ad; });
    if (typeof simdiki !== "undefined" && simdiki && simdiki.videoId === id) calanDegisti = true;
  }
  if (calanDegisti && typeof arayuzuGuncelle === "function") arayuzuGuncelle();
}

// Aynı şarkıyı tanımak için: YouTube kimliği, yoksa arama metni.
function sarkiKimligi(s) {
  return s ? (gecerliId(s.videoId) ? s.videoId : "?" + (s.arama || "")) : "";
}

function hafizadanOku(anahtar) {
  try { return localStorage.getItem(anahtar); } catch (e) { return null; }
}

function hafizayaYaz(anahtar, deger) {
  try { localStorage.setItem(anahtar, deger); } catch (e) { }
}

// Küçük DOM kurucu: el("div", { className: "x", onclick: fn }, "metin", altEleman)
function el(etiket, ozellikler, ...cocuklar) {
  const e = document.createElement(etiket);
  for (const [ad, deger] of Object.entries(ozellikler || {})) {
    if (deger === undefined || deger === null || deger === false) continue;
    if (ad.startsWith("on")) e.addEventListener(ad.slice(2), deger);
    else if (ad === "style" && typeof deger === "object") Object.assign(e.style, deger);
    else if (ad in e && ad !== "list") e[ad] = deger;
    else e.setAttribute(ad, deger === true ? "" : deger);
  }
  for (const c of cocuklar.flat()) {
    if (c === null || c === undefined || c === false) continue;
    e.append(c instanceof Node ? c : String(c));
  }
  return e;
}

function dosyaIndir(dosyaAdi, veri) {
  const blob = new Blob([JSON.stringify(veri, null, 2)], { type: "application/json" });
  const adres = URL.createObjectURL(blob);
  el("a", { href: adres, download: dosyaAdi }).click();
  setTimeout(() => URL.revokeObjectURL(adres), 1000);
}

function dosyaSec(kabul) {
  return new Promise((coz) => {
    const girdi = el("input", { type: "file", accept: kabul });
    girdi.addEventListener("change", () => coz(girdi.files[0] || null));
    girdi.click();
  });
}

let bildirimZamanlayici;
function bildir(metin) {
  const kutu = $("bildirim");
  kutu.textContent = metin;
  kutu.classList.add("gorunur");
  clearTimeout(bildirimZamanlayici);
  // Uzun mesaj daha uzun kalır (okumaya yetsin): 3,2 sn + harf başına 40 ms, en çok 8 sn
  bildirimZamanlayici = setTimeout(() => kutu.classList.remove("gorunur"), Math.min(8000, 3200 + String(metin).length * 40));
}

// Geri alınabilir iş bildirimi: "… geçildi · Geri al". 6 sn durur; düğmeye basınca iş geri alınır.
function bildirGeriAl(metin, geriAl) {
  const kutu = $("bildirim");
  const tus = el("button", { type: "button", className: "bildirim-geri", onclick: () => {
    kutu.classList.remove("gorunur", "eylemli");
    try { geriAl(); bildir("Geri alındı"); } catch (e) { bildir("Geri alınamadı"); }
  } }, "Geri al");
  kutu.replaceChildren(el("span", {}, metin + " "), tus);
  kutu.classList.add("gorunur", "eylemli");
  clearTimeout(bildirimZamanlayici);
  bildirimZamanlayici = setTimeout(() => kutu.classList.remove("gorunur", "eylemli"), 6000);
}

// Odadakiler listesi. Her kayıt { ad, foto, zaman }; "zaman" odadaki sekme açık kaldıkça dakikada bir
// yenilenir. 3 dakikadır yenilenmeyen kayıtlar (kapanmamış eski sekme, kopmuş bağlantı) ve zamanı
// olmayan eski biçimli kayıtlar gösterilmez; böylece kimse girmediği bir odada görünmez.
const VARLIK_ESKIME = 3 * 60 * 1000;

function katilanListesi(veri) {
  const sinir = sunucuZamani() - VARLIK_ESKIME;
  return Object.entries(veri || {}).filter(([, k]) => k && typeof k === "object" && k.zaman > sinir)
    .map(([id, k]) => ({ id, ad: k.ad || "Misafir", foto: k.foto || "" }));
}

// Sadece Google profil fotoğrafı adresleri gösterilir; başka bir sunucuya istek atılıp
// ziyaretçilerin IP adresi toplanamaz (kurallar da aynısını zorunlu kılar).
function guvenliFoto(adres) {
  return typeof adres === "string" && /^https:\/\/lh\d\.googleusercontent\.com\//.test(adres) ? adres : "";
}

function avatarOgesi(kisi) {
  if (guvenliFoto(kisi.foto)) {
    return el("img", { className: "avatar", src: kisi.foto, alt: "", title: kisi.ad, referrerPolicy: "no-referrer" });
  }
  // Fotoğrafı olmayanlar için baş harf
  return el("span", { className: "avatar harf", title: kisi.ad }, (kisi.ad || "?").trim().charAt(0).toLocaleUpperCase("tr"));
}

function avatarYigini(kisiler, enFazla) {
  return el("span", { className: "avatar-yigini" }, kisiler.slice(0, enFazla).map(avatarOgesi));
}

// Bir odadakileri fotoğraf ve isimleriyle açılır menüde listeler. Yöneticiye her kişinin yanında
// "başka odaya taşı" ve "odadan çıkar" tuşları da çıkar (yonetim.js).
function kisileriGoster(hedef, kisiler, odaKimligi) {
  if (!kisiler.length) return;
  menuAc(hedef, [
    { baslik: "Şu an odada (" + kisiler.length + ")" },
    ...kisiler.map((k) => ({
      dugum: el("div", { className: "kisi-satiri" }, avatarOgesi(k), el("span", {}, k.ad),
        yonetici && odaKimligi && k.id ? kisiIslemTuslari(odaKimligi, k) : null)
    }))
  ]);
}

// ---------- Pencereler ----------

// Esc pencereyi kapatır: "Vazgeç / İptal / Kapat / Tamam" düğmesi varsa ona basılmış sayılır (onay bekleyen
// işler "vazgeçildi" diye sonuçlansın), yoksa pencere doğrudan kapanır. Kapanınca odak açan öğeye döner.
let pencereOncesiOdak = null;
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || $("pencere").hidden) return;
  e.preventDefault();
  e.stopPropagation();
  const kapatan = [...$("pencereKart").querySelectorAll(".pencere-tuslari button")]
    .find((b) => /^(Vazgeç|İptal|Kapat|Tamam)$/i.test(b.textContent.trim()));
  if (kapatan) kapatan.click(); else pencereKapat();
}, true);

function pencereAc(baslik, icerik, dugmeler) {
  const kart = $("pencereKart");
  if ($("pencere").hidden) pencereOncesiOdak = document.activeElement;
  kart.replaceChildren(
    el("h2", { id: "pencereBaslik" }, baslik),
    ...(Array.isArray(icerik) ? icerik : [icerik]),
    el("div", { className: "pencere-tuslari" }, dugmeler.map((d) =>
      el("button", { className: d.ana ? "tus-ana" : d.tehlike ? "tus-tehlike" : "tus-cerceve", onclick: d.is }, d.yazi)))
  );
  $("pencere").hidden = false;
  // Odak pencereye girer: varsa ilk yazı kutusuna, yoksa ana düğmeye
  const ilk = kart.querySelector("input, textarea, select") || kart.querySelector(".pencere-tuslari .tus-ana") || kart.querySelector("button");
  if (ilk) setTimeout(() => ilk.focus(), 30);
}

function pencereKapat() {
  $("pencere").hidden = true;
  const onceki = pencereOncesiOdak;
  pencereOncesiOdak = null;
  if (onceki && onceki.isConnected && typeof onceki.focus === "function") { try { onceki.focus({ preventScroll: true }); } catch (e) { } }
}

function onayla(baslik, mesaj, evetYazisi = "Evet", tehlikeli = false) {
  return new Promise((coz) => {
    pencereAc(baslik, el("p", {}, mesaj), [
      { yazi: "Vazgeç", is: () => { pencereKapat(); coz(false); } },
      { yazi: evetYazisi, ana: !tehlikeli, tehlike: tehlikeli, is: () => { pencereKapat(); coz(true); } }
    ]);
  });
}

function metinSor(baslik, aciklama, varsayilan = "", enFazla = 60) {
  return new Promise((coz) => {
    const girdi = el("input", { className: "metin-kutusu", value: varsayilan, maxLength: enFazla });
    const bitir = (deger) => { pencereKapat(); coz(deger); };
    girdi.addEventListener("keydown", (e) => { if (e.key === "Enter") bitir(girdi.value.trim() || null); });
    pencereAc(baslik, [aciklama ? el("p", {}, aciklama) : null, girdi].filter(Boolean), [
      { yazi: "Vazgeç", is: () => bitir(null) },
      { yazi: "Tamam", ana: true, is: () => bitir(girdi.value.trim() || null) }
    ]);
  });
}

$("pencere").addEventListener("mousedown", (e) => { if (e.target === $("pencere")) pencereKapat(); });

// Bir düğmenin yanında açılan küçük menü
function menuAc(hedef, ogeler) {
  const menu = $("acilirMenu");
  menu.replaceChildren(...ogeler.map((o) => o.dugum ? o.dugum : o.baslik
    ? el("div", { className: "menu-baslik" }, o.baslik)
    : el("button", { onclick: () => { menuKapat(); o.is(); } }, o.yazi)));
  menu.hidden = false;
  const kutu = hedef.getBoundingClientRect();
  const genislik = menu.offsetWidth;
  const yukseklik = menu.offsetHeight;
  menu.style.left = Math.max(8, Math.min(kutu.right - genislik, innerWidth - genislik - 8)) + "px";
  menu.style.top = (kutu.bottom + yukseklik + 8 < innerHeight ? kutu.bottom + 4 : kutu.top - yukseklik - 4) + "px";
}

function menuKapat() {
  $("acilirMenu").hidden = true;
}

document.addEventListener("mousedown", (e) => {
  if (!$("acilirMenu").hidden && !$("acilirMenu").contains(e.target)) menuKapat();
});

// ---------- Firebase ve oturum ----------

function firebaseBaslat() {
  const fb = AYARLAR.firebase || {};
  if (!fb.apiKey || !fb.databaseURL) return "config.js doldurulmamış.";
  if (typeof firebase === "undefined") return "Firebase yüklenemedi, internet bağlantını kontrol et.";
  try {
    firebase.initializeApp(fb);
    db = firebase.database();
    auth = firebase.auth();
    db.ref(".info/serverTimeOffset").on("value", (s) => { sunucuFarki = s.val() || 0; });
    auth.onAuthStateChanged(oturumDegisti);
    return null;
  } catch (e) {
    return "Firebase ayarlarında sorun var: " + e.message;
  }
}

// Site sadece Google hesabıyla (doğrulanmış e-postalı) girenlere açık. Firebase kuralları ve sunucular da aynı
// şeyi ister; buradaki kontrol sadece ekranın doğru açılması için (asıl koruma kurallarda ve sunucularda).
function googleHesabiMi(k) {
  if (!k) return false;
  const yerelDeneme = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !k.providerData;
  return yerelDeneme || (k.emailVerified === true && (k.providerData || []).some((p) => p && p.providerId === "google.com"));
}

function googleGirisli() {
  return googleHesabiMi(kullanici);
}

// Sonradan eklenen oturum dinleyicilerine (site giriş yapılınca başlatılır) şu anki durum bir kez daha bildirilir
function oturumuYenidenBildir() {
  oturumDinleyicileri.forEach((fn) => fn(kullanici));
}

// Sunuculara (Spotify aracısı, okey) giden isteklerde kim olduğunu kanıtlayan Firebase kimlik kartı
async function kimlikKarti() {
  if (!kullanici || !kullanici.getIdToken) return null;
  try { return await kullanici.getIdToken(); } catch (e) { return null; }
}

// Spotify/YouTube aracısına istek: kimlik kartı başlıkta gider (aracı kartsız isteği reddeder)
async function araciIstegi(sorgu) {
  const kart = await kimlikKarti();
  if (!kart) throw new Error("Önce Google hesabınla giriş yap.");
  return fetch(AYARLAR.spotifyAraci + "?" + sorgu, { headers: { "Authorization": "Bearer " + kart } });
}

async function oturumDegisti(k) {
  if (k && !googleHesabiMi(k)) {
    // Google dışı (ya da e-postası doğrulanmamış) hesap: site açılmaz
    try { await auth.signOut(); } catch (e) { }
    k = null;
  }
  kullanici = k;
  yonetici = false;
  yasakli = false;
  if (k) {
    const eposta = (k.email || "").toLowerCase();
    yonetici = !!YONETICI_EPOSTA && eposta === YONETICI_EPOSTA;
    try {
      const [yonetimKaydi, yasakKaydi] = await Promise.all([
        db.ref("yoneticiler/" + k.uid).get(),
        db.ref("yasakli/" + k.uid).get()
      ]);
      if (yonetimKaydi.val() === true) yonetici = true;
      yasakli = yasakKaydi.val() === true;
    } catch (e) { }
    db.ref("kullanicilar/" + k.uid).update({
      ad: (k.displayName || "İsimsiz").slice(0, 60),
      foto: (k.photoURL || "").slice(0, 500),
      eposta: (k.email || "").slice(0, 100),
      sonGiris: firebase.database.ServerValue.TIMESTAMP
    }).catch(() => { });
  }
  oturumRozetleriniCiz();
  oturumDinleyicileri.forEach((fn) => fn(kullanici));
}

function oturumDegisince(fn) {
  oturumDinleyicileri.push(fn);
}

async function googleIleGiris() {
  if (!auth) return bildir("Giriş şu an kullanılamıyor.");
  try {
    await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
  } catch (e) {
    if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") {
      bildir("Giriş yapılamadı: " + (e.message || e.code));
    }
  }
}

function kisaAd() {
  if (!kullanici) return null;
  return (kullanici.displayName || "").split(" ")[0].slice(0, 20) || null;
}

const GOOGLE_SIMGESI = '<svg viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

function googleTusu(yazi = "Google ile giriş") {
  const tus = el("button", { className: "google-tus", onclick: googleIleGiris });
  tus.innerHTML = GOOGLE_SIMGESI;
  tus.append(yazi);
  return tus;
}

function oturumRozetleriniCiz() {
  document.querySelectorAll(".oturum-kutusu").forEach((kutu) => {
    if (!auth) { kutu.replaceChildren(); return; }
    if (!kullanici) { kutu.replaceChildren(googleTusu()); return; }
    // Fotoğrafı yoksa (ya da güvenli adres değilse) boş müzik simgesi yerine adının baş harfi görünür;
    // telefonda ad gizlendiği için düğmenin ne olduğu ekran okuyucuya da söylenir
    const cip = el("button", { className: "kullanici-cipi", title: kullanici.email || "", "aria-label": "Hesabım: " + (kisaAd() || "") },
      guvenliFoto(kullanici.photoURL)
        ? el("img", { src: kullanici.photoURL, alt: "", referrerPolicy: "no-referrer" })
        : avatarOgesi({ ad: kisaAd() || "?" }),
      el("span", { className: "cip-adi" }, kisaAd() || "Hesabım"));
    cip.addEventListener("click", () => menuAc(cip, [
      { baslik: kullanici.email || "" },
      ...(yonetici ? [{ yazi: "🛡️ Yönetim paneli", is: yonetimiAc }] : []),
      { yazi: "Çıkış yap", is: () => auth.signOut() }
    ]));
    kutu.replaceChildren(cip);
  });
}
