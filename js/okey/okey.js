// Odadaki okey masası: üst çubuktaki "🀄 Okey" düğmesi, fotoğrafların yerine çıkan masa katmanı ve masa sunucusuyla
// (okey-sunucu, Cloudflare) bağlantı. Kurallar sunucuda uygulanır; burada çizilir ve oyuncunun yapmak istediği
// gönderilir. Istakadaki diziliş (taşların yeri) oyuncunun kendi ekranındadır; sunucu sadece hangi taşların
// elinde olduğunu bilir.
//
// Masa hep "ben alttayım" diye çizilir: sunucudaki koltuk numaraları (0-3) oturduğum (izleyiciysem yancısı
// olduğum, yoksa 0.) koltuk alta gelecek şekilde döndürülür. Oyun saat yönünün tersine döner: sağımdaki
// sunucuda bir sonraki koltuktur.

(function () {
  "use strict";
  const K = window.OkeyKurallar;
  const YUVA = 30, SATIR = 15;
  const RENKLER = ["#8a5a3c", "#2f6fb0", "#2f8f5a", "#a8326e"];

  // Sunucu adresi. Kendi bilgisayarında denerken (localhost) yerel sunucu; ?okeySunucu=http://127.0.0.1:8788 ile başka port
  function sunucuAdresi() {
    const p = new URLSearchParams(location.search).get("okeySunucu");
    if (p && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(p)) return p;
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return "http://127.0.0.1:8787";
    return AYARLAR.okeySunucu;
  }

  let tus = null, kok = null, masa = null, ws = null, durum = null;
  let acik = false, yeniden = 0, ofset = 0, sureZamani = null;
  let yuvalar = Array(YUVA).fill(null), elAnahtari = null, yeniId = null;
  let kuyruk = Promise.resolve();   // olay animasyonları sırayla oynar, sonra durum çizilir

  const benimKoltugum = () => (durum ? durum.ben.koltuk : -1);
  const oturuyorum = () => benimKoltugum() >= 0;
  const baz = () => (oturuyorum() ? benimKoltugum() : durum && durum.ben.yanci != null ? durum.ben.yanci : 0);
  const gorunen = (s) => (s - baz() + 4) % 4;      // sunucu koltuğu → ekrandaki yer (0 alt, 1 sağ, 2 üst, 3 sol)
  const sunucudaki = (v) => (v + baz()) % 4;
  const ad = (s) => (durum && durum.koltuklar[s] && durum.koltuklar[s].ad) || "Oyuncu";

  // ---------- bağlantı ----------
  // Giriş yapmamış oyuncunun kalıcı kimliği (sayfayı yenileyince koltuğuna geri dönsün).
  // Test düzeneğinde her sekme ?kim= ile ayrı kişidir.
  function misafirKimligi() {
    const kim = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).get("kim");
    const anahtar = "okeyMisafir" + (kim ? ":" + kim : "");
    try {
      let id = localStorage.getItem(anahtar);
      if (!/^[a-z0-9]{16}$/.test(id || "")) {
        id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
        localStorage.setItem(anahtar, id);
      }
      return id;
    } catch (e) {
      return "misafir" + Math.random().toString(36).slice(2, 11).padEnd(9, "0");
    }
  }

  const benimAdim = () => (typeof isim !== "undefined" && isim) || "Misafir";
  let soylenenAd = null;
  async function merhaba() {
    const kart = await kimlikKarti();
    soylenenAd = benimAdim();
    // Sunucu sadece Google girişli kimlik kartını kabul eder. Misafir kimliği yalnız kendi bilgisayarımızdaki
    // deneme düzeneği için gönderilir (yerel sunucu dışında reddedilir).
    const yerel = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    gonder({ t: "merhaba", kart, ad: soylenenAd, misafir: yerel ? { id: misafirKimligi(), ad: soylenenAd } : undefined });
  }
  // Odaya katılırken ad sonradan yazılır: değişince masaya yeni adla yeniden merhaba denir
  setInterval(() => { if (ws && ws.readyState === 1 && soylenenAd !== benimAdim()) merhaba(); }, 1500);

  function baglan() {
    if (ws && ws.readyState <= 1) return;
    // Sayfa yeni açıldıysa oda henüz yüklenmemiş olabilir: biraz sonra yeniden dene
    if (typeof odaId === "undefined" || !odaId) { if (acik) setTimeout(baglan, 500); return; }
    ws = new WebSocket(sunucuAdresi().replace(/^http/, "ws") + "/masa/" + encodeURIComponent(odaId));
    ws.onopen = () => { yeniden = 0; merhaba(); };
    ws.onmessage = (e) => { try { mesajAl(JSON.parse(e.data)); } catch (h) { } };
    ws.onclose = () => {
      ws = null;
      if (!acik && !oturuyorum()) return;      // masa kapalı ve oturmuyorsam yeniden bağlanmaya gerek yok
      setTimeout(baglan, Math.min(10000, 800 * 2 ** yeniden++));
      if (masa) masa.bildir("Masa bağlantısı koptu, yeniden bağlanılıyor…", "ceza");
    };
  }

  function gonder(mesaj) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(mesaj));
    else if (masa && mesaj.t !== "merhaba") masa.bildir("Masaya bağlanılıyor, birazdan yeniden dene");
  }

  // Bitmiş oyunun son eli, onu oynanırken görenlerin ekranında kalır (kim ne açmış bakılsın). Masaya sonradan gelene
  // ya da herkes kalkınca gösterilmez: masa boş ve yeni oyuna hazır görünür.
  let gorulenEl = null;
  function eskiEliKaldir() {
    const E = durum.el;
    if (!E) return;
    const anahtar = (durum.oyun && durum.oyun.id) + ":" + (durum.oyun ? durum.oyun.eller.length - (E.bitti ? 1 : 0) : 0);
    if (!E.bitti) { gorulenEl = anahtar; return; }
    if (durum.oyun && !durum.oyun.bitis) return;   // oyun sürüyor: sonraki el beklenirken son el görünür
    if (gorulenEl !== anahtar || durum.koltuklar.every((x) => x.bos)) durum.el = null;
  }

  function mesajAl(m) {
    if (m.t === "hata") { if (masa) masa.bildir(m.metin); return; }
    if (m.t !== "guncel") return;
    kuyruk = kuyruk.then(() => olaylariOynat(m.olaylar || [])).then(() => {
      durum = m.durum;
      eskiEliKaldir();
      ofset = durum.sunucuZamani - Date.now();
      dugmeyiGuncelle();
      OyunKabugu.durumYayinla("okey", {
        oturan: durum.koltuklar.filter((x) => !x.bos).length, izleyici: durum.izleyici,
        oyunVar: !!((durum.el && !durum.el.bitti) || (durum.oyun && !durum.oyun.bitis)), oturuyorum: oturuyorum()
      });
      uygula();
      // Yeni eli başka biri başlattıysa önceki elin sonuç penceresi masanın üstünde kalmasın
      if (sonucPenceresi && durum.el && !durum.el.bitti) { sonucPenceresi.kapat(); sonucPenceresi = null; }
      for (const o of m.olaylar || []) if (o.tur === "elBitti") sonucuGoster(o.baslik);
    }).catch(() => { });
  }

  // ---------- olay animasyonları ----------
  async function olaylariOynat(olaylar) {
    if (!masa || !durum || !acik) return;
    const O = masa.oge;
    for (const o of olaylar) {
      const v = gorunen(o.k);
      const ben = v === 0 && oturuyorum();
      try {
        if (o.tur === "cek") await masa.ucur(O.deste(), ben ? O.yuva(bosYuva()) : O.rakipIstaka(v), null, 360);
        else if (o.tur === "at") await masa.ucur(ben ? O.tas(o.tas.id) : O.rakipIstaka(v), O.atilan(v), o.tas, 380);
        else if (o.tur === "soldanAl") await masa.ucur(O.atilanUst(gorunen((o.k + 3) % 4)), ben ? O.yuva(bosYuva()) : O.rakipIstaka(v), o.tas, 380);
        else if (o.tur === "geriBirak") await masa.ucur(ben ? O.tas(o.tas.id) : O.rakipIstaka(v), O.atilan(gorunen((o.k + 3) % 4)), o.tas, 380);
        else if (o.tur === "ceza") { masa.puanUcur(v, o.miktar); masa.bildir(ad(o.k) + ": " + o.neden + (o.miktar > 0 ? " +" : " ") + o.miktar, "ceza"); }
        else if (o.tur === "acti") masa.bildir(ad(o.k) + " " + o.deger + (o.cift ? " çift" : "") + " ile açtı");
        else if (o.tur === "sure") masa.bildir(ad(o.k) + ": süre doldu, otomatik oynandı");
        else if (o.tur === "islekGosterildi") {
          masa.islekVurgula(o.per);
          const E = durum.el, per = E && E.perler[o.per];
          masa.bildir(ad(o.k) + " gösterdi: " + ad(o.atan) + " işlek attı" +
            (per ? " (" + masa.tasAdi(o.tas, E.okey) + " → " + masa.perAdi(per, E.okey) + ")" : ""), "ceza");
          await new Promise((r) => setTimeout(r, 2200));   // ceza yazısından önce okunsun
        }
        else if (o.tur === "islekDegil") masa.bildir(ad(o.k) + " gösterdi ama taş o pere işlenmiyor (ceza yok)");
        else if (o.tur === "bilgi" || o.tur === "cikarildi") masa.bildir(o.metin);
        else if (o.tur === "bitirildi") masa.bildir("Oyun bitirildi" + (o.ad ? " (" + o.ad + ")" : ""), "ceza");
      } catch (e) { }
    }
  }

  // ---------- ıstaka (benim ekranımdaki diziliş) ----------
  // Seri/Çift diz'den önceki kendi dizilişim ("Geri al"). Elle taş oynatınca ya da yeni el gelince unutulur.
  let oncekiDizilis = null;
  function diz(nasil) {
    if (!oturuyorum() || !durum.el) return;
    if (!oncekiDizilis) oncekiDizilis = yuvalar.slice();
    yuvalar = K.istakayaYerlestir(nasil(durum.el), YUVA, SATIR);
    uygula();
  }
  // Arada çekilen ya da atılan taş varsa uygula() ıstakayı elimdeki taşlarla eşler
  function dizmeyiGeriAl() {
    if (!oncekiDizilis) return;
    yuvalar = oncekiDizilis;
    oncekiDizilis = null;
    uygula();
  }
  const yeriBul = (id) => yuvalar.findIndex((t) => t && t.id === id);
  function bosYuva() {
    const bos = (i) => i < 0 || i >= YUVA || !yuvalar[i];
    for (let i = YUVA - 1; i >= 0; i--) {
      const kenar = (d) => Math.floor((i + d) / SATIR) !== Math.floor(i / SATIR);
      if (!yuvalar[i] && (kenar(-1) || bos(i - 1)) && (kenar(1) || bos(i + 1))) return i;
    }
    return yuvalar.lastIndexOf(null);
  }

  // Sunucunun söylediği taşlarla ıstakayı eşle: yeni el gelince baştan dizilir; sonra sadece giden taşlar
  // kalkar, gelen taşlar boş bir yuvaya konur (oyuncunun dizdiği yerler bozulmaz)
  function istakayiEsle(E) {
    const taslar = E && E.taslar;
    if (!taslar || !oturuyorum()) { yuvalar = Array(YUVA).fill(null); elAnahtari = oncekiDizilis = null; return; }
    const anahtar = (durum.oyun && durum.oyun.id) + ":" + E.gosterge.id + ":" + E.okey.r + "/" + E.okey.n;
    if (anahtar !== elAnahtari) {
      elAnahtari = anahtar;
      oncekiDizilis = null;
      yuvalar = K.istakayaYerlestir(K.seriDiz(taslar, E.okey), YUVA, SATIR);
      yeniId = null;
      return;
    }
    const ids = new Set(taslar.map((t) => t.id));
    yuvalar = yuvalar.map((t) => (t && ids.has(t.id) ? t : null));
    for (const t of taslar) {
      if (yeriBul(t.id) < 0) { yuvalar[bosYuva()] = t; yeniId = t.id; }
    }
  }

  function tasTasi(id, hedef) {
    if (!oturuyorum()) return;
    const kaynak = yeriBul(id);
    if (kaynak < 0 || kaynak === hedef) return;
    const tas = yuvalar[kaynak];
    if (!yuvalar[hedef]) { yuvalar[hedef] = tas; yuvalar[kaynak] = null; }
    else {
      yuvalar[kaynak] = null;
      const satirBasi = Math.floor(hedef / SATIR) * SATIR;
      let bos = -1;
      for (let i = hedef; i < satirBasi + SATIR; i++) if (!yuvalar[i]) { bos = i; break; }
      if (bos >= 0) { for (let i = bos; i > hedef; i--) yuvalar[i] = yuvalar[i - 1]; }
      else {
        for (let i = hedef; i >= satirBasi; i--) if (!yuvalar[i]) { bos = i; break; }
        if (bos < 0) { yuvalar[kaynak] = tas; return; }
        for (let i = bos; i < hedef; i++) yuvalar[i] = yuvalar[i + 1];
      }
      yuvalar[hedef] = tas;
    }
    yeniId = oncekiDizilis = null;
    uygula();
  }

  // Klavyeyle taşıma: taş yanındaki yuvayla yer değiştirir
  function tasDegis(id, hedef) {
    const kaynak = yeriBul(id);
    if (!oturuyorum() || kaynak < 0 || hedef < 0 || hedef >= YUVA) return;
    [yuvalar[kaynak], yuvalar[hedef]] = [yuvalar[hedef], yuvalar[kaynak]];
    yeniId = oncekiDizilis = null;
    uygula();
  }

  // Istakadaki bir peri (bas..son yuvaları) bütün olarak taşır; hedef, perin ilk taşının gideceği yuva. Satır sonuna
  // taşıyorsa per sola çekilir. Gideceği yuvalarda başka taş varsa taşınmaz (per yerinde kalır).
  function perTasi(bas, son, hedef) {
    if (!oturuyorum()) return;
    const uzunluk = son - bas + 1;
    const satirBasi = Math.floor(hedef / SATIR) * SATIR;
    hedef = Math.min(hedef, satirBasi + SATIR - uzunluk);
    if (hedef === bas) return;
    const taslar = yuvalar.slice(bas, son + 1);
    const yeni = yuvalar.slice();
    for (let i = bas; i <= son; i++) yeni[i] = null;
    for (let i = 0; i < uzunluk; i++) if (yeni[hedef + i]) { masa.bildir("Per oraya sığmıyor, boş bir yere bırak"); return; }
    taslar.forEach((t, i) => { yeni[hedef + i] = t; });
    yuvalar = yeni;
    yeniId = oncekiDizilis = null;
    uygula();
  }

  // ---------- açış ve işleme (doğrulama sunucuda; burada düğmelerin durumu ve gönderilecek gruplar) ----------
  function ayar() { return Object.assign({}, K.VARSAYILAN, durum.ayar); }
  const benimTaslarim = () => yuvalar.filter(Boolean);
  const gostergeIcin = (E) => (E.gostergeMasada ? E.gosterge : null);

  function acilisDurumu() {
    const E = durum.el;
    const k = benimKoltugum();
    const a = ayar();
    const gruplar = K.gruplariBul(yuvalar, SATIR);
    const seri = gruplar.flatMap((g) => K.gruptakiPerler(g, E.okey, a));
    // Çiftler elin tamamından sayılır (yan yana dizmek gerekmez); seri açan sonradan çift koyacaksa ıstakada dizdikleri
    const elinCiftleri = K.eldekiCiftler(benimTaslarim(), E.okey);
    const cift = E.acti[k] === "seri" ? K.istakadakiCiftler(gruplar, E.okey, gostergeIcin(E), a) : elinCiftleri;
    const seriDeger = seri.reduce((t, g) => t + K.perCoz(g, E.okey, a).puan, 0);
    const kalan = benimTaslarim().length;
    const seriTas = seri.reduce((t, x) => t + x.length, 0);
    const ciftTas = cift.reduce((t, x) => t + x.length, 0);
    const yandan = E.yandanId && benimTaslarim().find((t) => t.id === E.yandanId);
    const icinde = (gs) => {
      if (!yandan) return true;
      const y = K.kimlik(yandan, E.okey);
      return gs.flat().some((t) => !K.okeyMi(t, E.okey) && ((x) => x.r === y.r && x.n === y.n)(K.kimlik(t, E.okey)));
    };
    if (E.acti[k]) {
      // Açtığı türün dışındakini ancak masada o türle açmış başka biri varsa koyabilir (önce perler, çiftler sonraki basışta)
      const serbest = (tur) => E.acti[k] === tur || E.acti.some((x, i) => i !== k && x === tur);
      const yeni = serbest("seri") && seri.length ? seri : serbest("cift") ? cift : [];
      const yeniPer = yeni.length > 0 && kalan - yeni.reduce((t, x) => t + x.length, 0) >= 1;
      return { acti: true, gruplar: yeni, yeniPer, engel: yeni.length && !yeniPer ? "Atacak bir taş kalmalı" : "" };
    }
    const seriBaraj = K.acmaBaraji(E.acilislar, "seri", k, a);
    const ciftBaraj = K.acmaBaraji(E.acilislar, "cift", k, a);
    // Açmaya engel olan şey (düğmenin yanında yazar); açılabiliyorsa boş
    const seriYeter = seri.length > 0 && (seriDeger >= seriBaraj || seriTas === kalan - 1);
    const ciftYeter = cift.length >= ciftBaraj;
    const engel = !seriYeter && !ciftYeter ? "Seriye " + (seriBaraj - seriDeger) + ", çifte " + (ciftBaraj - cift.length) + " eksik"
      : !(seriYeter && icinde(seri)) && !(ciftYeter && icinde(cift)) ? "Soldan aldığın taş açtıklarında yok"
        : "Atacak bir taş kalmalı";
    return {
      engel, acti: false, seri: seriDeger, cift: cift.length, seriBaraj, ciftBaraj, seriGruplar: seri, ciftGruplar: cift,
      seriOlur: seri.length && (seriDeger >= seriBaraj || seriTas === kalan - 1) && icinde(seri) && kalan - seriTas >= 1,
      ciftOlur: cift.length >= ciftBaraj && icinde(cift) && kalan - ciftTas >= 1
    };
  }

  function ac() {
    const d = acilisDurumu();
    const gruplar = d.acti ? (d.yeniPer ? d.gruplar : null) : d.seriOlur ? d.seriGruplar : d.ciftOlur ? d.ciftGruplar : null;
    if (!gruplar) return;
    gonder({ t: "ac", gruplar: gruplar.map((g) => g.map((t) => t.id)) });
  }

  function istakadakiPerler() {
    const E = durum.el;
    const a = ayar();
    const sonuc = [];
    const gruplar = K.gruplariBul(yuvalar, SATIR);
    for (const g of gruplar) {
      for (const per of K.gruptakiPerler(g, E.okey, a)) {
        const bas = yeriBul(per[0].id);
        sonuc.push({ bas, son: bas + per.length - 1, yazi: String(K.perCoz(per, E.okey, a).puan) });
      }
    }
    return sonuc;
  }

  // Okeyi yanlışlıkla atmak 101 ceza: önce sorulur (eldeki son taşsa bitiştir, sorulmaz)
  function tasAt(id) {
    const E = durum && durum.el;
    if (E && E.yandanId === id) { gonder({ t: "geriBirak" }); return; }
    const tas = E && yuvalar.find((t) => t && t.id === id);
    const atabilirim = E && !E.bitti && E.sira === benimKoltugum() && E.asama === "at" && !E.yandanId;
    if (tas && atabilirim && K.okeyMi(tas, E.okey) && benimTaslarim().length > 1) {
      masa.kabuk.onayla({
        baslik: "Okeyi atıyorsun", evet: "Yine de at", metin: "Okey atmak " + ayar().ceza + " ceza yazdırır.",
        is: () => gonder({ t: "at", id })
      });
      return;
    }
    gonder({ t: "at", id });
  }

  // ---------- çizim ----------
  function uygula() {
    if (!masa || !durum || !acik) return;
    const E = durum.el;
    istakayiEsle(E);
    const k = benimKoltugum();
    const toplam = durum.oyun ? OkeyCetele.toplamlar(durum.oyun) : null;
    const oturan = durum.koltuklar.filter((x) => !x.bos).length;
    const elVar = E && !E.bitti;
    const benSiram = elVar && oturuyorum() && E.sira === k;
    // Seri/çift bilgisi sıra başkasındayken de görünür; düğmeler yalnız sıra bendeyken çalışır
    const a = elVar && oturuyorum() ? acilisDurumu() : null;

    // "El aç" basılamıyorsa nedeni: önce elin eksiği, el hazırsa beklenen adım
    const acilir = a && (a.acti ? a.yeniPer : a.seriOlur || a.ciftOlur);
    const acNedeni = !a ? "" : !acilir ? a.engel : !benSiram ? "Hazır, sıranı bekle" : E.asama === "cek" ? "Hazır, önce taş çek" : "";

    let yazi;
    if (!E) yazi = oturan < 4 ? "Masa: " + oturan + "/4 · 4 kişi olunca oyun başlar" + (oturuyorum() ? " · boş koltuklara bot ekleyebilirsin" : "") :"Masa dolu · " + (oturuyorum() ? "'Oyunu başlat'a bas" : "oyun başlamak üzere");
    else if (E.bitti) yazi = E.sonuc ? E.sonuc.baslik : "El bitti";
    else if (benSiram) yazi = E.asama === "cek" ? "Sıra sende: desteden çek ya da soldan al" : "Taşını at" + (E.acti[k] ? " (işlemek için taşa, sonra pere dokun)" : " ya da elini aç");
    else yazi = ad(E.sira) + " oynuyor…";

    const izleyici = !oturuyorum();
    const yanci = durum.ben.yanci;
    let benim;
    if (!izleyici) {
      benim = { yuvalar, yandanId: E && E.yandanId, yeniId, perler: E ? istakadakiPerler() : [] };
    } else if (yanci != null && E && E.taslar) {
      benim = { yuvalar: K.istakayaYerlestir(K.seriDiz(E.taslar, E.okey), YUVA, SATIR), saltOkunur: true, donulebilir: true,
        yanciBandi: "Yancısın · " + ad(yanci) + " · onun taşlarını görüyorsun" };
    } else {
      benim = { yuvalar: Array(YUVA).fill(null), saltOkunur: true,
        yanciBandi: oturan < 4 ? "İzleyicisin · boş bir koltuğa oturabilirsin" : "İzleyicisin · birinin taşlarını görmek için 'Yancı ol'a bas" };
    }

    const sira = E ? gorunen(E.sira) : -1;
    const koltuklar = [0, 1, 2, 3].map((v) => {
      const s = sunucudaki(v);
      const kol = durum.koltuklar[s];
      const yancilar = (kol.yancilar || []).map((y) => ({ ad: y.ad, renk: "#7c5cff" }));
      if (kol.bos) return { bos: true, yancilar };
      return {
        ad: kol.ad, foto: kol.foto, renk: RENKLER[s], ben: s === k, bagli: kol.bagli, devralinabilir: kol.devralinabilir, bot: kol.bot,
        cikacak: kol.cikacak, yancilar,
        puan: toplam ? toplam[s].top : 0, ceza: E ? E.cezalar[s] : 0, tasSayisi: E ? E.tasSayilari[s] : 0,
        acti: E ? E.acti[s] : null, acilisDegeri: E ? E.acilisDegeri[s] : 0
      };
    });

    // Oyun menüsü (ortak kabuk; sıra her oyunda aynı: Ses · Ayarlar · Kurallar · Tema · Çetele · Oyunu bitir · Kalk)
    const yetkiliMi = !!(durum.ben.kurucu || durum.ben.yetkili);
    const oyunSuruyor = elVar || !!(durum.oyun && !durum.oyun.bitis);
    const menu = [
      masa.kabuk.sesTusu(uygula),
      yetkiliMi ? { ad: "ayar", yazi: "Ayarlar", ikon: "ayar", ipucu: "Oyun türü, el sayısı, tur süresi", is: ayarPaneli } : null,
      { ad: "kural", yazi: "Kurallar", ikon: "kural", is: kurallariGoster },
      { ad: "tema", yazi: "Tema", ikon: "tema", ipucu: "Taş, ıstaka ve masa teması", is: temaPaneli },
      { ad: "cetele", yazi: "Çetele", ikon: "cetele", is: ceteleGoster },
      oyunSuruyor && yetkiliMi ? { ad: "bitir", yazi: "Oyunu bitir", ikon: "bitir", ipucu: "Süren oyunu sonuçsuz bitir", is: bitirSor } : null,
      oturuyorum() ? { ad: "kalk", yazi: "Kalk", ikon: "kalk", is: kalkSor } : null
    ];

    masa.ciz({
      okey: E ? E.okey : { r: 0, n: 1 }, gosterge: E ? E.gosterge : null, gostergeMasada: E ? E.gostergeMasada : true,
      desteSayisi: E ? E.desteSayisi : 0, sira, asama: E ? E.asama : null, benimSiram: benSiram,
      bitti: !elVar, sonrakiYazi: oturuyorum() && oturan === 4 ? (E ? "Sonraki el" : "Oyunu başlat") : null,
      sure: kalanSure(), izleyici, izlenen: yanci != null ? gorunen(yanci) : null, botEkle: oturuyorum(),
      koltukDegisir: oturuyorum() && !elVar && !(durum.oyun && !durum.oyun.bitis),
      atilanlar: [0, 1, 2, 3].map((v) => (E ? E.atilanlar[sunucudaki(v)] : [])),
      atilanlarGorunur: !durum.ayar || durum.ayar.atilanlarGorunur !== false,
      perler: E ? E.perler.map((p) => Object.assign({}, p, { sahip: gorunen(p.sahip) })) : [],
      // İşlek gösterme: başkasının son attığı taş (kendi attığımı gösteremem); gösterilip kilitlenen taşlar
      gosterilebilir: E && E.sonAtilan && oturuyorum() && E.sonAtilan.atan !== k && E.perler.length
        ? { yigin: gorunen(E.sonAtilan.atan), tasId: E.sonAtilan.tasId } : null,
      kilitliler: new Set(E ? E.kilitliler || [] : []),
      durumYazisi: yazi,
      acilis: a && (a.acti ? { acti: true, yeniPer: a.yeniPer } : a),
      tuslar: {
        ac: { etkin: benSiram && E.asama === "at" && acilir, neden: acNedeni, hazir: !!acilir, yazi: E && E.acti[k] ? "Per koy" : "El aç",
          ipucu: "Istakada yan yana dizdiğin geçerli perler masaya konur" }
      },
      geriAlinir: !!oncekiDizilis,
      koltuklar, menu, benim, kaldirabilir: yetkiliMi
    });
    sureyiIslet();
  }

  // Kalkmadan önce sorulur (ortak kabuk): "Hayır" kırmızı ve belirgin, "Evet" soluk. Dışına tıklamak "Hayır".
  function kalkSor() {
    masa.kabuk.kalkSor(durum.el && !durum.el.bitti ? "El sürüyor: kalkarsan elin masada kalır, yerine başkası ya da bot oturabilir." : "",
      () => gonder({ t: "kalk" }));
  }

  function bitirSor() {
    masa.kabuk.onayla({
      baslik: "Oyun bitirilsin mi?", evet: "Bitir",
      metin: "Süren oyun sonuçsuz biter (kimse kazanmış sayılmaz). Biten eller çetelede kalır. Sonra yeni oyun başlatabilirsiniz.",
      is: () => gonder({ t: "bitir" })
    });
  }

  function kaldirSor(v, adi) {
    masa.kabuk.onayla({
      baslik: adi + " masadan kaldırılsın mı?", evet: "Kaldır",
      metin: durum.el && !durum.el.bitti ? "El sürüyor: eli masada kalır, yerine başkası ya da bot oturabilir." : "Koltuğu boşalır, izleyici olarak kalır.",
      is: () => gonder({ t: "kaldir", koltuk: sunucudaki(v) })
    });
  }

  function kalanSure() {
    const E = durum && durum.el;
    const toplam = (durum && durum.ayar.sure) || 30;
    // Bot birkaç saniyede oynar; halkası boşalıyormuş gibi görünmesin
    if (!E || E.bitti || (durum.koltuklar[E.sira] && durum.koltuklar[E.sira].bot)) return { kalan: toplam, toplam };
    return { kalan: Math.max(0, (E.sureBitis - (Date.now() + ofset)) / 1000), toplam };
  }
  function sureyiIslet() {
    clearInterval(sureZamani);
    // Halka çeyrek saniyede bir, geçişi (.25 sn) bitince varacağı değere ayarlanır: gerçek süreden geride kalmaz,
    // halka tam bittiğinde süre dolar. Masa yeniden çizilince (diz düğmeleri) halka zıplamaz.
    sureZamani = setInterval(() => {
      if (!masa || !durum || !acik) return;
      const s = kalanSure();
      masa.sureGuncelle({ kalan: Math.max(0, s.kalan - 0.25), toplam: s.toplam });
    }, 250);
  }

  // El bitince: o elin çetelesi. Oyun bittiyse ortak oyun sonu ekranı (kazananlar, özet, Rövanş) ve altında çetele.
  let sonucPenceresi = null;
  function sonucuGoster(baslik) {
    if (!masa || !durum || !durum.oyun || !acik) return;
    const O = durum.oyun;
    const cetele = masa.h("div", { sinif: "cetele koyu" }, OkeyCetele.ciz(O, { vurguEl: O.eller.length }));
    const tuslar = [{ yazi: "Odanın çetelesi", is: ceteleSayfasi }];
    if (!O.bitis) {
      if (oturuyorum()) tuslar.push({ yazi: "Sonraki el", ana: true, is: () => gonder({ t: "sonraki" }) });
      else tuslar.push({ yazi: "Kapat", ana: true });
      sonucPenceresi = masa.pencere(baslik, cetele, tuslar, true);
      return;
    }
    const onde = OkeyCetele.ondekiler(O);
    const toplam = OkeyCetele.toplamlar(O);
    const k = benimKoltugum();
    const kazandim = oturuyorum() && onde.includes(k);
    const oyuncular = O.oyuncular.map((o, s) => o && {
      ad: o.ad, foto: durum.koltuklar[s] && durum.koltuklar[s].foto, renk: RENKLER[s], bot: durum.koltuklar[s] && durum.koltuklar[s].bot,
      kazandi: onde.includes(s)
    }).filter(Boolean);
    const sn = Math.round(((O.bitis || Date.now()) - O.baslangic) / 1000);
    const ozet = [["El", String(O.eller.length)], ["Süre", Math.floor(sn / 60) + " dk"]];
    if (onde.length) ozet.push(["Kazanan puanı", String(toplam[onde[0]].top)]);
    tuslar.push(oturuyorum() ? { yazi: "Rövanş", ana: true, is: () => gonder({ t: "sonraki" }) } : { yazi: "Kapat", ana: true });
    sonucPenceresi = masa.kabuk.oyunSonu({
      baslik: kazandim ? "Kazandın" : onde.length ? onde.map((s) => O.oyuncular[s].ad).join(", ") + " kazandı" : "Oyun bitti",
      kazandim, oyuncular, ozet, alt: baslik, ek: cetele, tuslar
    });
  }

  // Odanın çetelesi (sunucudaki son 50 oyun) masanın üstünde büyük pencerede: solda oyunlar, sağda seçilenin çetelesi.
  // Süren oyun masadan gelen haliyle (sunucu kaydı ancak el bitince yazılır) listeye katılır. Açıkken 20 sn'de bir yenilenir.
  function ceteleSayfasi() {
    const h = masa.h;
    let oyunlar = null, secili = durum && durum.oyun ? durum.oyun.id : null;
    const liste = h("div", { sinif: "list" });
    const ayrinti = h("section", { sinif: "ayrinti" });
    const bos = (metin) => liste.replaceChildren(h("div", { sinif: "empty" }, metin));

    function ciz() {
      const hepsi = (oyunlar || []).filter((o) => !(durum && durum.oyun && o.id === durum.oyun.id));
      if (durum && durum.oyun) hepsi.push(durum.oyun);
      hepsi.sort((a, b) => b.baslangic - a.baslangic);
      if (!hepsi.some((o) => o.id === secili)) secili = hepsi[0] && hepsi[0].id;
      if (!hepsi.length) bos(oyunlar ? "Bu odada henüz okey oynanmadı. Masada bir el bitince burada görünür." : "Yükleniyor…");
      else liste.replaceChildren(...hepsi.map((o) => {
        const k = OkeyCetele.kart(o, () => { secili = o.id; ciz(); });
        if (o.id === secili) k.classList.add("on");
        // Oda sahibi oyunları tek tek silebilir (süren oyun hariç)
        if (yetkili() && !(durum.oyun && o.id === durum.oyun.id && !durum.oyun.bitis)) {
          k.classList.add("silinir");
          k.append(h("button", {
            sinif: "cetele-sil", title: "Bu oyunu çeteleden sil",
            onclick: (e) => { e.stopPropagation(); masa.kabuk.onayla({ baslik: "Bu oyun çeteleden silinsin mi?", metin: "Geri alınamaz.", evet: "Sil", ust: true, is: () => sil(o.id) }); }
          }, "✕"));
        }
        return k;
      }));
      hepsiniSil.hidden = !yetkili() || !hepsi.some((o) => !(durum.oyun && o.id === durum.oyun.id && !durum.oyun.bitis));
      const oyun = hepsi.find((o) => o.id === secili);
      ayrinti.replaceChildren(...(oyun ? [OkeyCetele.ciz(oyun)] : []));
    }

    async function yukle() {
      try {
        const kart = await kimlikKarti();
        const yanit = await fetch(sunucuAdresi() + "/cetele/" + encodeURIComponent(odaId), kart ? { headers: { "Authorization": "Bearer " + kart } } : {});
        if (!yanit.ok) throw new Error(yanit.status);
        oyunlar = (await yanit.json()).oyunlar || [];
        ciz();
      } catch (e) {
        if (!oyunlar && !(durum && durum.oyun)) bos("Çetele şu an okunamadı. Biraz sonra yeniden dene.");
      }
    }

    const yetkili = () => !!(durum && durum.ben.yetkili);
    function sil(id) {
      gonder(id ? { t: "ceteleSil", id } : { t: "ceteleSil" });
      if (id === secili) secili = null;
      oyunlar = (oyunlar || []).filter((o) => id && o.id !== id);
      setTimeout(yukle, 600);
      ciz();
    }
    const hepsiniSil = h("button", {
      sinif: "cetele-hepsini-sil", title: "Odanın bütün okey çetelesini sil (süren oyun kalır)",
      onclick: () => masa.kabuk.onayla({ baslik: "Odanın bütün okey çetelesi silinsin mi?", metin: "Süren oyun kalır. Geri alınamaz.", evet: "Hepsini sil", ust: true, is: () => sil(null) })
    }, "Hepsini sil");

    const ad = document.getElementById("odaAdi");
    const zaman = setInterval(() => { if (!liste.isConnected) clearInterval(zaman); else if (!document.hidden) yukle(); }, 20000);
    masa.pencere("Okey çetelesi" + (ad && ad.textContent.trim() ? " · " + ad.textContent.trim() : ""),
      h("div", { sinif: "cetele koyu oda-cetelesi" },
        h("section", { sinif: "stack oyun-listesi" }, h("h2", { sinif: "sec" }, "Oyunlar", hepsiniSil), liste), ayrinti),
      [{ yazi: "Kapat", ana: true }], "tam", () => clearInterval(zaman));
    ciz();
    yukle();
  }

  const ceteleGoster = ceteleSayfasi;

  function temaPaneli() {
    // Kapat düğmesinin yanında kullanılan temanın adı yazar
    const adEtiketi = masa.h("span", { sinif: "tema-adi" }, "Tema: " + OkeyTema.kayitli().ad);
    masa.pencere("Taş ve masa teması", OkeyTema.panel((t) => { temaKaydet(t); adEtiketi.textContent = "Tema: " + t.ad; }),
      [{ oge: adEtiketi }, { yazi: "Kapat", ana: true }], true, () => OkeyTema.uygula(OkeyTema.kayitli()));
  }

  // Giriş yapmışsa tema hesabına da yazılır (her cihazda aynı tema gelsin). Paylaşım koduyla saklanır.
  function temaKaydet(t) {
    try {
      if (kullanici && db) db.ref("kullanicilar/" + kullanici.uid + "/okeyTema").set({ id: String(t.id || "ozel").slice(0, 40), kod: OkeyTema.kod(t) }).catch(() => { });
    } catch (e) { }
  }
  function temayiYukle() {
    OkeyTema.uygula(OkeyTema.kayitli());
    try {
      if (!kullanici || !db) return;
      db.ref("kullanicilar/" + kullanici.uid + "/okeyTema").get().then((s) => {
        const v = s.val();
        const t = v && OkeyTema.koddan(v.kod);
        if (t) OkeyTema.sec(Object.assign(t, { id: v.id }));
      }).catch(() => { });
    } catch (e) { }
  }

  function ayarPaneli() {
    const { h } = masa;
    const a = durum.ayar;
    const oyunSuruyor = durum.oyun && !durum.oyun.bitis;
    const turSec = h("select", { disabled: !!oyunSuruyor, onchange: (e) => gonder({ t: "ayar", esli: e.target.value === "esli" }) },
      h("option", { value: "tekli", selected: !a.esli ? "" : null }, "Tekli (herkes kendine)"),
      h("option", { value: "esli", selected: a.esli ? "" : null }, "Eşli (karşılıklı eş)"));
    const elSec = h("select", { disabled: !!oyunSuruyor, onchange: (e) => gonder({ t: "ayar", elSayisi: Number(e.target.value) }) },
      [5, 7, 9, 11, 15, 21, 0].map((n) => h("option", { value: n, selected: a.elSayisi === n ? "" : null }, n ? n + " el" : "Sınırsız")));
    const sureSec = h("select", { disabled: !durum.ben.yetkili, onchange: (e) => gonder({ t: "ayar", sure: Number(e.target.value) }) },
      [15, 20, 30, 45, 60, 90, 120].map((n) => h("option", { value: n, selected: a.sure === n ? "" : null }, n + " saniye")));
    const atilanSec = h("select", { onchange: (e) => gonder({ t: "ayar", atilanlarGorunur: e.target.value === "acik" }) },
      h("option", { value: "acik", selected: a.atilanlarGorunur !== false ? "" : null }, "Açık (üstüne gelince hepsi görünür)"),
      h("option", { value: "kapali", selected: a.atilanlarGorunur === false ? "" : null }, "Kapalı (sadece en üstteki)"));
    const satir = (etiket, oge, not) => h("label", { sinif: "tema-alan", stil: { marginBottom: "10px" } }, h("span", {}, etiket), oge, not ? h("small", { stil: { color: "#93a59a", fontWeight: 600 } }, not) : null);
    masa.pencere("Masa ayarları", h("div", { sinif: "tema-paneli" },
      satir("Oyun türü", turSec, oyunSuruyor ? "Oyun sürerken değişmez" : "Masayı kuran seçer"),
      satir("Bir oyun kaç el", elSec, oyunSuruyor ? "Oyun sürerken değişmez" : null),
      satir("Tur süresi", sureSec, durum.ben.yetkili ? "Oda sahibi değiştirir; sonraki turdan geçerli" : "Sadece oda sahibi değiştirebilir"),
      satir("Yanlarda atılan taşları görme", atilanSec, "Masadaki herkes için geçerli, hemen değişir")));
  }

  function kurallariGoster() {
    masa.kabuk.kurallar("Kurallar", [["Sıra ve soldan alma", [
      "Sıra saat yönünün tersine döner. Taşını sağına atarsın; solundakinin attığını alabilirsin.",
      "Soldan aldığın taşla o tur açmak (açtıysan işlemek) zorundasın. Denemek için alabilirsin: vazgeçersen taşa çift tıkla ya da sola geri sürükle, ceza yok; sonra desteden çek. Elinde ikizi varsa ikiziyle açmak da olur.",
      "Soldan aldığın taşla elini açarsan taşı atana taşın 10 katı ceza yazılır. Elini önceden açtıysan soldan alıp per koyman ya da işlemen ceza yazdırmaz.",
      "Ortadaki gösterge alınamaz; göstergeyle çift yapılmaz."
    ]], ["El açma", [
      "Açmak için yan yana dizdiğin geçerli perlerin toplamı en az 101 (ya da 5 çift). Katlamalı: senden önce açanın puanını geçmelisin.",
      "Seri 13'te biter: 12-13-1 geçmez, 1-2-3 geçer.",
      "Açtığın türün dışındakini (seri açtıysan çift, çift açtıysan per) ancak masada o türle açmış başka biri varsa koyabilirsin.",
      "Masadaki bir perdeki okeyin yerine asıl taşı koyup okeyi alabilirsin; perin sahibine ceza yazılmaz."
    ]], ["İşlek taş", [
      "İşlek, masadaki bir pere uyan taştır. Atılırsa ceza kendiliğinden yazılmaz, birinin fark etmesi gerekir.",
      "Kime atıldıysa onun sırası bitene kadar masadaki herkes (eşlide takım arkadaşı da, botlar da) taşı yığından bir pere sürükleyip gösterebilir.",
      "Gerçekten işlekse atana 101 ceza yazılır ve o taşı artık kimse alamaz. İşlek değilse bir şey olmaz.",
      "Kimse fark etmezse açmış biri o taşı alıp işleyebilir.",
      "Son taşını işlek atan da bitirir; el sonunda 101 işlek cezası yazılır. El deste bitince kapanırsa son atılan taş işlekse onu atana da yazılır."
    ]], ["Diğer cezalar ve bitiş", [
      "Okey atmak 101 ceza (bitiş taşı değilse). Okeyle bitirirsen herkesin puanı katlanır.",
      "7 ya da daha çok çiftle açan olursa diğer herkese (eşlide iki rakibe) 101 ceza yazılır."
    ]], ["Taşları oynatma", [
      "Taşa dokun, kalksın. Sonra boş bir yuvaya dokunursan oraya gider, 'Attığın' alanına dokunursan atılır, masadaki bir pere dokunursan işlenir.",
      "Telefonda masaya ya da 'Perleri büyüt'e dokun: perler büyük açılır, taşı oradan işlersin. Son atılan taşı da oradan bir pere sürükleyip gösterebilirsin.",
      "Aynısını sürükleyerek de yapabilirsin. Çift tık taşı doğrudan atar, sağ tık taşı yatırır.",
      "Klavye: ok tuşları taş seçer, Shift + ← → seçili taşı kaydırır, Enter atar. Taşı işlemek için P ile masadaki peri seç, Enter'a bas. D desteden çeker, S soldan alır, A eli açar, Z dizmeyi geri alır, Esc seçimi bırakır."
    ]]]);
  }

  const olaylar = {
    desteCek: () => gonder({ t: "cek" }),
    soldanAl: () => gonder({ t: "soldanAl" }),
    tasAt,
    geriBirak: () => gonder({ t: "geriBirak" }),
    tasTasi,
    tasDegis,
    perTasi,
    ac,
    isle: (id, per) => gonder({ t: "isle", id, per }),
    islekGoster: (per) => gonder({ t: "islekGoster", per }),
    seriDiz: () => diz((E) => K.seriDiz(benimTaslarim(), E.okey)),
    ciftDiz: () => diz((E) => K.ciftDiz(benimTaslarim(), E.okey, gostergeIcin(E))),
    dizmeyiGeriAl,
    yanciOl: (v) => { const s = sunucudaki(v); gonder({ t: "yanci", koltuk: durum.ben.yanci === s ? null : s }); },
    masayaDon: () => gonder({ t: "yanci", koltuk: null }),
    otur: (v) => gonder({ t: "otur", koltuk: sunucudaki(v) }),
    botEkle: (v) => gonder({ t: "bot", koltuk: sunucudaki(v) }),
    botCikar: (v) => gonder({ t: "botCikar", koltuk: sunucudaki(v) }),
    kaldir: kaldirSor,
    sonrakiEl: () => gonder({ t: durum && durum.el ? "sonraki" : "basla" }),
    cetele: ceteleGoster,
    kurallar: kurallariGoster
  };

  // ---------- oda düğmesi ve katman ----------
  function dugmeyiGuncelle() {
    if (!tus) return;
    const sayac = tus.querySelector(".okey-sayac");
    if (!durum) { sayac.textContent = ""; return; }
    const oturan = durum.koltuklar.filter((x) => !x.bos).length;
    sayac.textContent = oturan + "/4" + (durum.izleyici ? " · " + durum.izleyici + " izliyor" : "");
  }

  function masayiAc(ac) {
    if (!ac && !acik) return;
    acik = ac;
    const oda = document.getElementById("oda");
    if (acik && window.bilardoMasasi) window.bilardoMasasi.kapat();   // aynı anda tek masa açık
    oda.classList.toggle("okey-acik", acik);
    tus.classList.toggle("acik", acik);
    tus.title = acik ? "Fotoğraflara dön" : "Okey masasını aç";
    if (acik) {
      if (!masa) { temayiYukle(); masa = OkeyMasa(kok, olaylar); }
      baglan();
      uygula();
    }
  }

  function kur() {
    const oda = document.getElementById("oda");
    const odaAdi = document.getElementById("odaAdi");
    if (!oda || !odaAdi || document.getElementById("okeyTus")) return;
    tus = document.createElement("button");
    tus.id = "okeyTus";
    tus.className = "tus-cerceve okey-ac-tus";
    tus.title = "Okey masasını aç";
    tus.innerHTML = '🀄<span class="etiket"> Okey</span> <span class="okey-sayac"></span>';
    tus.addEventListener("click", () => masayiAc(!acik));
    odaAdi.after(tus);
    kok = document.createElement("div");
    kok.id = "okeyKatmani";
    kok.className = "okey-katmani";
    oda.insertBefore(kok, oda.querySelector(".oda-ust"));
    // Giriş yapılınca/çıkılınca masaya yeni kimlikle merhaba denir
    if (typeof oturumDegisince === "function") oturumDegisince(() => { if (ws && ws.readyState === 1) merhaba(); });
    if (new URLSearchParams(location.search).has("okey")) masayiAc(true);
  }

  // Odadan çıkarıldı (başka sekmede/cihazda odaya girdi ya da odadan atıldı): masa kapanır, bağlantı kesilir.
  // Kalk gönderilmez (aynı kişi başka sekmede masada olabilir); sunucu bağlantısı kalmayan oyuncuyu "bağlantı yok"
  // sayar, el sürmüyorsa 2 dk sonra koltuğu boşaltır, el sürüyorsa yerine bot ya da başkası oturabilir.
  function ayril() {
    masayiAc(false);
    const eski = ws;
    ws = null;
    durum = null;
    if (eski) { eski.onclose = null; eski.onmessage = null; eski.close(); }
    dugmeyiGuncelle();
  }

  kur();
  window.okeyMasasi = { ac: () => masayiAc(true), kapat: () => masayiAc(false), ayril };
})();
