// Oda tasarımı: hazır temalar, tasarımı sayfaya uygulama ve düzen modu paneli.

const TEMALAR = {
  klasik: {
    ad: "Klasik", simge: "💗",
    tasarim: { arka1: "#000000", arka2: "#000000", vurgu: "#ff4d88", daire1: "#ff4d88", daire2: "#e74c3c", daireGoster: true, yaziTipi: "sistem", emoji: "❤️", emojiSayisi: 7, fotoHareket: true }
  },
  gece: {
    ad: "Gece", simge: "🌙",
    tasarim: { arka1: "#0b1026", arka2: "#2b1055", vurgu: "#8ab4ff", daire1: "#3a4a8c", daire2: "#141b3d", daireGoster: true, yaziTipi: "yuvarlak", emoji: "⭐", emojiSayisi: 14, fotoHareket: false }
  },
  parti: {
    ad: "Parti", simge: "🎉",
    tasarim: { arka1: "#3a0ca3", arka2: "#f72585", vurgu: "#ffd60a", daire1: "#ffd60a", daire2: "#7209b7", daireGoster: true, yaziTipi: "yuvarlak", emoji: "🎈", emojiSayisi: 12, fotoHareket: true }
  },
  romantik: {
    ad: "Romantik", simge: "💕",
    tasarim: { arka1: "#2d0a1f", arka2: "#8c1c4a", vurgu: "#ff8fab", daire1: "#ff8fab", daire2: "#c9184a", daireGoster: true, yaziTipi: "el", emoji: "💕", emojiSayisi: 10, fotoHareket: false }
  },
  kis: {
    ad: "Kış", simge: "❄️",
    tasarim: { arka1: "#0f2a44", arka2: "#5b8db8", vurgu: "#e0f2ff", daire1: "#cfe8ff", daire2: "#4a7fb0", daireGoster: true, yaziTipi: "yuvarlak", emoji: "❄️", emojiSayisi: 20, fotoHareket: false }
  },
  retro: {
    ad: "Retro", simge: "👾",
    tasarim: { arka1: "#1a1a2e", arka2: "#16213e", vurgu: "#f9a826", daire1: "#e94560", daire2: "#0f3460", daireGoster: true, yaziTipi: "retro", emoji: "👾", emojiSayisi: 8, fotoHareket: true }
  },
  orman: {
    ad: "Orman", simge: "🌿",
    tasarim: { arka1: "#0b2416", arka2: "#2d6a4f", vurgu: "#b7e4c7", daire1: "#52b788", daire2: "#1b4332", daireGoster: true, yaziTipi: "el", emoji: "🍃", emojiSayisi: 12, fotoHareket: false }
  },
  sade: {
    ad: "Sade", simge: "◻️",
    tasarim: { arka1: "#121212", arka2: "#1f1f1f", vurgu: "#1db954", daire1: "#2a2a2a", daire2: "#1db954", daireGoster: false, yaziTipi: "yuvarlak", emoji: "🎵", emojiSayisi: 0, fotoHareket: false }
  }
};

const YAZI_TIPLERI = {
  sistem: { ad: "Düz", css: "Arial, sans-serif" },
  yuvarlak: { ad: "Yuvarlak", css: "'Nunito', sans-serif" },
  el: { ad: "El yazısı", css: "'Caveat', cursive" },
  sik: { ad: "Şık", css: "'Pacifico', cursive" },
  retro: { ad: "Retro", css: "'Press Start 2P', monospace" }
};

const EMOJILER = ["❤️", "💕", "⭐", "✨", "❄️", "🎈", "🎉", "🍃", "🌸", "🔥", "👾", "🍕", "⚽", "🎵", "😂", "💀", "🐱", "👑", "🌙", "☁️", "🦋", "🍀", "💎", "⏳"];

const FOTO_ANAHTARLARI = ["f0", "f1", "f2", "f3", "f4", "f5"];
const ANA_ODA_FOTOLARI = { f0: "1.png", f1: "2.png", f2: "3.png", f3: "4.png" };

// Fotoğraf ve uçuşanların saydamlığı: oran (0 görünür, 100 görünmez) ve hangi durumlarda saydamlaşacakları
const SAYDAM_VARSAYILAN = { oran: 75, muzik: true, duzen: true, cubuk: false, hep: false };
const SAYDAM_DURUMLARI = { muzik: "tSaydamMuzik", duzen: "tSaydamDuzen", cubuk: "tSaydamCubuk", hep: "tSaydamHep" };
function saydamlik(t) {
  const s = Object.assign({}, SAYDAM_VARSAYILAN, t && t.saydam);
  s.oran = Math.max(0, Math.min(100, Math.round(Number(s.oran)) || 0));
  return s;
}
function saydamligiUygula(t) {
  const s = saydamlik(t);
  $("oda").style.setProperty("--susleme-gorunurluk", String(1 - s.oran / 100));
  for (const d of Object.keys(SAYDAM_DURUMLARI)) $("oda").classList.toggle("saydam-" + d, !!s[d]);
}

function temaTasarimi(temaId, baslik) {
  const tema = TEMALAR[temaId] || TEMALAR.gece;
  return Object.assign({ tema: TEMALAR[temaId] ? temaId : "gece", baslik: baslik || "Bekleniyor" }, tema.tasarim);
}

// Eksik alanları odanın varsayılan temasıyla doldurur.
function tasarimiTamamla(t, id) {
  return Object.assign(temaTasarimi(id === ANA_ODA ? "klasik" : "gece"), t || {});
}

// Ana oda için hiç fotoğraf kaydedilmemişse repodaki 4 fotoğraf kullanılır.
function gecerliFotolar(id, kayitli) {
  if (kayitli) return kayitli;
  return id === ANA_ODA ? Object.assign({}, ANA_ODA_FOTOLARI) : {};
}

// ---------- Tasarımı sayfaya uygulama ----------

let cizilenEmoji = "";
let cizilenFotolar = "";

function tasarimiUygula(t, fotolar) {
  const kok = $("oda");
  kok.style.setProperty("--arka1", t.arka1);
  kok.style.setProperty("--arka2", t.arka2);
  kok.style.setProperty("--daire1", t.daire1);
  kok.style.setProperty("--daire2", t.daire2);
  // Oyunların çerçevesi (sıra şeridi, halka, seçili düğme) odanın vurgu rengini kullanır
  if (/^#[0-9a-f]{6}$/i.test(t.vurgu || "")) {
    kok.style.setProperty("--oda-vurgu", t.vurgu);
    // Vurgu renginin üstündeki yazı: açık renkte siyah, koyu renkte beyaz
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(t.vurgu.slice(i, i + 2), 16) / 255);
    kok.style.setProperty("--oda-vurgu-yazi", 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5 ? "#0b0b0b" : "#ffffff");
  } else {
    kok.style.removeProperty("--oda-vurgu");
    kok.style.removeProperty("--oda-vurgu-yazi");
  }
  kok.style.setProperty("--yazi-tipi", (YAZI_TIPLERI[t.yaziTipi] || YAZI_TIPLERI.sistem).css);
  kok.classList.toggle("daire-yok", !t.daireGoster);
  $("daireYazi").textContent = t.baslik || "";

  const arka = fotolar && fotolar.arka;
  // Resmin altında renk geçişi kalır; resim ekrana tam sığmazsa kenarlarda o görünür
  $("arkaPlan").style.backgroundImage = arka && arka.startsWith("data:image/")
    ? 'url("' + arka + '"), linear-gradient(160deg, var(--arka1), var(--arka2))' : "";
  $("arkaPlan").classList.toggle("resimli", !!arka);
  arkaVideosunuCiz(videoMu(arka) ? arka : null, (t.hizlar && t.hizlar.arka) || 1);

  saydamligiUygula(t);
  emojileriCiz(t.emoji || "", Math.max(0, Math.min(30, t.emojiSayisi | 0)));
  const hizlar = t.hizlar || {};
  fotolariCiz(FOTO_ANAHTARLARI.filter((k) => fotolar && fotolar[k])
    .map((k) => ({ kaynak: fotolar[k], hiz: hizlar[k] || 1 })), !!t.fotoHareket);
}

