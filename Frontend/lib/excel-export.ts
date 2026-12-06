import { strToU8, zipSync } from "fflate";

type ExportValue = string | number;

const xmlEscape = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

function columnName(index: number) {
  let name = "";
  let column = index;
  while (column > 0) {
    const remainder = (column - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    column = Math.floor((column - 1) / 26);
  }
  return name;
}

function inlineCell(reference: string, value: string, style: number) {
  return `<c r="${reference}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
}

function numericCell(reference: string, value: number, style: number) {
  return Number.isFinite(value)
    ? `<c r="${reference}" s="${style}"><v>${value}</v></c>`
    : inlineCell(reference, String(value), style);
}

function createStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="#,##0 &quot;₫&quot;"/>
    <numFmt numFmtId="165" formatCode="#,##0.###"/>
  </numFmts>
  <fonts count="6">
    <font><sz val="11"/><name val="Aptos"/></font>
    <font><b/><sz val="18"/><color rgb="FFFFFFFF"/><name val="Aptos Display"/></font>
    <font><sz val="10"/><color rgb="FF34443A"/><name val="Aptos"/></font>
    <font><b/><sz val="10"/><color rgb="FF006948"/><name val="Aptos"/></font>
    <font><b/><sz val="12"/><color rgb="FF006948"/><name val="Aptos"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Aptos"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF006948"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEAF4E7"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF23805F"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="12">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
    <xf numFmtId="0" fontId="4" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
    <xf numFmtId="0" fontId="5" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" horizontal="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="164" fontId="0" fillId="3" borderId="0" xfId="0" applyNumberFormat="1" applyFill="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="3" borderId="0" xfId="0" applyNumberFormat="1" applyFill="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
}

export async function downloadExcelReport(
  filename: string,
  title: string,
  period: string,
  rows: ExportValue[][]
) {
  const columnCount = Math.max(1, ...rows.map((row) => row.length));
  const generatedAt = new Date();
  const excelRows: string[] = [];
  const mergeRanges = [
    `A1:${columnName(columnCount)}1`,
    `A2:${columnName(columnCount)}2`,
    `A3:${columnName(columnCount)}3`,
    `A4:${columnName(columnCount)}4`
  ];

  const metadataRows = [
    "AGRISTORE  |  BÁO CÁO QUẢN TRỊ",
    "128 Nguyễn Đình Chiểu, Quận 3, TP. Hồ Chí Minh",
    "Website: https://agristore.vn  |  Hotline: 1900 6868  |  Email: cskh@agristore.vn",
    `Báo cáo: ${title}  |  ${period}  |  Xuất lúc: ${generatedAt.toLocaleString("vi-VN")}`,
    ""
  ];

  metadataRows.forEach((value, index) => {
    const rowNumber = index + 1;
    const style = rowNumber === 1 ? 1 : rowNumber === 4 ? 3 : 2;
    const cell = value ? inlineCell(`A${rowNumber}`, value, style) : "";
    const height = rowNumber === 1 ? ' ht="32" customHeight="1"' : rowNumber === 4 ? ' ht="22" customHeight="1"' : "";
    excelRows.push(`<row r="${rowNumber}"${height}>${cell}</row>`);
  });

  let currentHeaders: string[] = [];
  let firstHeaderRow: number | null = null;
  let firstTableLastRow: number | null = null;
  let firstTableClosed = false;

  rows.forEach((values, index) => {
    const rowNumber = index + 6;
    const firstValue = String(values[0] ?? "");
    const isSectionTitle = values.length === 1 && firstValue.startsWith("Báo cáo");
    const isHeader = !isSectionTitle && values.length > 1 &&
      values.every((value) => typeof value === "string");

    if (firstHeaderRow !== null && !firstTableClosed && (isSectionTitle || values.length === 0)) {
      firstTableClosed = true;
    }

    if (isSectionTitle) {
      mergeRanges.push(`A${rowNumber}:${columnName(columnCount)}${rowNumber}`);
      excelRows.push(`<row r="${rowNumber}" ht="22" customHeight="1">${inlineCell(`A${rowNumber}`, firstValue, 4)}</row>`);
      currentHeaders = [];
      return;
    }

    if (isHeader) {
      currentHeaders = values.map(String);
      if (firstHeaderRow === null) firstHeaderRow = rowNumber;
      else if (!firstTableClosed) firstTableClosed = true;
      const cells = values.map((value, columnIndex) =>
        inlineCell(`${columnName(columnIndex + 1)}${rowNumber}`, String(value), 5)
      ).join("");
      excelRows.push(`<row r="${rowNumber}" ht="30" customHeight="1">${cells}</row>`);
      return;
    }

    const stripe = rowNumber % 2 === 0;
    const cells = values.map((value, columnIndex) => {
      const reference = `${columnName(columnIndex + 1)}${rowNumber}`;
      if (typeof value !== "number") return value === "" ? "" : inlineCell(reference, String(value), stripe ? 11 : 8);

      const heading = currentHeaders[columnIndex] ?? "";
      const isCurrency = /doanh thu|giá vốn|lợi nhuận|tổng tiền|giá trị đơn|revenue|amount/i.test(heading);
      const style = isCurrency ? (stripe ? 9 : 6) : (stripe ? 10 : 7);
      return numericCell(reference, value, style);
    }).join("");
    excelRows.push(`<row r="${rowNumber}">${cells}</row>`);
    if (firstHeaderRow !== null && !firstTableClosed) firstTableLastRow = rowNumber;
  });

  const widths = Array.from({ length: columnCount }, (_, columnIndex) => {
    const containsCurrencyHeader = rows.some((row) =>
      typeof row[columnIndex] === "string" &&
      /doanh thu|giá vốn|lợi nhuận|tổng tiền|giá trị đơn|revenue|amount/i.test(String(row[columnIndex]))
    );
    const contentWidth = Math.max(
      containsCurrencyHeader ? 20 : 12,
      ...rows.map((row) => String(row[columnIndex] ?? "").length + 2)
    );
    return Math.min(contentWidth, 36);
  });
  const columnsXml = widths.map((width, index) =>
    `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`
  ).join("");
  const filterXml = firstHeaderRow === null ? "" :
    `<autoFilter ref="A${firstHeaderRow}:${columnName(columnCount)}${firstTableLastRow ?? firstHeaderRow}"/>`;
  const mergesXml = mergeRanges.length
    ? `<mergeCells count="${mergeRanges.length}">${mergeRanges.map((range) => `<mergeCell ref="${range}"/>`).join("")}</mergeCells>`
    : "";
  const freezeRows = firstHeaderRow ?? 5;
  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <dimension ref="A1:${columnName(columnCount)}${rows.length + 5}"/>
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="${freezeRows}" topLeftCell="A${freezeRows + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${freezeRows + 1}" sqref="A${freezeRows + 1}"/></sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  <cols>${columnsXml}</cols>
  <sheetData>${excelRows.join("")}</sheetData>
  ${filterXml}
  ${mergesXml}
  <pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
  <pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <bookViews><workbookView/></bookViews>
  <sheets><sheet name="Báo cáo" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;
  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;
  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;
  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
  const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:creator>AgriStore</dc:creator><dc:title>${xmlEscape(title)}</dc:title><dc:subject>${xmlEscape(period)}</dc:subject>
  <dcterms:created xsi:type="dcterms:W3CDTF">${generatedAt.toISOString()}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${generatedAt.toISOString()}</dcterms:modified>
</cp:coreProperties>`;
  const appXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>AgriStore</Application><Company>AgriStore</Company>
</Properties>`;

  const archive = zipSync({
    "[Content_Types].xml": strToU8(contentTypesXml),
    "_rels/.rels": strToU8(rootRelsXml),
    "docProps/core.xml": strToU8(coreXml),
    "docProps/app.xml": strToU8(appXml),
    "xl/workbook.xml": strToU8(workbookXml),
    "xl/_rels/workbook.xml.rels": strToU8(workbookRelsXml),
    "xl/styles.xml": strToU8(createStylesXml()),
    "xl/worksheets/sheet1.xml": strToU8(sheetXml)
  });
  const blob = new Blob([archive.buffer as ArrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
