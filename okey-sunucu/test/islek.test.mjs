// İşlek bekleme denemesi (sunucusuz): botlar işlek taşı göstermeden önce insanlara süre tanır.
// Çalıştırma: node test/islek.test.mjs
import assert from "node:assert";
import { OkeyMasasi } from "../src/masa.js";
import K from "../../js/okey/kurallar.js";

let simdi = 1e12;
Date.now = () => simdi;
const depo = new Map();
const soketler = [];
let alarm = null;
const ctx = {
  storage: { get: async (a) => depo.get(a), put: async (a, v) => { depo.set(a, v); }, setAlarm: (z) => { alarm = z; }, deleteAlarm: () => { alarm = null; } },
  getWebSockets: () => soketler,
  blockConcurrencyWhile: (f) => f()
};
const masa = new OkeyMasasi(ctx, { MISAFIR_IZNI: "1" });
await new Promise((r) => setTimeout(r, 10));
let ek = null;
const ws = { giden: [], send: (s) => ws.giden.push(JSON.parse(s)), serializeAttachment: (a) => { ek = a; }, deserializeAttachment: () => ek };
soketler.push(ws);
await masa.webSocketMessage(ws, JSON.stringify({ t: "merhaba", misafir: { id: "aliali123456", ad: "Ali" } }));
const ali = masa.baglilar()[0].ben.kim;

let no = 0;
const t = (r, n) => ({ id: "x" + no++, r, n });
const bot = (h) => ({ kim: "bot:" + h, ad: "Bot " + h, foto: "", ayrildi: null, bot: true });
// Yerde kırmızı 5-6-7 var; "atan" elindeki kırmızı 8'i (işlek) ya da siyah 2'yi (değil) atar. Ali 0. koltukta.
function kur(atan, islek) {
  masa.olaylar = [];
  masa.m.koltuklar = [{ kim: ali, ad: "Ali", foto: "", ayrildi: null }, bot(1), bot(2), bot(3)];
  masa.m.oyun = { id: "T", bitis: null, eller: [], oyuncular: [0, 1, 2, 3].map((i) => ({ ad: "D" + i })), cezalar: [], elSayisi: 0 };
  const okey = { r: 3, n: 1 };
  const g = [t(0, 5), t(0, 6), t(0, 7)];
  const tas = islek ? t(0, 8) : t(2, 2);
  const eller = [0, 1, 2, 3].map(() => [t(1, 3), t(2, 9), t(3, 12)]);
  eller[atan].push(tas);
  masa.m.el = {
    gosterge: t(3, 13), okey, gostergeMasada: true, eller, deste: Array.from({ length: 12 }, (_, i) => t(i % 4, 10)),
    atilanlar: [[], [], [], []], perler: [Object.assign({ sahip: 2, taslar: g }, K.perCoz(g, okey, masa.ayar()))],
    acilislar: [], acti: [null, null, "seri", null], acilisDegeri: [0, 0, 101, 0], cezalar: [0, 0, 0, 0], baslayan: atan,
    sira: atan, asama: "at", yandan: null, sonAtilan: null, kilitliler: [], buTurActi: false, bitti: false, sonuc: null, sureBitis: simdi + 3e4
  };
  assert.equal(masa.at(atan, tas.id), undefined);
  return tas;
}
const E = () => masa.m.el;
const gosterdi = () => E().cezalar.reduce((a, b) => a + b, 0) > 0;
const adim = (ad) => console.log("✓ " + ad);

let tas = kur(3, true);   // sıra Ali'de
assert(!gosterdi()); assert.equal(alarm, simdi + 4000);
assert(!JSON.stringify(masa.gorunum({ kim: ali, ad: "Ali", yanci: null }, new Set([ali]))).includes('"islek"'));
simdi += 4000; await masa.alarm();
assert.equal(E().cezalar[3], 101); assert.equal(E().sira, 0); assert(E().kilitliler.includes(tas.id));
adim("sıra insandayken bot 4 saniye sonra gösterir, sıra değişmez");

tas = kur(3, true);
assert.equal(masa.islekGoster(0, 0), undefined);
assert.equal(E().cezalar[3], 101);
simdi += 4000; await masa.alarm();
assert.equal(E().cezalar[3], 101);
adim("insan önce gösterirse ceza bir kez yazılır");

kur(1, true);   // sıra 2. koltuktaki botta
assert.equal(E().sureBitis, simdi + 4000); assert(!gosterdi());
simdi += 2000; await masa.alarm(); assert(!gosterdi()); assert.equal(E().sira, 2);
simdi += 2000; await masa.alarm(); assert.equal(E().cezalar[1], 101); assert.equal(E().sira, 3);
adim("sıradaki bot oynamadan önce de süre tanınır, sonra taş gösterilir");

kur(1, false);
assert.equal(E().sureBitis, simdi + 4000);
simdi += 4000; await masa.alarm(); assert.equal(E().cezalar[1], 0);
adim("işlek olmayan taşta bekleme aynı: duraksama ipucu vermez");

kur(0, true);
assert.equal(E().cezalar[0], 101); assert.equal(E().sureBitis, simdi + 1600);
adim("taşı tek insan attıysa botlar beklemeden gösterir");

tas = kur(3, true);
assert.equal(masa.cek(0), undefined);
assert.equal(masa.at(0, E().eller[0][0].id), undefined);
assert.equal(E().cezalar[3], 101);
adim("insan hızlı oynarsa bot sıra geçmeden gösterir");

tas = kur(3, true);
assert.equal(masa.soldanAl(0), undefined);
simdi += 4000; await masa.alarm();
assert.equal(E().cezalar[3], 0);
adim("taş soldan alındıysa gösterilmez");
console.log("hepsi geçti");
process.exit(0);
