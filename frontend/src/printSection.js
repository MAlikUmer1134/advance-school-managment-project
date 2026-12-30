const sheet = `

*{box-sizing:border-box}
:host{font:11pt/1.4 Arial,sans-serif;color:#142735;margin:0;overflow-wrap:anywhere}
h1,h2,h3,p{margin:0 0 8px}
h1{font-size:20pt}h2{font-size:16pt}h3{font-size:13pt;margin-top:16px}
h1,h2,h3,thead{break-after:avoid}
table{border-collapse:collapse;width:100%;font-size:10pt;margin:12px 0}
thead{display:table-header-group}
tr,article,.receipt-signatures{break-inside:avoid}
th,td{padding:7px 6px;text-align:left;border:1px solid #9faeb7;vertical-align:top}
th{background:#edf3f5}
.receipt-school-header,.receipt-status,.receipt-thanks{text-align:center}
.receipt-school-header{border-bottom:2px solid #142735;margin-bottom:14px}
.receipt-details,.report-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 16px}
.report-grid article{border-bottom:1px solid #b5c6ca;padding:6px 0}
.report-grid b{display:block}
.receipt-signatures{display:flex;justify-content:space-between;text-align:center;margin:44px 0 28px}
.fee-receipt{break-inside:avoid}
`;

export function printSection(selector, title, caption = "") {
  const source = document.querySelector(selector);
  if (!source) return;
  const doc = document;
  document.getElementById("school-print")?.remove();
  const host = doc.createElement("div");
  host.id = "school-print";
  const root = host.attachShadow({ mode: "open" });
  const style = doc.createElement("style");
  style.textContent = sheet;
  root.append(style);
  const copy = source.cloneNode(true);
  if (selector === ".tt-table-wrap" && copy.querySelector(".tt-actions")) {
    copy.querySelectorAll("tr").forEach(row => row.lastElementChild?.remove());
  }
  copy.querySelectorAll("button, input, select, .no-print").forEach(el => el.remove());
  if (caption) {
    const heading = doc.createElement("h1");
    heading.textContent = title;
    const detail = doc.createElement("p");
    detail.textContent = caption;
    root.append(heading, detail);
  }
  root.append(copy);
  doc.body.append(host);
  window.addEventListener("afterprint", () => host.remove(), {once:true});
  window.print();
}