function emojileriCiz(emoji, sayi) {
  const anahtar = emoji + "|" + sayi;
  if (anahtar === cizilenEmoji) return;
  cizilenEmoji = anahtar;
  const katman = $("emojiKatmani");
  katman.replaceChildren();
  for (let i = 0; i < sayi; i++) {
    katman.append(el("div", {
      className: "ucusan",
      title: "Patlat!",
      onpointerdown: (e) => { e.preventDefault(); patlat(e.currentTarget); },
      style: {
        left: (Math.random() * 92) + "%",
        top: (8 + Math.random() * 78) + "%",
        animationDuration: (Math.random() * 4 + 4) + "s",
        animationDelay: (-Math.random() * 6) + "s",
        fontSize: (1.6 + Math.random() * 1.6) + "rem"
      }
    }, emoji));
  }
}

// ---------- Uçuşanları patlatma ----------
// Uçuşan emojiye basınca emoji kendi parçalarına bölünüp havai fişek gibi her yöne saçılır;
// parçalar yerçekimiyle kavis çizerek düşer ve söner. Birkaç saniye sonra emoji başka bir yerde yeniden belirir.
const parcaciklar = [];
let patlamaTuvali = null;
let patlamaCalisiyor = false;

function patlamaTuvaliniHazirla() {
  if (!patlamaTuvali) {
    patlamaTuvali = el("canvas", { className: "patlama-tuvali" });
    document.body.append(patlamaTuvali);
  }
  const oran = devicePixelRatio || 1;
  if (patlamaTuvali.width !== Math.round(innerWidth * oran) || patlamaTuvali.height !== Math.round(innerHeight * oran)) {
    patlamaTuvali.width = Math.round(innerWidth * oran);
    patlamaTuvali.height = Math.round(innerHeight * oran);
  }
  return oran;
}

