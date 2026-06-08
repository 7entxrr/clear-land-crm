import * as XLSX from 'xlsx';

export type ParsedLeadRow = {
  rowIndex: number;
  name: string;
  primaryNo: string;
  source: string;
  notes: string[];
};

export type ParseLeadsResult = {
  rows: ParsedLeadRow[];
  totalRows: number;
  sheetName: string;
  detectedColumns: {
    name?: number;
    primaryNo?: number;
    source?: number;
  };
  diagnostics: string[];
};

const KNOWN_SOURCES = [
  'Facebook',
  'Instagram',
  'Social Media',
  '99 Acre',
  '99acres',
  'Housing',
  'Housing.com',
  'Magic Brick',
  'Magicbricks',
  'Quikr',
  'OLX',
  'Other',
  'Channel Partner',
  'Advertisement',
  'Cold Call',
  'Walk-in',
  'Referral',
  'Google',
  'Website',
  'WhatsApp',
];

const SOURCE_CANONICAL: Record<string, string> = (() => {
  const m: Record<string, string> = {};
  for (const s of KNOWN_SOURCES) m[s.toLowerCase()] = s;
  m['fb'] = 'Facebook';
  m['ig'] = 'Instagram';
  m['99 acres'] = '99 Acre';
  m['99acre'] = '99 Acre';
  m['housing.com'] = 'Housing';
  m['magicbrick'] = 'Magic Brick';
  m['magic bricks'] = 'Magic Brick';
  m['magicbricks'] = 'Magic Brick';
  m['cold-call'] = 'Cold Call';
  m['walk in'] = 'Walk-in';
  m['walkin'] = 'Walk-in';
  m['cp'] = 'Channel Partner';
  m['ad'] = 'Advertisement';
  m['ads'] = 'Advertisement';
  return m;
})();

const HEADER_ALIASES = {
  name: [
    'name', 'lead name', 'full name', 'customer', 'customer name',
    'client', 'client name', 'party', 'party name', 'first name',
    'contact name', 'lead', 'person', 'applicant',
  ],
  primaryNo: [
    'number', 'phone', 'phone no', 'phone number', 'phone#',
    'primary no', 'primaryno', 'primary number', 'primary phone',
    'mob', 'mob no', 'mob number', 'mob#',
    'mobile', 'mobile no', 'mobile number', 'mobile#', 'mobile phone',
    'contact', 'contact no', 'contact number', 'contact#',
    'whatsapp', 'whatsapp no', 'whatsapp number',
    'cell', 'cell no', 'cell number',
    'tel', 'telephone',
  ],
  source: [
    'source', 'lead source', 'channel', 'platform', 'campaign',
    'origin', 'medium', 'referrer', 'referred by',
  ],
} as const;

type ColumnKey = keyof typeof HEADER_ALIASES;

function normalizeHeader(value: unknown): string {
  return String(value ?? '').trim().toLowerCase().replace(/[_\-/]+/g, ' ').replace(/\s+/g, ' ');
}

function isLikelyPhone(value: unknown): boolean {
  if (value == null) return false;
  const raw = String(value).trim();
  if (!raw) return false;
  if (/^contact\b/i.test(raw)) return false;
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length < 7 || digits.length > 15) return false;
  const ratio = digits.length / raw.replace(/\s/g, '').length;
  return ratio > 0.5;
}

function cleanPhone(value: unknown): string {
  if (value == null) return '';
  let s = String(value).trim();
  s = s.replace(/^p\s*[:\-]\s*/i, '');
  s = s.replace(/^(mob|mobile|phone|tel|whatsapp|wa|contact|m)\s*[:\-]\s*/i, '');
  const digits = s.replace(/[^\d]/g, '');
  if (digits.length < 7 || digits.length > 15) return '';
  return s.trim();
}

function normalizeSourceValue(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const key = trimmed.toLowerCase();
  return SOURCE_CANONICAL[key] ?? trimmed;
}

function isLikelyName(value: unknown): boolean {
  if (value == null) return false;
  const raw = String(value).trim();
  if (!raw || raw.length < 2 || raw.length > 80) return false;
  if (isLikelyPhone(raw)) return false;
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length > 3) return false;
  return /[A-Za-z]/.test(raw);
}

