// Quotes every cell and stops spreadsheet formulas (=, +, -, @) from running.
const cell = (v) => '"' + String(v ?? "").replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""') + '"';
export function downloadCsv(name, rows) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\n")], { type: "text/csv" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
export const day = (ts) => (ts ? new Date(ts * 1000).toISOString().slice(0, 10) : "");
export const toTs = (iso, end) => (iso ? Math.floor(new Date(iso + (end ? "T23:59:59Z" : "T00:00:00Z")).getTime() / 1000) : 0);
