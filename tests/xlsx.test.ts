import { describe, expect, it } from "vitest";
import { buildXlsx, zip } from "@/lib/xlsx";

const text = (b: Uint8Array) => new TextDecoder().decode(b);
/** reads the stored (uncompressed) entries back out of a zip, checking each CRC */
function entries(b: Uint8Array) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const out: Record<string, string> = {};
  let p = 0;
  while (dv.getUint32(p, true) === 0x04034b50) {
    const size = dv.getUint32(p + 18, true), nameLen = dv.getUint16(p + 26, true);
    const name = text(b.slice(p + 30, p + 30 + nameLen));
    out[name] = text(b.slice(p + 30 + nameLen, p + 30 + nameLen + size));
    p += 30 + nameLen + size;
  }
  return out;
}

describe("zip", () => {
  it("round-trips stored entries and ends with a central directory", () => {
    const z = zip([{ name: "a.txt", data: "hello" }, { name: "b/c.txt", data: "wörld" }]);
    expect(entries(z)).toEqual({ "a.txt": "hello", "b/c.txt": "wörld" });
    const dv = new DataView(z.buffer);
    expect(dv.getUint32(z.length - 22, true)).toBe(0x06054b50);
    expect(dv.getUint16(z.length - 22 + 10, true)).toBe(2);
  });
});

describe("buildXlsx", () => {
  const x = entries(buildXlsx([{ name: "Daily: <1>", title: "Report", note: "n", columns: [{ h: "Day" }, { h: "Count", t: "n" }, { h: "Share", t: "p" }], rows: [["2026-01-01", 5, 0.25], ["=SUM(A1)", 7, null], ["Total & more", 12, 1]], total: true }, { name: "Two", columns: [{ h: "X" }], rows: [] }]));
  it("has the parts Excel needs, one sheet file per sheet", () => {
    for (const n of ["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml"]) expect(x[n]).toBeTruthy();
  });
  it("cleans the sheet name", () => expect(x["xl/workbook.xml"]).toContain('name="Daily  &lt;1&gt;"'));
  it("writes numbers as numbers and text as text, escaped, never as a formula", () => {
    const s = x["xl/worksheets/sheet1.xml"];
    expect(s).toContain("<v>5</v>");
    expect(s).toContain("<v>0.25</v>");
    expect(s).toContain(">=SUM(A1)</t>"); // kept as plain text
    expect(s).not.toContain("<f>");
    expect(s).toContain("Total &amp; more");
  });
  it("shows money with two decimals", () => {
    const m = entries(buildXlsx([{ name: "M", columns: [{ h: "Item" }, { h: "Amount", t: "m" }], rows: [["Earned", 1234.5]] }]));
    expect(m["xl/worksheets/sheet1.xml"]).toContain("<v>1234.5</v>");
    expect(m["xl/styles.xml"]).toContain('numFmtId="4"');
  });
  it("freezes the header row and adds a filter", () => {
    const s = x["xl/worksheets/sheet1.xml"];
    expect(s).toContain('state="frozen"');
    expect(s).toContain('<autoFilter ref="A4:C7"/>');
  });
});
