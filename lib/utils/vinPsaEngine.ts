/**
 * Расшифровка кода двигателя из VIN автомобилей концерна PSA
 * (Peugeot, Citroen, DS) — позиции 6–8.
 *
 * Зачем это нужно:
 *  NHTSA не знает европейских VDS и для VF3/VF7/VR1/VR3/VR7 отдаёт максимум
 *  марку и год — объёма двигателя не даёт никогда. При этом у PSA объём и тип
 *  топлива закодированы прямо в VIN: позиции 6–8 — это заводской "тип моторa"
 *  (8HZ, 9HZ, RHY, NFU, HMZ...), тот же код, по которому устроены каталоги
 *  запчастей PSA. Поэтому для этих марок локальная таблица точнее любого
 *  бесплатного внешнего справочника и работает без сети.
 *
 * Как устроена таблица:
 *  Первые два символа кода задают семейство двигателя, а значит объём и топливо
 *  (8H → DV4 1.4 дизель, 9H → DV6 1.6 дизель, 5F → EP6 1.6 бензин). Третий
 *  символ различает мощность и поколение, но объём не меняет. Поэтому основной
 *  поиск идёт по двухсимвольному префиксу — он покрывает и те коды, которых нет
 *  в точном списке. Точный список нужен только чтобы показать конкретное
 *  семейство (DV6TED4, а не просто DV6).
 *
 * Мощность сознательно не указана: она зависит от версии и рынка, и ошибочное
 * число в карточке хуже его отсутствия. Для фильтров нужны только объём и топливо.
 */

/** WMI, у которых двигатель стоит в позициях 6–8 (разметка VDS концерна PSA). */
const PSA_VDS_WMI = new Set(['VF3', 'VF7', 'VR1', 'VR3', 'VR7']);

export interface PsaEngine {
  /** Код из VIN, позиции 6–8. */
  code: string;
  /** Объём в литрах. */
  volume: number;
  /** Топливо в терминах NHTSA — чтобы совпадало с FUEL_ALIASES в vinFilterMatch. */
  fuel: 'Diesel' | 'Gasoline';
  /** Семейство двигателя, например DV6TED4. */
  family: string;
}

type FamilySpec = Omit<PsaEngine, 'code'>;

/** Семейство по первым двум символам кода. Покрывает все варианты третьего символа. */
const PSA_ENGINE_PREFIX: Record<string, FamilySpec> = {
  // --- Дизель ---
  DJ: { volume: 1.9, fuel: 'Diesel', family: 'XUD9' },
  DH: { volume: 1.9, fuel: 'Diesel', family: 'XUD9T' },
  WJ: { volume: 1.9, fuel: 'Diesel', family: 'DW8' },
  '8H': { volume: 1.4, fuel: 'Diesel', family: 'DV4' },
  '9H': { volume: 1.6, fuel: 'Diesel', family: 'DV6' },
  BH: { volume: 1.6, fuel: 'Diesel', family: 'DV6 BlueHDi' },
  YH: { volume: 1.5, fuel: 'Diesel', family: 'DV5 BlueHDi' },
  RH: { volume: 2.0, fuel: 'Diesel', family: 'DW10' },
  '4H': { volume: 2.2, fuel: 'Diesel', family: 'DW12' },
  UH: { volume: 2.7, fuel: 'Diesel', family: 'DT17 V6' },

  // --- Бензин ---
  HF: { volume: 1.1, fuel: 'Gasoline', family: 'TU1' },
  KF: { volume: 1.4, fuel: 'Gasoline', family: 'TU3 / ET3' },
  NF: { volume: 1.6, fuel: 'Gasoline', family: 'TU5' },
  '6F': { volume: 1.8, fuel: 'Gasoline', family: 'EW7' },
  RF: { volume: 2.0, fuel: 'Gasoline', family: 'EW10' },
  XF: { volume: 3.0, fuel: 'Gasoline', family: 'ES9 V6' },
  '8F': { volume: 1.4, fuel: 'Gasoline', family: 'EP3' },
  '5F': { volume: 1.6, fuel: 'Gasoline', family: 'EP6' },
  ZM: { volume: 1.0, fuel: 'Gasoline', family: 'EB0' },
  HM: { volume: 1.2, fuel: 'Gasoline', family: 'EB2' },
  HN: { volume: 1.2, fuel: 'Gasoline', family: 'EB2 PureTech' },
};