function patlat(oge) {
  if (oge.classList.contains("patladi")) return;
  const kutu = oge.getBoundingClientRect();
  const yazi = getComputedStyle(oge).fontSize;
  const oran = patlamaTuvaliniHazirla();
  // Emoji ayrı bir tuvale çizilir, sonra küçük karelere bölünür
  const boyut = Math.ceil(Math.max(kutu.width, kutu.height) * 1.3);
  const kaynak = el("canvas", { width: Math.ceil(boyut * oran), height: Math.ceil(boyut * oran) });
  const b = kaynak.getContext("2d");
  b.scale(oran, oran);
  b.font = yazi + ' "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  b.textAlign = "center";
  b.textBaseline = "middle";
  b.fillText(oge.textContent, boyut / 2, boyut / 2);
  const pikseller = b.getImageData(0, 0, kaynak.width, kaynak.height).data;
  const merkezX = kutu.left + kutu.width / 2, merkezY = kutu.top + kutu.height / 2;

  const BOLUM = 15; // 15x15 kare; boş (saydam) kareler atlanır
  const kare = boyut / BOLUM;
  const renkler = [];
  for (let sy = 0; sy < BOLUM; sy++) {
    for (let sx = 0; sx < BOLUM; sx++) {
      const px = Math.floor((sx + 0.5) * kare * oran), py = Math.floor((sy + 0.5) * kare * oran);
      const i = (py * kaynak.width + px) * 4;
      if (pikseller[i + 3] < 40) continue;
      renkler.push("rgb(" + pikseller[i] + "," + pikseller[i + 1] + "," + pikseller[i + 2] + ")");
      const dx = (sx + 0.5) * kare - boyut / 2, dy = (sy + 0.5) * kare - boyut / 2;
      const aci = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.9;
      const hiz = 2.2 + Math.random() * 4.5;
      parcaciklar.push({
        tur: "parca", kaynak, sx: sx * kare * oran, sy: sy * kare * oran, k: kare * oran, boy: kare,
        x: merkezX + dx, y: merkezY + dy,
        vx: Math.cos(aci) * hiz, vy: Math.sin(aci) * hiz - 2.2,
        don: Math.random() * Math.PI, vdon: (Math.random() - 0.5) * 0.35,
        omur: 0, sure: 55 + Math.random() * 45
      });
    }
  }
  // Havai fişek kıvılcımları: emojinin kendi renklerinde, her yöne eşit dağılan iki halka (dış halka
  // hızlı ve uzağa, iç halka yavaş). Yerçekimiyle uçları aşağı kıvrılır; parlar ve sönerken göz kırpar.
  const halkalar = [{ sayi: 70, hiz: 6.5, fark: 2.5, sure: 60 }, { sayi: 45, hiz: 3.2, fark: 1.6, sure: 75 }];
  for (const h of halkalar) {
    for (let i = 0; i < h.sayi && renkler.length; i++) {
      const aci = (i / h.sayi) * Math.PI * 2 + Math.random() * 0.15;
      const hiz = h.hiz + Math.random() * h.fark;
      parcaciklar.push({
        tur: "kivilcim", renk: renkler[(Math.random() * renkler.length) | 0],
        x: merkezX, y: merkezY, vx: Math.cos(aci) * hiz, vy: Math.sin(aci) * hiz - 1.4,
        r: 1.2 + Math.random() * 1.8, omur: 0, sure: h.sure + Math.random() * 35,
        kirpma: Math.random() * 6
      });
    }
  }
  // Patlama anında ortada kısa bir parlama
  if (renkler.length) parcaciklar.push({ tur: "parlama", renk: renkler[0], x: merkezX, y: merkezY, vx: 0, vy: 0, omur: 0, sure: 14, r: kutu.width * 0.9 });

  oge.classList.add("patladi");
  setTimeout(() => {
    // Başka bir yerde yeniden belirir
    oge.style.left = (Math.random() * 92) + "%";
    oge.style.top = (8 + Math.random() * 78) + "%";
    oge.classList.remove("patladi");
  }, 2800 + Math.random() * 2200);

  if (!patlamaCalisiyor) {
    patlamaCalisiyor = true;
    let onceki = performance.now();
    const kare_ = (simdi) => {
      const adim = Math.min(3, (simdi - onceki) / 16.67); // kare hızından bağımsız
      onceki = simdi;
      const c = patlamaTuvali.getContext("2d");
      const o = devicePixelRatio || 1;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, patlamaTuvali.width, patlamaTuvali.height);
      for (let i = parcaciklar.length - 1; i >= 0; i--) {
        const p = parcaciklar[i];
        p.omur += adim;
        if (p.omur >= p.sure) { parcaciklar.splice(i, 1); continue; }
        const kalan = 1 - p.omur / p.sure;
        if (p.tur === "parlama") {
          // Hızla büyüyüp sönen yumuşak bir ışık
          c.setTransform(o, 0, 0, o, 0, 0);
          const yaricap = p.r * (0.6 + (1 - kalan) * 0.9);
          const isik = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, yaricap);
          isik.addColorStop(0, "rgba(255,255,255,0.9)");
          isik.addColorStop(0.35, p.renk.replace("rgb", "rgba").replace(")", ",0.45)"));
          isik.addColorStop(1, "rgba(0,0,0,0)");
          c.globalAlpha = kalan;
          c.fillStyle = isik;
          c.beginPath();
          c.arc(p.x, p.y, yaricap, 0, Math.PI * 2);
          c.fill();
          continue;
        }
        const surtunme = Math.pow(p.tur === "kivilcim" ? 0.962 : 0.978, adim);
        p.vx *= surtunme;
        p.vy = p.vy * surtunme + 0.13 * adim; // yerçekimi: yollar havai fişek gibi aşağı kıvrılır
        p.x += p.vx * adim;
        p.y += p.vy * adim;
        c.globalAlpha = Math.min(1, kalan * 2.2);
        if (p.tur === "parca") {
          p.don += p.vdon * adim;
          const olcek = 0.55 + 0.45 * kalan;
          c.setTransform(o * olcek, 0, 0, o * olcek, p.x * o, p.y * o);
          c.rotate(p.don);
          c.drawImage(p.kaynak, p.sx, p.sy, p.k, p.k, -p.boy / 2, -p.boy / 2, p.boy, p.boy);
        } else {
          // Sönmeye yakın kıvılcımlar göz kırpar; etraflarında hafif bir ışık halesi olur
          if (kalan < 0.45) c.globalAlpha *= 0.55 + 0.45 * Math.sin(p.omur * 0.9 + p.kirpma);
          const r = p.r * (0.4 + 0.6 * kalan);
          c.setTransform(o, 0, 0, o, 0, 0);
          c.fillStyle = p.renk;
          const parlaklik = c.globalAlpha;
          c.globalAlpha = parlaklik * 0.25;
          c.beginPath();
          c.arc(p.x, p.y, r * 2.6, 0, Math.PI * 2);
          c.fill();
          c.globalAlpha = parlaklik;
          c.beginPath();
          c.arc(p.x, p.y, r, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.globalAlpha = 1;
      if (parcaciklar.length) requestAnimationFrame(kare_);
      else patlamaCalisiyor = false;
    };
    requestAnimationFrame(kare_);
  }
}

const SABIT_KONUMLAR = [
  { left: "1rem", top: "calc(var(--ust) + 0.5rem)" },
  { right: "1rem", top: "calc(var(--ust) + 0.5rem)" },
  { right: "1rem", bottom: "calc(var(--alt) + 0.75rem)" },
  { left: "1rem", bottom: "calc(var(--alt) + 0.75rem)" },
  { left: "1rem", top: "calc(50% - var(--fy) / 2)" },
  { right: "1rem", top: "calc(50% - var(--fy) / 2)" }
];

// Arka plan GIF/video ise sahnenin arkasında döngüde oynar
let cizilenArka = "";
function arkaVideosunuCiz(kaynak, hiz) {
  const anahtar = kaynak ? kaynak.length + kaynak.slice(-24) + "@" + hiz : "";
  if (anahtar === cizilenArka) return;
  cizilenArka = anahtar;
  const eski = $("arkaPlan").querySelector(".arka-video");
  if (eski) eski.remove();
  if (!kaynak) return;
  const video = medyaOgesi(kaynak, hiz);
  video.className = "arka-video";
  $("arkaPlan").prepend(video);
}

function videoMu(kaynak) {
  return typeof kaynak === "string" && (kaynak.startsWith("data:video/") || medyaAdresiMi(kaynak));
}

// Sunucuda (okey-sunucu/src/medya.js) asıl kalitesinde saklanan video: https://…/medya/<sha256>.<mp4|webm>
function medyaAdresiMi(kaynak) {
  const sunucu = String(AYARLAR.okeySunucu || "").replace(/\/+$/, "");
  return !!sunucu && typeof kaynak === "string" && kaynak.startsWith(sunucu + "/medya/") &&
    /\/medya\/[a-f0-9]{64}\.(mp4|webm)$/.test(kaynak);
}

// Video (GIF'ten dönüştürülmüş olabilir) sessiz, döngüde ve seçilen hızda oynar.
function medyaOgesi(kaynak, hiz) {
  if (!videoMu(kaynak)) return el("img", { src: kaynak, alt: "" });
  const video = el("video", { src: kaynak, muted: true, autoplay: true, loop: true, playsInline: true });
  video.defaultPlaybackRate = hiz;
  video.playbackRate = hiz;
  video.addEventListener("loadedmetadata", () => { video.playbackRate = hiz; video.play().catch(() => { }); });
  return video;
}

function fotolariCiz(medyalar, hareketli) {
  const anahtar = hareketli + "|" + medyalar.map((m) => m.kaynak.length + m.kaynak.slice(-24) + "@" + m.hiz).join(",");
  if (anahtar === cizilenFotolar) return;
  cizilenFotolar = anahtar;
  const katman = $("fotoKatmani");
  const kaynaklar = medyalar;
  katman.replaceChildren(...medyalar.map((m, i) => {
    const panel = el("div", { className: "foto-paneli" + (hareketli ? " dolasan" : "") }, medyaOgesi(m.kaynak, m.hiz));
    if (hareketli) panel.style.animationDelay = (-(i * 20) / kaynaklar.length) + "s";
    else Object.assign(panel.style, SABIT_KONUMLAR[i]);
    return panel;
  }));
}

// ---------- Fotoğraf küçültme ----------

function resmiKucult(kaynak, enFazlaKenar, enFazlaUzunluk) {
  return new Promise((coz, reddet) => {
    const resim = new Image();
    const adres = kaynak instanceof Blob ? URL.createObjectURL(kaynak) : kaynak;
    resim.onload = () => {
      let olcek = Math.min(1, enFazlaKenar / Math.max(resim.width, resim.height));
      let kalite = 0.82;
      let sonuc = "";
      const tuval = document.createElement("canvas");
      for (let deneme = 0; deneme < 10; deneme++) {
        tuval.width = Math.max(1, Math.round(resim.width * olcek));
        tuval.height = Math.max(1, Math.round(resim.height * olcek));
        const ciz = tuval.getContext("2d");
        ciz.fillStyle = "#000";
        ciz.fillRect(0, 0, tuval.width, tuval.height);
        ciz.drawImage(resim, 0, 0, tuval.width, tuval.height);
        sonuc = tuval.toDataURL("image/jpeg", kalite);
        if (sonuc.length <= enFazlaUzunluk) break;
        if (kalite > 0.55) kalite -= 0.1;
        else olcek *= 0.8;
      }
      if (kaynak instanceof Blob) URL.revokeObjectURL(adres);
      coz(sonuc);
    };
    resim.onerror = () => reddet(new Error("Resim okunamadı"));
    resim.src = adres;
  });
}

// ---------- GIF ve kısa video ----------

// GIF ve videolar tarayıcıda en fazla 15 saniyelik, küçük bir WebM videoya dönüştürülür.
// Böylece veritabanına sığar ve hızları ayarlanabilir.
const MEDYA_SURESI = 15;
const MEDYA_SINIRI = 1400000;

function dosyayiOku(dosya) {
  return new Promise((coz, reddet) => {
    const okuyucu = new FileReader();
    okuyucu.onload = () => coz(okuyucu.result);
    okuyucu.onerror = () => reddet(new Error("Dosya okunamadı"));
    okuyucu.readAsDataURL(dosya);
  });
}

function kayitTuru() {
  return ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"]
    .find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
}

// ciz(baglam) her karede tuvale çizer; sure saniye boyunca kaydedilir.
function tuvaliKaydet(genislik, yukseklik, sure, bitHizi, ciz) {
  return new Promise((coz, reddet) => {
    const tur = kayitTuru();
    if (!tur) return reddet(new Error("Tarayıcın video dönüştürmeyi desteklemiyor"));
    const tuval = el("canvas", { width: genislik, height: yukseklik });
    const baglam = tuval.getContext("2d");
    const kaydedici = new MediaRecorder(tuval.captureStream(30), { mimeType: tur, videoBitsPerSecond: bitHizi });
    const parcalar = [];
    kaydedici.ondataavailable = (e) => { if (e.data.size) parcalar.push(e.data); };
    kaydedici.onstop = () => dosyayiOku(new Blob(parcalar, { type: tur.split(";")[0] })).then(coz, reddet);
    const baslangic = performance.now();
    kaydedici.start(250);
    const kare = () => {
      ciz(baglam);
      if (performance.now() - baslangic < sure * 1000) requestAnimationFrame(kare);
      else kaydedici.stop();
    };
    kare();
  });
}

function boyutHesapla(g, y, enFazlaKenar) {
  const olcek = Math.min(1, enFazlaKenar / Math.max(g, y));
  // Video kodlayıcılar çift sayılı boyut ister
  return [Math.max(2, Math.round(g * olcek / 2) * 2), Math.max(2, Math.round(y * olcek / 2) * 2)];
}

async function videoyuDonustur(dosya, enFazlaKenar, bitHizi) {
  const adres = URL.createObjectURL(dosya);
  const video = el("video", { src: adres, muted: true, playsInline: true });
  try {
    await new Promise((coz, reddet) => {
      video.onloadeddata = coz;
      video.onerror = () => reddet(new Error("Video açılamadı"));
    });
    const sure = Math.min(video.duration || MEDYA_SURESI, MEDYA_SURESI);
    const [g, y] = boyutHesapla(video.videoWidth, video.videoHeight, enFazlaKenar);
    video.currentTime = 0;
    await video.play();
    return await tuvaliKaydet(g, y, sure, bitHizi, (b) => b.drawImage(video, 0, 0, g, y));
  } finally {
    video.pause();
    URL.revokeObjectURL(adres);
  }
}

// GIF'in toplam süresi (tarayıcı destekliyorsa karelerden hesaplanır)
async function gifSuresi(dosya) {
  if (!("ImageDecoder" in window)) return 6;
  try {
    const cozucu = new ImageDecoder({ data: await dosya.arrayBuffer(), type: "image/gif" });
    await cozucu.tracks.ready;
    const kareSayisi = cozucu.tracks.selectedTrack.frameCount;
    let toplam = 0;
    for (let i = 0; i < kareSayisi && toplam < MEDYA_SURESI * 1e6; i++) {
      const { image } = await cozucu.decode({ frameIndex: i });
      toplam += image.duration || 100000;
      image.close();
    }
    cozucu.close();
    return Math.min(Math.max(toplam / 1e6, 0.5), MEDYA_SURESI);
  } catch (e) {
    return 6;
  }
}

// GIF'in karelerini ve her karenin başlangıç zamanını (ms) çıkarır.
// Chrome görünmeyen GIF'leri oynatmadığı için kareler doğrudan dosyadan çözülür.
async function gifKareleri(dosya) {
  const cozucu = new ImageDecoder({ data: await dosya.arrayBuffer(), type: "image/gif" });
  await cozucu.tracks.ready;
  const kareSayisi = cozucu.tracks.selectedTrack.frameCount;
  const kareler = [];
  let toplam = 0;
  for (let i = 0; i < kareSayisi && toplam < MEDYA_SURESI * 1000; i++) {
    const { image } = await cozucu.decode({ frameIndex: i });
    kareler.push({ bitmap: await createImageBitmap(image), bas: toplam, g: image.displayWidth, y: image.displayHeight });
    toplam += Math.max(20, (image.duration || 100000) / 1000);
    image.close();
  }
  cozucu.close();
  return { kareler, toplam: Math.max(toplam, 200) };
}

async function gifiDonustur(dosya, enFazlaKenar, bitHizi) {
  if ("ImageDecoder" in window) {
    const { kareler, toplam } = await gifKareleri(dosya);
    try {
      const [g, y] = boyutHesapla(kareler[0].g, kareler[0].y, enFazlaKenar);
      const baslangic = performance.now();
      return await tuvaliKaydet(g, y, toplam / 1000, bitHizi, (b) => {
        const t = (performance.now() - baslangic) % toplam;
        let kare = kareler[0];
        for (const k of kareler) { if (k.bas <= t) kare = k; else break; }
        b.fillStyle = "#000";
        b.fillRect(0, 0, g, y);
        b.drawImage(kare.bitmap, 0, 0, g, y);
      });
    } finally {
      kareler.forEach((k) => k.bitmap.close());
    }
  }
  // ImageDecoder olmayan tarayıcılar: GIF ekranda (neredeyse görünmez) bir resimde oynatılıp kaydedilir
  const sure = await gifSuresi(dosya);
  const adres = URL.createObjectURL(dosya);
  // Hareketli GIF'in kareleri ancak sayfadaki bir resimde ilerler
  const resim = el("img", { src: adres, style: { position: "fixed", left: "0", top: "0", width: "160px", opacity: "0.01", pointerEvents: "none", zIndex: "-1" } });
  document.body.append(resim);
  try {
    await resim.decode();
    const [g, y] = boyutHesapla(resim.naturalWidth, resim.naturalHeight, enFazlaKenar);
    return await tuvaliKaydet(g, y, sure, bitHizi, (b) => {
      b.fillStyle = "#000";
      b.fillRect(0, 0, g, y);
      b.drawImage(resim, 0, 0, g, y);
    });
  } finally {
    resim.remove();
    URL.revokeObjectURL(adres);
  }
}

// Videoyu sunucuya yükler, oynatma adresini döndürür
const SUNUCU_MEDYA_SINIRI = 20 * 1024 * 1024;
async function sunucuyaYukle(blob) {
  const sunucu = String(AYARLAR.okeySunucu || "").replace(/\/+$/, "");
  if (!sunucu) throw new Error("Sunucu adresi yok");
  const kart = await kimlikKarti();
  if (!kart) throw new Error("Önce Google hesabınla giriş yap.");
  const yanit = await fetch(sunucu + "/medya", {
    method: "POST", headers: { "Authorization": "Bearer " + kart, "Content-Type": blob.type || "application/octet-stream" }, body: blob
  });
  const veri = await yanit.json().catch(() => ({}));
  if (!yanit.ok || !medyaAdresiMi(veri.adres)) throw new Error(veri.hata || "Video yüklenemedi");
  return veri.adres;
}

const dataAdresindenBlob = async (adres) => (await fetch(adres)).blob();

// Arka plan videosu asıl kalitesinde: MP4/WebM olduğu gibi yüklenir (dönüştürme yok, çözünürlük ve netlik korunur).
// Başka türler (MOV, GIF…) ya da 20 MB'tan büyük dosyalar önce yüksek kalitede WebM'e çevrilip yüklenir.
async function arkaVideosunuHazirla(dosya) {
  if ((dosya.type === "video/mp4" || dosya.type === "video/webm") && dosya.size <= SUNUCU_MEDYA_SINIRI) {
    return sunucuyaYukle(dosya);
  }
  const gif = dosya.type === "image/gif";
  for (const [kenar, bit] of [[1920, 8000000], [1280, 5000000], [1080, 3000000]]) {
    const sonuc = gif ? await gifiDonustur(dosya, kenar, bit) : await videoyuDonustur(dosya, kenar, bit);
    const blob = await dataAdresindenBlob(sonuc);
    if (blob.size <= SUNUCU_MEDYA_SINIRI) return sunucuyaYukle(blob);
  }
  throw new Error("Video çok büyük");
}

// buyuk: arka plan için daha yüksek çözünürlük denenir
async function medyayiHazirla(dosya, buyuk) {
  if (buyuk) {
    try {
      return await arkaVideosunuHazirla(dosya);
    } catch (e) {
      // Sunucuya ulaşılamazsa eski yol: video küçültülüp veritabanına yazılır
      bildir("Video asıl kalitesinde yüklenemedi (" + e.message + "), küçültülerek ekleniyor…");
    }
  }
  const gif = dosya.type === "image/gif";
  const denemeler = buyuk
    ? [[720, 1000000], [540, 650000], [400, 350000]]
    : [[480, 700000], [360, 400000], [280, 220000]];
  for (const [kenar, bit] of denemeler) {
    const sonuc = gif ? await gifiDonustur(dosya, kenar, bit) : await videoyuDonustur(dosya, kenar, bit);
    if (sonuc.length <= MEDYA_SINIRI) return sonuc;
  }
  throw new Error("Bu dosya çok büyük kaldı; daha kısa ya da daha küçük bir video dene.");
}

// ---------- Kırpma penceresi ----------

// Sahnedeki fotoğraf çerçevelerinin en/boy oranı (stil.css: --fy = --fg * 0.68)
const FOTO_ORANI = 1 / 0.68;

function arkaPlanOrani() {
  const kutu = $("arkaPlan");
  return (kutu.clientWidth || innerWidth) / (kutu.clientHeight || innerHeight);
}

function resmiAc(dosya) {
  return new Promise((coz, reddet) => {
    const resim = new Image();
    const adres = URL.createObjectURL(dosya);
    resim.onload = () => { URL.revokeObjectURL(adres); coz(resim); };
    resim.onerror = () => { URL.revokeObjectURL(adres); reddet(new Error("Resim okunamadı")); };
    resim.src = adres;
  });
}

// Resmi 90° döndürülmüş yeni bir tuvale çizer
function dondur(kaynak) {
  const tuval = el("canvas", { width: kaynak.height, height: kaynak.width });
  const b = tuval.getContext("2d");
  b.translate(tuval.width, 0);
  b.rotate(Math.PI / 2);
  b.drawImage(kaynak, 0, 0);
  return tuval;
}

// Discord'daki gibi: sabit oranlı çerçevenin içinde resim sürüklenir, yakınlaştırılır ve döndürülür.
// En küçük yakınlıkta resmin tamamı çerçeveye sığar (boş kalan yer resmin bulanık hâliyle dolar).
// Seçilen kısmı Blob olarak döner; vazgeçilirse null.
async function resmiKirp(dosya, oran) {
  let kaynak;
  try {
    kaynak = await resmiAc(dosya);
  } catch (e) {
    bildir(e.message);
    return null;
  }
  return new Promise((coz) => {
    const tuval = el("canvas", { className: "kirp-tuval" });
    const kaydirici = el("input", { type: "range", min: 0, max: 1000, value: 0, className: "kirp-kaydirici", title: "Yakınlaştır" });
    let cerceveG = 0, cerceveY = 0, olcek = 1, enAz = 1, enCok = 1, merkezX = 0, merkezY = 0;

    const sinirla = () => {
      const g = kaynak.width, y = kaynak.height;
      const yariG = cerceveG / 2 / olcek, yariY = cerceveY / 2 / olcek;
      merkezX = g * olcek >= cerceveG ? Math.min(Math.max(merkezX, yariG), g - yariG) : g / 2;
      merkezY = y * olcek >= cerceveY ? Math.min(Math.max(merkezY, yariY), y - yariY) : y / 2;
    };

    const ciz = () => {
      const b = tuval.getContext("2d");
      const tg = tuval.width, ty = tuval.height;
      b.setTransform(1, 0, 0, 1, 0, 0);
      b.fillStyle = "#0b0b0b";
      b.fillRect(0, 0, tg, ty);
      b.drawImage(kaynak, tg / 2 - merkezX * olcek, ty / 2 - merkezY * olcek, kaynak.width * olcek, kaynak.height * olcek);
      // Çerçevenin dışı karartılır
      const x0 = (tg - cerceveG) / 2, y0 = (ty - cerceveY) / 2;
      b.fillStyle = "rgba(0, 0, 0, 0.6)";
      b.beginPath();
      b.rect(0, 0, tg, ty);
      b.rect(x0, y0, cerceveG, cerceveY);
      b.fill("evenodd");
      // Üçte bir çizgileri ve kenar
      b.strokeStyle = "rgba(255, 255, 255, 0.25)";
      b.lineWidth = 1;
      b.beginPath();
      for (let i = 1; i < 3; i++) {
        b.moveTo(x0 + cerceveG * i / 3, y0); b.lineTo(x0 + cerceveG * i / 3, y0 + cerceveY);
        b.moveTo(x0, y0 + cerceveY * i / 3); b.lineTo(x0 + cerceveG, y0 + cerceveY * i / 3);
      }
      b.stroke();
      b.strokeStyle = "#fff";
      b.lineWidth = 3;
      b.strokeRect(x0, y0, cerceveG, cerceveY);
    };

    const yakinligiAyarla = (yeni) => {
      olcek = Math.min(Math.max(yeni, enAz), enCok);
      kaydirici.value = Math.round(Math.log(olcek / enAz) / Math.log(enCok / enAz || 2) * 1000) || 0;
      sinirla();
      ciz();
    };

    // Tuval ve çerçeve boyutu; resim değişince (döndürme) yakınlık baştan hesaplanır
    const hazirla = () => {
      const tg = tuval.clientWidth || 600;
      const ty = Math.round(tg * 0.62);
      tuval.width = tg;
      tuval.height = ty;
      const bosluk = 28;
      cerceveG = Math.min(tg - bosluk * 2, (ty - bosluk * 2) * oran);
      cerceveY = cerceveG / oran;
      const sigdir = Math.min(cerceveG / kaynak.width, cerceveY / kaynak.height);
      const kapla = Math.max(cerceveG / kaynak.width, cerceveY / kaynak.height);
      enAz = sigdir;
      enCok = Math.max(kapla * 5, sigdir * 2);
      merkezX = kaynak.width / 2;
      merkezY = kaynak.height / 2;
      yakinligiAyarla(kapla);
    };

    kaydirici.addEventListener("input", () => {
      yakinligiAyarla(enAz * Math.pow(enCok / enAz, kaydirici.value / 1000));
    });

    let surukleme = null;
    tuval.addEventListener("pointerdown", (e) => {
      surukleme = { x: e.clientX, y: e.clientY, mx: merkezX, my: merkezY };
      tuval.setPointerCapture(e.pointerId);
      tuval.classList.add("tutuluyor");
    });
    tuval.addEventListener("pointermove", (e) => {
      if (!surukleme) return;
      // Ekrandaki piksel ile tuval pikseli arasındaki fark (tuval CSS ile küçülmüş olabilir)
      const oranPiksel = tuval.width / tuval.clientWidth;
      merkezX = surukleme.mx - (e.clientX - surukleme.x) * oranPiksel / olcek;
      merkezY = surukleme.my - (e.clientY - surukleme.y) * oranPiksel / olcek;
      sinirla();
      ciz();
    });
    const birak = () => { surukleme = null; tuval.classList.remove("tutuluyor"); };
    tuval.addEventListener("pointerup", birak);
    tuval.addEventListener("pointercancel", birak);
    tuval.addEventListener("wheel", (e) => {
      e.preventDefault();
      yakinligiAyarla(olcek * Math.pow(1.0015, -e.deltaY));
    }, { passive: false });

    const kapat = (sonuc) => {
      document.removeEventListener("keydown", tusaBasildi, true);
      perde.remove();
      coz(sonuc);
    };

    const uygula = () => {
      // Çerçevenin içi, kaynak çözünürlüğünde (en fazla 2400 px) yeni bir tuvale çizilir
      const kirpG = cerceveG / olcek, kirpY = cerceveY / olcek;
      const k = Math.min(1, 2400 / Math.max(kirpG, kirpY)); // çıktı pikseli / kaynak pikseli
      const cikti = el("canvas", { width: Math.max(1, Math.round(kirpG * k)), height: Math.max(1, Math.round(kirpY * k)) });
      const b = cikti.getContext("2d");
      const x = (cikti.width / 2) - merkezX * k, y = (cikti.height / 2) - merkezY * k;
      const g = kaynak.width * k, yk = kaynak.height * k;
      b.fillStyle = "#000";
      b.fillRect(0, 0, cikti.width, cikti.height);
      // Resim çerçeveyi doldurmuyorsa boşluklar resmin bulanık, büyütülmüş hâliyle dolar
      if (g < cikti.width - 1 || yk < cikti.height - 1) {
        const kapla = Math.max(cikti.width / kaynak.width, cikti.height / kaynak.height);
        b.filter = "blur(" + Math.round(Math.max(cikti.width, cikti.height) / 40) + "px) brightness(0.6)";
        b.drawImage(kaynak, (cikti.width - kaynak.width * kapla) / 2, (cikti.height - kaynak.height * kapla) / 2, kaynak.width * kapla, kaynak.height * kapla);
        b.filter = "none";
      }
      b.drawImage(kaynak, x, y, g, yk);
      cikti.toBlob((blob) => kapat(blob), "image/jpeg", 0.92);
    };

    const tusaBasildi = (e) => {
      if (e.key === "Escape") { e.preventDefault(); kapat(null); }
      if (e.key === "Enter") { e.preventDefault(); uygula(); }
      // Space müziği durdurmasın
      if (e.code === "Space") e.stopPropagation();
    };
    document.addEventListener("keydown", tusaBasildi, true);

    const perde = el("div", { className: "perde kirp-perde" },
      el("div", { className: "kart kirp-kart" },
        el("h2", {}, "Görünecek kısmı seç"),
        el("p", { className: "not" }, "Sürükleyerek kaydır, kaydırıcıyla ya da fare tekerleğiyle yakınlaştır. En sola çekersen resmin tamamı sığar."),
        tuval,
        el("div", { className: "kirp-arac" },
          el("span", { className: "kirp-simge kucuk" }, "🖼️"),
          kaydirici,
          el("span", { className: "kirp-simge" }, "🖼️"),
          el("button", {
            className: "kontrol-tus kucuk kirp-dondur", title: "90° döndür",
            onclick: () => { kaynak = dondur(kaynak); hazirla(); }
          }, "⟳")
        ),
        el("div", { className: "pencere-tuslari" },
          el("button", { className: "tus-cerceve", onclick: () => kapat(null) }, "Vazgeç"),
          el("button", { className: "tus-ana", onclick: uygula }, "Uygula")
        )
      )
    );
    document.body.append(perde);
    requestAnimationFrame(hazirla);
  });
}

// ---------- Düzen paneli genişliği ----------

// Sol panel kenarından tutulup genişletilir. En dar hâli varsayılan genişlik (24rem);
// en geniş hâli hazır temaların hepsinin yan yana göründüğü genişlik (ekranın yarısını geçmez).
function panelBoyutlandirmayiBagla() {
  const panel = $("duzenPaneli");
  const tutamak = el("div", { id: "panelTutamak", className: "panel-tutamak", title: "Genişletmek için sürükle" });
  panel.after(tutamak);
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
  const enAz = () => 24 * rem();
  const enCok = () => {
    const seri = $("temaSeridi");
    const gereken = panel.offsetWidth + Math.max(0, seri.scrollWidth - seri.clientWidth);
    return Math.max(enAz(), Math.min(gereken, innerWidth * 0.5));
  };
  const ayarla = (piksel) => {
    const g = Math.round(Math.min(Math.max(piksel, enAz()), enCok()));
    $("oda").style.setProperty("--sol-genislik", (g / rem()) + "rem");
    return g;
  };
  const kayitli = Number(hafizadanOku("solGenislik"));
  if (kayitli) $("oda").style.setProperty("--sol-genislik", kayitli + "rem");

  tutamak.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    tutamak.setPointerCapture(e.pointerId);
    $("oda").classList.add("boyutlaniyor");
  });
  tutamak.addEventListener("pointermove", (e) => {
    if (tutamak.hasPointerCapture(e.pointerId)) ayarla(e.clientX);
  });
  const birak = () => {
    $("oda").classList.remove("boyutlaniyor");
    hafizayaYaz("solGenislik", String(panel.offsetWidth / rem()));
  };
  tutamak.addEventListener("pointerup", birak);
  tutamak.addEventListener("pointercancel", birak);
  // Çift tıklayınca varsayılan genişliğe döner
  tutamak.addEventListener("dblclick", () => { ayarla(0); birak(); });
}

