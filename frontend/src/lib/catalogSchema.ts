/** Catalog "schema" types — a category defines which fields/variants exist and
 *  which per-unit identifiers (IMEI/VIN) the seller fills at sale time. */

export type FieldType = 'color' | 'enum' | 'number' | 'decimal' | 'text' | 'bool';

export interface EnumValue {
  value: string;
  label_uz: string;
  label_ru: string;
}

/** A variant/attribute axis on a category (color, storage, …). */
export interface AttrField {
  key: string;
  label_uz: string;
  label_ru: string;
  type: FieldType;
  /** Variant = multi-value, chosen per model (e.g. the colors a model comes in).
   *  Non-variant = a single descriptive attribute. */
  variant: boolean;
  required: boolean;
  unit?: string | null;        // display suffix for number/decimal, e.g. "GB"
  max_len?: number | null;     // max digits (number) or chars (text)
  values?: EnumValue[];        // for type 'enum' (custom list); 'color' uses COLOR_POOL
  /** Who supplies the value: the platform pre-defines it on the catalog model,
   *  or the tenant fills it in their own product. Defaults to "tenant". */
  filled_by?: 'platform' | 'tenant';
  /** Max number of values a tenant may select for this field (e.g. 10). */
  max?: number | null;
}

/** A per-unit unique identifier captured at sale time (IMEI, VIN, …). */
export interface IdField {
  key: string;
  label_uz: string;
  label_ru: string;
  type: 'text' | 'number';
  required: boolean;
  max_len?: number | null;
}

// ── Global, translatable color pool ──────────────────────────────────────────
// Curated common product colors — NOT free-typed. A category's color axis picks
// from these; each model then selects the subset it actually ships in.
export interface PoolColor { key: string; uz: string; ru: string; hex: string }

export const COLOR_POOL: PoolColor[] = [
  { key: 'black',     uz: 'Qora',         ru: 'Чёрный',        hex: '#1c1f29' },
  { key: 'white',     uz: 'Oq',           ru: 'Белый',         hex: '#f5f5f0' },
  { key: 'silver',    uz: 'Kumush',       ru: 'Серебристый',   hex: '#c7ccd1' },
  { key: 'gray',      uz: 'Kulrang',      ru: 'Серый',         hex: '#8a9099' },
  { key: 'gold',      uz: 'Oltin',        ru: 'Золотой',       hex: '#d9bf8f' },
  { key: 'rose_gold', uz: 'Pushti oltin', ru: 'Розовое золото', hex: '#e6c3b3' },
  { key: 'blue',      uz: "Ko'k",         ru: 'Синий',         hex: '#2f5fd0' },
  { key: 'sky',       uz: 'Moviy',        ru: 'Голубой',       hex: '#7bb7e0' },
  { key: 'navy',      uz: "To'q ko'k",    ru: 'Тёмно-синий',   hex: '#1f2a52' },
  { key: 'green',     uz: 'Yashil',       ru: 'Зелёный',       hex: '#2f8a5b' },
  { key: 'red',       uz: 'Qizil',        ru: 'Красный',       hex: '#d23b3b' },
  { key: 'pink',      uz: 'Pushti',       ru: 'Розовый',       hex: '#e07aa6' },
  { key: 'purple',    uz: 'Binafsha',     ru: 'Фиолетовый',    hex: '#8a5cd1' },
  { key: 'yellow',    uz: 'Sariq',        ru: 'Жёлтый',        hex: '#e8c33b' },
  { key: 'orange',    uz: 'To‘q sariq',   ru: 'Оранжевый',     hex: '#e07347' },
  { key: 'brown',     uz: 'Jigarrang',    ru: 'Коричневый',    hex: '#8a5a3b' },
  { key: 'beige',     uz: 'Bej',          ru: 'Бежевый',       hex: '#d8c7a8' },
  { key: 'graphite',  uz: 'Grafit',       ru: 'Графитовый',    hex: '#3a3f47' },
  { key: 'titanium',  uz: 'Titan',        ru: 'Титановый',     hex: '#8e9094' },
];

export function colorLabel(key: string, lng: 'uz' | 'ru'): string {
  const c = COLOR_POOL.find((x) => x.key === key);
  return c ? c[lng] : key;
}
export function colorHex(key: string): string {
  return COLOR_POOL.find((x) => x.key === key)?.hex ?? '#cccccc';
}

