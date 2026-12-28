import{r as n,B as f,j as e}from"./vendor-core-UQCnUDy0.js";import{b as g}from"./index-fW_ytd8U.js";import{u as I,w as ae}from"./docs-CPHsP4kQ.js";import{renderHtmlToPdf as se,fetchReportHeader as re}from"./pdfUtils-Cbkxrma3.js";import{A as F}from"./AntDateTimeInput-BCuGY0SM.js";import"./antd-C4LIXBO5.js";import"./logo_stanness-Cx54667x.js";function i(l){return Number(l||0).toLocaleString(void 0,{minimumFractionDigits:2,maximumFractionDigits:2})}function d(l){const u=Number(l||0);return Math.abs(u)<.005?"":i(u)}function v(l){if(!l)return"—";const u=String(l).slice(0,10),c=u.split("-");return c.length===3?`${c[2]}/${c[1]}/${c[0]}`:u}function b(l){return String(l??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}function pe(){const[l,u]=n.useState([]),[c,M]=n.useState([]),[w,H]=n.useState(null),[m,U]=n.useState(""),[N,z]=n.useState(""),[j,q]=n.useState(""),[p,S]=n.useState(""),[k,C]=n.useState(null),[Y,E]=n.useState(!0),[G,$]=n.useState(!1),[D,L]=n.useState(!1);n.useEffect(()=>{(async()=>{try{E(!0);const[t,r,s]=await Promise.allSettled([g.get("/finance/bank-accounts"),g.get("/finance/bank-reconciliations"),g.get("/admin/companies/current")]),o=t.status==="fulfilled"?t.value.data?.items||[]:[],h=r.status==="fulfilled"?r.value.data?.items||[]:[];u(o),M(h),s.status==="fulfilled"&&H(s.value.data?.item||s.value.data?.data||null)}catch(t){f.error(t?.response?.data?.message||"Failed to load bank reconciliation data")}finally{E(!1)}})()},[]);const x=n.useMemo(()=>m?(c||[]).filter(t=>{if(String(t.bank_account_id)!==String(m))return!1;const r=String(t.statement_from||"").slice(0,10),s=String(t.statement_to||"").slice(0,10);return!(N&&s&&s<N||j&&r&&r>j)}):[],[c,m,N,j]);n.useEffect(()=>{if(x.length===0){S(""),C(null);return}x.some(r=>String(r.id)===String(p))||S(String(x[0].id))},[x,p]),n.useEffect(()=>{if(!p){C(null);return}let t=!1;return(async()=>{try{$(!0);const r=await g.get(`/finance/bank-reconciliations/${p}/dashboard`);t||C(r.data||null)}catch(r){t||(C(null),f.error(r?.response?.data?.message||"Failed to load reconciliation summary"))}finally{t||$(!1)}})(),()=>{t=!0}},[p]);const P=n.useMemo(()=>c.find(t=>String(t.id)===String(p))||null,[c,p]),y=n.useMemo(()=>l.find(t=>String(t.id)===String(m))||null,[l,m]),a=n.useMemo(()=>{const t=k?.balances;if(!t)return null;const r=Number(t.erpLedgerClosingBalance||0),s=Number(t.unrecordedBankCredits||0),o=Number(t.unrecordedBankDebits||0),h=0,R=Number(t.adjustedBookBalance||0),K=Number(t.statementClosingBalance||0),Q=Number(t.depositsInTransit||0),X=Number(t.outstandingPayments||0),Z=0,ee=Number(t.adjustedBankBalance||0),te=Number(t.finalReconciliationDifference||0),O=!!t.isReconciled;return{currencyCode:t.currencyCode||"GHS",cashBookClosing:r,bankCreditsNotInCashBook:s,bankDebitsNotInCashBook:o,cashBookErrors:h,adjustedCashBookBalance:R,bankStatementClosing:K,depositsInTransit:Q,unpresentedPayments:X,bankStatementErrors:Z,adjustedBankBalance:ee,difference:te,isReconciled:O,statusLabel:O?"RECONCILED":"NOT RECONCILED"}},[k]),A=n.useMemo(()=>{const t=k?.header;return t?`${t.account_number?`${t.account_number} - `:""}${t.bank_account_name||""}${t.currency_code?` (${t.currency_code})`:""}`:y?`${y.account_number?`${y.account_number} - `:""}${y.name}`:""},[k,y]),B=n.useMemo(()=>{const t=k?.header||P;return t?`${v(t.statement_from)} — ${v(t.statement_to)}`:""},[k,P]);async function T(){let t="",r="";try{const s=await g.post("/documents/general-template/preview",{format:"html",feature_name:"bank-reconciliation-summary-report"}),o=String(s.data||"").trim();o&&(t=(o.match(/<style[^>]*>[\s\S]*?<\/style>/gi)||[]).join(`
`).replace(/(?:\.page-wrap|\.doc|html|body)\s*\{[^}]*?(min-)?height\s*:\s*\d+(?:\.\d+)?(?:cm|mm|in|pt|px|vh)[^}]*?\}/gi,h=>h.replace(/(min-)?height\s*:\s*\d+(?:\.\d+)?(?:cm|mm|in|pt|px|vh)\s*;?\s*/gi,"").replace(/overflow\s*:\s*hidden\s*;?\s*/gi,"overflow: visible;").replace(/,\s*\}/g,"}").replace(/\{\s*\}/g,"")),r=(o.match(/<body[^>]*>([\s\S]*?)<\/body>/i)||[])[1]||o)}catch{}if(!r)try{const s=await re(g),o=[s.companyPhone,s.companyEmail,s.companyWebsite].filter(Boolean);r=`
          <div class="fallback-header">
            <div>
              <div class="fallback-company-name">${b(s.companyName||w?.company_name||w?.name||"OmniSuite ERP")}</div>
              ${s.companyAddress?`<div class="fallback-company-meta">${b(s.companyAddress)}</div>`:""}
              ${o.length?`<div class="fallback-company-meta">${b(o.join(" | "))}</div>`:""}
            </div>
            ${s.logoUrl?`<img src="${b(s.logoUrl)}" alt="Company Logo" />`:""}
          </div>
        `}catch{const s=w?.company_name||w?.name||"OmniSuite ERP";r=`
          <div class="fallback-header">
            <div class="fallback-company-name">${b(s)}</div>
          </div>
        `}return{templateStyles:t,headerHtml:r}}function _(t="",r="",{includeToolbar:s=!0,autoPrint:o=!1}={}){if(!a)return"";const h=s?`
  <div class="print-toolbar no-print">
    <button type="button" class="primary" onclick="window.print()">Print</button>
    <button type="button" onclick="window.close()">Close</button>
  </div>`:"",R=o?`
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
  <title>Reconciliation Summary Report</title>
  ${t}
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
      font-size: 12.5px;
    }
    .doc-container {
      width: 100%;
      max-width: 820px;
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
      margin-bottom: 16px;
    }
    .report-title {
      font-size: 16px;
      font-weight: 700;
      color: #0e3646;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      margin: 0 0 3px;
    }
    .report-meta {
      font-size: 12px;
      color: #475569;
    }
    .sec-banner {
      display: inline-block;
      background: #0e3646;
      color: #ffffff;
      font-weight: 700;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      padding: 6px 24px;
      margin-bottom: 14px;
    }
    table.recon-table {
      width: 100%;
      border-collapse: collapse;
    }
    table.recon-table td {
      padding: 7px 10px;
      font-size: 12.5px;
      vertical-align: middle;
    }
    table.recon-table td.label-cell {
      width: 72%;
      border-bottom: 1px solid #e2e8f0;
    }
    table.recon-table td.val-cell {
      width: 28%;
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      border: 1px solid #cbd5e1;
    }
    table.recon-table td.status-cell {
      width: 28%;
      text-align: left;
      font-weight: 700;
      border: 1px solid #cbd5e1;
    }
    table.recon-table tr.spacer td {
      height: 16px;
      border: none;
      padding: 0;
    }
    table.recon-table tr.adjusted-row td {
      background: #e2efda;
      font-weight: 700;
      color: #0f172a;
    }
    table.recon-table tr.result-row td {
      background: #fce4d6;
      font-weight: 700;
      color: #0f172a;
    }
    .neg {
      color: #dc2626;
    }
    @media print {
      .no-print { display: none !important; }
      .doc-container { max-width: 100%; padding: 8px 12px; }
      .sec-banner, table.recon-table tr.adjusted-row td, table.recon-table tr.result-row td, img, svg {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
    }
  </style>
</head>
<body>
  <div class="doc-container">
    ${h}
    ${r?`<div class="tpl-header-wrap">${r}</div>`:""}
    <div class="report-title-block">
      <div class="report-title">Bank Reconciliation Summary Report</div>
      <div class="report-meta">${b(A)}${B?` &nbsp;|&nbsp; Period: ${b(B)}`:""}</div>
    </div>

    <div class="sec-banner">RECONCILIATION SUMMARY</div>

    <table class="recon-table">
      <tbody>
        <tr>
          <td class="label-cell">Closing balance as per Cash Book</td>
          <td class="val-cell">${i(a.cashBookClosing)}</td>
        </tr>
        <tr>
          <td class="label-cell">Add: Bank statement credits not in Cash Book</td>
          <td class="val-cell">${d(a.bankCreditsNotInCashBook)}</td>
        </tr>
        <tr>
          <td class="label-cell">Less: Bank statement debits not in Cash Book</td>
          <td class="val-cell ${a.bankDebitsNotInCashBook>0?"neg":""}">${d(a.bankDebitsNotInCashBook)}</td>
        </tr>
        <tr>
          <td class="label-cell">Add/Less: Cash Book errors/adjustments</td>
          <td class="val-cell">${d(a.cashBookErrors)}</td>
        </tr>
        <tr class="adjusted-row">
          <td class="label-cell">Adjusted Cash Book / Reconciled Balance</td>
          <td class="val-cell">${i(a.adjustedCashBookBalance)}</td>
        </tr>

        <tr class="spacer"><td colspan="2"></td></tr>

        <tr>
          <td class="label-cell">Closing balance as per Bank Statement</td>
          <td class="val-cell">${i(a.bankStatementClosing)}</td>
        </tr>
        <tr>
          <td class="label-cell">Add: Deposits/Credits in Transit</td>
          <td class="val-cell">${d(a.depositsInTransit)}</td>
        </tr>
        <tr>
          <td class="label-cell">Less: Unpresented Cheques/Payments</td>
          <td class="val-cell ${a.unpresentedPayments>0?"neg":""}">${d(a.unpresentedPayments)}</td>
        </tr>
        <tr>
          <td class="label-cell">Add/Less: Bank Statement Errors</td>
          <td class="val-cell">${d(a.bankStatementErrors)}</td>
        </tr>
        <tr class="adjusted-row">
          <td class="label-cell">Adjusted Bank Statement / Reconciled Balance</td>
          <td class="val-cell">${i(a.adjustedBankBalance)}</td>
        </tr>

        <tr class="spacer"><td colspan="2"></td></tr>

        <tr class="result-row">
          <td class="label-cell">RECONCILIATION DIFFERENCE</td>
          <td class="val-cell ${a.isReconciled?"":"neg"}">${i(a.difference)}</td>
        </tr>
        <tr class="result-row">
          <td class="label-cell">RECONCILIATION STATUS</td>
          <td class="status-cell ${a.isReconciled?"":"neg"}">${b(a.statusLabel)}</td>
        </tr>
      </tbody>
    </table>
  </div>
  ${R}
</body>
</html>`}async function V(){if(!a){f.warning("Please select a bank account and reconciliation period");return}const t=window.open("","_blank");if(!t){f.error("Popup blocked. Please allow popups to open the print window.");return}t.document.open(),t.document.write('<!doctype html><html><head><title>Reconciliation Summary Report</title></head><body style="font-family:system-ui,sans-serif;padding:32px;text-align:center;color:#475569;">Loading Reconciliation Summary Report...</body></html>'),t.document.close();try{const{templateStyles:r,headerHtml:s}=await T(),o=_(r,s,{includeToolbar:!0,autoPrint:!0});t.document.open(),t.document.write(o),t.document.close(),t.focus()}catch{t.close(),f.error("Failed to open print window")}}async function W(){if(!a){f.warning("Please select a bank account and reconciliation period");return}try{L(!0);const{templateStyles:t,headerHtml:r}=await T(),s=_(t,r,{includeToolbar:!1,autoPrint:!1});await se(s,"bank_reconciliation_summary.pdf")}catch{}finally{L(!1)}}function J(){if(!a){f.warning("Please select a bank account and reconciliation period");return}const t=[{Description:"Bank Account",Amount:A},{Description:"Period",Amount:B},{Description:"Currency",Amount:a.currencyCode},{},{Description:"RECONCILIATION SUMMARY",Amount:""},{Description:"Closing balance as per Cash Book",Amount:a.cashBookClosing},{Description:"Add: Bank statement credits not in Cash Book",Amount:a.bankCreditsNotInCashBook||""},{Description:"Less: Bank statement debits not in Cash Book",Amount:a.bankDebitsNotInCashBook||""},{Description:"Add/Less: Cash Book errors/adjustments",Amount:a.cashBookErrors||""},{Description:"Adjusted Cash Book / Reconciled Balance",Amount:a.adjustedCashBookBalance},{},{Description:"Closing balance as per Bank Statement",Amount:a.bankStatementClosing},{Description:"Add: Deposits/Credits in Transit",Amount:a.depositsInTransit||""},{Description:"Less: Unpresented Cheques/Payments",Amount:a.unpresentedPayments||""},{Description:"Add/Less: Bank Statement Errors",Amount:a.bankStatementErrors||""},{Description:"Adjusted Bank Statement / Reconciled Balance",Amount:a.adjustedBankBalance},{},{Description:"RECONCILIATION DIFFERENCE",Amount:a.difference},{Description:"RECONCILIATION STATUS",Amount:a.statusLabel}],r=I.json_to_sheet(t),s=I.book_new();I.book_append_sheet(s,r,"Reconciliation Summary"),ae(s,"bank_reconciliation_summary.xlsx")}return e.jsx("div",{className:"w-full !shadow-none [&_*]:!shadow-none",children:e.jsxs("div",{className:"card p-6 space-y-5 !shadow-none border border-slate-200 dark:border-slate-700",children:[e.jsxs("div",{className:"flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700",children:[e.jsxs("div",{className:"flex items-center gap-3",children:[e.jsx("button",{type:"button",onClick:()=>window.history.back(),className:"btn btn-secondary inline-flex items-center gap-1.5",children:"← Back"}),e.jsxs("div",{children:[e.jsx("h1",{className:"text-2xl font-bold text-slate-900 dark:text-slate-100",children:"Bank Reconciliation Summary Report"}),e.jsx("p",{className:"text-xs text-slate-500 dark:text-slate-400 mt-0.5",children:"Cash Book and Bank Statement reconciliation summary by account and period"})]})]}),e.jsxs("div",{className:"flex flex-wrap gap-2",children:[e.jsx("button",{type:"button",onClick:V,disabled:!a,className:"btn btn-secondary btn-sm",children:"Print"}),e.jsx("button",{type:"button",onClick:W,disabled:!a||D,className:"btn btn-secondary btn-sm",children:D?"Generating PDF...":"PDF"}),e.jsx("button",{type:"button",onClick:J,disabled:!a,className:"btn btn-primary btn-sm",children:"Export Excel"})]})]}),e.jsx("div",{className:"rounded-lg border border-slate-200 dark:border-slate-700 p-4",children:e.jsxs("div",{className:"grid grid-cols-1 md:grid-cols-4 gap-4 items-end",children:[e.jsxs("div",{className:"form-control",children:[e.jsx("label",{className:"label text-xs font-semibold text-slate-500 uppercase",children:"Bank Account"}),e.jsxs("select",{className:"select select-bordered w-full",value:m,onChange:t=>U(t.target.value),children:[e.jsx("option",{value:"",children:"-- Select Bank Account --"}),l.map(t=>e.jsxs("option",{value:t.id,children:[t.name," ",t.account_number?`(${t.account_number})`:""]},t.id))]})]}),e.jsxs("div",{className:"form-control",children:[e.jsx("label",{className:"label text-xs font-semibold text-slate-500 uppercase",children:"Period From"}),e.jsx(F,{type:"date",className:"input input-bordered w-full",value:N,onChange:t=>z(t.target.value)})]}),e.jsxs("div",{className:"form-control",children:[e.jsx("label",{className:"label text-xs font-semibold text-slate-500 uppercase",children:"Period To"}),e.jsx(F,{type:"date",className:"input input-bordered w-full",value:j,onChange:t=>q(t.target.value)})]}),e.jsxs("div",{className:"form-control",children:[e.jsx("label",{className:"label text-xs font-semibold text-slate-500 uppercase",children:"Reconciliation Period"}),e.jsx("select",{className:"select select-bordered w-full",value:p,onChange:t=>S(t.target.value),disabled:!m||x.length===0,children:m?x.length===0?e.jsx("option",{value:"",children:"No matching periods"}):x.map(t=>e.jsxs("option",{value:t.id,children:[v(t.statement_from)," — ",v(t.statement_to),t.status?` [${t.status}]`:""]},t.id)):e.jsx("option",{value:"",children:"-- Select Bank Account First --"})})]})]})}),m?Y||G?e.jsx("div",{className:"rounded-lg border border-slate-200 dark:border-slate-700 text-center py-12 text-slate-500 text-sm",children:"Loading reconciliation summary..."}):a?e.jsxs("div",{className:"space-y-4",children:[e.jsxs("div",{className:"flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 pb-2 border-b border-slate-200 dark:border-slate-700",children:[e.jsx("div",{className:"font-semibold text-sm text-slate-900 dark:text-slate-100",children:A}),e.jsxs("div",{className:"flex items-center gap-4",children:[e.jsxs("span",{children:[e.jsx("span",{className:"font-semibold",children:"Period:"})," ",B]}),e.jsxs("span",{children:[e.jsx("span",{className:"font-semibold",children:"Currency:"})," ",a.currencyCode]})]})]}),e.jsx("div",{children:e.jsx("div",{className:"inline-block bg-[#0E3646] text-white font-bold text-xs uppercase tracking-wider px-8 py-2",children:"RECONCILIATION SUMMARY"})}),e.jsx("div",{className:"overflow-x-auto",children:e.jsx("table",{className:"w-full border-collapse text-sm",children:e.jsxs("tbody",{children:[e.jsxs("tr",{className:"border-b border-slate-200 dark:border-slate-700",children:[e.jsx("td",{className:"py-2 px-2 text-slate-800 dark:text-slate-200 w-[74%]",children:"Closing balance as per Cash Book"}),e.jsx("td",{className:"py-2 px-3 text-right tabular-nums text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 w-[26%] whitespace-nowrap",children:i(a.cashBookClosing)})]}),e.jsxs("tr",{className:"border-b border-slate-200 dark:border-slate-700",children:[e.jsx("td",{className:"py-2 px-2 text-slate-800 dark:text-slate-200",children:"Add: Bank statement credits not in Cash Book"}),e.jsx("td",{className:"py-2 px-3 text-right tabular-nums text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 whitespace-nowrap",children:d(a.bankCreditsNotInCashBook)})]}),e.jsxs("tr",{className:"border-b border-slate-200 dark:border-slate-700",children:[e.jsx("td",{className:"py-2 px-2 text-slate-800 dark:text-slate-200",children:"Less: Bank statement debits not in Cash Book"}),e.jsx("td",{className:`py-2 px-3 text-right tabular-nums border border-slate-300 dark:border-slate-600 whitespace-nowrap ${a.bankDebitsNotInCashBook>0?"text-red-600 dark:text-red-400":"text-slate-900 dark:text-slate-100"}`,children:d(a.bankDebitsNotInCashBook)})]}),e.jsxs("tr",{className:"border-b border-slate-200 dark:border-slate-700",children:[e.jsx("td",{className:"py-2 px-2 text-slate-800 dark:text-slate-200",children:"Add/Less: Cash Book errors/adjustments"}),e.jsx("td",{className:"py-2 px-3 text-right tabular-nums text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 whitespace-nowrap",children:d(a.cashBookErrors)})]}),e.jsxs("tr",{className:"bg-[#E2EFDA] dark:bg-emerald-950/50 font-bold",children:[e.jsx("td",{className:"py-2 px-2 text-slate-900 dark:text-slate-100",children:"Adjusted Cash Book / Reconciled Balance"}),e.jsx("td",{className:"py-2 px-3 text-right tabular-nums text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 whitespace-nowrap",children:i(a.adjustedCashBookBalance)})]}),e.jsx("tr",{children:e.jsx("td",{colSpan:2,className:"h-5"})}),e.jsxs("tr",{className:"border-b border-slate-200 dark:border-slate-700",children:[e.jsx("td",{className:"py-2 px-2 text-slate-800 dark:text-slate-200",children:"Closing balance as per Bank Statement"}),e.jsx("td",{className:"py-2 px-3 text-right tabular-nums text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 whitespace-nowrap",children:i(a.bankStatementClosing)})]}),e.jsxs("tr",{className:"border-b border-slate-200 dark:border-slate-700",children:[e.jsx("td",{className:"py-2 px-2 text-slate-800 dark:text-slate-200",children:"Add: Deposits/Credits in Transit"}),e.jsx("td",{className:"py-2 px-3 text-right tabular-nums text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 whitespace-nowrap",children:d(a.depositsInTransit)})]}),e.jsxs("tr",{className:"border-b border-slate-200 dark:border-slate-700",children:[e.jsx("td",{className:"py-2 px-2 text-slate-800 dark:text-slate-200",children:"Less: Unpresented Cheques/Payments"}),e.jsx("td",{className:`py-2 px-3 text-right tabular-nums border border-slate-300 dark:border-slate-600 whitespace-nowrap ${a.unpresentedPayments>0?"text-red-600 dark:text-red-400":"text-slate-900 dark:text-slate-100"}`,children:d(a.unpresentedPayments)})]}),e.jsxs("tr",{className:"border-b border-slate-200 dark:border-slate-700",children:[e.jsx("td",{className:"py-2 px-2 text-slate-800 dark:text-slate-200",children:"Add/Less: Bank Statement Errors"}),e.jsx("td",{className:"py-2 px-3 text-right tabular-nums text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 whitespace-nowrap",children:d(a.bankStatementErrors)})]}),e.jsxs("tr",{className:"bg-[#E2EFDA] dark:bg-emerald-950/50 font-bold",children:[e.jsx("td",{className:"py-2 px-2 text-slate-900 dark:text-slate-100",children:"Adjusted Bank Statement / Reconciled Balance"}),e.jsx("td",{className:"py-2 px-3 text-right tabular-nums text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 whitespace-nowrap",children:i(a.adjustedBankBalance)})]}),e.jsx("tr",{children:e.jsx("td",{colSpan:2,className:"h-5"})}),e.jsxs("tr",{className:"bg-[#FCE4D6] dark:bg-orange-950/40 font-bold",children:[e.jsx("td",{className:"py-2 px-2 text-slate-900 dark:text-slate-100 uppercase",children:"RECONCILIATION DIFFERENCE"}),e.jsx("td",{className:`py-2 px-3 text-right tabular-nums border border-slate-300 dark:border-slate-600 whitespace-nowrap ${a.isReconciled?"text-slate-900 dark:text-slate-100":"text-red-600 dark:text-red-400"}`,children:i(a.difference)})]}),e.jsxs("tr",{className:"bg-[#FCE4D6] dark:bg-orange-950/40 font-bold",children:[e.jsx("td",{className:"py-2 px-2 text-slate-900 dark:text-slate-100 uppercase",children:"RECONCILIATION STATUS"}),e.jsx("td",{className:`py-2 px-3 text-left border border-slate-300 dark:border-slate-600 whitespace-nowrap ${a.isReconciled?"text-slate-900 dark:text-slate-100":"text-red-600 dark:text-red-400"}`,children:a.statusLabel})]})]})})})]}):e.jsx("div",{className:"rounded-lg border border-slate-200 dark:border-slate-700 text-center py-12 text-slate-500 text-sm",children:"No bank reconciliation found for the selected account and period."}):e.jsx("div",{className:"rounded-lg border border-slate-200 dark:border-slate-700 text-center py-12 text-slate-500 text-sm",children:"Select a bank account above to view the Bank Reconciliation Summary Report."})]})})}export{pe as default};