// ---------- Düzen modu ----------

let duzenAcik = false;
let taslak = null;
let taslakFotolar = null;
let taslakOdaAdi = "";
let taslakHerkeseAcik = true;

function duzenModunuAc() {
  if (!duzenleyebilirMi()) return bildir("Bu odayı sadece sahibi düzenleyebilir.");
  duzenAcik = true;
  taslak = tasarimiTamamla(odaTasarim, odaId);
  taslakFotolar = Object.assign({}, gecerliFotolar(odaId, odaFotolar));
  taslakOdaAdi = (odaBilgi && odaBilgi.ad) || odaVarsayilanAdi();
  taslakHerkeseAcik = odaBilgi ? odaBilgi.herkeseAcik !== false : true;
  duzenFormunuDoldur();
  $("listePaneli").classList.remove("acik");
  $("duzenPaneli").classList.add("acik");
}

function duzenModunuKapat() {
  duzenAcik = false;
  $("duzenPaneli").classList.remove("acik");
  odaTasariminiUygula();
}

function taslagiUygula() {
  tasarimiUygula(taslak, taslakFotolar);
}

function saydamFormunuDoldur() {
  const s = saydamlik(taslak);
  for (const [d, id] of Object.entries(SAYDAM_DURUMLARI)) {
    $(id).checked = !!s[d];
    // "Her zaman" seçiliyken diğerlerinin etkisi yoktur
    if (d !== "hep") $(id).disabled = !!s.hep;
  }
  $("tSaydamOran").value = s.oran;
  $("tSaydamYazi").textContent = "%" + s.oran + (s.oran === 0 ? " (hiç)" : s.oran === 100 ? " (görünmez)" : "");
}