export const FIELD_TYPES: FieldType[] = ['color', 'enum', 'number', 'decimal', 'text', 'bool'];

// ── Field presets (one-click "global product behaviours") ─────────────────────
export const ATTR_PRESETS: Record<string, AttrField> = {
  color:   { key: 'color',   label_uz: 'Rang',    label_ru: 'Цвет',    type: 'color',  variant: true, required: false },
  // (#198) Capacity ladder as an enum so 1 TB / 2 TB are first-class, labelled
  // options — the old free "Memory (GB)" number gave no clear way to enter TB.
  storage: { key: 'storage', label_uz: 'Xotira', label_ru: 'Память', type: 'enum', variant: true, required: false, values: [
    { value: '64',   label_uz: '64 GB',  label_ru: '64 ГБ' },
    { value: '128',  label_uz: '128 GB', label_ru: '128 ГБ' },
    { value: '256',  label_uz: '256 GB', label_ru: '256 ГБ' },
    { value: '512',  label_uz: '512 GB', label_ru: '512 ГБ' },
    { value: '1024', label_uz: '1 TB',   label_ru: '1 ТБ' },
    { value: '2048', label_uz: '2 TB',   label_ru: '2 ТБ' },
  ] },
  ram:     { key: 'ram',     label_uz: 'RAM',     label_ru: 'ОЗУ',     type: 'number', variant: true, required: false, unit: 'GB', max_len: 3 },
  size:    { key: 'size',    label_uz: "O'lcham", label_ru: 'Размер',  type: 'enum',   variant: true, required: false, values: [] },
};

export const ID_PRESETS: Record<string, IdField[]> = {
  imei: [
    { key: 'imei1', label_uz: 'IMEI 1', label_ru: 'IMEI 1', type: 'text', required: true,  max_len: 20 },
    { key: 'imei2', label_uz: 'IMEI 2', label_ru: 'IMEI 2', type: 'text', required: false, max_len: 20 },
  ],
  vin: [
    { key: 'vin', label_uz: 'VIN', label_ru: 'VIN', type: 'text', required: true, max_len: 17 },
  ],
  serial: [
    { key: 'serial', label_uz: 'Seriya raqami', label_ru: 'Серийный номер', type: 'text', required: true, max_len: 32 },
  ],
};

/** Common emojis offered in the category icon picker. */
export const CATEGORY_EMOJIS = [
  '📱', '💻', '⌚️', '🎧', '📷', '🖥️', '🖨️', '📺', '🎮', '🔌',
  '🚗', '🚙', '🏍️', '🚲', '🛵', '🏠', '🛋️', '🛏️', '🍳', '🧊',
  '👗', '👟', '💍', '🧴', '🧸', '📚', '🛠️', '⚙️', '💡', '🎸',
];

export function slugify(s: string): string {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// Keyword → emoji map for the photo fallback. Covers uz / ru / en spellings so
// a product with no photo still shows a meaningful icon (e.g. a phone → 📱).
const EMOJI_KEYWORDS: Array<[RegExp, string]> = [
  [/phone|telefon|smartfon|смартфон|мобил|mobil/i, '📱'],
  [/laptop|noutbuk|ноутбук/i, '💻'],
  [/tablet|planshet|планшет|ipad/i, '📲'],
  [/watch|soat|часы|часи/i, '⌚️'],
  [/tv|televizor|телевизор/i, '📺'],
  [/car|avto|mashina|авто|машина/i, '🚗'],
  [/fridge|muzlatgich|холодильник/i, '🧊'],
  [/wash|kir yuvish|стиральн/i, '🧺'],
  [/mebel|furniture|мебель|divan|диван/i, '🛋️'],
  [/camera|kamera|камера|fotoapparat/i, '📷'],
  [/headphone|quloqchin|наушник|airpods/i, '🎧'],
  [/console|playstation|xbox|game|o'yin|игр/i, '🎮'],
  [/cloth|kiyim|одежд|ko'ylak/i, '👕'],
  [/shoe|oyoq|обув|krossovka/i, '👟'],
];

/** Pick a fallback emoji from a product's category/brand text. */
export function categoryEmoji(category?: string | null, brand?: string | null): string {
  const hay = `${category ?? ''} ${brand ?? ''}`;
  for (const [re, em] of EMOJI_KEYWORDS) if (re.test(hay)) return em;
  return '📦';
}
