// Okey masası çizimi. Kendisine verilen "görünen durumu" çizer ve oyuncunun ne yapmak istediğini bildirir
// (taş çek, soldan al, at, taşı, aç, işle...). Kural uygulamaz; o iş motorun (js/kurallar.js) ve
// bağlantının (demoda demo.js, gerçekte masa sunucusu). Böylece bu dosya demodan siteye aynen taşınır.
//
// const masa = OkeyMasa(kokOge, olaylar);  masa.ciz(gorunum);  masa.ucur(...);  masa.bildir(...)

(function () {
  "use strict";
  const K = window.OkeyKurallar;
  const SATIR = 15;   // ıstakada bir satırdaki yuva
  // Masadaki per alanlarının dikey sınırları (keçe içinde, okey-masa.css ile aynı): yan alanların üstü ve
  // benim alanımın altı (altında atılan taşlar durur)
  const YAN_UST = 212, ALAN_ALT = 566;

  function h(etiket, ozellik, ...cocuklar) {
    const oge = document.createElement(etiket);
    for (const [k, v] of Object.entries(ozellik || {})) {
      if (v == null || v === false) continue;
      if (k === "sinif") oge.className = v;
      else if (k === "stil") {
        for (const [ad, deger] of Object.entries(v)) {
          if (ad.startsWith("--")) oge.style.setProperty(ad, deger);   // CSS değişkeni Object.assign ile atanmaz
          else oge.style[ad] = deger;
        }
      }
      else if (k.startsWith("on")) oge.addEventListener(k.slice(2), v);
      else if (k === "veri") Object.assign(oge.dataset, v);
      else oge.setAttribute(k, v === true ? "" : v);
    }
    for (const c of cocuklar.flat()) if (c != null && c !== false) oge.append(c);
    return oge;
  }

  // Taşın ön yüzü. kucuk: masadaki boy.
  function tasOgesi(tas, okey, ek = {}) {
    const okeyMi = K.okeyMi(tas, okey);
    const sinif = ["tas", tas.sahte ? "sahte" : "r" + tas.r, okeyMi && "okey", ek.kucuk && "kucuk", ek.sinif].filter(Boolean).join(" ");
    return h("div", { sinif, veri: { id: tas.id }, title: tasAdi(tas, okey), role: "img", "aria-label": tasAdi(tas, okey) },
      h("span", { sinif: "sayi" }, tas.sahte ? "♣" : String(tas.n)), h("span", { sinif: "nokta" }));
  }

  function tasAdi(tas, okey) {
    if (tas.sahte) return "Sahte okey (" + K.RENK_ADLARI[okey.r] + " " + okey.n + ")";
    return K.RENK_ADLARI[tas.r] + " " + tas.n + (K.okeyMi(tas, okey) ? " · OKEY" : "");
  }

  // Perin kısa adı: "Mavi 4-5-6", "8-8-8", uzunsa "Kırmızı 5…12"
  function perAdi(per, okey) {
    const asil = per.taslar.filter((t) => !t.sahte && !K.okeyMi(t, okey));
    const tekRenk = asil.length && asil.every((t) => t.r === asil[0].r);
    const sayilar = per.taslar.map((t) => K.okeyMi(t, okey) ? "okey" : t.sahte ? okey.n : t.n);
    const kisa = sayilar.length > 4 && sayilar[0] !== "okey" && sayilar[sayilar.length - 1] !== "okey";
    return (tekRenk ? K.RENK_ADLARI[asil[0].r] + " " : "") + (kisa ? sayilar[0] + "…" + sayilar[sayilar.length - 1] : sayilar.join("-"));
  }

  window.OkeyMasa = function (kok, olaylar) {
    let g = null;          // son çizilen görünüm
    let olcek = 1;
    const yatiklar = new Set();   // sağ tıkla yan yatırılmış taşlar (sadece bu ekranda; oyunu etkilemez)
    // Sürüklenen taş: sıra başkasındayken masa sürükleme sırasında yeniden çizilebilir; yeni çizilen ıstakada da
    // bu taş soluk (hayalet) kalsın diye kimliği tutulur
    let surukleneId = null;
    // Dokunup kaldırılan taş: sonra "Attığın"a, bir pere ya da boş bir yuvaya dokununca oraya gider (telefonda
    // sürüklemek ve çift tıklamak zor)
    let seciliId = null;
    // Yeni çekilen taşın giriş animasyonu bir kez oynar; masa yeniden çizilince (başkası oynadıkça) tekrar sekmez
    let sekenId = null;

    const sahne = h("div", { sinif: "okey-sahne" });
    kok.classList.add("okey");
    kok.replaceChildren(sahne);
    // Ortak oyun kabuğu (js/oyun/kabuk.js): koltuklar, menü (sağ üst), sıra şeridi, olay bildirimi, pencereler.
    // Sıra şeridi masanın ön kenarında durur (üstteki koltuğu örtmesin); yeri her çizimde korunur.
    const KB = window.OyunKabugu(kok, { oyun: "okey" });
    const siraYeri = h("div", { sinif: "okey-sira-yeri" });
    KB.sira({ yazi: "", yer: siraYeri });
    const YATAY_TELEFON = window.matchMedia("(max-height: 520px) and (orientation: landscape)");
    YATAY_TELEFON.addEventListener("change", () => { if (g) ciz(g); });

    // Telefon yatayken ıstaka ekranın altını kaplar; solunda koltuğum ile sıra şeridi, sağında düğmeler durur
    // (ikisi de ölçeklenen sahnenin dışında, gerçek boyda)
    const solKoltuk = h("div", {});
    const solKose = h("div", { sinif: "okey-sol-kose" }, solKoltuk);
    const sagKose = h("div", { sinif: "okey-sag-kose" });
    // Ekran okuyucuya seçilen taşı ve peri söyler (görünmez)
    const sesli = h("div", { sinif: "okey-sesli", role: "status" });
    kok.append(sesli);

    // Telefonda masadaki perler küçük kalır: masaya dokununca (ya da düğmeyle) ıstakanın üstünde büyük açılır.
    // Taş buradaki bir pere dokunarak ya da sürükleyerek işlenir; son atılan taş da buradan pere sürüklenip gösterilir.
    const BUYUK_OLCEK = 0.7;
    let perlerAcik = false;
    const perListe = h("div", { sinif: "per-buyuk-liste" });
    const perBilgi = h("div", { sinif: "per-buyuk-bilgi" });
    const perBuyuk = h("section", { sinif: "per-buyuk", "aria-label": "Masadaki perler" },
      h("div", { sinif: "per-buyuk-ust" }, h("b", {}, "Perler"), perBilgi,
        h("button", { sinif: "oyun-tus", onclick: () => perleriAc(false) }, "Kapat")), perListe);
    const perTusu = h("button", { sinif: "oyun-tus per-buyut", onclick: () => perleriAc(true) }, "Perleri büyüt");
    perListe.addEventListener("click", (e) => {
      const per = e.target.closest("[data-per]");
      if (!per || seciliId == null || sonSurukleme()) return;
      const id = seciliId;
      if (g.benimSiram && g.asama === "at") sec(null);
      birakildi(id, per);
    });
    function perleriAc(ac) { perlerAcik = ac; perleriCiz(); }
    function perleriCiz() {
      const olur = YATAY_TELEFON.matches && g && g.perler.length > 0;
      if (!olur) perlerAcik = false;
      if (olur && !perlerAcik) kok.append(perTusu); else perTusu.remove();
      if (!perlerAcik) { perBuyuk.remove(); return; }
      const kaydirma = perListe.scrollTop;
      const satirlar = [0, 1, 2, 3].map((k) => {
        const perler = g.perler.map((per, i) => [per, i]).filter(([per]) => per.sahip === k);
        return perler.length ? h("div", { sinif: "per-buyuk-satir" }, h("span", {}, g.koltuklar[k].ad || "Boş koltuk"),
          h("div", {}, perler.map(([per, i]) => h("div", { sinif: "per", veri: { per: i }, role: "button", "aria-label": perAdi(per, g.okey) },
            per.taslar.map((t) => tasOgesi(t, g.okey, { kucuk: true })))))) : null;
      });
      // Başkasının son attığı taş başlıkta durur (liste kaysa da elde); işlek olsa da olmasa da görünür, ipucu değildir
      const son = g.gosterilebilir && g.atilanlar[g.gosterilebilir.yigin].find((t) => t.id === g.gosterilebilir.tasId);
      if (son) {
        const oge = tasOgesi(son, g.okey, { kucuk: true });
        oge.addEventListener("pointerdown", (e) => islekSurukle(e, oge, BUYUK_OLCEK));
        perBilgi.replaceChildren(h("small", {}, "Son atılan"), oge, h("small", {}, "İşlekse pere sürükle"));
      } else perBilgi.replaceChildren(h("small", {}, "İşlemek için taşa, sonra pere dokun"));
      perListe.replaceChildren(...satirlar.filter(Boolean));
      if (!perBuyuk.isConnected) kok.append(perBuyuk);
      perListe.scrollTop = kaydirma;
    }
    // Fare/parmak altındaki bırakma yeri. Büyük perler açıksa arkasında kalan masa sayılmaz.
    function hedefBul(x, y, secici) {
      let altta = document.elementsFromPoint(x, y);
      if (altta.some((o) => o.closest(".per-buyuk"))) altta = altta.filter((o) => o.closest(".per-buyuk"));
      return altta.map((o) => o.closest(secici)).find(Boolean) || null;
    }
    let istakaOlcek = 1;   // ıstakadaki taşın ekrandaki ölçeği (telefonda masadan ayrı büyür)
    const ISTAKA_EN = 764, ISTAKA_BOY = 182;

    function sigdir() {
      const r = kok.getBoundingClientRect();
      if (!r.width) return;
      if (YATAY_TELEFON.matches) {
        istakaOlcek = Math.min((r.width - 248) / ISTAKA_EN, r.height * 0.42 / ISTAKA_BOY, 1);
        olcek = (r.height - ISTAKA_BOY * istakaOlcek) / 815;   // 815: masanın ön kenarı
        sahne.style.setProperty("--olcek", olcek);
        sahne.style.setProperty("--yazi", 1);
        sahne.style.setProperty("--istaka-olcek", istakaOlcek / olcek);
        sahne.style.setProperty("--sahne-boy", r.height / olcek + "px");
        // Yan koltuklar ekranın kenarına yaslanır
        sahne.style.setProperty("--yan-koltuk", 670 - (r.width / 2 - 8) / olcek + "px");
        kok.style.setProperty("--kose-en", (r.width - ISTAKA_EN * istakaOlcek) / 2 - 14 + "px");
        kok.style.setProperty("--istaka-en", ISTAKA_EN * istakaOlcek + "px");
        kok.style.setProperty("--istaka-boy", ISTAKA_BOY * istakaOlcek + "px");
        yanKoltukEni(0.9 / olcek);
        return;
      }
      olcek = istakaOlcek = Math.min(r.width / 1700, r.height / 1070, 1.25);   // yan koltuklar masanın dışında durur
      // Pencere küçükken masa küçülür ama yazılar okunur kalsın: koltuklar, sıra şeridi ve düğmeler bu oranda büyütülür.
      // Yan koltuklar büyürken (yer varsa) masaya değil dışarı doğru genişler.
      const yazi = Math.min(1.4, Math.max(1, 0.93 / olcek));
      sahne.style.setProperty("--yazi", yazi);
      sahne.style.setProperty("--yan-koltuk", -170 - Math.max(0, Math.min((yazi - 1) * 450, r.width / 2 / olcek - 850)) + "px");
      sahne.style.setProperty("--olcek", olcek);
      yanKoltukEni(yazi);
    }
    // Yan koltukların eni: ekranın kenarından rakip ıstakasına kadar olan boşluk (koltuk ıstakanın üstüne binmesin)
    function yanKoltukEni(koltukOlcek) {
      const s = sahne.getBoundingClientRect();
      const bosluk = [];
      const sol = iskelet.istakalar[3].getBoundingClientRect(), sag = iskelet.istakalar[1].getBoundingClientRect();
      if (sol.width) bosluk.push(sol.left - s.left);
      if (sag.width) bosluk.push(s.right - sag.right);
      if (!bosluk.length) { sahne.style.removeProperty("--yan-en"); sahne.classList.remove("yan-dar"); return; }
      const yan = parseFloat(sahne.style.getPropertyValue("--yan-koltuk"));
      const en = ((Math.min(...bosluk) - 6) / olcek - yan) / koltukOlcek;
      sahne.style.setProperty("--yan-en", Math.max(120, en) + "px");
      sahne.classList.toggle("yan-dar", !YATAY_TELEFON.matches && en < 190);
    }
    new ResizeObserver(sigdir).observe(kok);

    // ---------- çizim ----------
    // Masanın iskeleti bir kez kurulur; her çizimde sadece içerikler güncellenir. Atılan taş yığınları
    // yerinde güncellenir (yeni taş sona eklenir, alınan çıkarılır): fare yığının üstündeyken sıra ilerlese de
    // yığın yeniden doğup bir an toplanmaz, açık kalır.
    const iskelet = (() => {
      const masa = h("div", { sinif: "masa" });
      const orta = h("div", { sinif: "orta" });
      const istakalar = {};
      for (const k of [1, 2, 3]) istakalar[k] = h("div", { sinif: "rakip-istaka k" + k, veri: { istaka: k } });
      const yiginlar = [0, 1, 2, 3].map((k) => {
        const kutu = h("div", {
          sinif: "atilan a" + k, veri: k === 0 ? { hedef: "at" } : { atilan: k },
          onclick: () => k === 3 && !sonSurukleme() && kutu.classList.contains("alinabilir") && olaylar.soldanAl()
        });
        // Yığının üstündeki (gösterilebilir) taşı bir pere sürükleyince "işlek" diye gösterilir
        kutu.addEventListener("pointerdown", (e) => {
          const oge = e.target.closest(".tas");
          if (oge && oge.dataset.gosterilebilir === "1") islekSurukle(e, oge);
        });
        if (k === 0 || k === 3) kutu.append(h("div", { sinif: "atilan-etiket" }, k === 0 ? "Attığın" : "Soldan al"));
        return kutu;
      });
      const alanlar = [0, 1, 2, 3].map((k) => h("div", { sinif: "per-alani p" + k }));
      masa.append(orta, ...Object.values(istakalar), ...yiginlar, ...alanlar, h("div", { sinif: "masa-on" }));
      const ust = h("div", { sinif: "ust-katman" });    // koltuklar, durum yazısı, düğmeler, benim ıstakam
      sahne.append(h("div", { sinif: "masa-3b" }, h("div", { sinif: "masa-golge" }), masa), ust);
      return { orta, istakalar, yiginlar, alanlar, ust };
    })();

    function sec(id) {
      seciliId = id;
      if (id == null) perSec(null);
      else {
        const tas = g.benim.yuvalar.find((t) => t && t.id === id);
        if (tas) sesli.textContent = tasAdi(tas, g.okey) + " seçildi";
      }
      for (const oge of sahne.querySelectorAll(".istaka .tas")) oge.classList.toggle("secili", oge.dataset.id === id);
      sahne.classList.toggle("tas-secili", id != null);
    }
    // Klavyeyle işlenecek per. Hangi taşın işlendiği söylenmez: bütün perler sırayla gezilir
    function perSec(oge) {
      for (const p of sahne.querySelectorAll(".per.klavye-hedef")) p.classList.remove("klavye-hedef");
      if (oge) {
        oge.classList.add("klavye-hedef");
        sesli.textContent = "Per: " + perAdi(g.perler[Number(oge.dataset.per)], g.okey);
      }
    }
    // Klavye: P seçili taş için masadaki perleri gezer (Shift+P geri), Enter o pere işler; oklar taş seçer,
    // Shift+←/→ seçili taşı kaydırır, Enter atar, D desteden çeker, S soldan alır,
    // A eli açar, Z dizmeyi geri alır, Esc bırakır
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && perlerAcik && !kok.querySelector(".oyun-pencere-arka")) { perleriAc(false); return; }
      if (!g || !g.gosterge || g.bitti || g.benim.saltOkunur || !kok.offsetParent || e.ctrlKey || e.altKey || e.metaKey) return;
      if (kok.querySelector(".oyun-pencere-arka") || document.querySelector("#pencere:not([hidden])")) return;
      if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable='true']")) return;
      const yuvalar = g.benim.yuvalar, yer = yuvalar.findIndex((t) => t && t.id === seciliId);
      const yon = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      const cek = g.benimSiram && g.asama === "cek" && !e.repeat;
      if (yon) {
        if (e.shiftKey) {
          const hedef = yer + yon;
          if (yer >= 0 && hedef >= 0 && Math.floor(hedef / SATIR) === Math.floor(yer / SATIR)) olaylar.tasDegis(seciliId, hedef);
        } else {
          let i = yer < 0 ? (yon > 0 ? -1 : yuvalar.length) : yer;
          do i += yon; while (i >= 0 && i < yuvalar.length && !yuvalar[i]);
          if (yuvalar[i]) sec(yuvalar[i].id);
        }
      } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        // Öbür sıradaki en yakın taş
        const sira = e.key === "ArrowUp" ? 0 : 1, sutun = yer < 0 ? 0 : yer % SATIR;
        if (yer >= 0 && Math.floor(yer / SATIR) === sira) return;
        let en = null;
        for (let i = sira * SATIR; i < (sira + 1) * SATIR; i++) {
          if (yuvalar[i] && (en == null || Math.abs(i % SATIR - sutun) < Math.abs(en % SATIR - sutun))) en = i;
        }
        if (en != null) sec(yuvalar[en].id);
      } else if (e.key === "Enter") {
        if (seciliId == null || e.repeat || (e.target.closest && e.target.closest("button, a, [tabindex]"))) return;
        const id = seciliId, per = sahne.querySelector(".per.klavye-hedef");
        if (g.benimSiram && g.asama === "at") sec(null);
        if (per) birakildi(id, per);
        else olaylar.tasAt(id);
      } else if (e.key.toLowerCase() === "p" && seciliId != null) {
        const perler = [...sahne.querySelectorAll(".per")];
        if (!perler.length) return;
        const simdi = perler.findIndex((p) => p.classList.contains("klavye-hedef"));
        perSec(perler[simdi < 0 ? (e.shiftKey ? perler.length - 1 : 0) : (simdi + (e.shiftKey ? -1 : 1) + perler.length) % perler.length]);
      } else if (e.key.toLowerCase() === "d" && cek) olaylar.desteCek();
      else if (e.key.toLowerCase() === "s" && cek && g.atilanlar[3].length) olaylar.soldanAl();
      else if (e.key.toLowerCase() === "a" && g.tuslar.ac.etkin && !e.repeat) olaylar.ac();
      else if (e.key.toLowerCase() === "z" && g.geriAlinir) olaylar.dizmeyiGeriAl();
      else if (e.key === "Escape" && sahne.querySelector(".per.klavye-hedef")) perSec(null);
      else if (e.key === "Escape" && seciliId != null) sec(null);
      else return;
      e.preventDefault();
    });
    // Seçili taş varken masaya dokunma: hedefse taş oraya gider, değilse seçim kalkar
    sahne.addEventListener("click", (e) => {
      // Telefonda perler dokunulamayacak kadar küçük: masaya dokunmak onları büyütür (seçili taş seçili kalır)
      if (YATAY_TELEFON.matches && g && g.perler.length && !sonSurukleme() && e.target.closest(".masa") &&
        !e.target.closest(".atilan") && !(e.target.closest(".deste") && g.benimSiram && g.asama === "cek")) {
        e.stopPropagation();
        perleriAc(true);
        return;
      }
      if (seciliId == null || e.target.closest(".istaka .tas, .istaka-bandi, .istaka-per-tut")) return;
      const id = seciliId;
      const geri = id === g.benim.yandanId ? ", [data-atilan='3']" : "";
      const hedef = e.target.closest("[data-yuva], [data-hedef='at'], [data-per]" + geri);
      if (!hedef) { sec(null); return; }
      e.stopPropagation();
      // Atma ya da işleme sırası değilse taş seçili kalır (sunucu nedenini yazar)
      if (hedef.dataset.yuva != null || (g.benimSiram && g.asama === "at")) sec(null);
      birakildi(id, hedef);
    }, true);

    function ciz(yeni) {
      g = yeni;
      const okey = g.okey;
      if (seciliId != null && (g.benim.saltOkunur || !g.benim.yuvalar.some((t) => t && t.id === seciliId))) seciliId = null;
      sahne.classList.toggle("tas-secili", seciliId != null);

      // Orta: deste + gösterge
      const desteCekilebilir = g.benimSiram && g.asama === "cek";
      const deste = h("div", {
        sinif: "deste" + (desteCekilebilir ? " parlak" : ""), title: "Desteden çek · " + g.desteSayisi + " taş kaldı", veri: { hedef: "deste" },
        role: "button", "aria-label": "Desteden çek, " + g.desteSayisi + " taş kaldı", "aria-disabled": desteCekilebilir ? "false" : "true",
        onclick: () => desteCekilebilir && olaylar.desteCek()
      });
      // Deste: üst üste kapalı taşlar (yüksekliği kalan taşla azalır)
      const kat = Math.max(1, Math.min(9, Math.ceil(g.desteSayisi / 6)));
      for (let i = 0; i < kat; i++) deste.append(h("div", { sinif: "deste-kat", stil: { "--k": i } }));
      // Kalan taş sayısı en üstteki taşın üstünde, siyah yuvarlakta
      deste.lastChild.append(h("div", { sinif: "deste-sayi", "aria-label": g.desteSayisi + " taş kaldı" }, String(g.desteSayisi)));
      // El başlamadıysa (gösterge yok) ortada deste ve gösterge çizilmez
      if (!g.gosterge) iskelet.orta.replaceChildren();
      else iskelet.orta.replaceChildren(
        deste,
        h("div", { sinif: "gosterge", veri: { gosterge: "" } },
          g.gostergeMasada === false
            ? h("div", { sinif: "gosterge-bos", title: "Gösterge çift yapılıp alındı" })
            : tasOgesi(g.gosterge, okey, { kucuk: true }),
          h("small", {}, g.gostergeMasada === false ? "Alındı" : "Gösterge")));

      // Rakip ıstakaları: ahşap ıstaka, taşlar masada ayakta (arkalarını görürüz). Kimin elinde kaç taş kaldığı
      // belli olmasın diye herkeste hep 21 taş, perler dizilmiş gibi aralıklı gruplar halinde görünür.
      for (const k of [1, 2, 3]) {
        const kol = g.koltuklar[k];
        const istaka = iskelet.istakalar[k];
        istaka.hidden = !!kol.bos;
        if (kol.bos || istaka.dataset.dizili) continue;
        istaka.dataset.dizili = "1";
        const taslar = h("div", { sinif: "ri-taslar" });
        // Istaka sabit boyda (15 taşlık, iki sıra): ön sıra sahibine yakın, arka sıra bir basamak yukarıda.
        // Her sıra boşluklarla ayrılmış gruplar (ön 3·4·3, arka 4·3·4 = 21). Her taş kalınlığı olan küçük bir blok.
        const SIRALAR = [[3, 4, 3], [4, 3, 4]];
        SIRALAR.forEach((gruplar, r) => {
          let c = r ? 1 : 0;
          for (const adet of gruplar) {
            for (let i = 0; i < adet; i++, c++) {
              taslar.append(h("div", { sinif: "ri-tas", stil: { "--c": c, "--r": r } },
                h("i", { sinif: "y-on" }), h("i", { sinif: "y-arka" }), h("i", { sinif: "y-ust" }), h("i", { sinif: "y-sol" }), h("i", { sinif: "y-sag" })));
            }
            c++;   // gruplar arasında bir taşlık boşluk
          }
        });
        istaka.replaceChildren(h("div", { sinif: "ri-taban" }), h("div", { sinif: "ri-basamak" }), h("div", { sinif: "ri-sirt" }), taslar);
      }

      // Atılan taşlar (her oyuncunun sağında). Soldakinin attığı (3) benim alabileceğim.
      g.atilanlar.forEach((yigin, k) => yiginGuncelle(k, yigin));

      // Açılan perler, sahibinin önünde
      const perler = [[], [], [], []];
      g.perler.forEach((per, i) => {
        const oge = h("div", { sinif: "per", veri: { per: i }, title: "İşlemek için taşı buraya sürükle ya da taşa, sonra buraya dokun" });
        const tas = (t) => tasOgesi(t, okey, { kucuk: true });
        // 6 ve daha uzun per masada 3'erli sıralar halinde (yer kaplamasın); iki ucuna da işlenir (bırakılan yer per)
        if (per.taslar.length >= 6) {
          oge.classList.add("uclu");
          for (let s = 0; s * 3 < per.taslar.length; s++) {
            oge.append(h("div", { sinif: "per-sira", stil: { "--s": s } }, per.taslar.slice(s * 3, s * 3 + 3).map(tas)));
          }
        } else per.taslar.forEach((t) => oge.append(tas(t)));
        perler[per.sahip].push(oge);
      });
      iskelet.alanlar.forEach((alan, k) => alan.replaceChildren(...perler[k]));
      // Benim alanım (altta, tam genişlik) sadece perlerimin gerektirdiği kadar yüksek olur; kalan yükseklik yandakilerin
      // alanlarına kalır (yan alanlar benimkinin üstünde biter). Böylece boş yer kalmaz, taşlar küçülmez.
      const [p0, p1, , p3] = iskelet.alanlar;
      p0.style.transform = "";
      p0.style.height = "auto";
      p0.style.alignContent = "flex-start";
      const benimYuk = perler[0].length ? Math.min(Math.max(p0.offsetHeight, 70), ALAN_ALT - YAN_UST - 120) : 70;
      p0.style.alignContent = "";
      p0.style.top = ALAN_ALT - benimYuk + "px";
      p0.style.height = benimYuk + "px";
      for (const yan of [p1, p3]) yan.style.height = ALAN_ALT - benimYuk - 8 - YAN_UST + "px";
      iskelet.alanlar.forEach((alan) => {
        // Alana yine de sığmıyorsa (başkasının alanına taşmasın diye) alan biraz küçültülür
        // (ölçerken perler alanın başına toplanır; yayılmış hâlde taşma yukarı doğru da olabilir ve ölçülmez)
        alan.style.transform = "";
        alan.style.alignContent = alan.style.justifyContent = "flex-start";
        const tasma = Math.max(alan.scrollHeight / (alan.clientHeight || 1), alan.scrollWidth / (alan.clientWidth || 1));
        alan.style.alignContent = alan.style.justifyContent = "";
        if (tasma > 1) alan.style.transform = "scale(" + Math.max(0.6, 1 / tasma).toFixed(3) + ")";
      });

      // Koltuklar (ortak kabuk): boş koltuğa tıklayınca Otur / Bot ekle; dolu koltuğa tıklayınca yetkiye göre seçenekler.
      // "koltuk kN" sınıfı sadece masadaki yeri içindir (okey-masa.css).
      const koltuklar = g.koltuklar.map((kol, k) => {
        if (kol.bos) {
          // İzleyici oturur; oturan oyuncu (el sürmüyorsa) bu koltuğa geçer; masada oturan bot ekleyebilir
          const oturulur = olaylar.otur && (g.izleyici || g.koltukDegisir);
          return KB.koltuk({
            bos: true, koltuk: k, sinif: "koltuk k" + k, alt: oturulur ? (g.izleyici ? "Oturmak için tıkla" : "Buraya geç") : null,
            eylemler: [
              oturulur ? { yazi: g.izleyici ? "Otur" : "Buraya geç", ikon: "arti", is: () => olaylar.otur(k) } : null,
              g.botEkle && olaylar.botEkle ? { yazi: "Bot ekle", ikon: "bot", is: () => olaylar.botEkle(k) } : null
            ]
          });
        }
        const siraOnda = g.sira === k && !g.bitti;
        const alt = [
          h("span", {}, "Toplam ", h("span", { sinif: "puan" }, String(kol.puan))),
          kol.acti ? h("span", { sinif: "okey-rozet" + (kol.acti === "cift" ? " cift" : "") }, kol.acti === "cift" ? "Çift açtı" : "Açtı · " + kol.acilisDegeri) : null,
          kol.ceza ? h("span", { sinif: "okey-ceza" }, "Ceza " + kol.ceza) : null,
          kol.bagli === false ? h("span", {}, "bağlantı yok") : null,
          kol.cikacak ? h("span", {}, "el bitince kalkacak") : null
        ];
        const yancilar = kol.yancilar.length ? h("div", { sinif: "yancilar" },
          kol.yancilar.map((y) => h("div", { sinif: "yanci", stil: { background: y.renk }, title: y.ad + " yancı" }, y.ad[0])),
          h("span", { sinif: "yanci-sayi" }, kol.yancilar.length + " yancı")) : null;
        return KB.koltuk({
          koltuk: k, sinif: "koltuk k" + k, ad: kol.ad, foto: kol.foto, renk: kol.renk, bot: kol.bot, ben: kol.ben,
          sira: siraOnda, kopuk: kol.bagli === false, alt, ek: yancilar,
          eylemler: [
            // Yancı olmak sadece masada oturmayanlara (izleyicilere) açık; oyuncular başkasının taşına bakamaz
            g.izleyici ? { yazi: g.izlenen === k ? "İzliyorsun (bırak)" : "Yancı ol", ikon: "bilgi", is: () => olaylar.yanciOl(k) } : null,
            // Oyuncu el ortasında kalktı ya da uzun süredir yok: izleyici yerine oturup elini devralabilir
            g.izleyici && kol.devralinabilir && olaylar.otur ? { yazi: "Yerine otur", ikon: "arti", is: () => olaylar.otur(k) } : null,
            !kol.bot && kol.devralinabilir && g.botEkle && olaylar.botEkle ? { yazi: "Yerine bot koy", ikon: "bot", is: () => olaylar.botEkle(k) } : null,
            // Bot her an çıkarılabilir; el sürüyorsa el bitince kalkar
            kol.bot && !kol.cikacak && g.botEkle && olaylar.botCikar ? { yazi: "Botu çıkar", ikon: "kapat", tehlikeli: true, is: () => olaylar.botCikar(k) } : null,
            // Masayı kuran ya da oda sahibi oyuncuyu masadan kaldırabilir
            !kol.bot && !kol.ben && !kol.devralinabilir && g.kaldirabilir && olaylar.kaldir ? { yazi: "Masadan kaldır", ikon: "kalk", tehlikeli: true, is: () => olaylar.kaldir(k, kol.ad) } : null
          ]
        });
      });

      KB.menu(g.menu || []);
      KB.sira({ benim: !!g.benimSiram, yazi: g.durumYazisi || "" });
      const istakam = istakaCiz();
      if (YATAY_TELEFON.matches) {
        solKoltuk.replaceChildren(koltuklar.shift());
        sagKose.replaceChildren(istakam.querySelector(".istaka-bandi"));
        if (siraYeri.parentNode !== solKose) solKose.append(siraYeri);
        if (!solKose.isConnected) kok.append(solKose, sagKose);
        iskelet.ust.replaceChildren(...koltuklar, istakam);
      } else {
        solKose.remove();
        sagKose.remove();
        iskelet.ust.replaceChildren(...koltuklar, siraYeri, istakam);
      }
      sigdir();
      perleriCiz();
    }

    // Atılan taş yığını yerinde güncellenir: yığından sadece sondan taş alınır ve sona taş eklenir; var olan taş
    // öğeleri korunur (fare üstündeyken yığın kapanıp açılmaz, yeni taş gelince diğerleri yumuşakça bir adım kayar).
    function yiginGuncelle(k, yigin) {
      const kutu = iskelet.yiginlar[k];
      const alinabilir = k === 3 && g.benimSiram && g.asama === "cek" && yigin.length;
      const atabilirim = k === 0 && g.benimSiram && g.asama === "at" && !g.benim.saltOkunur;
      kutu.classList.toggle("alinabilir", !!alinabilir);
      kutu.classList.toggle("parlak", !!alinabilir);
      kutu.classList.toggle("acik", !!atabilirim);
      kutu.classList.toggle("kapali", g.atilanlarGorunur === false);
      kutu.title = (k === 3 ? "Soldan al (o tur açmak zorundasın)" : k === 0 ? "Atmak için taşa, sonra buraya dokun" : "") +
        (yigin.length > 1 && g.atilanlarGorunur !== false ?(k === 0 || k === 3 ? " · " : "") + "Üstüne gel: atılan " + yigin.length + " taşı gör" : "");

      let ipucu = kutu.querySelector(".atilan-ipucu");
      if (atabilirim && !yigin.length && !ipucu) kutu.prepend(ipucu = h("div", { sinif: "atilan-ipucu" }, "Taşa, sonra buraya dokun"));
      else if (ipucu && !(atabilirim && !yigin.length)) ipucu.remove();

      const ids = new Set(yigin.map((t) => t.id));
      const mevcut = new Map();
      for (const oge of kutu.querySelectorAll(".tas")) {
        if (!ids.has(oge.dataset.id)) oge.remove();
        else mevcut.set(oge.dataset.id, oge);
      }
      const etiket = kutu.querySelector(".atilan-etiket");
      if (etiket) etiket.hidden = !g.gosterge;   // el yokken masada yazı durmasın
      // --k: sondan kaçıncı; en son atılan yerinde kalır, ilk atılan açılınca en uçta
      yigin.forEach((tas, i) => {
        let oge = mevcut.get(tas.id);
        if (!oge) {
          oge = tasOgesi(tas, g.okey, { kucuk: true });
          kutu.insertBefore(oge, etiket);
        }
        oge.style.visibility = "";
        oge.style.setProperty("--k", yigin.length - 1 - i);
        oge.classList.toggle("alttaki", i < yigin.length - 1);   // üstteki taşın altında kalıp görünmeyen
        // İşlek diye gösterilen taş kilitli (kimse alamaz); en üstteki taş gösterilebilir olabilir
        oge.classList.toggle("kilitli", !!(g.kilitliler && g.kilitliler.has(tas.id)));
        const gosterilir = !!(g.gosterilebilir && g.gosterilebilir.yigin === k && g.gosterilebilir.tasId === tas.id && i === yigin.length - 1);
        oge.dataset.gosterilebilir = gosterilir ? "1" : "";
        oge.title = gosterilir ? "İşlek mi? Bir pere sürükleyip göster" : oge.classList.contains("kilitli") ? "İşlek diye gösterildi, alınamaz" : "";
      });
    }

    // Atılan taşı bir pere sürükleyip "işlek" diye göster. Sürüklenen kopya fareyle gezer; bırakılan yer bir perse
    // sunucuya bildirilir (işlek mi değil mi orada karar verilir). Sürükleme sonrası yığına tıklama sayılmaz.
    let surukBitti = 0;
    const sonSurukleme = () => Date.now() - surukBitti < 300;
    function islekSurukle(e, oge, boy) {
      if (e.button !== 0) return;
      e.stopPropagation();
      const kutu = oge.getBoundingClientRect();
      const fark = { x: e.clientX - kutu.left, y: e.clientY - kutu.top };
      let kopya = null;
      let hedef = null;
      const vurgula = (yeni) => {
        if (hedef === yeni) return;
        if (hedef) hedef.classList.remove("isle-hedef");
        hedef = yeni;
        if (hedef) hedef.classList.add("isle-hedef");
      };
      const hareket = (ev) => {
        if (!kopya) {
          if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5) return;
          kopya = oge.cloneNode(true);
          kopya.classList.add("surukleniyor");
          kopya.style.transform = "scale(" + (boy || olcek) + ") rotate(-4deg)";
          kopya.style.transformOrigin = "0 0";
          document.body.append(kopya);
          document.body.classList.add("okey-surukleme");
        }
        kopya.style.left = ev.clientX - fark.x + "px";
        kopya.style.top = ev.clientY - fark.y + "px";
        vurgula(hedefBul(ev.clientX, ev.clientY, "[data-per]"));
      };
      const birak = () => {
        removeEventListener("pointermove", hareket);
        removeEventListener("pointerup", birak);
        removeEventListener("pointercancel", birak);
        document.body.classList.remove("okey-surukleme");
        if (!kopya) return;
        surukBitti = Date.now();
        kopya.remove();
        const son = hedef;
        vurgula(null);
        if (son && olaylar.islekGoster) olaylar.islekGoster(Number(son.dataset.per));
      };
      addEventListener("pointermove", hareket);
      addEventListener("pointerup", birak);
      addEventListener("pointercancel", birak);
    }

    // İşlek gösterilen per bir an kırmızı parlar
    function islekVurgula(perNo) {
      for (const per of kok.querySelectorAll(`[data-per="${perNo}"]`)) {
        per.classList.add("islek-gosterildi");
        setTimeout(() => per.classList.remove("islek-gosterildi"), 1800);
      }
    }
    function istakaCiz() {
      const b = g.benim;
      const okey = g.okey;
      const istaka = h("div", { sinif: "istaka" + (b.saltOkunur ? " salt-okunur" : ""), role: "group", "aria-label": b.saltOkunur ? "Istaka" : "Istakan" });
      // Geçerli perlerin çerçeveleri: perin bir taşının üstüne gelince çevresi sarı parlar, puanı görünür
      const perIcin = new Map();   // yuva -> çerçeve
      for (let s = 0; s < 2; s++) {
        const satir = h("div", { sinif: "istaka-satir" });
        for (const p of (b.perler || []).filter((p) => Math.floor(p.bas / SATIR) === s)) {
          // Çerçevenin üst kenarı (puan etiketiyle) tutamaçtır: oradan sürükleyince bütün per birlikte taşınır
          const tutamac = b.saltOkunur ? null : h("div", { sinif: "istaka-per-tut", title: "Peri bütün olarak taşımak için buradan sürükle" });
          const cerceve = h("div", { sinif: "istaka-per", stil: { gridColumn: (p.bas % SATIR + 1) + " / " + (p.son % SATIR + 2) } },
            tutamac, h("span", {}, p.yazi));
          if (tutamac) {
            tutamac.addEventListener("pointerenter", () => cerceve.classList.add("acik"));
            tutamac.addEventListener("pointerleave", () => cerceve.classList.remove("acik"));
            tutamac.addEventListener("pointerdown", (e) => perSurukle(e, p, cerceve));
          }
          satir.append(cerceve);
          for (let i = p.bas; i <= p.son; i++) perIcin.set(i, cerceve);
        }
        for (let i = s * SATIR; i < (s + 1) * SATIR; i++) {
          const yuva = h("div", { sinif: "yuva", veri: { yuva: i }, stil: { gridColumn: String(i % SATIR + 1), gridRow: "1" } });
          const cerceve = perIcin.get(i);
          if (cerceve) {
            yuva.addEventListener("pointerenter", () => cerceve.classList.add("acik"));
            yuva.addEventListener("pointerleave", () => cerceve.classList.remove("acik"));
          }
          const tas = b.yuvalar[i];
          if (tas) {
            const oge = tasOgesi(tas, okey, {
              sinif: [tas.id === b.yandanId && "yandan", tas.id === b.yeniId && tas.id !== sekenId && "yeni"].filter(Boolean).join(" ")
            });
            if (yatiklar.has(tas.id)) oge.classList.add("yatik");
            if (tas.id === surukleneId) oge.classList.add("hayalet");
            if (tas.id === seciliId) oge.classList.add("secili");
            if (!b.saltOkunur) {
              oge.addEventListener("pointerdown", (e) => surukleBaslat(e, tas, oge));
              oge.addEventListener("dblclick", () => olaylar.tasAt(tas.id));
              // Sağ tık: taşı yan yatır / kaldır — oyuncunun kendine notu ("bunu atmayacağım", "bekletiyorum")
              oge.addEventListener("contextmenu", (e) => {
                e.preventDefault();
                if (yatiklar.has(tas.id)) yatiklar.delete(tas.id);
                else yatiklar.add(tas.id);
                oge.classList.toggle("yatik", yatiklar.has(tas.id));
              });
            }
            yuva.append(oge);
          }
          satir.append(yuva);
        }
        istaka.append(satir);
      }
      sekenId = b.yeniId;

      const bant = h("div", { sinif: "istaka-bandi" });
      if (b.yanciBandi) {
        bant.append(h("span", { sinif: "yanci-bandi" }, "👁 " + b.yanciBandi),
          b.donulebilir ? h("button", { sinif: "oyun-tus", onclick: olaylar.masayaDon }, "Yanından kalk") : "");
      } else {
        const a = g.acilis;
        if (g.bitti) {
          // sonrakiYazi: null ise düğme yok (masa dolmadı); verilmezse "Sonraki el"
          bant.append(g.sonrakiYazi === null ? "" : h("button", { sinif: "oyun-tus ana", onclick: olaylar.sonrakiEl }, g.sonrakiYazi || "Sonraki el"),
            h("button", { sinif: "oyun-tus", onclick: olaylar.cetele }, "Çetele"));
          return h("div", { sinif: "istaka-alani" }, istaka, bant);
        }
        bant.append(...[
          h("button", { sinif: "oyun-tus diz", onclick: olaylar.seriDiz, title: "Serileri ve kütleri yan yana dizer" }, "Seri diz"),
          h("button", { sinif: "oyun-tus diz", onclick: olaylar.ciftDiz, title: "Çiftleri yan yana dizer" }, "Çift diz"),
          g.geriAlinir ? h("button", { sinif: "oyun-tus diz geri-al", onclick: olaylar.dizmeyiGeriAl, title: "Istakanı dizmeden önceki hâline getirir" }, "Geri al") : null,
          a ? h("span", { sinif: "gosterge-durum", title: "Istakada yan yana duran geçerli perlerin toplamı" },
            a.acti ? (a.yeniPer ? "Konabilecek per var" : "Yeni per yok") : [
              "Seri ", h("b", { sinif: a.seri >= a.seriBaraj ? "tamam" : "" }, String(a.seri)), " / " + a.seriBaraj,
              "  ·  Çift ", h("b", { sinif: a.cift >= a.ciftBaraj ? "tamam" : "" }, String(a.cift)), " / " + a.ciftBaraj
            ]) : null,
          g.tuslar.ac.neden ? h("span", { sinif: "ac-nedeni" + (g.tuslar.ac.hazir ? " hazir" : "") }, g.tuslar.ac.neden) : null,
          // İşleme yalnız taşı pere sürükleyerek yapılır; hangi taşın işlenebildiği gösterilmez (işlek taşı oyuncu kendisi fark etmeli)
          h("button", { sinif: "oyun-tus ana", disabled: !g.tuslar.ac.etkin, title: g.tuslar.ac.ipucu || "", onclick: olaylar.ac }, g.tuslar.ac.yazi)
        ].filter(Boolean));
      }
      return h("div", { sinif: "istaka-alani" }, istaka, bant);
    }

    // ---------- sürükle-bırak ----------
    // Taş ıstakada başka bir yuvaya, "Attığın" kutusuna ya da masadaki bir pere bırakılabilir.
    // Sürüklemeden dokunmak taşı seçer/bırakır (yukarıdaki sec); çift tıklamak taşı atar.
    function birakildi(id, hedef) {
      if (hedef.dataset.yuva != null) olaylar.tasTasi(id, Number(hedef.dataset.yuva));
      else if (hedef.dataset.hedef === "at") olaylar.tasAt(id);
      else if (hedef.dataset.atilan === "3") olaylar.geriBirak(id);   // soldan alınanı geri bırak
      else if (hedef.dataset.per != null) olaylar.isle(id, Number(hedef.dataset.per));
    }
    function surukleBaslat(e, tas, oge) {
      if (e.button !== 0) return;
      const bas = { x: e.clientX, y: e.clientY };
      const kutu = oge.getBoundingClientRect();
      const fark = { x: e.clientX - kutu.left, y: e.clientY - kutu.top };
      let kopya = null;
      let hedef = null;
      const vurgula = (yeni) => {
        if (hedef === yeni) return;
        if (hedef) hedef.classList.remove(hedef.classList.contains("yuva") ? "hedef" : hedef.classList.contains("per") ? "isle-hedef" : "hedef");
        hedef = yeni;
        if (hedef) hedef.classList.add(hedef.classList.contains("per") ? "isle-hedef" : "hedef");
      };
      const hareket = (ev) => {
        if (!kopya) {
          if (Math.hypot(ev.clientX - bas.x, ev.clientY - bas.y) < 5) return;
          kopya = oge.cloneNode(true);
          kopya.classList.add("surukleniyor");
          kopya.style.transform = "scale(" + istakaOlcek + ") rotate(-4deg)";
          kopya.style.transformOrigin = "0 0";
          document.body.append(kopya);
          sec(null);
          oge.classList.add("hayalet");
          surukleneId = tas.id;
        }
        kopya.style.left = ev.clientX - fark.x + "px";
        kopya.style.top = ev.clientY - fark.y + "px";
        document.body.classList.add("okey-surukleme");   // sürüklerken atılan taş yığınları açılmasın
        vurgula(hedefBul(ev.clientX, ev.clientY, "[data-yuva], [data-hedef='at'], [data-per]" + (tas.id === g.benim.yandanId ? ", [data-atilan='3']" : "")));
      };
      const birak = (ev) => {
        removeEventListener("pointermove", hareket);
        removeEventListener("pointerup", birak);
        removeEventListener("pointercancel", birak);
        document.body.classList.remove("okey-surukleme");
        if (!kopya) {
          if (ev.type === "pointerup") sec(seciliId === tas.id ? null : tas.id);
          return;
        }
        kopya.remove();
        surukleneId = null;
        // Taşın öğesi sürükleme sırasında yeniden çizilmiş olabilir: ıstakadaki güncel öğeyi aç
        (sahne.querySelector(`.istaka [data-id="${tas.id}"]`) || oge).classList.remove("hayalet");
        const son = hedef;
        vurgula(null);
        if (son) birakildi(tas.id, son);
      };
      addEventListener("pointermove", hareket);
      addEventListener("pointerup", birak);
      addEventListener("pointercancel", birak);
    }

    // Istakadaki bir peri çerçevesinin üst kenarından tutup bütün olarak taşı. Perin taşlarının bir kopyası
    // fareyle gezer; bırakınca perin ilk taşının altına geldiği yuva hedeftir (sığmazsa per yerinde kalır).
    function perSurukle(e, p, cerceve) {
      if (e.button !== 0) return;
      e.preventDefault();
      const taslar = [...sahne.querySelectorAll(".istaka .yuva")].filter((y) => {
        const i = Number(y.dataset.yuva);
        return i >= p.bas && i <= p.son;
      }).map((y) => y.querySelector(".tas")).filter(Boolean);
      if (!taslar.length) return;
      const ilk = taslar[0].getBoundingClientRect();
      const fark = { x: e.clientX - ilk.left, y: e.clientY - ilk.top };
      const kopya = h("div", { sinif: "per-surukleniyor" }, taslar.map((t) => t.cloneNode(true)));
      kopya.style.transform = "scale(" + istakaOlcek + ") rotate(-2deg)";
      kopya.style.transformOrigin = "0 0";
      let hedef = null;
      const vurgula = (yeni) => {
        if (hedef === yeni) return;
        if (hedef) hedef.classList.remove("hedef");
        hedef = yeni;
        if (hedef) hedef.classList.add("hedef");
      };
      let basladi = false;
      const hareket = (ev) => {
        if (!basladi) {
          if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5) return;
          basladi = true;
          document.body.append(kopya);
          taslar.forEach((t) => t.classList.add("hayalet"));
          document.body.classList.add("okey-surukleme");
        }
        kopya.style.left = ev.clientX - fark.x + "px";
        kopya.style.top = ev.clientY - fark.y + "px";
        // Hedef: kopyadaki ilk taşın ortasının altındaki yuva
        const x = ev.clientX - fark.x + ilk.width / 2;
        const y = ev.clientY - fark.y + ilk.height / 2;
        vurgula(document.elementsFromPoint(x, y).map((o) => o.closest("[data-yuva]")).find(Boolean) || null);
      };
      const birak = () => {
        removeEventListener("pointermove", hareket);
        removeEventListener("pointerup", birak);
        removeEventListener("pointercancel", birak);
        document.body.classList.remove("okey-surukleme");
        cerceve.classList.remove("acik");
        if (!basladi) return;
        kopya.remove();
        taslar.forEach((t) => t.classList.remove("hayalet"));
        const son = hedef;
        vurgula(null);
        if (son && olaylar.perTasi) olaylar.perTasi(p.bas, p.son, Number(son.dataset.yuva));
      };
      addEventListener("pointermove", hareket);
      addEventListener("pointerup", birak);
      addEventListener("pointercancel", birak);
    }

    // ---------- animasyon ve bildirim ----------
    // Bir taşı (ön ya da arka yüzüyle) iki öğe arasında uçurur. Masa eğik olduğu için ekrandaki kutular kullanılır.
    // Sekme arka plandayken tarayıcı animasyonları ilerletmez; oyun beklemesin diye o zaman uçuş atlanır,
    // ve her uçuş en geç süresi dolunca biter sayılır.
    // Kaynak bir taşsa uçuş boyunca gizlenir; yoksa taş bir an iki yerde birden görünür (yerinde ve havada).
    function ucur(kaynak, hedef, tas, sure = 420) {
      if (!kaynak || !hedef || document.hidden) return Promise.resolve();
      const gizlenen = kaynak.classList.contains("tas") ? kaynak : null;
      if (gizlenen) gizlenen.style.visibility = "hidden";
      const a = kaynak.getBoundingClientRect();
      const b = hedef.getBoundingClientRect();
      const oge = tas ? tasOgesi(tas, g.okey, { kucuk: true }) : h("div", { sinif: "tas-arka" });
      const kap = h("div", { sinif: "ucan-tas" }, oge);
      document.body.append(kap);
      const w = oge.offsetWidth || 30;
      const y = oge.offsetHeight || 41;
      // Kaynak ya da hedef bir ıstaka/alan olabilir (taştan büyük); boyut taş boyunun makul aralığında tutulur
      const boy = (kutu) => Math.min(Math.max(kutu.width / w, olcek * 0.6), Math.max(olcek, istakaOlcek) * 1.6);
      const s1 = boy(a), s2 = boy(b);
      kap.style.left = a.left + a.width / 2 - w / 2 + "px";
      kap.style.top = a.top + a.height / 2 - y / 2 + "px";
      const dx = b.left + b.width / 2 - (a.left + a.width / 2);
      const dy = b.top + b.height / 2 - (a.top + a.height / 2);
      const anim = kap.animate([
        { transform: `translate(0,0) scale(${s1})` },
        { transform: `translate(${dx / 2}px, ${dy / 2 - 40}px) scale(${(s1 + s2) / 2 * 1.15})` },
        { transform: `translate(${dx}px, ${dy}px) scale(${s2})` }
      ], { duration: sure, easing: "cubic-bezier(.3,.7,.3,1)" });
      const yedek = new Promise((r) => setTimeout(r, sure + 150));
      // Gizlenen taş geri açılmaz: uçuştan hemen sonra masa yeniden çizilir ve taş yeni yerinde görünür
      return Promise.race([anim.finished.catch(() => { }), yedek]).then(() => kap.remove());
    }

    // Süre halkası her saniye sadece kendisi güncellenir (bütün masayı yeniden çizmek sürüklemeyi ve çift tıklamayı bozar)
    function sureGuncelle(sure) {
      if (!g) return;
      g.sure = sure;
      // El yokken (ya da bittiyse) şeritte süre çizgisi görünmez
      KB.sureCizgisi(g.bitti || !sure ? null : sure.kalan / sure.toplam);
    }

    // Olay bildirimi masanın ortasında (ortak kabuk); "ceza" uyarı olarak gösterilir
    function bildir(metin, tur) { KB.bildir(metin, tur === "ceza" ? "uyari" : tur); }

    // Koltuğun üstünde yukarı süzülen puan (+101, −101)
    function puanUcur(koltuk, miktar) {
      const kol = kok.querySelector(`[data-koltuk="${koltuk}"]`);
      if (!kol) return;
      const oge = h("div", { sinif: "ucan-puan" + (miktar < 0 ? " eksi" : "") }, (miktar > 0 ? "+" : "−") + Math.abs(miktar));
      kol.append(oge);
      setTimeout(() => oge.remove(), 1700);
    }

    // genis: çetele gibi büyük içerik için; "tam": masa alanını neredeyse tamamen kaplar (odanın çetelesi)
    // kapaninca: pencere nasıl kapanırsa kapansın (düğme ya da dışına tıklama) çağrılır
    // Pencere (ortak kabuk). t.sinif "kirmizi" → zarar veren (kırmızı), "soluk" → soluk düğme; t.oge: hazır öğe
    function pencere(baslik, govde, tuslar = [], genis = false, kapaninca = null) {
      const donustur = (t) => t.oge ? t : Object.assign({}, t, {
        tehlikeli: t.tehlikeli || t.sinif === "kirmizi", soluk: t.soluk || t.sinif === "soluk",
        sinif: t.sinif === "kirmizi" || t.sinif === "soluk" ? null : t.sinif
      });
      return KB.pencere(baslik, govde, tuslar.map(donustur),
        { tam: genis === "tam", genis: genis === true, kapaninca, sinif: "okey-pencere-ic" + (genis === "tam" ? " okey-tam" : genis ? " okey-genis" : "") });
    }

    // Uçuş animasyonu için öğe bulucular
    const oge = {
      deste: () => sahne.querySelector(".deste"),
      gosterge: () => sahne.querySelector("[data-gosterge] .tas"),
      atilan: (k) => sahne.querySelector(".atilan.a" + k),
      atilanUst: (k) => [...sahne.querySelectorAll(".atilan.a" + k + " .tas")].pop() || sahne.querySelector(".atilan.a" + k),
      rakipIstaka: (k) => sahne.querySelector(`[data-istaka="${k}"]`),
      tas: (id) => sahne.querySelector(`.istaka [data-id="${id}"]`),
      yuva: (i) => sahne.querySelector(`[data-yuva="${i}"]`),
      perAlani: (k) => sahne.querySelector(".per-alani.p" + k)
    };

    return { ciz, sureGuncelle, ucur, bildir, puanUcur, pencere, oge, h, tasOgesi, tasAdi, perAdi, islekVurgula, kabuk: KB };
  };
})();
