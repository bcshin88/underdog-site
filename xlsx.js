/* 엑셀(.xlsx) 만들기: 외부 라이브러리 없이 표 여러 장을 한 파일로 묶는다. '엑셀 내려받기'를 누를 때만 불러온다.
   sheets: [{ name, cols: [{ h: 제목, w: 너비, f: "int"|"dec"|"pct"|"text" }], rows: [[값, ...]], note?: 첫 줄 설명 }]
   숫자는 숫자 칸으로 넣어 바로 계산할 수 있고, 종목코드 같은 글자는 글자 칸으로 넣어 앞의 0이 사라지지 않는다. */
(function (root) {
  const enc = new TextEncoder();
  // eslint-disable-next-line no-control-regex
  const x = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const STYLE = { text: 0, int: 2, dec: 3, pct: 4 };
  const col = (i) => { let s = ""; for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

  function cell(ref, v, f, head) {
    if (v == null || v === "" || (typeof v === "number" && !Number.isFinite(v))) return "";
    if (typeof v === "number" && !head) return `<c r="${ref}" s="${STYLE[f] ?? 0}"><v>${v}</v></c>`;
    return `<c r="${ref}" s="${head ? 1 : 0}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  }
  function sheetXml(s) {
    const top = s.note ? 1 : 0, out = [];
    if (s.note) out.push(`<row r="1">${cell("A1", s.note)}</row>`);
    out.push(`<row r="${top + 1}">${s.cols.map((c, i) => cell(col(i) + (top + 1), c.h, "text", true)).join("")}</row>`);
    s.rows.forEach((r, k) => { const n = k + top + 2; out.push(`<row r="${n}">${s.cols.map((c, i) => cell(col(i) + n, r[i], c.f)).join("")}</row>`); });
    const last = `${col(s.cols.length - 1)}${s.rows.length + top + 1}`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="${top + 1}" topLeftCell="A${top + 2}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${s.cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.w || 14}" customWidth="1"/>`).join("")}</cols><sheetData>${out.join("")}</sheetData>${s.filter ? `<autoFilter ref="A${top + 1}:${last}"/>` : ""}</worksheet>`;
  }
  const names = (sheets) => sheets.map((s, i) => (s.name || `표${i + 1}`).replace(/[\\/?*[\]:]/g, " ").slice(0, 31));

  async function deflate(b) {  // 압축을 못 하는 옛 브라우저에서는 압축 없이 담는다
    if (typeof CompressionStream === "undefined") return null;
    try { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer()); } catch { return null; }
  }
  async function zip(files) {
    const parts = [], dir = []; let at = 0;
    for (const [name, text] of files) {
      const n = enc.encode(name), raw = enc.encode(text), z = await deflate(raw), body = z || raw;
      const h = (sig, central) => {
        const b = new DataView(new ArrayBuffer(central ? 46 : 30)); let p = 0;
        const u16 = (v) => { b.setUint16(p, v, true); p += 2; }, u32 = (v) => { b.setUint32(p, v, true); p += 4; };
        u32(sig); if (central) u16(20); u16(20); u16(0x0800); u16(z ? 8 : 0); u16(0); u16(0x21); u32(crc(raw)); u32(body.length); u32(raw.length); u16(n.length); u16(0);
        if (central) { u16(0); u16(0); u16(0); u32(0); u32(at); }
        return new Uint8Array(b.buffer);
      };
      dir.push(h(0x02014b50, true), n);
      const head = h(0x04034b50, false);
      parts.push(head, n, body); at += head.length + n.length + body.length;
    }
    const size = dir.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
    const all = [...parts, ...dir, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
    let p = 0; all.forEach((b) => { out.set(b, p); p += b.length; });
    return out;
  }
  async function build(sheets) {
    const nm = names(sheets), P = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', O = "http://schemas.openxmlformats.org";
    const font = (b) => `<font>${b ? "<b/>" : ""}<sz val="11"/><name val="맑은 고딕"/></font>`;
    const xf = (n, f = 0, l = 0) => `<xf numFmtId="${n}" fontId="${f}" fillId="${l}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>`;
    return zip([
      ["[Content_Types].xml", `${P}<Types xmlns="${O}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
      ["_rels/.rels", `${P}<Relationships xmlns="${O}/package/2006/relationships"><Relationship Id="rId1" Type="${O}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ["xl/workbook.xml", `${P}<workbook xmlns="${O}/spreadsheetml/2006/main" xmlns:r="${O}/officeDocument/2006/relationships"><sheets>${nm.map((n, i) => `<sheet name="${x(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>${sheets.some((s) => s.filter) ? `<definedNames>${sheets.map((s, i) => s.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${x(nm[i]).replace(/'/g, "''")}'!$A$${s.note ? 2 : 1}:$${col(s.cols.length - 1)}$${s.rows.length + (s.note ? 2 : 1)}</definedName>` : "").join("")}</definedNames>` : ""}</workbook>`],
      ["xl/_rels/workbook.xml.rels", `${P}<Relationships xmlns="${O}/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${O}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${O}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ["xl/styles.xml", `${P}<styleSheet xmlns="${O}/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.0"/><numFmt numFmtId="165" formatCode="0.0%"/></numFmts><fonts count="2">${font()}${font(1)}</fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF6"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5">${xf(0)}${xf(0, 1, 2)}${xf(3)}${xf(164)}${xf(165)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
      ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]),
    ]);
  }
  async function save(file, sheets) {
    const url = URL.createObjectURL(new Blob([await build(sheets)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: file.replace(/[\\/:*?"<>|]/g, " ") });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  root.UnderdogXlsx = { build, save };
})(typeof window === "undefined" ? globalThis : window);
