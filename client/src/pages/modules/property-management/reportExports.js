import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

function getCellValue(value) {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toLocaleDateString();
  return value;
}

export function downloadReportExcel({ rows, columns, fileName, sheetName }) {
  const worksheetRows = [
    columns.map((column) => column.label),
    ...rows.map((row) => columns.map((column) => getCellValue(row[column.key]))),
  ];
  const worksheet = XLSX.utils.aoa_to_sheet(worksheetRows);
  worksheet["!cols"] = columns.map((column, index) => {
    const width = worksheetRows.reduce(
      (max, row) => Math.max(max, String(row[index] ?? "").length),
      column.label.length,
    );
    return { wch: Math.min(width + 2, 40) };
  });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${fileName}.xlsx`);
}

export function downloadReportPdf({ rows, columns, fileName, title }) {
  const pdf = new jsPDF({
    orientation: columns.length > 6 ? "landscape" : "portrait",
  });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  pdf.setFontSize(14);
  pdf.text(title, 14, 14, { maxWidth: pageWidth - 28 });
  pdf.setFontSize(8);
  pdf.text(`Generated ${new Date().toLocaleString()}`, 14, 19);
  autoTable(pdf, {
    startY: 23,
    head: [columns.map((column) => column.label)],
    body: rows.map((row) =>
      columns.map((column) => {
        const value = getCellValue(row[column.key]);
        return value === "" ? "" : String(value);
      }),
    ),
    styles: { fontSize: columns.length > 8 ? 6 : 8, cellPadding: 2, overflow: "linebreak" },
    headStyles: { fillColor: [15, 70, 90] },
    margin: { left: 14, right: 14, bottom: 14 },
    didDrawPage: (data) => {
      pdf.setFontSize(8);
      pdf.text(`Page ${data.pageNumber}`, pageWidth - 14, pageHeight - 7, { align: "right" });
    },
  });
  pdf.save(`${fileName}.pdf`);
}
