import{r as m,B as g,j as t}from"./vendor-core-BO_I3uC4.js";import{b as k}from"./index-Cy007fig.js";import{u as D,w as Q}from"./docs-DlW-qMC4.js";import{renderHtmlToPdf as X,fetchReportHeader as Z}from"./pdfUtils-C8UjSg1n.js";import{A as M}from"./AntDateTimeInput-BX3Nru9k.js";import"./antd-CZlgJN0I.js";import"./logo_stanness-Cx54667x.js";function d(h){return Number(h||0).toLocaleString(void 0,{minimumFractionDigits:2,maximumFractionDigits:2})}function N(h){if(!h)return"—";const v=String(h).slice(0,10),u=v.split("-");return u.length===3?`${u[2]}/${u[1]}/${u[0]}`:v}function c(h){return String(h??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}function ct(){const[h,v]=m.useState([]),[u,I]=m.useState(0),[O,U]=m.useState(!1),[A,G]=m.useState([]),[a,y]=m.useState({bankAccountId:"",from:new Date(new Date().getFullYear(),new Date().getMonth(),1).toISOString().slice(0,10),to:new Date().toISOString().slice(0,10),reconciled:"both"}),[w,W]=m.useState(null),[z,H]=m.useState(!1);m.useEffect(()=>{(async()=>{try{const e=await k.get("/finance/bank-accounts");G(e.data?.items||[])}catch{g.error("Failed to load bank accounts")}try{const e=await k.get("/admin/companies/current");W(e.data?.item||e.data?.data||null)}catch{}})()},[]),m.useEffect(()=>{a.bankAccountId?Y():(v([]),I(0))},[a]);async function Y(){if(a.bankAccountId)try{U(!0);const[e,n]=await Promise.all([k.get("/finance/reports/bank-reconciliation",{params:a}),k.get("/finance/bank-reconciliations/erp-opening-balance",{params:{bankAccountId:a.bankAccountId,statementFrom:a.from,statementTo:a.to}}).catch(()=>null)]);v(e.data?.items||[]),I(Number(n?.data?.erpClosingBalance??0))}catch(e){g.error(e?.response?.data?.message||"Failed to load report")}finally{U(!1)}}const p=m.useMemo(()=>A.find(e=>String(e.id)===String(a.bankAccountId))||null,[A,a.bankAccountId]),b=p?.currency_code||"GHS",r=m.useMemo(()=>{const e=[],n=[],o=[],l=[];for(const s of h||[]){const _=Number(s.debit||0),S=Number(s.credit||0),V=Number(s.is_reconciled)===1||String(s.status||"").toLowerCase()==="reconciled";if(_>0){const j={voucher_no:s.voucher_no||"—",date:N(s.voucher_date),description:s.narration||"—",account:s.offset_account_name||"—",amount:_};V?e.push(j):l.push(j)}if(S>0){const j={voucher_no:s.voucher_no||"—",date:N(s.voucher_date),description:s.narration||"—",account:s.offset_account_name||"—",amount:S};V?n.push(j):o.push(j)}}const i=s=>s.reduce((_,S)=>_+Number(S.amount||0),0),x=i(e),B=i(n),R=i(o),$=i(l),f=u+R,C=f-$;return{reconciledReceipts:e,reconciledPayments:n,unreconciledPayments:o,unreconciledReceipts:l,totalReconciledReceipts:x,totalReconciledPayments:B,totalUnreconciledPayments:R,totalUnreconciledReceipts:$,subtotal:f,balancePerBankStatement:C}},[h,u]),P=m.useMemo(()=>{const e=[{key:"reconciled_receipts",group:"reconciled",title:"Reconciled Receipts",rows:r.reconciledReceipts,total:r.totalReconciledReceipts},{key:"reconciled_payments",group:"reconciled",title:"Reconciled Payments",rows:r.reconciledPayments,total:r.totalReconciledPayments},{key:"unreconciled_payments",group:"not_reconciled",title:"Unreconciled Payments",rows:r.unreconciledPayments,total:r.totalUnreconciledPayments},{key:"unreconciled_receipts",group:"not_reconciled",title:"Unreconciled Receipts",rows:r.unreconciledReceipts,total:r.totalUnreconciledReceipts}];return a.reconciled==="reconciled"?e.filter(n=>n.group==="reconciled"):a.reconciled==="not_reconciled"?e.filter(n=>n.group==="not_reconciled"):e},[r,a.reconciled]);function E(e="",n="",{includeToolbar:o=!0,autoPrint:l=!1}={}){const i=p?`${p.account_number?`${p.account_number} - `:""}${p.name}${p.currency_code?` ${p.currency_code}`:""}`:"Bank Account",x=N(a.to),B=P.map(f=>{if(f.rows.length===0)return`
            <div class="sec-wrap">
              <div class="sec-bar">${c(f.title)}</div>
              <div class="empty-bar">No transactions found</div>
            </div>
          `;const C=f.rows.map(s=>`
              <tr>
                <td>${c(s.voucher_no)}</td>
                <td>${c(s.date)}</td>
                <td>${c(s.description)}</td>
                <td>${c(s.account)}</td>
                <td class="num">${d(s.amount)}</td>
              </tr>
            `).join("");return`
          <div class="sec-wrap">
            <div class="sec-bar">${c(f.title)}</div>
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width:16%">Voucher No</th>
                  <th style="width:13%">Date</th>
                  <th style="width:33%">Description</th>
                  <th style="width:23%">Account</th>
                  <th class="num" style="width:15%">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${C}
              </tbody>
              <tfoot>
                <tr class="total-row">
                  <td colspan="4" class="num">Total:</td>
                  <td class="num">${d(f.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        `}).join(""),R=o?`
  <div class="print-toolbar no-print">
    <button type="button" class="primary" onclick="window.print()">Print</button>
    <button type="button" onclick="window.close()">Close</button>
  </div>`:"",$=l?`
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
  <title>Reconciliation Report</title>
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
    .bank-heading {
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
      font-size: 11px;
      text-transform: uppercase;
    }
    table.data-table td {
      padding: 6px 8px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
      font-size: 11.5px;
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
    ${R}
    ${n?`<div class="tpl-header-wrap">${n}</div>`:""}
    <div class="report-title-block">
      <div class="report-title">Reconciliation Report</div>
      <div class="stmt-date">Statement Date: ${c(x)}</div>
    </div>
    <div class="bank-heading">${c(i)}</div>
    ${B}
    <div class="summary-wrap">
      <table class="summary-table">
        <tbody>
          <tr>
            <td>Balance per Cashbook on ${c(x)} :</td>
            <td class="num">${c(b)} ${d(u)}</td>
          </tr>
          <tr>
            <td>Add: Unreconciled Payments:</td>
            <td class="num">${c(b)} ${d(r.totalUnreconciledPayments)}</td>
          </tr>
          <tr class="highlight">
            <td>Subtotal:</td>
            <td class="num">${c(b)} ${d(r.subtotal)}</td>
          </tr>
          <tr>
            <td>Less: Unreconciled Receipts:</td>
            <td class="num">${c(b)} ${d(r.totalUnreconciledReceipts)}</td>
          </tr>
          <tr class="highlight">
            <td>Balance per Bank Statement :</td>
            <td class="num">${c(b)} ${d(r.balancePerBankStatement)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
  ${$}
</body>
</html>`}async function F(){let e="",n="";try{const o=await k.post("/documents/general-template/preview",{format:"html",feature_name:"bank-reconciliation-report"}),l=String(o.data||"").trim();l&&(e=(l.match(/<style[^>]*>[\s\S]*?<\/style>/gi)||[]).join(`
`).replace(/(?:\.page-wrap|\.doc|html|body)\s*\{[^}]*?(min-)?height\s*:\s*\d+(?:\.\d+)?(?:cm|mm|in|pt|px|vh)[^}]*?\}/gi,i=>i.replace(/(min-)?height\s*:\s*\d+(?:\.\d+)?(?:cm|mm|in|pt|px|vh)\s*;?\s*/gi,"").replace(/overflow\s*:\s*hidden\s*;?\s*/gi,"overflow: visible;").replace(/,\s*\}/g,"}").replace(/\{\s*\}/g,"")),n=(l.match(/<body[^>]*>([\s\S]*?)<\/body>/i)||[])[1]||l)}catch{}if(!n)try{const o=await Z(k),l=[o.companyPhone,o.companyEmail,o.companyWebsite].filter(Boolean);n=`
          <div class="fallback-header">
            <div>
              <div class="fallback-company-name">${c(o.companyName||w?.company_name||w?.name||"OmniSuite ERP")}</div>
              ${o.companyAddress?`<div class="fallback-company-meta">${c(o.companyAddress)}</div>`:""}
              ${l.length?`<div class="fallback-company-meta">${c(l.join(" | "))}</div>`:""}
            </div>
            ${o.logoUrl?`<img src="${c(o.logoUrl)}" alt="Company Logo" />`:""}
          </div>
        `}catch{const o=w?.company_name||w?.name||"OmniSuite ERP";n=`
          <div class="fallback-header">
            <div class="fallback-company-name">${c(o)}</div>
          </div>
        `}return{templateStyles:e,headerHtml:n}}async function q(){if(!a.bankAccountId){g.warning("Please select a bank account first");return}const e=window.open("","_blank");if(!e){g.error("Popup blocked. Please allow popups to open the print window.");return}e.document.open(),e.document.write('<!doctype html><html><head><title>Reconciliation Report</title></head><body style="font-family:system-ui,sans-serif;padding:32px;text-align:center;color:#475569;">Loading Reconciliation Report...</body></html>'),e.document.close();try{const{templateStyles:n,headerHtml:o}=await F(),l=E(n,o,{includeToolbar:!0,autoPrint:!0});e.document.open(),e.document.write(l),e.document.close(),e.focus()}catch{e.close(),g.error("Failed to open print window")}}async function J(){if(!a.bankAccountId){g.warning("Please select a bank account first");return}try{H(!0);const{templateStyles:e,headerHtml:n}=await F(),o=E(e,n,{includeToolbar:!1,autoPrint:!1});await X(o,"reconciliation_report.pdf")}catch{}finally{H(!1)}}function K(){if(!a.bankAccountId){g.warning("Please select a bank account first");return}const e=[];for(const i of P){if(e.push({Category:i.title,"Voucher No":"",Date:"",Description:"",Account:"",Amount:""}),i.rows.length===0)e.push({Category:"","Voucher No":"No transactions found",Date:"",Description:"",Account:"",Amount:""});else{for(const x of i.rows)e.push({Category:i.title,"Voucher No":x.voucher_no,Date:x.date,Description:x.description,Account:x.account,Amount:Number(x.amount||0)});e.push({Category:"","Voucher No":"",Date:"",Description:"",Account:"Total:",Amount:Number(i.total||0)})}e.push({})}const n=N(a.to);e.push({Category:"Reconciliation Summary","Voucher No":`Balance per Cashbook on ${n}`,Amount:Number(u||0)}),e.push({Category:"","Voucher No":"Add: Unreconciled Payments",Amount:Number(r.totalUnreconciledPayments||0)}),e.push({Category:"","Voucher No":"Subtotal",Amount:Number(r.subtotal||0)}),e.push({Category:"","Voucher No":"Less: Unreconciled Receipts",Amount:Number(r.totalUnreconciledReceipts||0)}),e.push({Category:"","Voucher No":"Balance per Bank Statement",Amount:Number(r.balancePerBankStatement||0)});const o=D.json_to_sheet(e),l=D.book_new();D.book_append_sheet(l,o,"Bank Reconciliation Report"),Q(l,"bank_reconciliation_report.xlsx")}const T=w?.company_name||w?.name||"",L=p?`${p.account_number?`${p.account_number} - `:""}${p.name}${p.currency_code?` ${p.currency_code}`:""}`:"";return t.jsx("div",{className:"w-full !shadow-none [&_*]:!shadow-none",children:t.jsxs("div",{className:"card p-6 space-y-5 !shadow-none border border-slate-200 dark:border-slate-700",children:[t.jsxs("div",{className:"flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700",children:[t.jsxs("div",{className:"flex items-center gap-3",children:[t.jsx("button",{type:"button",onClick:()=>window.history.back(),className:"btn btn-secondary inline-flex items-center gap-1.5",children:"← Back"}),t.jsxs("div",{children:[t.jsx("h1",{className:"text-2xl font-bold text-slate-900 dark:text-slate-100",children:"Bank Reconciliation Report"}),t.jsx("p",{className:"text-xs text-slate-500 dark:text-slate-400 mt-0.5",children:"Categorized receipts, payments, and cashbook reconciliation summary"})]})]}),t.jsxs("div",{className:"flex flex-wrap gap-2",children:[t.jsx("button",{type:"button",onClick:q,disabled:!a.bankAccountId,className:"btn btn-secondary btn-sm",children:"Print"}),t.jsx("button",{type:"button",onClick:J,disabled:!a.bankAccountId||z,className:"btn btn-secondary btn-sm",children:z?"Generating PDF...":"PDF"}),t.jsx("button",{type:"button",onClick:K,disabled:!a.bankAccountId,className:"btn btn-primary btn-sm",children:"Export Excel"})]})]}),t.jsxs("div",{className:"rounded-lg border border-slate-200 dark:border-slate-700 p-4 space-y-4",children:[t.jsxs("div",{className:"grid grid-cols-1 md:grid-cols-3 gap-4 items-end",children:[t.jsxs("div",{className:"form-control",children:[t.jsx("label",{className:"label text-xs font-semibold text-slate-500 uppercase",children:"Bank Account"}),t.jsxs("select",{className:"select select-bordered w-full",value:a.bankAccountId,onChange:e=>y({...a,bankAccountId:e.target.value}),children:[t.jsx("option",{value:"",children:"-- Select Bank --"}),A.map(e=>t.jsxs("option",{value:e.id,children:[e.name," (",e.account_number,")"]},e.id))]})]}),t.jsxs("div",{className:"form-control",children:[t.jsx("label",{className:"label text-xs font-semibold text-slate-500 uppercase",children:"From Date"}),t.jsx(M,{type:"date",className:"input input-bordered w-full",value:a.from,onChange:e=>y({...a,from:e.target.value})})]}),t.jsxs("div",{className:"form-control",children:[t.jsx("label",{className:"label text-xs font-semibold text-slate-500 uppercase",children:"To Date"}),t.jsx(M,{type:"date",className:"input input-bordered w-full",value:a.to,onChange:e=>y({...a,to:e.target.value})})]})]}),t.jsxs("div",{className:"flex flex-wrap gap-6 items-center bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-200 dark:border-slate-700",children:[t.jsx("span",{className:"text-xs font-bold text-slate-500 uppercase",children:"Status Filter:"}),t.jsxs("label",{className:"flex items-center gap-2 cursor-pointer",children:[t.jsx("input",{type:"radio",name:"reconciled",className:"radio radio-primary radio-sm",checked:a.reconciled==="reconciled",onChange:()=>y({...a,reconciled:"reconciled"})}),t.jsx("span",{className:"text-sm font-medium",children:"Reconciled Only"})]}),t.jsxs("label",{className:"flex items-center gap-2 cursor-pointer",children:[t.jsx("input",{type:"radio",name:"reconciled",className:"radio radio-primary radio-sm",checked:a.reconciled==="not_reconciled",onChange:()=>y({...a,reconciled:"not_reconciled"})}),t.jsx("span",{className:"text-sm font-medium",children:"Not Reconciled"})]}),t.jsxs("label",{className:"flex items-center gap-2 cursor-pointer",children:[t.jsx("input",{type:"radio",name:"reconciled",className:"radio radio-primary radio-sm",checked:a.reconciled==="both",onChange:()=>y({...a,reconciled:"both"})}),t.jsx("span",{className:"text-sm font-medium",children:"Both"})]})]})]}),a.bankAccountId?O?t.jsx("div",{className:"rounded-lg border border-slate-200 dark:border-slate-700 text-center py-12 text-slate-500 text-sm",children:"Fetching data..."}):t.jsxs("div",{className:"space-y-5",children:[t.jsxs("div",{className:"text-center pb-3 border-b border-slate-200 dark:border-slate-700",children:[T&&t.jsx("div",{className:"text-base font-bold text-[#0E3646] dark:text-sky-400",children:T}),t.jsx("h2",{className:"text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5",children:"Bank Reconciliation Report"}),t.jsxs("p",{className:"text-xs text-slate-500 dark:text-slate-400 mt-0.5",children:["Statement Date: ",N(a.to)]})]}),L&&t.jsx("div",{className:"text-sm font-bold text-slate-800 dark:text-slate-100",children:L}),P.map(e=>t.jsxs("div",{children:[t.jsx("div",{className:"inline-block bg-[#0E3646] text-white font-semibold text-xs uppercase tracking-wide px-4 py-2 rounded-t-lg",children:e.title}),t.jsx("div",{className:"rounded-b-lg rounded-tr-lg border border-slate-200 dark:border-slate-700 overflow-hidden",children:e.rows.length===0?t.jsx("div",{className:"bg-slate-50 dark:bg-slate-800/40 text-center py-4 text-xs text-slate-500",children:"No transactions found"}):t.jsx("div",{className:"overflow-x-auto",children:t.jsxs("table",{className:"table w-full text-xs",children:[t.jsx("thead",{className:"bg-slate-50 dark:bg-slate-800",children:t.jsxs("tr",{children:[t.jsx("th",{className:"text-left text-xs font-bold uppercase w-[16%]",children:"Voucher No"}),t.jsx("th",{className:"text-left text-xs font-bold uppercase w-[13%]",children:"Date"}),t.jsx("th",{className:"text-left text-xs font-bold uppercase w-[33%]",children:"Description"}),t.jsx("th",{className:"text-left text-xs font-bold uppercase w-[23%]",children:"Account"}),t.jsx("th",{className:"text-right text-xs font-bold uppercase w-[15%]",children:"Amount"})]})}),t.jsx("tbody",{children:e.rows.map((n,o)=>t.jsxs("tr",{children:[t.jsx("td",{className:"font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap",children:n.voucher_no}),t.jsx("td",{className:"text-slate-700 dark:text-slate-300 whitespace-nowrap tabular-nums",children:n.date}),t.jsx("td",{className:"text-slate-700 dark:text-slate-300",children:n.description}),t.jsx("td",{className:"text-slate-700 dark:text-slate-300",children:n.account}),t.jsx("td",{className:"text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap",children:d(n.amount)})]},`${e.key}-${n.voucher_no}-${o}`))}),t.jsx("tfoot",{children:t.jsxs("tr",{className:"bg-slate-100 dark:bg-slate-800 font-bold text-slate-900 dark:text-slate-100",children:[t.jsx("td",{colSpan:4,className:"text-right",children:"Total:"}),t.jsx("td",{className:"text-right tabular-nums whitespace-nowrap",children:d(e.total)})]})})]})})})]},e.key)),t.jsx("div",{className:"pt-2 flex justify-center",children:t.jsx("table",{className:"w-full max-w-md text-xs border border-slate-200 dark:border-slate-700 border-collapse rounded-lg overflow-hidden",children:t.jsxs("tbody",{children:[t.jsxs("tr",{className:"border-b border-slate-200 dark:border-slate-700",children:[t.jsxs("td",{className:"py-2.5 px-3.5 text-slate-700 dark:text-slate-200",children:["Balance per Cashbook on ",N(a.to)," :"]}),t.jsxs("td",{className:"py-2.5 px-3.5 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap",children:[b," ",d(u)]})]}),t.jsxs("tr",{className:"border-b border-slate-200 dark:border-slate-700",children:[t.jsx("td",{className:"py-2.5 px-3.5 text-slate-700 dark:text-slate-200",children:"Add: Unreconciled Payments:"}),t.jsxs("td",{className:"py-2.5 px-3.5 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap",children:[b," ",d(r.totalUnreconciledPayments)]})]}),t.jsxs("tr",{className:"bg-slate-100 dark:bg-slate-800 border-y border-slate-300 dark:border-slate-600 font-bold",children:[t.jsx("td",{className:"py-2.5 px-3.5 text-slate-900 dark:text-slate-100",children:"Subtotal:"}),t.jsxs("td",{className:"py-2.5 px-3.5 text-right tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap",children:[b," ",d(r.subtotal)]})]}),t.jsxs("tr",{className:"border-b border-slate-200 dark:border-slate-700",children:[t.jsx("td",{className:"py-2.5 px-3.5 text-slate-700 dark:text-slate-200",children:"Less: Unreconciled Receipts:"}),t.jsxs("td",{className:"py-2.5 px-3.5 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap",children:[b," ",d(r.totalUnreconciledReceipts)]})]}),t.jsxs("tr",{className:"bg-slate-100 dark:bg-slate-800 border-t border-[#0E3646] dark:border-slate-500 font-bold",children:[t.jsx("td",{className:"py-2.5 px-3.5 text-slate-900 dark:text-slate-100",children:"Balance per Bank Statement :"}),t.jsxs("td",{className:"py-2.5 px-3.5 text-right tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap",children:[b," ",d(r.balancePerBankStatement)]})]})]})})})]}):t.jsx("div",{className:"rounded-lg border border-slate-200 dark:border-slate-700 text-center py-12 text-slate-500 text-sm",children:"Select a bank account above to generate the Bank Reconciliation Report."})]})})}export{ct as default};
