// Local data I/O: CSV/JSON import, file + clipboard export. Nothing here touches the network.

export type Rows = string[][];

export interface ColumnSpec {
  key: string;
  label: string;
  aliases: string[];
}

export interface IngestResult {
  ok: boolean;
  rows?: Rows;
  objects?: Record<string, string>[];
  error?: string;
}

/** Parse CSV text (comma separated, quoted fields, \r\n or \n). */
export function parseCSV(text: string): Rows {
  const rows: Rows = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const src = text.replace(/\r\n?/g, '\n');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0] !== '') rows.push(row);
  }
  return rows;
}

export function ingest(text: string, filename: string): IngestResult {
  const t = text.trim();
  if (!t) return { ok: false, error: 'The file is empty.' };
  const isJson = filename.toLowerCase().endsWith('.json') || t.startsWith('[') || t.startsWith('{');
  if (isJson) {
    let data: unknown;
    try {
      data = JSON.parse(t);
    } catch {
      return { ok: false, error: 'That is not valid JSON. Check the file and try again.' };
    }
    if (Array.isArray(data) && data.length > 0 && typeof data[0] === 'object' && data[0] !== null && !Array.isArray(data[0])) {
      const objects = (data as Record<string, unknown>[]).map((o) => {
        const out: Record<string, string> = {};
        for (const [k, v] of Object.entries(o)) out[k] = v === null || v === undefined ? '' : String(v);
        return out;
      });
      return { ok: true, objects };
    }
    if (Array.isArray(data) && data.every((r) => Array.isArray(r))) {
      const rows = (data as unknown[][]).map((r) => r.map((v) => (v === null || v === undefined ? '' : String(v))));
      return { ok: true, rows };
    }
    return { ok: false, error: 'JSON must be an array of objects or an array of arrays.' };
  }
  const rows = parseCSV(t);
  if (rows.length === 0) return { ok: false, error: 'No rows found. CSV needs at least one data row.' };
  return { ok: true, rows };
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Resolve a column spec against header rows or object keys. Returns index/key or null. */
export function resolveColumn(
  headers: string[] | null,
  objectKeys: string[] | null,
  spec: ColumnSpec,
): number | string | null {
  if (headers) {
    for (const alias of spec.aliases) {
      const idx = headers.findIndex((h) => norm(h) === norm(alias));
      if (idx >= 0) return idx;
    }
  }
  if (objectKeys) {
    for (const alias of spec.aliases) {
      const key = objectKeys.find((k) => norm(k) === norm(alias));
      if (key) return key;
    }
  }
  return null;
}

/** Map ingested rows to typed values using column specs. */
export function mapRows(
  res: IngestResult,
  specs: (ColumnSpec & { parse?: (v: string) => number | string | null })[],
): { data: Record<string, unknown>[]; missing: string[]; error?: string } {
  const missing: string[] = [];
  const data: Record<string, unknown>[] = [];
  if (res.objects) {
    const keys = Object.keys(res.objects[0]);
    const resolved = specs.map((s) => ({ spec: s, ref: resolveColumn(null, keys, s) }));
    for (const { spec, ref } of resolved) if (ref === null) missing.push(spec.label);
    if (missing.length) return { data: [], missing, error: `Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. Add a header row or rename the JSON keys to one of: ${specs.map((s) => s.aliases[0]).join(', ')}.` };
    for (const obj of res.objects) {
      const row: Record<string, unknown> = {};
      for (const { spec, ref } of resolved) {
        const raw = String(obj[ref as string] ?? '');
        row[spec.key] = spec.parse ? spec.parse(raw) : raw;
      }
      data.push(row);
    }
    return { data, missing };
  }
  const rows = res.rows ?? [];
  // header detection: first row matches at least one alias
  let headerIdx = -1;
  const first = rows[0] ?? [];
  for (const spec of specs) {
    if (first.some((h) => spec.aliases.some((a) => norm(h) === norm(a)))) {
      headerIdx = 0;
      break;
    }
  }
  const body = headerIdx === 0 ? rows.slice(1) : rows;
  const headers = headerIdx === 0 ? first : null;
  const resolved = specs.map((s, i) => ({
    spec: s,
    idx: headers ? resolveColumn(headers, null, s) : (resolveColumn(null, null, { ...s, aliases: [] }) ?? i),
  }));
  // positional fallback: column order
  const positions = resolved.map((r, i) => (typeof r.idx === 'number' ? r.idx : i));
  for (const { spec, idx } of resolved) {
    if (idx === null) missing.push(spec.label);
  }
  if (missing.length) return { data: [], missing, error: `Could not find column${missing.length > 1 ? 's' : ''} ${missing.join(', ')}. Add a header row like: ${specs.map((s) => s.aliases[0]).join(',')}.` };
  for (const r of body) {
    const row: Record<string, unknown> = {};
    specs.forEach((spec, i) => {
      const raw = r[positions[i]] ?? '';
      row[spec.key] = spec.parse ? spec.parse(raw) : raw;
    });
    data.push(row);
  }
  return { data, missing };
}

// ---------- export ----------

export function toCSV(headers: string[], rows: (string | number)[][]): string {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
}

export function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ''));
    r.onerror = () => reject(new Error('Could not read the file.'));
    r.readAsText(file);
  });
}

/** Wire a data bar: file input, drag & drop, status messages. */
export function wireDataBar(
  root: HTMLElement,
  onRows: (res: IngestResult, filename: string) => void,
): void {
  const input = root.querySelector<HTMLInputElement>('input[type="file"]');
  const drop = root.querySelector<HTMLElement>('[data-drop]');
  const msg = root.querySelector<HTMLElement>('[data-msg]');

  const show = (text: string, kind: 'err' | 'ok' | 'warn' = 'err') => {
    if (!msg) return;
    msg.textContent = text;
    msg.className = `msg ${kind}`;
  };

  const handle = async (file: File) => {
    try {
      const text = await readFile(file);
      const res = ingest(text, file.name);
      if (!res.ok) {
        show(res.error ?? 'Could not read that file.', 'err');
        return;
      }
      show(`Loaded ${file.name} — ${res.rows ? res.rows.length : res.objects?.length ?? 0} rows.`, 'ok');
      onRows(res, file.name);
    } catch (e) {
      show(e instanceof Error ? e.message : 'Could not read that file.', 'err');
    }
  };

  input?.addEventListener('change', () => {
    const f = input.files?.[0];
    if (f) void handle(f);
    input.value = '';
  });

  if (drop) {
    drop.addEventListener('dragover', (e) => {
      e.preventDefault();
      drop.classList.add('over');
    });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('over');
      const f = e.dataTransfer?.files?.[0];
      if (f) void handle(f);
    });
  }
}