/** Точное семейство для распространённых кодов. Объём и топливо берутся из префикса. */
const PSA_ENGINE_FAMILY: Record<string, string> = {
  // Дизель DV4 (1.4 HDi)
  '8HX': 'DV4TD', '8HZ': 'DV4TD', '8HR': 'DV4C', '8HS': 'DV4C',
  // Дизель DV6 (1.6 HDi)
  '9HX': 'DV6ATED4', '9HY': 'DV6TED4', '9HZ': 'DV6TED4',
  '9HP': 'DV6DTED', '9HR': 'DV6C', '9HD': 'DV6DTEDM', '9HJ': 'DV6DTEDM',
  // Дизель DV6 BlueHDi (1.6) и DV5 (1.5)
  BHY: 'DV6FD', BHZ: 'DV6FC', BHX: 'DV6FE', BHW: 'DV6FD',
  YHY: 'DV5RC', YHZ: 'DV5RD', YHX: 'DV5RC',
  // Дизель DW10 (2.0 HDi)
  RHY: 'DW10TD', RHZ: 'DW10ATED', RHS: 'DW10ATED4',
  RHR: 'DW10BTED4', RHK: 'DW10BTED4', RHH: 'DW10CTED4', RHE: 'DW10FD',
  // Дизель DW12 (2.2 HDi) и DW8 (1.9 D)
  '4HX': 'DW12TED4', '4HT': 'DW12BTED4', '4HU': 'DW12BTED4',
  '4HV': 'DW12C', '4HP': 'DW12C', '4HG': 'DW12C',
  WJY: 'DW8', WJZ: 'DW8B',
  // Бензин TU
  HFX: 'TU1JP', HFZ: 'TU1M',
  KFW: 'TU3JP', KFV: 'TU3A', KFX: 'TU3A', KFU: 'ET3J4', KFT: 'ET3J4',
  NFU: 'TU5JP4', NFZ: 'TU5JP', NFV: 'TU5JP', NFP: 'TU5JP4',
  // Бензин EP (совместная разработка с BMW)
  '8FS': 'EP3', '8FP': 'EP3C',
  '5FS': 'EP6C', '5FW': 'EP6', '5FX': 'EP6DT', '5FT': 'EP6DT',
  '5FV': 'EP6CDT', '5FU': 'EP6CDTX',
  // Бензин EB (PureTech)
  ZMZ: 'EB0', HMZ: 'EB2', HMR: 'EB2F',
  HNS: 'EB2DTS', HNP: 'EB2DT', HNY: 'EB2ADTS', HNK: 'EB2DT',
  // Бензин EW / ES
  '6FZ': 'EW7J4', '6FY': 'EW7A',
  RFN: 'EW10J4', RFJ: 'EW10A',
  XFX: 'ES9J4', XFV: 'ES9A',
  // Дизель DT17 V6
  UHZ: 'DT17TED4',
};

/** Использует ли этот VIN разметку VDS концерна PSA. */
export function isPsaVin(vin: string): boolean {
  return PSA_VDS_WMI.has(vin.slice(0, 3));
}

/**
 * Код двигателя из позиций 6–8 или null, если VIN не относится к PSA
 * либо код неизвестен. Неизвестный код лучше отдать как null, чем угадывать.
 */
export function decodePsaEngine(vin: string): PsaEngine | null {
  if (vin.length !== 17 || !isPsaVin(vin)) return null;

  const code = vin.slice(5, 8);
  if (!/^[A-Z0-9]{3}$/.test(code)) return null;

  const spec = PSA_ENGINE_PREFIX[code.slice(0, 2)];
  if (!spec) return null;

  return { code, ...spec, family: PSA_ENGINE_FAMILY[code] ?? spec.family };
}
