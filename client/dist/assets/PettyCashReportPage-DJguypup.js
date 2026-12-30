import{r as p,B as C,j as t,L as Y}from"./vendor-core-BO_I3uC4.js";import{b as v}from"./index-Cy007fig.js";import{u as R,w as q}from"./docs-DlW-qMC4.js";import{fetchReportHeader as T,renderHtmlToPdf as J}from"./pdfUtils-C8UjSg1n.js";import{A as M}from"./AntDateTimeInput-BX3Nru9k.js";import{b as K}from"./lucide-94I1MG0m.js";import"./antd-CZlgJN0I.js";import"./logo_stanness-Cx54667x.js";function c(f){return Number(f||0).toLocaleString(void 0,{minimumFractionDigits:2,maximumFractionDigits:2})}function m(f){if(!f)return"—";const j=String(f).slice(0,10),b=j.split("-");return b.length===3?`${b[2]}/${b[1]}/${b[0]}`:j}function l(f){return String(f??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}function rt(){const[f,j]=p.useState([]),[b,A]=p.useState([]),[k,U]=p.useState(""),[$,I]=p.useState(!1),[D,P]=p.useState(!1),[L,E]=p.useState({opening_balance:0,total_inflow:0,total_outflow:0,closing_balance:0}),[a,N]=p.useState({accountId:"ALL",from:new Date(new Date().getFullYear(),new Date().getMonth(),1).toISOString().slice(0,10),to:new Date().toISOString().slice(0,10),movement:"both"});p.useEffect(()=>{v.get("/finance/petty-cash/accounts").then(e=>A(e.data?.data||[])).catch(()=>A([])),T(v).then(e=>{e?.companyName&&U(e.companyName)}).catch(()=>{})},[]);const O=p.useCallback(async()=>{try{I(!0);const s=(await v.get("/finance/petty-cash/reports",{params:{report_type:"STATEMENT",account_id:a.accountId!=="ALL"?a.accountId:void 0,start_date:a.from||void 0,end_date:a.to||void 0}})).data?.data||{},o=Array.isArray(s.rows)?s.rows:[];if(j(o),s.summary)E(s.summary);else{const n=Number(s.opening_balance||0),d=o.reduce((h,w)=>h+Number(w.inflow||0),0),g=o.reduce((h,w)=>h+Number(w.outflow||0),0);E({opening_balance:n,total_inflow:d,total_outflow:g,closing_balance:n+d-g})}}catch(e){C.error(e?.response?.data?.message||e?.response?.data?.error||"Failed to load petty cash report")}finally{I(!1)}},[a.accountId,a.from,a.to]);p.useEffect(()=>{O()},[O]);const _=p.useMemo(()=>a.accountId!=="ALL"&&b.find(e=>String(e.account_id)===String(a.accountId))||null,[b,a.accountId]),B=_?`${_.account_code?`${_.account_code} - `:""}${_.account_name}`:"All Petty Cash / Imprest Accounts",u="GHS",i=p.useMemo(()=>{const e=[],s=[];for(const r of f||[]){if(r.status==="REVERSED")continue;const y=r.transaction_type==="FUNDING"||r.transaction_type==="REVERSAL",x=Number(y?r.inflow??r.amount??0:r.outflow??r.amount??0);if(!(x>0))continue;const H={ref_no:r.transaction_no||"—",date:m(r.transaction_date),party:y?r.recipient_name||"Imprest Replenishment":`${r.recipient_name||"—"}${r.department?` (${r.department})`:""}`,description:r.description||"—",account:r.expense_account_name||r.petty_cash_account_name||"—",amount:x};y?e.push(H):s.push(H)}const o=r=>r.reduce((y,x)=>y+Number(x.amount||0),0),n=o(e),d=o(s),g=Number(L.opening_balance||0),h=g+n,w=h-d;return{inflows:e,outflows:s,totalInflows:n,totalOutflows:d,openingBalance:g,subtotal:h,closingBalance:w}},[f,L.opening_balance]),S=p.useMemo(()=>{const e=[{key:"inflows",group:"inflow",title:"Imprest Inflows (Funding & Reversals)",partyLabel:"Source / Funding",rows:i.inflows,total:i.totalInflows},{key:"outflows",group:"outflow",title:"Cash Outflows (Disbursements)",partyLabel:"Recipient / Dept",rows:i.outflows,total:i.totalOutflows}];return a.movement==="inflow"?e.filter(s=>s.group==="inflow"):a.movement==="outflow"?e.filter(s=>s.group==="outflow"):e},[i,a.movement]);async function z(){let e="",s="";try{const o=await v.post("/documents/general-template/preview",{format:"html",feature_name:"petty-cash-report"}),n=String(o.data||"").trim();n&&(e=(n.match(/<style[^>]*>[\s\S]*?<\/style>/gi)||[]).join(`
`).replace(/(?:\.page-wrap|\.doc|html|body)\s*\{[^}]*?(min-)?height\s*:\s*\d+(?:\.\d+)?(?:cm|mm|in|pt|px|vh)[^}]*?\}/gi,d=>d.replace(/(min-)?height\s*:\s*\d+(?:\.\d+)?(?:cm|mm|in|pt|px|vh)\s*;?\s*/gi,"").replace(/overflow\s*:\s*hidden\s*;?\s*/gi,"overflow: visible;").replace(/,\s*\}/g,"}").replace(/\{\s*\}/g,"")),s=(n.match(/<body[^>]*>([\s\S]*?)<\/body>/i)||[])[1]||n)}catch{}if(!s)try{const o=await T(v),n=[o.companyPhone,o.companyEmail,o.companyWebsite].filter(Boolean);s=`
          <div class="fallback-header">
            <div>
              <div class="fallback-company-name">${l(o.companyName||k||"OmniSuite ERP")}</div>
              ${o.companyAddress?`<div class="fallback-company-meta">${l(o.companyAddress)}</div>`:""}
              ${n.length?`<div class="fallback-company-meta">${l(n.join(" | "))}</div>`:""}
            </div>
            ${o.logoUrl?`<img src="${l(o.logoUrl)}" alt="Company Logo" />`:""}
          </div>
        `}catch{s=`
          <div class="fallback-header">
            <div class="fallback-company-name">${l(k||"OmniSuite ERP")}</div>
          </div>
        `}return{templateStyles:e,headerHtml:s}}function F(e="",s="",{includeToolbar:o=!0,autoPrint:n=!1}={}){const d=`${m(a.from)} to ${m(a.to)}`,g=S.map(r=>{if(r.rows.length===0)return`
            <div class="sec-wrap">
              <div class="sec-bar">${l(r.title)}</div>
              <div class="empty-bar">No transactions found</div>
            </div>
          `;const y=r.rows.map(x=>`
              <tr>
                <td>${l(x.ref_no)}</td>
                <td>${l(x.date)}</td>
                <td>${l(x.party)}</td>
                <td>${l(x.description)}</td>
                <td class="num">${c(x.amount)}</td>
              </tr>
            `).join("");return`
          <div class="sec-wrap">
            <div class="sec-bar">${l(r.title)}</div>
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width:16%">Ref No</th>
                  <th style="width:13%">Date</th>
                  <th style="width:23%">${l(r.partyLabel)}</th>
                  <th style="width:33%">Description</th>
                  <th class="num" style="width:15%">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${y}
              </tbody>
              <tfoot>
                <tr class="total-row">
                  <td colspan="4" class="num">Total:</td>
                  <td class="num">${c(r.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        `}).join(""),h=o?`
  <div class="print-toolbar no-print">
    <button type="button" class="primary" onclick="window.print()">Print</button>
    <button type="button" onclick="window.close()">Close</button>
  </div>`:"",w=n?`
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
  <title>Petty Cash Report</title>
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
    .account-heading {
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
    ${h}
    ${s?`<div class="tpl-header-wrap">${s}</div>`:""}
    <div class="report-title-block">
      <div class="report-title">Petty Cash Report</div>
      <div class="stmt-date">Period: ${l(d)}</div>
    </div>
    <div class="account-heading">${l(B)}</div>
    ${g}
    <div class="summary-wrap">
      <table class="summary-table">
        <tbody>
          <tr>
            <td>Opening Balance on ${l(m(a.from))} :</td>
            <td class="num">${l(u)} ${c(i.openingBalance)}</td>
          </tr>
          <tr>
            <td>Add: Imprest Inflows :</td>
            <td class="num">${l(u)} ${c(i.totalInflows)}</td>
          </tr>
          <tr class="highlight">
            <td>Subtotal :</td>
            <td class="num">${l(u)} ${c(i.subtotal)}</td>
          </tr>
          <tr>
            <td>Less: Cash Outflows (Disbursements) :</td>
            <td class="num">${l(u)} ${c(i.totalOutflows)}</td>
          </tr>
          <tr class="highlight">
            <td>Closing Imprest Balance on ${l(m(a.to))} :</td>
            <td class="num">${l(u)} ${c(i.closingBalance)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
  ${w}
</body>
</html>`}async function G(){const e=window.open("","_blank");if(!e){C.error("Popup blocked. Please allow popups to open the print window.");return}e.document.open(),e.document.write('<!doctype html><html><head><title>Petty Cash Report</title></head><body style="font-family:system-ui,sans-serif;padding:32px;text-align:center;color:#475569;">Loading Petty Cash Report...</body></html>'),e.document.close();try{const{templateStyles:s,headerHtml:o}=await z(),n=F(s,o,{includeToolbar:!0,autoPrint:!0});e.document.open(),e.document.write(n),e.document.close(),e.focus()}catch{e.close(),C.error("Failed to open print window")}}async function V(){try{P(!0);const{templateStyles:e,headerHtml:s}=await z(),o=F(e,s,{includeToolbar:!1,autoPrint:!1});await J(o,"petty_cash_report.pdf")}catch{}finally{P(!1)}}function W(){const e=[];for(const n of S){if(e.push({Category:n.title,"Ref No":"",Date:"","Source / Recipient":"",Description:"",Amount:""}),n.rows.length===0)e.push({Category:"","Ref No":"No transactions found",Date:"","Source / Recipient":"",Description:"",Amount:""});else{for(const d of n.rows)e.push({Category:n.title,"Ref No":d.ref_no,Date:d.date,"Source / Recipient":d.party,Description:d.description,Amount:Number(d.amount||0)});e.push({Category:"","Ref No":"",Date:"","Source / Recipient":"",Description:"Total:",Amount:Number(n.total||0)})}e.push({})}e.push({Category:"Imprest Summary","Ref No":`Opening Balance on ${m(a.from)}`,Amount:Number(i.openingBalance||0)}),e.push({Category:"","Ref No":"Add: Imprest Inflows",Amount:Number(i.totalInflows||0)}),e.push({Category:"","Ref No":"Subtotal",Amount:Number(i.subtotal||0)}),e.push({Category:"","Ref No":"Less: Cash Outflows (Disbursements)",Amount:Number(i.totalOutflows||0)}),e.push({Category:"","Ref No":`Closing Imprest Balance on ${m(a.to)}`,Amount:Number(i.closingBalance||0)});const s=R.json_to_sheet(e),o=R.book_new();R.book_append_sheet(o,s,"PettyCashReport"),q(o,`petty-cash-report-${a.from||"all"}-to-${a.to||"all"}.xlsx`)}return t.jsx("div",{className:"card p-5 sm:p-6 shadow-sm w-full finance-mother-section",children:t.jsxs("div",{className:"space-y-5",children:[t.jsxs("div",{className:"flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200 dark:border-slate-700",children:[t.jsxs("div",{className:"flex items-start gap-3",children:[t.jsxs(Y,{to:"/finance?section=Reports%20%26%20Analysis",className:"btn btn-secondary btn-sm inline-flex items-center gap-1.5 mt-0.5",children:[t.jsx(K,{size:14})," Back"]}),t.jsxs("div",{children:[t.jsx("h1",{className:"text-xl font-bold text-slate-900 dark:text-slate-100",children:"Petty Cash Report"}),t.jsx("p",{className:"text-xs text-slate-500 dark:text-slate-400 mt-0.5",children:"Categorized imprest inflows, cash outflows, and closing balance summary"})]})]}),t.jsxs("div",{className:"flex flex-wrap gap-2",children:[t.jsx("button",{type:"button",onClick:G,disabled:$,className:"btn btn-secondary btn-sm",children:"Print"}),t.jsx("button",{type:"button",onClick:V,disabled:$||D,className:"btn btn-secondary btn-sm",children:D?"Generating PDF...":"PDF"}),t.jsx("button",{type:"button",onClick:W,disabled:$,className:"btn btn-primary btn-sm",children:"Export Excel"})]})]}),t.jsxs("div",{className:"rounded-lg border border-slate-200 dark:border-slate-700 p-4 space-y-4",children:[t.jsxs("div",{className:"grid grid-cols-1 md:grid-cols-3 gap-4 items-end",children:[t.jsxs("div",{className:"form-control",children:[t.jsx("label",{className:"label text-xs font-semibold text-slate-500 uppercase",children:"Imprest Account"}),t.jsxs("select",{className:"select select-bordered w-full",value:a.accountId,onChange:e=>N({...a,accountId:e.target.value}),children:[t.jsx("option",{value:"ALL",children:"All Petty Cash Accounts"}),b.map(e=>t.jsx("option",{value:e.account_id,children:e.account_name},e.account_id))]})]}),t.jsxs("div",{className:"form-control",children:[t.jsx("label",{className:"label text-xs font-semibold text-slate-500 uppercase",children:"From Date"}),t.jsx(M,{type:"date",className:"input input-bordered w-full",value:a.from,onChange:e=>N({...a,from:e.target.value})})]}),t.jsxs("div",{className:"form-control",children:[t.jsx("label",{className:"label text-xs font-semibold text-slate-500 uppercase",children:"To Date"}),t.jsx(M,{type:"date",className:"input input-bordered w-full",value:a.to,onChange:e=>N({...a,to:e.target.value})})]})]}),t.jsxs("div",{className:"flex flex-wrap gap-6 items-center bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-200 dark:border-slate-700",children:[t.jsx("span",{className:"text-xs font-bold text-slate-500 uppercase",children:"Movement Filter:"}),t.jsxs("label",{className:"flex items-center gap-2 cursor-pointer",children:[t.jsx("input",{type:"radio",name:"movement",className:"radio radio-primary radio-sm",checked:a.movement==="inflow",onChange:()=>N({...a,movement:"inflow"})}),t.jsx("span",{className:"text-sm font-medium",children:"Inflow Only"})]}),t.jsxs("label",{className:"flex items-center gap-2 cursor-pointer",children:[t.jsx("input",{type:"radio",name:"movement",className:"radio radio-primary radio-sm",checked:a.movement==="outflow",onChange:()=>N({...a,movement:"outflow"})}),t.jsx("span",{className:"text-sm font-medium",children:"Outflow Only"})]}),t.jsxs("label",{className:"flex items-center gap-2 cursor-pointer",children:[t.jsx("input",{type:"radio",name:"movement",className:"radio radio-primary radio-sm",checked:a.movement==="both",onChange:()=>N({...a,movement:"both"})}),t.jsx("span",{className:"text-sm font-medium",children:"Both"})]})]})]}),$?t.jsx("div",{className:"rounded-lg border border-slate-200 dark:border-slate-700 text-center py-12 text-slate-500 text-sm",children:"Fetching data..."}):t.jsxs("div",{className:"space-y-5",children:[t.jsxs("div",{className:"text-center pb-3 border-b border-slate-200 dark:border-slate-700",children:[k&&t.jsx("div",{className:"text-base font-bold text-[#0E3646] dark:text-sky-400",children:k}),t.jsx("h2",{className:"text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5",children:"Petty Cash Report"}),t.jsxs("p",{className:"text-xs text-slate-500 dark:text-slate-400 mt-0.5",children:["Period: ",m(a.from)," to ",m(a.to)]})]}),t.jsx("div",{className:"text-sm font-bold text-slate-800 dark:text-slate-100",children:B}),S.map(e=>t.jsxs("div",{children:[t.jsx("div",{className:"inline-block bg-[#0E3646] text-white font-semibold text-xs uppercase tracking-wide px-4 py-2 rounded-t-lg",children:e.title}),t.jsx("div",{className:"rounded-b-lg rounded-tr-lg border border-slate-200 dark:border-slate-700 overflow-hidden",children:e.rows.length===0?t.jsx("div",{className:"bg-slate-50 dark:bg-slate-800/40 text-center py-4 text-xs text-slate-500",children:"No transactions found"}):t.jsx("div",{className:"overflow-x-auto",children:t.jsxs("table",{className:"table w-full text-xs",children:[t.jsx("thead",{className:"bg-slate-50 dark:bg-slate-800",children:t.jsxs("tr",{children:[t.jsx("th",{className:"text-left text-xs font-bold uppercase w-[16%]",children:"Ref No"}),t.jsx("th",{className:"text-left text-xs font-bold uppercase w-[13%]",children:"Date"}),t.jsx("th",{className:"text-left text-xs font-bold uppercase w-[23%]",children:e.partyLabel}),t.jsx("th",{className:"text-left text-xs font-bold uppercase w-[33%]",children:"Description"}),t.jsx("th",{className:"text-right text-xs font-bold uppercase w-[15%]",children:"Amount"})]})}),t.jsx("tbody",{children:e.rows.map((s,o)=>t.jsxs("tr",{children:[t.jsx("td",{className:"font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap",children:s.ref_no}),t.jsx("td",{className:"text-slate-700 dark:text-slate-300 whitespace-nowrap tabular-nums",children:s.date}),t.jsx("td",{className:"text-slate-700 dark:text-slate-300",children:s.party}),t.jsx("td",{className:"text-slate-700 dark:text-slate-300",children:s.description}),t.jsx("td",{className:"text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap",children:c(s.amount)})]},`${e.key}-${s.ref_no}-${o}`))}),t.jsx("tfoot",{children:t.jsxs("tr",{className:"bg-slate-100 dark:bg-slate-800 font-bold text-slate-900 dark:text-slate-100",children:[t.jsx("td",{colSpan:4,className:"text-right",children:"Total:"}),t.jsx("td",{className:"text-right tabular-nums whitespace-nowrap",children:c(e.total)})]})})]})})})]},e.key)),t.jsx("div",{className:"pt-2 flex justify-center",children:t.jsx("table",{className:"w-full max-w-md text-xs border border-slate-200 dark:border-slate-700 border-collapse rounded-lg overflow-hidden",children:t.jsxs("tbody",{children:[t.jsxs("tr",{className:"border-b border-slate-200 dark:border-slate-700",children:[t.jsxs("td",{className:"py-2.5 px-3.5 text-slate-700 dark:text-slate-200",children:["Opening Balance on ",m(a.from)," :"]}),t.jsxs("td",{className:"py-2.5 px-3.5 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap",children:[u," ",c(i.openingBalance)]})]}),t.jsxs("tr",{className:"border-b border-slate-200 dark:border-slate-700",children:[t.jsx("td",{className:"py-2.5 px-3.5 text-slate-700 dark:text-slate-200",children:"Add: Imprest Inflows :"}),t.jsxs("td",{className:"py-2.5 px-3.5 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap",children:[u," ",c(i.totalInflows)]})]}),t.jsxs("tr",{className:"bg-slate-100 dark:bg-slate-800 border-y border-slate-300 dark:border-slate-600 font-bold",children:[t.jsx("td",{className:"py-2.5 px-3.5 text-slate-900 dark:text-slate-100",children:"Subtotal :"}),t.jsxs("td",{className:"py-2.5 px-3.5 text-right tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap",children:[u," ",c(i.subtotal)]})]}),t.jsxs("tr",{className:"border-b border-slate-200 dark:border-slate-700",children:[t.jsx("td",{className:"py-2.5 px-3.5 text-slate-700 dark:text-slate-200",children:"Less: Cash Outflows (Disbursements) :"}),t.jsxs("td",{className:"py-2.5 px-3.5 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap",children:[u," ",c(i.totalOutflows)]})]}),t.jsxs("tr",{className:"bg-slate-100 dark:bg-slate-800 border-t border-[#0E3646] dark:border-slate-500 font-bold",children:[t.jsxs("td",{className:"py-2.5 px-3.5 text-slate-900 dark:text-slate-100",children:["Closing Imprest Balance on ",m(a.to)," :"]}),t.jsxs("td",{className:"py-2.5 px-3.5 text-right tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap",children:[u," ",c(i.closingBalance)]})]})]})})})]})]})})}export{rt as default};