let saydamDeneme = null;
function saydamiDegistir(degisen, goster) {
  taslak.saydam = Object.assign(saydamlik(taslak), degisen);
  saydamFormunuDoldur();
  taslagiUygula();
  if (!goster) return;
  $("oda").classList.add("saydam-dene");
  clearTimeout(saydamDeneme);
  saydamDeneme = setTimeout(() => $("oda").classList.remove("saydam-dene"), 1500);
}

function duzenFormunuDoldur() {
  $("tOdaAdi").value = taslakOdaAdi;
  $("tBaslik").value = taslak.baslik || "";
  $("tArka1").value = taslak.arka1;
  $("tArka2").value = taslak.arka2;
  $("tVurgu").value = taslak.vurgu;
  $("tDaire1").value = taslak.daire1;
  $("tDaire2").value = taslak.daire2;
  $("tDaireGoster").checked = !!taslak.daireGoster;
  $("tEmojiSayisi").value = taslak.emojiSayisi;
  $("tEmojiOzel").value = EMOJILER.includes(taslak.emoji) ? "" : taslak.emoji;
  $("tFotoHareket").checked = !!taslak.fotoHareket;
  saydamFormunuDoldur();
  $("tHerkeseAcik").checked = taslakHerkeseAcik;
  $("tHerkeseAcik").closest("details").hidden = odaId === ANA_ODA && !odaBilgi;
  $("odaSilTus").hidden = odaId === ANA_ODA;

  $("temaSeridi").replaceChildren(...Object.entries(TEMALAR).map(([id, tema]) => el("button", {
    className: "tema-karti" + (taslak.tema === id ? " secili" : ""),
    style: { "--k1": tema.tasarim.arka1, "--k2": tema.tasarim.arka2 },
    onclick: () => {
      taslak = Object.assign(temaTasarimi(id, taslak.baslik), { hizlar: taslak.hizlar, saydam: taslak.saydam });
      duzenFormunuDoldur();
      taslagiUygula();
    }
  }, el("span", {}, tema.simge), tema.ad)));
  // style nesnesi CSS değişkenlerini ayarlamadığı için elle verilir
  [...$("temaSeridi").children].forEach((kart, i) => {
    const tema = Object.values(TEMALAR)[i];
    kart.style.setProperty("--k1", tema.tasarim.arka1);
    kart.style.setProperty("--k2", tema.tasarim.arka2);
  });

  $("tYaziTipi").replaceChildren(...Object.entries(YAZI_TIPLERI).map(([id, yt]) => el("button", {
    className: taslak.yaziTipi === id ? "secili" : "",
    style: { fontFamily: yt.css },
    title: yt.ad,
    onclick: () => { taslak.yaziTipi = id; duzenFormunuDoldur(); taslagiUygula(); }
  }, "Aa")));

  $("tEmojiler").replaceChildren(
    el("button", {
      className: taslak.emojiSayisi === 0 ? "secili" : "", title: "Hiçbiri",
      onclick: () => { taslak.emojiSayisi = 0; duzenFormunuDoldur(); taslagiUygula(); }
    }, "🚫"),
    ...EMOJILER.map((e) => el("button", {
      className: taslak.emoji === e && taslak.emojiSayisi > 0 ? "secili" : "",
      onclick: () => {
        taslak.emoji = e;
        if (!taslak.emojiSayisi) taslak.emojiSayisi = 10;
        duzenFormunuDoldur();
        taslagiUygula();
      }
    }, e))
  );

  fotoYuvalariniCiz();
}

