import{r as l,B as N,j as t,L as nt}from"./vendor-core-BO_I3uC4.js";import{b as D}from"./index-DVfyfSWI.js";import{u as A,w as ot}from"./docs-DlW-qMC4.js";import{renderHtmlToPdf as rt,fetchReportHeader as lt}from"./pdfUtils-C8UjSg1n.js";import{u as dt}from"./useSort-DqE4xZWJ.js";import{S as g}from"./SortableHeader-Bk3VO5L8.js";import{A as M}from"./AntDateTimeInput-BX3Nru9k.js";import{b as it,bo as ct,b3 as mt,bp as pt,cA as xt,b7 as bt,v as ht,aX as ut}from"./lucide-BJehIxWm.js";import"./antd-CZlgJN0I.js";import"./logo_stanness-Cx54667x.js";function m(c){return Number(c||0).toLocaleString(void 0,{minimumFractionDigits:2,maximumFractionDigits:2})}function p(c){return`GH₵ ${m(c)}`}function _(c){if(!c)return"—";const S=String(c).slice(0,10),s=S.split("-");return s.length===3?`${s[2]}/${s[1]}/${s[0]}`:S}function d(c){return String(c??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}function $t(){const c=new Date().toISOString().slice(0,10),S=new Date(new Date().getFullYear(),new Date().getMonth(),1).toISOString().slice(0,10),[s,V]=l.useState(""),[w,H]=l.useState(""),[y,U]=l.useState(S),[v,Y]=l.useState(c),[C,W]=l.useState(""),[P,z]=l.useState([]),[$,L]=l.useState([]),[T,R]=l.useState([]),[r,E]=l.useState({transaction_count:0,total_debit:0,total_credit:0,net_payable:0,total_tax_amount:0,total_taxes:0,total_deductions:0}),[q,I]=l.useState(!1),[G,K]=l.useState(!1);l.useEffect(()=>{D.get("/finance/tax-codes").then(e=>{const o=e.data?.items||e.data?.data||(Array.isArray(e.data)?e.data:[]);z(o)}).catch(()=>z([]))},[]);const F=l.useCallback(async()=>{if(!s){R([]),L([]),E({transaction_count:0,total_debit:0,total_credit:0,net_payable:0,total_tax_amount:0,total_taxes:0,total_deductions:0});return}try{I(!0);const e=await D.get("/finance/reports/tax-and-deductions",{params:{from:y||void 0,to:v||void 0,tax_code_id:s,tax_component_id:w||void 0,search:C.trim()||void 0}}),o=Array.isArray(e.data?.items)?e.data.items:[];R(o),Array.isArray(e.data?.tax_components)&&L(e.data.tax_components),e.data?.summary&&E(e.data.summary)}catch(e){N.error(e?.response?.data?.message||"Failed to load tax and deductions report")}finally{I(!1)}},[s,w,y,v,C]);l.useEffect(()=>{F()},[F]);const b=l.useMemo(()=>P.find(e=>String(e.id)===String(s))||null,[P,s]),j=l.useMemo(()=>$.find(e=>String(e.id)===String(w))||null,[$,w]),{sorted:x,sortKey:h,sortDir:u,toggle:f}=dt(T,"voucher_date","desc");async function B(){let e="",o="";try{const n=await D.post("/documents/general-template/preview",{format:"html",feature_name:"tax-and-deductions-report"}),a=String(n.data||"").trim();a&&(e=(a.match(/<style[^>]*>[\s\S]*?<\/style>/gi)||[]).join(`
`).replace(/(?:\.page-wrap|\.doc|html|body)\s*\{[^}]*?(min-)?height\s*:\s*\d+(?:\.\d+)?(?:cm|mm|in|pt|px|vh)[^}]*?\}/gi,k=>k.replace(/(min-)?height\s*:\s*\d+(?:\.\d+)?(?:cm|mm|in|pt|px|vh)\s*;?\s*/gi,"").replace(/overflow\s*:\s*hidden\s*;?\s*/gi,"overflow: visible;").replace(/,\s*\}/g,"}").replace(/\{\s*\}/g,"")),o=(a.match(/<body[^>]*>([\s\S]*?)<\/body>/i)||[])[1]||a)}catch{}if(!o)try{const n=await lt(D),a=[n.companyPhone,n.companyEmail,n.companyWebsite].filter(Boolean);o=`
          <div class="fallback-header">
            <div>
              <div class="fallback-company-name">${d(n.companyName||"OmniSuite ERP")}</div>
              ${n.companyAddress?`<div class="fallback-company-meta">${d(n.companyAddress)}</div>`:""}
              ${a.length?`<div class="fallback-company-meta">${d(a.join(" | "))}</div>`:""}
            </div>
            ${n.logoUrl?`<img src="${d(n.logoUrl)}" alt="Company Logo" />`:""}
          </div>
        `}catch{o=`
          <div class="fallback-header">
            <div class="fallback-company-name">OmniSuite ERP</div>
          </div>
        `}return{templateStyles:e,headerHtml:o}}function O(e="",o="",{includeToolbar:n=!0,autoPrint:a=!1}={}){const k=b?`${b.name}${j?` — ${j.component_name}`:""}`:"Tax and Deductions",Z=`${_(y)} to ${_(v)}`,tt=x.length===0?"":x.map(i=>`
              <tr>
                <td>${d(_(i.voucher_date))}</td>
                <td>${d(i.voucher_no||"—")}</td>
                <td>${d(i.component_name||i.tax_name||"—")}</td>
                <td>${d(i.account_name||"—")}</td>
                <td>${d(i.description||i.narration||"—")}</td>
                <td class="num">${Number(i.debit||0)>0?m(i.debit):"—"}</td>
                <td class="num">${Number(i.credit||0)>0?m(i.credit):"—"}</td>
                <td class="num">${m(i.net_amount)}</td>
              </tr>
            `).join(""),et=x.length===0?`
          <div class="sec-wrap">
            <div class="sec-bar">${d(k)} Transactions</div>
            <div class="empty-bar">No transactions found for the selected filters</div>
          </div>
        `:`
          <div class="sec-wrap">
            <div class="sec-bar">${d(k)} Transactions</div>
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width:10%">Date</th>
                  <th style="width:13%">Voucher No</th>
                  <th style="width:15%">Component</th>
                  <th style="width:17%">GL Account</th>
                  <th style="width:21%">Description</th>
                  <th class="num" style="width:8%">Debit</th>
                  <th class="num" style="width:8%">Credit</th>
                  <th class="num" style="width:8%">Net</th>
                </tr>
              </thead>
              <tbody>
                ${tt}
              </tbody>
              <tfoot>
                <tr class="total-row">
                  <td colspan="5" class="num">Total (${x.length} transactions):</td>
                  <td class="num">${m(r.total_debit)}</td>
                  <td class="num">${m(r.total_credit)}</td>
                  <td class="num">${m(r.net_payable)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        `,at=n?`
  <div class="print-toolbar no-print">
    <button type="button" class="primary" onclick="window.print()">Print</button>
    <button type="button" onclick="window.close()">Close</button>
  </div>`:"",st=a?`
  <script>
    window.addEventListener("load", function () {
      setTimeout(function () {
        window.focus();
        window.print();
      }, 250);
    });
  <\/script>`:"";return`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Tax and Deductions Report</title>
  ${e}
  <style>
    * { box-sizing: border-box; }
    html, body {
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif !important;
      color: #0f172a !important;
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      width: 100% !important;
      min-height: 0 !important;
      height: auto !important;
      display: block !important;
      font-size: 12px;
    }
    .doc-container {
      width: 100%;
      max-width: 860px;
      margin: 0 auto;
      padding: 20px 28px 32px;
      background: #ffffff;
    }
    .print-toolbar {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-bottom: 14px;
      padding-bottom: 10px;
      border-bottom: 1px solid #e2e8f0;
    }
    .print-toolbar button {
      padding: 6px 14px;
      font-size: 12px;
      font-weight: 600;
      border-radius: 6px;
      cursor: pointer;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
    }
    .print-toolbar button.primary {
      background: #0e3646;
      border-color: #0e3646;
      color: #ffffff;
    }
    .tpl-header-wrap {
      width: 100%;
      margin: 0 0 10px 0;
      padding: 0;
      overflow: hidden;
    }
    .tpl-header-wrap > *,
    .tpl-header-wrap .page-wrap,
    .tpl-header-wrap .doc,
    .tpl-header-wrap .sheet,
    .tpl-header-wrap .paper,
    .tpl-header-wrap .page,
    .tpl-header-wrap .container {
      width: 100% !important;
      max-width: 100% !important;
      min-width: 0 !important;
      min-height: 0 !important;
      height: auto !important;
      margin: 0 !important;
      padding: 0 !important;
      box-shadow: none !important;
      border: none !important;
      border-radius: 0 !important;
      background: transparent !important;
    }
    .fallback-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 10px;
      border-bottom: 2px solid #0e3646;
      margin-bottom: 12px;
    }
    .fallback-header img {
      max-height: 56px;
      max-width: 160px;
      object-fit: contain;
    }
    .fallback-company-name {
      font-size: 16px;
      font-weight: 700;
      color: #0e3646;
    }
    .fallback-company-meta {
      font-size: 11px;
      color: #475569;
      margin-top: 2px;
    }
    .report-title-block {
      text-align: center;
      padding: 6px 0 10px;
      border-bottom: 2px solid #0e3646;
      margin-bottom: 14px;
    }
    .report-title {
      font-size: 16px;
      font-weight: 700;
      color: #0e3646;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      margin: 0 0 3px;
    }
    .stmt-date {
      font-size: 12px;
      color: #475569;
    }
    .tax-heading {
      font-size: 13px;
      font-weight: 700;
      color: #0f172a;
      margin: 12px 0 10px;
    }
    .sec-wrap {
      margin-top: 14px;
    }
    .sec-bar {
      display: inline-block;
      background: #0e3646;
      color: #ffffff;
      font-weight: 600;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      padding: 6px 14px;
      border-radius: 4px 4px 0 0;
    }
    .empty-bar {
      background: #f8fafc;
      color: #64748b;
      text-align: center;
      padding: 10px;
      border: 1px solid #e2e8f0;
      font-size: 12px;
    }
    table.data-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #e2e8f0;
    }
    table.data-table th {
      text-align: left;
      padding: 6px 8px;
      background: #f8fafc;
      border-bottom: 1px solid #cbd5e1;
      font-weight: 700;
      color: #334155;
      font-size: 10.5px;
      text-transform: uppercase;
    }
    table.data-table td {
      padding: 6px 8px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
      font-size: 11px;
    }
    table.data-table .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    tr.total-row td {
      background: #f1f5f9;
      font-weight: 700;
      border-top: 1px solid #cbd5e1;
      padding: 6px 8px;
    }
    .summary-wrap {
      margin: 22px auto 8px;
      max-width: 440px;
    }
    table.summary-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #cbd5e1;
    }
    table.summary-table td {
      padding: 7px 10px;
      border-bottom: 1px solid #e2e8f0;
      font-size: 12px;
    }
    table.summary-table td.num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    table.summary-table tr.highlight td {
      background: #f1f5f9;
      font-weight: 700;
      border-top: 1.5px solid #0e3646;
      border-bottom: 1.5px solid #0e3646;
    }
    @media print {
      .no-print { display: none !important; }
      .doc-container { max-width: 100%; padding: 8px 12px; }
      .sec-bar, tr.total-row td, table.summary-table tr.highlight td, img, svg {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
    }
  </style>
</head>
<body>
  <div class="doc-container">
    ${at}
    ${o?`<div class="tpl-header-wrap">${o}</div>`:""}
    <div class="report-title-block">
      <div class="report-title">Tax and Deductions Report</div>
      <div class="stmt-date">Period: ${d(Z)}</div>
    </div>
    <div class="tax-heading">${d(k)}</div>
    ${et}
    <div class="summary-wrap">
      <table class="summary-table">
        <tbody>
          <tr>
            <td>Total Transactions:</td>
            <td class="num">${r.transaction_count}</td>
          </tr>
          <tr>
            <td>Output / Collected (Credit):</td>
            <td class="num">GHS ${m(r.total_credit)}</td>
          </tr>
          <tr>
            <td>Input / Paid (Debit):</td>
            <td class="num">GHS ${m(r.total_debit)}</td>
          </tr>
          <tr class="highlight">
            <td>Net Tax / Deduction Balance:</td>
            <td class="num">GHS ${m(r.net_payable)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
  ${st}
</body>
</html>`}async function X(){if(!s){N.warning("Please select a Tax / Deduction first");return}const e=window.open("","_blank");if(!e){N.error("Popup blocked. Please allow popups to open the print window.");return}e.document.open(),e.document.write('<!doctype html><html><head><title>Tax and Deductions Report</title></head><body style="font-family:system-ui,sans-serif;padding:32px;text-align:center;color:#475569;">Loading Tax and Deductions Report...</body></html>'),e.document.close();try{const{templateStyles:o,headerHtml:n}=await B(),a=O(o,n,{includeToolbar:!0,autoPrint:!0});e.document.open(),e.document.write(a),e.document.close(),e.focus()}catch{e.close(),N.error("Failed to open print window")}}async function J(){if(!s){N.warning("Please select a Tax / Deduction first");return}try{K(!0);const{templateStyles:e,headerHtml:o}=await B(),n=O(e,o,{includeToolbar:!1,autoPrint:!1}),a=(b?.name||"tax_and_deductions").toLowerCase().replace(/[^a-z0-9]+/g,"_");await rt(n,`${a}_report.pdf`)}catch{}finally{K(!1)}}function Q(){if(!s||!T.length)return;const e=T.map(a=>({Date:_(a.voucher_date),"Voucher No":a.voucher_no||"","Voucher Type":a.voucher_type_code||"","Tax / Deduction":a.tax_name||"",Component:a.component_name||"","Rate (%)":Number(a.rate_percent||0),Account:a.account_code?`${a.account_code} - ${a.account_name}`:a.account_name||"",Description:a.description||a.narration||"","Input / Debit (GH₵)":Number(a.debit||0),"Output / Credit (GH₵)":Number(a.credit||0),"Net (GH₵)":Number(a.net_amount||0)})),o=A.json_to_sheet(e),n=A.book_new();A.book_append_sheet(n,o,"TaxAndDeductions"),ot(n,`tax-and-deductions-${y||"all"}-to-${v||"all"}.xlsx`)}return t.jsxs("div",{className:"card p-5 sm:p-6 shadow-sm w-full finance-mother-section space-y-4",children:[t.jsx("div",{className:"card shadow-sm",children:t.jsx("div",{className:"card-header bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-700 rounded-t-xl px-6 py-4",children:t.jsxs("div",{className:"flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4",children:[t.jsxs("div",{children:[t.jsxs(nt,{to:"/finance?section=Reports%20%26%20Analysis",className:"inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors mb-2",children:[t.jsx(it,{size:14})," Back to Finance"]}),t.jsxs("h1",{className:"text-2xl font-bold flex items-center gap-2",children:[t.jsx(ct,{className:"w-6 h-6"})," Tax and Deductions Report"]}),t.jsx("p",{className:"text-sm mt-0.5 text-slate-500 dark:text-slate-400",children:"Summary and transaction breakdown by tax name, tax component, and reporting period"})]}),t.jsxs("div",{className:"flex flex-wrap gap-2",children:[t.jsx("button",{type:"button",onClick:X,disabled:!s,className:"btn btn-secondary btn-sm",children:"Print"}),t.jsx("button",{type:"button",onClick:J,disabled:!s||G,className:"btn btn-secondary btn-sm",children:G?"Generating PDF...":"PDF"}),t.jsx("button",{type:"button",onClick:Q,disabled:!s||!T.length,className:"btn btn-primary btn-sm",children:"Export Excel"})]})]})})}),!!s&&t.jsxs("div",{className:"grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4",children:[t.jsxs("div",{className:"rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between",children:[t.jsxs("div",{className:"flex items-center justify-between gap-2",children:[t.jsx("span",{className:"text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate",title:j?.component_name||b?.name,children:"Transactions"}),t.jsx("span",{className:"w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0",children:t.jsx(mt,{size:18})})]}),t.jsx("div",{className:"text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-2",children:r.transaction_count}),t.jsx("div",{className:"text-xs text-slate-400 mt-2 truncate",title:b?.name,children:j?`${b?.name} • ${j.component_name}`:b?.name||"Selected tax"})]}),t.jsxs("div",{className:"rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between",children:[t.jsxs("div",{className:"flex items-center justify-between gap-2",children:[t.jsx("span",{className:"text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider",children:"Output / Collected"}),t.jsx("span",{className:"w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0",children:t.jsx(pt,{size:18})})]}),t.jsx("div",{className:"text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-2",children:p(r.total_credit)}),t.jsx("div",{className:"text-xs text-slate-400 mt-2",children:"Total credit postings"})]}),t.jsxs("div",{className:"rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between",children:[t.jsxs("div",{className:"flex items-center justify-between gap-2",children:[t.jsx("span",{className:"text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider",children:"Input / Paid"}),t.jsx("span",{className:"w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0",children:t.jsx(xt,{size:18})})]}),t.jsx("div",{className:"text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-2",children:p(r.total_debit)}),t.jsx("div",{className:"text-xs text-slate-400 mt-2",children:"Total debit postings"})]}),t.jsxs("div",{className:`rounded-2xl p-5 shadow-sm flex flex-col justify-between text-white ${r.net_payable>=0?"bg-gradient-to-br from-emerald-500 to-emerald-600":"bg-gradient-to-br from-rose-500 to-rose-700"}`,children:[t.jsxs("div",{className:"flex items-center justify-between gap-2",children:[t.jsx("span",{className:"text-xs font-bold text-white/85 uppercase tracking-wider",children:"Net Tax Balance"}),t.jsx("span",{className:"w-9 h-9 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0",children:t.jsx(bt,{size:18})})]}),t.jsx("div",{className:"text-2xl font-extrabold text-white mt-2",children:p(r.net_payable)}),t.jsx("div",{className:"text-xs font-bold uppercase tracking-wider text-white/90 mt-2",children:r.net_payable>=0?"NET PAYABLE":"NET CLAIMABLE"})]})]}),t.jsx("div",{className:"card p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800",children:t.jsxs("div",{className:"grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end",children:[t.jsxs("div",{children:[t.jsx("label",{className:"label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block",children:"Tax / Deduction"}),t.jsxs("select",{className:"input w-full text-sm",value:s,onChange:e=>{V(e.target.value),H("")},children:[t.jsx("option",{value:"",children:"-- Select Tax / Deduction --"}),P.map(e=>t.jsx("option",{value:e.id,children:e.name},e.id))]})]}),t.jsxs("div",{children:[t.jsx("label",{className:"label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block",children:"Tax Component"}),t.jsxs("select",{className:"input w-full text-sm",value:w,onChange:e=>H(e.target.value),disabled:!s||$.length===0,children:[t.jsx("option",{value:"",children:"All Components"}),$.map(e=>t.jsxs("option",{value:e.id,children:[e.component_name,Number(e.rate_percent||0)>0?` (${Number(e.rate_percent)}%)`:""]},e.id))]})]}),t.jsxs("div",{children:[t.jsx("label",{className:"label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block",children:"From Date"}),t.jsx(M,{className:"input w-full text-sm",type:"date",value:y,onChange:e=>U(e.target.value)})]}),t.jsxs("div",{children:[t.jsx("label",{className:"label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block",children:"To Date"}),t.jsx(M,{className:"input w-full text-sm",type:"date",value:v,onChange:e=>Y(e.target.value)})]}),t.jsxs("div",{children:[t.jsx("label",{className:"label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block",children:"Search"}),t.jsxs("div",{className:"relative",children:[t.jsx(ht,{size:14,className:"absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"}),t.jsx("input",{type:"text",className:"input w-full pl-9 text-sm",placeholder:"Voucher, ref, description...",value:C,onChange:e=>W(e.target.value),disabled:!s})]})]})]})}),s?t.jsx("div",{className:"card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden",children:t.jsx("div",{className:"overflow-x-auto",children:t.jsxs("table",{className:"table w-full text-xs",children:[t.jsx("thead",{children:t.jsxs("tr",{className:"bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700",children:[t.jsx(g,{label:"Date",sortKey:"voucher_date",currentKey:h,dir:u,onSort:f}),t.jsx(g,{label:"Voucher No.",sortKey:"voucher_no",currentKey:h,dir:u,onSort:f}),t.jsx(g,{label:"Tax Component",sortKey:"component_name",currentKey:h,dir:u,onSort:f}),t.jsx("th",{className:"py-3 px-3 text-left font-semibold",children:"GL Account"}),t.jsx("th",{className:"py-3 px-3 text-left font-semibold",children:"Description"}),t.jsx(g,{label:"Debit (GH₵)",sortKey:"debit",currentKey:h,dir:u,onSort:f,align:"right"}),t.jsx(g,{label:"Credit (GH₵)",sortKey:"credit",currentKey:h,dir:u,onSort:f,align:"right"}),t.jsx(g,{label:"Net (GH₵)",sortKey:"net_amount",currentKey:h,dir:u,onSort:f,align:"right"})]})}),t.jsx("tbody",{className:"divide-y divide-slate-100 dark:divide-slate-800",children:q?t.jsx("tr",{children:t.jsxs("td",{colSpan:8,className:"text-center py-12 text-slate-400",children:[t.jsx(ut,{size:20,className:"animate-spin mx-auto mb-2 text-brand-700"}),"Loading transactions..."]})}):x.length===0?t.jsx("tr",{children:t.jsx("td",{colSpan:8,className:"text-center py-12 text-slate-400",children:"No transactions found for the selected filters."})}):x.map(e=>t.jsxs("tr",{className:"hover:bg-slate-50 dark:hover:bg-slate-800/40",children:[t.jsx("td",{className:"py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300",children:_(e.voucher_date)}),t.jsxs("td",{className:"py-3 px-3 whitespace-nowrap",children:[t.jsx("span",{className:"font-mono font-semibold text-brand-900 dark:text-brand-400 block",children:e.voucher_no}),e.voucher_type_code&&t.jsx("span",{className:"text-[10px] text-slate-400",children:e.voucher_type_code})]}),t.jsxs("td",{className:"py-3 px-3",children:[t.jsx("span",{className:"font-semibold text-slate-800 dark:text-slate-200 block",children:e.component_name||e.tax_name||"—"}),Number(e.rate_percent||0)>0&&t.jsxs("span",{className:"text-[10px] text-slate-400",children:[Number(e.rate_percent),"%"]})]}),t.jsxs("td",{className:"py-3 px-3",children:[t.jsx("span",{className:"text-slate-700 dark:text-slate-300 block",children:e.account_name||"—"}),e.account_code&&t.jsx("span",{className:"font-mono text-[10px] text-slate-400",children:e.account_code})]}),t.jsx("td",{className:"py-3 px-3 max-w-[260px]",children:t.jsx("span",{className:"text-slate-700 dark:text-slate-300 line-clamp-2",title:e.description||e.narration,children:e.description||e.narration||"—"})}),t.jsx("td",{className:"py-3 px-3 text-right font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap",children:Number(e.debit||0)>0?p(e.debit):"—"}),t.jsx("td",{className:"py-3 px-3 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap",children:Number(e.credit||0)>0?p(e.credit):"—"}),t.jsx("td",{className:"py-3 px-3 text-right font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap",children:p(e.net_amount)})]},e.line_id))}),x.length>0&&t.jsx("tfoot",{children:t.jsxs("tr",{className:"bg-slate-50 dark:bg-slate-800/70 border-t-2 border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100",children:[t.jsxs("td",{colSpan:5,className:"py-3 px-3 text-right uppercase tracking-wider text-[11px] text-slate-600 dark:text-slate-300",children:["Totals (",x.length," transactions)"]}),t.jsx("td",{className:"py-3 px-3 text-right font-mono whitespace-nowrap",children:p(r.total_debit)}),t.jsx("td",{className:"py-3 px-3 text-right font-mono text-emerald-700 dark:text-emerald-400 whitespace-nowrap",children:p(r.total_credit)}),t.jsx("td",{className:"py-3 px-3 text-right font-mono whitespace-nowrap",children:p(r.net_payable)})]})})]})})}):t.jsx("div",{className:"card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center text-sm text-slate-500 dark:text-slate-400",children:"Select a Tax / Deduction above to view its summary and transactions."})]})}export{$t as default};
