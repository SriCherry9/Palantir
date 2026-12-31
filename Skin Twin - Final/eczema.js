/* Which products are on the National Eczema Association's Seal of Acceptance list.
   Checked 29 December 2026 against nationaleczema.org or the brand's own site; see NEA_SEAL.md.
   Only exact products are marked. A product without a mark may still have the Seal. */
(function () {
  "use strict";
  /* barcode (as in catalog/products.json): names the same product goes by without a barcode */
  const LIST = {
    "0301871373164": ["CeraVe Moisturizing Cream"],
    "3606000537743": ["CeraVe Daily Moisturizing Lotion"],
    "3606000560239": ["CeraVe Moisturizing Lotion"],
    "3606000620865": ["CeraVe Intensive Moisturizing Lotion"],
    "3606000537675": ["CeraVe Hydrating Facial Cleanser"],
    "3606000634671": ["CeraVe Balancing Air Foam Cleanser"],
    "3606000514959": ["CeraVe Hydrating Mineral Sunscreen SPF 50"],
    "3499320012447": ["Cetaphil Gentle Skin Cleanser"],
    "0302993921288": ["Cetaphil Travel Size Gentle Skin Cleanser"],
    "0302990530629": ["Cetaphil Moisturizing Lotion"],
    "0302993917564": ["Cetaphil Moisturizing Cream"],
    "0302993917465": [],
    "0345334300014": ["Vanicream Moisturizing Cream"],
    "0345334300533": [],
    "0345334310167": ["Vanicream Moisturizing Lotion"],
    "0381371018420": ["Aveeno Eczema Therapy Daily Moisturizing Cream"],
    "0688098772469": ["La Roche-Posay Toleriane Hydrating Gentle Cleanser"],
    "3337875844543": ["La Roche-Posay Lipikar AP+M Triple Repair Moisturizing Cream"],
    "3337872418587": ["La Roche-Posay Lipikar AP+Max Triple Repair Moisturizing Cream"],
    "0072140011871": ["Eucerin Eczema Relief Cream"],
    "0850020056651": ["Bubble Fresh Start Gel Cleanser"]
  };
  const plain = t => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\+/g, " plus ").replace(/[^a-z0-9]+/g, " ").trim();
  const NAMES = new Set(Object.values(LIST).flat().map(plain));
  /* a barcode decides on its own: the same name can be a different formula in another country */
  /* the NEA Seal is switched off: no tags or stickers are shown. To bring it back, check code against LIST (or name against NAMES) here and load seal.js in index.html. */
  const has = () => false;
  const tag = (code, name) => has(code, name) ? ' <span class="seal" title="On the National Eczema Association Seal of Acceptance list">NEA Seal</span>' : "";
  const sticker = (code, name, size, more) => has(code, name) ? `<seal-sticker data-key="${code || plain(name).replace(/ /g, "-")}" size="${size}"${more || ""}></seal-sticker>` : "";
  window.Seal = { has, tag, sticker, count: Object.keys(LIST).length };
})();