// hareketliOlabilir: GIF ve video da kabul edilir (fotoğraf yuvaları); arka plan sadece resim alır.
function fotoYuvasi(anahtar, enFazlaKenar, enFazlaUzunluk, hareketliOlabilir) {
  const deger = taslakFotolar[anahtar];
  let hazirlaniyor = false;
  const yuva = el("div", {
    className: "foto-yuvasi" + (deger ? " dolu" : ""),
    title: deger ? "Değiştirmek için tıkla" : (hareketliOlabilir ? "Fotoğraf, GIF ya da video ekle" : "Resim ekle"),
    onclick: async () => {
      if (hazirlaniyor) return;
      const dosya = await dosyaSec(hareketliOlabilir ? "image/*,video/*" : "image/*");
      if (!dosya) return;
      const hareketli = hareketliOlabilir && (dosya.type === "image/gif" || dosya.type.startsWith("video/"));
      // Fotoğraflarda önce görünecek kısım seçilir (kırp, yakınlaştır, döndür)
      let kaynak = dosya;
      if (!hareketli) {
        kaynak = await resmiKirp(dosya, anahtar === "arka" ? arkaPlanOrani() : FOTO_ORANI);
        if (!kaynak) return;
      }
      try {
        hazirlaniyor = true;
        yuva.classList.add("hazirlaniyor");
        yuva.textContent = hareketli ? "⏳" : "…";
        bildir(!hareketli ? "Fotoğraf hazırlanıyor…" : anahtar === "arka" ? "Video yükleniyor…" : "Video hazırlanıyor (en fazla 15 sn sürer)…");
        taslakFotolar[anahtar] = hareketli ? await medyayiHazirla(dosya, anahtar === "arka") : await resmiKucult(kaynak, enFazlaKenar, enFazlaUzunluk);
        bildir((hareketli ? "Video" : "Fotoğraf") + " eklendi, kaydetmeyi unutma");
      } catch (e) {
        bildir(e.message);
      } finally {
        hazirlaniyor = false;
        fotoYuvalariniCiz();
        taslagiUygula();
      }
    }
  }, deger ? "" : "+");
  if (deger) {
    if (videoMu(deger)) {
      yuva.prepend(el("video", { className: "yuva-video", src: deger, muted: true, autoplay: true, loop: true, playsInline: true }));
    } else {
      yuva.style.backgroundImage = 'url("' + deger + '")';
    }
    // Yüklenmiş fotoğrafın görünen kısmı sonradan da değiştirilebilir (kırp, yakınlaştır, döndür)
    if (!videoMu(deger)) yuva.append(el("button", {
      className: "duzenle", title: "Görünen kısmı düzenle",
      onclick: async (e) => {
        e.stopPropagation();
        if (hazirlaniyor) return;
        let kirpilan;
        try {
          kirpilan = await resmiKirp(await (await fetch(deger)).blob(), anahtar === "arka" ? arkaPlanOrani() : FOTO_ORANI);
          if (!kirpilan) return;
          hazirlaniyor = true;
          taslakFotolar[anahtar] = await resmiKucult(kirpilan, enFazlaKenar, enFazlaUzunluk);
          bildir("Fotoğraf düzenlendi, kaydetmeyi unutma");
        } catch (h) {
          bildir("Fotoğraf açılamadı: " + h.message);
        } finally {
          hazirlaniyor = false;
          if (kirpilan) { fotoYuvalariniCiz(); taslagiUygula(); }
        }
      }
    }, "✎"));
    yuva.append(el("button", {
      className: "sil", title: "Kaldır",
      onclick: (e) => {
        e.stopPropagation();
        delete taslakFotolar[anahtar];
        if (taslak.hizlar) delete taslak.hizlar[anahtar];
        fotoYuvalariniCiz();
        taslagiUygula();
      }
    }, "✕"));
  }
  if (!videoMu(deger)) return yuva;

  // Video yuvası: altında hız seçici
  const hiz = (taslak.hizlar && taslak.hizlar[anahtar]) || 1;
  const secici = el("select", {
    className: "hiz-secici", title: "Oynatma hızı",
    onchange: (e) => {
      taslak.hizlar = Object.assign({}, taslak.hizlar, { [anahtar]: Number(e.target.value) });
      taslagiUygula();
    }
  }, [0.5, 0.75, 1, 1.25, 1.5, 2].map((h) => el("option", { value: h, selected: h === hiz }, h + "×")));
  return el("div", { className: "foto-hucre" }, yuva, secici);
}