function isLikelySource(value: unknown): boolean {
  if (value == null) return false;
  const raw = String(value).trim();
  if (!raw || raw.length > 40) return false;
  const key = raw.toLowerCase();
  if (SOURCE_CANONICAL[key]) return true;
  return /^[A-Za-z][A-Za-z\s./&\-]+$/.test(raw) && raw.length <= 30;
}

type ColumnProfile = {
  index: number;
  phoneScore: number;
  nameScore: number;
  sourceScore: number;
  uniqueValues: number;
  numericOnlyScore: number;
  filledCount: number;
};

function profileColumns(matrix: unknown[][], dataStart: number): ColumnProfile[] {
  const maxCols = matrix.reduce((max, row) => Math.max(max, row?.length ?? 0), 0);
  const profiles: ColumnProfile[] = [];

  for (let col = 0; col < maxCols; col += 1) {
    let phoneHits = 0;
    let nameHits = 0;
    let sourceHits = 0;
    let numericOnly = 0;
    let filled = 0;
    const values = new Set<string>();

    for (let row = dataStart; row < matrix.length; row += 1) {
      const cell = matrix[row]?.[col];
      if (cell == null || String(cell).trim() === '') continue;
      filled += 1;
      values.add(String(cell).trim().toLowerCase());

      if (isLikelyPhone(cell)) phoneHits += 1;
      if (isLikelyName(cell)) nameHits += 1;
      if (isLikelySource(cell)) sourceHits += 1;
      if (/^\d{1,5}$/.test(String(cell).trim())) numericOnly += 1;
    }

    profiles.push({
      index: col,
      phoneScore: filled > 0 ? phoneHits / filled : 0,
      nameScore: filled > 0 ? nameHits / filled : 0,
      sourceScore: filled > 0 ? sourceHits / filled : 0,
      uniqueValues: values.size,
      numericOnlyScore: filled > 0 ? numericOnly / filled : 0,
      filledCount: filled,
    });
  }

  return profiles;
}

function findHeaderRow(matrix: unknown[][]): {
  headerIndex: number;
  columns: Partial<Record<ColumnKey, number>>;
  matchedTerms: string[];
} {
  const lookup: Record<string, ColumnKey> = {};
  (Object.keys(HEADER_ALIASES) as ColumnKey[]).forEach((key) => {
    HEADER_ALIASES[key].forEach((alias) => {
      lookup[alias] = key;
    });
  });

  let best: { headerIndex: number; columns: Partial<Record<ColumnKey, number>>; matchedTerms: string[] } | null = null;

  for (let i = 0; i < Math.min(matrix.length, 25); i += 1) {
    const row = matrix[i] ?? [];
    const columns: Partial<Record<ColumnKey, number>> = {};
    const matchedTerms: string[] = [];

    row.forEach((cell, colIdx) => {
      const normalized = normalizeHeader(cell);
      if (!normalized) return;
      const matched = lookup[normalized];
      if (matched && columns[matched] == null) {
        columns[matched] = colIdx;
        matchedTerms.push(`${matched}=${normalized}`);
      }
    });

    const score = Object.keys(columns).length;
    if (score > 0 && (!best || score > Object.keys(best.columns).length)) {
      best = { headerIndex: i, columns, matchedTerms };
      if (score >= 2) break;
    }
  }

  if (best) return best;
  const fallback: { headerIndex: number; columns: Partial<Record<ColumnKey, number>>; matchedTerms: string[] } = {
    headerIndex: -1,
    columns: {},
    matchedTerms: [],
  };
  return fallback;
}

function pickByProfile(
  profiles: ColumnProfile[],
  used: Set<number>,
  field: ColumnKey,
): number | undefined {
  let best: { index: number; score: number } | null = null;

  for (const p of profiles) {
    if (used.has(p.index) || p.filledCount === 0) continue;
    let score = 0;
    if (field === 'primaryNo') {
      score = p.phoneScore * 100 - p.nameScore * 10;
    } else if (field === 'name') {
      score = p.nameScore * 100 - p.phoneScore * 20 - p.numericOnlyScore * 30 + Math.min(p.uniqueValues, 50);
    } else if (field === 'source') {
      score =
        p.sourceScore * 80 +
        (p.uniqueValues <= 10 && p.filledCount > 5 ? 30 : 0) -
        p.phoneScore * 50 -
        p.numericOnlyScore * 40;
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { index: p.index, score };
    }
  }

  return best?.index;
}

