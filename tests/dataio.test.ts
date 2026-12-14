// Local data I/O used by the import/export calculators: CSV parsing with
// quotes, JSON ingest, column resolution, and CSV export. Pure functions —
// the browser-only parts (FileReader, clipboard, drag-drop) are out of scope.
import { describe, it, expect } from 'vitest';
import { parseCSV, ingest, resolveColumn, mapRows, toCSV } from '../src/lib/dataio';

describe('parseCSV', () => {
  it('splits simple rows on commas and newlines', () => {
    expect(parseCSV('a,b,c\n1,2,3')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
  });
  it('handles \\r\n line endings', () => {
    expect(parseCSV('a,b\r\nc,d\r\n')).toEqual([['a', 'b'], ['c', 'd']]);
  });
  it('keeps commas inside quoted fields', () => {
    expect(parseCSV('name,score\n"Doe, Jane",95')).toEqual([['name', 'score'], ['Doe, Jane', '95']]);
  });
  it('unescapes doubled quotes', () => {
    expect(parseCSV('"say ""hi""",ok')).toEqual([['say "hi"', 'ok']]);
  });
  it('keeps newlines inside quoted fields', () => {
    expect(parseCSV('a,b\n"line1\nline2",x')).toEqual([['a', 'b'], ['line1\nline2', 'x']]);
  });
  it('skips blank lines and accepts a missing trailing newline', () => {
    expect(parseCSV('a,b\n\nc,d\n')).toEqual([['a', 'b'], ['c', 'd']]);
    expect(parseCSV('a,b\nc,d')).toEqual([['a', 'b'], ['c', 'd']]);
  });
  it('returns nothing for empty input', () => {
    expect(parseCSV('')).toEqual([]);
    expect(parseCSV('\n\n')).toEqual([]);
  });
});

describe('ingest', () => {
  it('rejects empty files', () => {
    expect(ingest('', 'data.csv')).toEqual({ ok: false, error: 'The file is empty.' });
    expect(ingest('   \n ', 'data.csv').ok).toBe(false);
  });
  it('reads CSV into rows', () => {
    const r = ingest('a,b\n1,2', 'data.csv');
    expect(r.ok).toBe(true);
    expect(r.rows).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('errors when a CSV has no data rows', () => {
    expect(ingest('', 'x.csv').error).toMatch(/empty/i);
  });
  it('detects JSON by content and maps object arrays to string records', () => {
    const r = ingest('[{"name":"Ann","age":30},{"name":"Bo","age":null}]', 'data.json');
    expect(r.ok).toBe(true);
    expect(r.objects).toEqual([{ name: 'Ann', age: '30' }, { name: 'Bo', age: '' }]);
  });
  it('maps JSON arrays-of-arrays to rows', () => {
    const r = ingest('[[1,2],[3,4]]', 'data.json');
    expect(r.objects).toBeUndefined();
    expect(r.rows).toEqual([['1', '2'], ['3', '4']]);
  });
  it('rejects invalid JSON and non-array JSON', () => {
    expect(ingest('{not json', 'data.json').error).toMatch(/not valid JSON/i);
    expect(ingest('{"a":1}', 'data.json').error).toMatch(/array/i);
    expect(ingest('[1,2,3]', 'data.json').error).toMatch(/array/i);
  });
  it('treats a .json filename as JSON even without a leading bracket', () => {
    expect(ingest('[[1],[2]]', 'scores.json').ok).toBe(true);
  });
});

describe('resolveColumn', () => {
  const spec = { key: 'amount', label: 'Amount', aliases: ['amount', 'total', 'price'] };
  it('matches headers case- and punctuation-insensitively', () => {
    expect(resolveColumn(['Name', 'To-tal!'], null, spec)).toBe(1); // normalizes to 'total'
    expect(resolveColumn(['price', 'x'], null, { ...spec, aliases: ['amount', 'price'] })).toBe(0);
  });
  it('matches object keys', () => {
    expect(resolveColumn(null, ['id', 'TOTAL'], spec)).toBe('TOTAL');
  });
  it('returns null when nothing matches', () => {
    expect(resolveColumn(['a', 'b'], null, spec)).toBeNull();
    expect(resolveColumn(null, ['a'], spec)).toBeNull();
  });
});

describe('mapRows', () => {
  const specs = [
    { key: 'name', label: 'Name', aliases: ['name'] },
    { key: 'amount', label: 'Amount', aliases: ['amount', 'total'], parse: (v: string) => Number(v) },
  ];
  it('maps a header row by alias and applies parse functions', () => {
    const res = ingest('Name,Total\nAnn,10.5\nBo,20', 'x.csv');
    const out = mapRows(res, specs);
    expect(out.missing).toEqual([]);
    expect(out.data).toEqual([
      { name: 'Ann', amount: 10.5 },
      { name: 'Bo', amount: 20 },
    ]);
  });
  it('falls back to column order when there is no header', () => {
    const res = ingest('Ann,10.5\nBo,20', 'x.csv');
    const out = mapRows(res, specs);
    expect(out.data[0]).toEqual({ name: 'Ann', amount: 10.5 });
  });
  it('maps JSON objects by key', () => {
    const res = ingest('[{"name":"Ann","total":"10.5"}]', 'x.json');
    const out = mapRows(res, specs);
    expect(out.data).toEqual([{ name: 'Ann', amount: 10.5 }]);
  });
  it('reports missing columns with the expected header hint', () => {
    const res = ingest('[{"name":"Ann"}]', 'x.json'); // objects path: only 'name' resolves
    const out = mapRows(res, specs);
    expect(out.data).toEqual([]);
    expect(out.missing).toEqual(['Amount']);
    expect(out.error).toMatch(/rename the JSON keys/i);
  });
});

describe('toCSV', () => {
  it('joins headers and rows with commas and newlines', () => {
    expect(toCSV(['a', 'b'], [['1', '2'], ['3', '4']])).toBe('a,b\n1,2\n3,4');
  });
  it('quotes fields containing commas, quotes, or newlines', () => {
    expect(toCSV(['h'], [['a,b'], ['c"d'], ['e\nf']])).toBe('h\n"a,b"\n"c""d"\n"e\nf"');
  });
  it('stringifies numbers', () => {
    expect(toCSV(['n'], [[42], [3.5]])).toBe('n\n42\n3.5');
  });
  it('round-trips through parseCSV', () => {
    const rows = [['Name, Full', 'Note'], ['Doe, Jane', 'has "quotes"\nand breaks']];
    expect(parseCSV(toCSV(['x', 'y'], rows))).toEqual([['x', 'y'], ...rows]);
  });
});