function fotoYuvalariniCiz() {
  $("tFotolar").replaceChildren(...FOTO_ANAHTARLARI.map((k) => fotoYuvasi(k, 720, 230000, true)));
  $("tArkaResim").replaceChildren(fotoYuvasi("arka", 1400, 380000, true));
}

async function duzenKaydet() {
  const tus = $("duzenKaydet");
  tus.disabled = true;
  tus.textContent = "Kaydediliyor…";
  try {
    const kayit = {};
    for (const alan of ["arka1", "arka2", "vurgu", "daire1", "daire2", "yaziTipi", "emoji"]) kayit[alan] = String(taslak[alan]);
    kayit.tema = String(taslak.tema || "ozel").slice(0, 20);
    kayit.baslik = String(taslak.baslik || "").slice(0, 40);
    kayit.emoji = kayit.emoji.slice(0, 16);
    kayit.daireGoster = !!taslak.daireGoster;
    kayit.fotoHareket = !!taslak.fotoHareket;
    kayit.emojiSayisi = Math.max(0, Math.min(30, taslak.emojiSayisi | 0));

    const guncellemeler = { ["odalar/" + odaId + "/tasarim"]: kayit };
    if (odaBilgi) {
      guncellemeler["odalar/" + odaId + "/bilgi/ad"] = (taslakOdaAdi || odaBilgi.ad).slice(0, 40);
      guncellemeler["odalar/" + odaId + "/bilgi/herkeseAcik"] = taslakHerkeseAcik;
    }
    // Fotoğraflar boşluksuz sıralanır; video hızları da yeni yerleriyle birlikte taşınır.
    const doluAnahtarlar = FOTO_ANAHTARLARI.filter((k) => taslakFotolar[k]);
    const hizlar = {};
    doluAnahtarlar.forEach((k, i) => {
      const h = taslak.hizlar && taslak.hizlar[k];
      if (videoMu(taslakFotolar[k]) && h && h !== 1) hizlar[FOTO_ANAHTARLARI[i]] = Math.max(0.25, Math.min(4, Number(h)));
    });
    const arkaHiz = taslak.hizlar && taslak.hizlar.arka;
    if (videoMu(taslakFotolar.arka) && arkaHiz && arkaHiz !== 1) hizlar.arka = Math.max(0.25, Math.min(4, Number(arkaHiz)));
    if (Object.keys(hizlar).length) kayit.hizlar = hizlar;
    // Varsayılandan farklıysa yazılır: kurallar henüz bu alanı tanımıyorsa diğer tasarım kayıtları bozulmasın
    const saydam = saydamlik(taslak);
    if (Object.keys(SAYDAM_VARSAYILAN).some((a) => saydam[a] !== SAYDAM_VARSAYILAN[a])) kayit.saydam = saydam;
    guncellemeler["odalar/" + odaId + "/tasarim"] = kayit;

    const onceki = gecerliFotolar(odaId, odaFotolar);
    const fotolarDegisti = [...FOTO_ANAHTARLARI, "arka"].some((k) => (taslakFotolar[k] || null) !== (onceki[k] || null)) || !odaFotolar;
    if (fotolarDegisti) {
      // Repodaki dosyalar (ana oda) önce küçültülüp veriye çevrilir.
      for (let i = 0; i < FOTO_ANAHTARLARI.length; i++) {
        let deger = taslakFotolar[doluAnahtarlar[i]] || null;
        if (deger && !deger.startsWith("data:")) deger = await resmiKucult(deger, 720, 230000);
        guncellemeler["odaFotolari/" + odaId + "/" + FOTO_ANAHTARLARI[i]] = deger;
      }
      guncellemeler["odaFotolari/" + odaId + "/arka"] = taslakFotolar.arka || null;
    }
    let saydamYazilamadi = false;
    try {
      await db.ref().update(guncellemeler);
    } catch (e) {
      if (!kayit.saydam || !/permission/i.test(String(e.code || e.message))) throw e;
      delete kayit.saydam;
      await db.ref().update(guncellemeler);
      saydamYazilamadi = true;
    }
    bildir(saydamYazilamadi ? "Tasarım kaydedildi, saydamlık ayarı kaydedilemedi (veritabanı kuralları güncellenmeli)"
      : "Tasarım kaydedildi ✓ Odadaki herkes yeni hâlini görüyor");
    duzenModunuKapat();
  } catch (e) {
    bildir("Kaydedilemedi: " + (e.code === "PERMISSION_DENIED" ? "bu odayı düzenleme iznin yok" : e.message));
  } finally {
    tus.disabled = false;
    tus.textContent = "Kaydet";
  }
}