function resolveColumns(
  matrix: unknown[][],
  header: ReturnType<typeof findHeaderRow>,
): { columns: Partial<Record<ColumnKey, number>>; dataStart: number; diagnostics: string[] } {
  const diagnostics: string[] = [];
  const dataStart = header.headerIndex === -1 ? 0 : header.headerIndex + 1;
  const profiles = profileColumns(matrix, dataStart);

  const columns: Partial<Record<ColumnKey, number>> = { ...header.columns };
  const used = new Set<number>(Object.values(columns).filter((v): v is number => v != null));

  if (header.headerIndex !== -1) {
    diagnostics.push(`Header detected on row ${header.headerIndex + 1} (${header.matchedTerms.join(', ')})`);
  } else {
    diagnostics.push('No header row recognised – falling back to content analysis');
  }

  (['primaryNo', 'name', 'source'] as ColumnKey[]).forEach((field) => {
    if (columns[field] != null) return;
    const picked = pickByProfile(profiles, used, field);
    if (picked != null) {
      columns[field] = picked;
      used.add(picked);
      const p = profiles[picked];
      if (p) {
        const reason =
          field === 'primaryNo'
            ? `phone-score ${(p.phoneScore * 100).toFixed(0)}%`
            : field === 'name'
              ? `name-score ${(p.nameScore * 100).toFixed(0)}%`
              : `source-score ${(p.sourceScore * 100).toFixed(0)}%, ${p.uniqueValues} unique`;
        diagnostics.push(`Inferred ${field} = column ${picked + 1} (${reason})`);
      }
    }
  });

  return { columns, dataStart, diagnostics };
}

function readWorkbook(file: File): Promise<XLSX.WorkBook> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = event.target?.result;
        if (!data) {
          reject(new Error('Could not read file'));
          return;
        }
        const workbook = XLSX.read(data, { type: 'array' });
        resolve(workbook);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
}

function pickBestSheet(workbook: XLSX.WorkBook): { name: string; matrix: unknown[][] } | null {
  let best: { name: string; matrix: unknown[][]; phoneHits: number } | null = null;
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
    let phoneHits = 0;
    for (const row of matrix) {
      for (const cell of row ?? []) {
        if (isLikelyPhone(cell)) phoneHits += 1;
      }
    }
    if (!best || phoneHits > best.phoneHits) {
      best = { name: sheetName, matrix, phoneHits };
    }
  }
  return best ? { name: best.name, matrix: best.matrix } : null;
}

export async function parseLeadsFile(file: File): Promise<ParseLeadsResult> {
  const workbook = await readWorkbook(file);
  const sheet = pickBestSheet(workbook);
  if (!sheet) throw new Error('Workbook has no sheets');

  const header = findHeaderRow(sheet.matrix);
  const { columns, dataStart, diagnostics } = resolveColumns(sheet.matrix, header);

  const rows: ParsedLeadRow[] = [];
  for (let i = dataStart; i < sheet.matrix.length; i += 1) {
    if (i === header.headerIndex) continue;
    const row = sheet.matrix[i] ?? [];

    const rawName = columns.name != null ? row[columns.name] : '';
    const rawPhone = columns.primaryNo != null ? row[columns.primaryNo] : '';
    const rawSource = columns.source != null ? row[columns.source] : '';

    const name = String(rawName ?? '').trim();
    const phone = cleanPhone(rawPhone);
    const source = normalizeSourceValue(String(rawSource ?? ''));

    if (!name && !phone) continue;

    const notes: string[] = [];
    if (!name) notes.push('Missing name');
    if (!phone) {
      if (rawPhone != null && String(rawPhone).trim()) {
        notes.push('Phone unrecognised');
      } else {
        notes.push('Missing phone');
      }
    }

    rows.push({
      rowIndex: i + 1,
      name,
      primaryNo: phone,
      source,
      notes,
    });
  }

  return {
    rows,
    totalRows: sheet.matrix.length,
    sheetName: sheet.name,
    detectedColumns: columns,
    diagnostics,
  };
}