function duzenOlaylariniBagla() {
  const renkler = { tArka1: "arka1", tArka2: "arka2", tVurgu: "vurgu", tDaire1: "daire1", tDaire2: "daire2" };
  for (const [id, alan] of Object.entries(renkler)) {
    $(id).addEventListener("input", (e) => { taslak[alan] = e.target.value; taslak.tema = "ozel"; taslagiUygula(); });
  }
  $("tOdaAdi").addEventListener("input", (e) => { taslakOdaAdi = e.target.value.trim(); $("odaAdi").textContent = taslakOdaAdi; });
  $("tBaslik").addEventListener("input", (e) => { taslak.baslik = e.target.value; taslagiUygula(); });
  $("tDaireGoster").addEventListener("change", (e) => { taslak.daireGoster = e.target.checked; taslagiUygula(); });
  $("tFotoHareket").addEventListener("change", (e) => { taslak.fotoHareket = e.target.checked; taslagiUygula(); });
  for (const [d, id] of Object.entries(SAYDAM_DURUMLARI)) {
    $(id).addEventListener("change", (e) => saydamiDegistir({ [d]: e.target.checked }));
  }
  $("tSaydamOran").addEventListener("input", (e) => saydamiDegistir({ oran: Number(e.target.value) }, true));
  $("tHerkeseAcik").addEventListener("change", (e) => { taslakHerkeseAcik = e.target.checked; });
  $("tEmojiSayisi").addEventListener("input", (e) => { taslak.emojiSayisi = Number(e.target.value); taslagiUygula(); });
  $("tEmojiOzel").addEventListener("input", (e) => {
    const deger = e.target.value.trim();
    if (!deger) return;
    taslak.emoji = deger;
    if (!taslak.emojiSayisi) taslak.emojiSayisi = 10;
    taslagiUygula();
  });
  panelBoyutlandirmayiBagla();
  $("duzenTus").addEventListener("click", duzenModunuAc);
  $("duzenKapat").addEventListener("click", duzenModunuKapat);
  $("duzenVazgec").addEventListener("click", duzenModunuKapat);
  $("duzenKaydet").addEventListener("click", duzenKaydet);
  $("odaSilTus").addEventListener("click", async () => {
    if (await onayla("Odayı sil", "Bu oda, tasarımı, fotoğrafları ve geçmişiyle birlikte kalıcı olarak silinecek.", "Sil", true)) {
      await odaSil(odaId, odaBilgi);
    }
  });
}
