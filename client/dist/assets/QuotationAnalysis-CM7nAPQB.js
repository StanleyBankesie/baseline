import{r as a,j as e}from"./vendor-core-BpZlIigT.js";import{i as A,b as N}from"./index-DfFUa535.js";import{f as k}from"./format-CmUJrJQk.js";import"./antd-Bli5aztt.js";import"./docs-USZpxx73.js";import"./en-US-BQ62IwJd.js";function W(){const[n,S]=a.useState(""),[R,h]=a.useState(!1),[u,f]=a.useState(!1),[b,x]=a.useState(""),[g,q]=a.useState([]),[i,j]=a.useState(null),[l,m]=a.useState("comparison"),{canPerformAction:y}=A();a.useEffect(()=>{let r=!0;return h(!0),x(""),N.get("/purchase/rfqs").then(s=>{r&&q(Array.isArray(s.data?.items)?s.data.items:[])}).catch(s=>{r&&x(s?.response?.data?.message||"Failed to load RFQs")}).finally(()=>{r&&h(!1)}),()=>{r=!1}},[]);const z=async()=>{if(y("purchase:quotation-analysis","view")&&n){f(!0),x("");try{const r=await N.get("/purchase/quotation-analysis",{params:{rfq_no:n}});j(r.data)}catch(r){x(r?.response?.data?.message||"Failed to load quotation analysis"),j(null)}finally{f(!1)}}},t=a.useMemo(()=>{if(!i?.items)return[];const r=new Set;return i.items.forEach(s=>{s.suppliers.forEach(o=>r.add(o.supplier))}),Array.from(r)},[i]),F=r=>!r.suppliers||r.suppliers.length===0?1/0:Math.min(...r.suppliers.map(s=>s.unit_price)),v=(r,s)=>r.suppliers.find(o=>o.supplier===s),w=r=>i?.items?i.items.reduce((s,o)=>{const c=v(o,r);return s+(c?c.total:0)},0):0,d=g.find(r=>r.rfq_no===n)||{};return y("purchase:quotation-analysis","view")?e.jsxs("div",{className:"quotation-analysis-container",children:[e.jsx("style",{children:`
        :root {
            --primary: #0E3646;
            --primary-dark: #082330;
            --primary-light: #1a5570;
            --success: #28a745;
            --warning: #ffc107;
            --danger: #dc3545;
            --info: #17a2b8;
            --light: #f8f9fa;
            --border: #dee2e6;
        }

        .quotation-analysis-container {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            background: #fff;
            min-height: 100vh;
        }

        .header {
            background: linear-gradient(135deg, var(--primary) 0%, var(--primary-light) 100%);
            color: white;
            padding: 30px;
            border-radius: 12px 12px 0 0;
        }

        .header h1 {
            font-size: 28px;
            margin-bottom: 8px;
            display: flex;
            align-items: center;
            gap: 12px;
        }

        .header p {
            opacity: 0.9;
            font-size: 14px;
        }

        .toolbar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 20px 30px;
            background: var(--light);
            border-bottom: 1px solid var(--border);
            flex-wrap: wrap;
            gap: 15px;
        }

        .btn {
            padding: 10px 20px;
            border: none;
            border-radius: 6px;
            cursor: pointer;
            font-size: 14px;
            font-weight: 500;
            transition: all 0.3s;
            display: inline-flex;
            align-items: center;
            gap: 8px;
        }

        .btn-primary {
            background: var(--primary);
            color: white;
        }

        .btn-primary:hover {
            background: var(--primary-dark);
            transform: translateY(-2px);
            box-shadow: 0 4px 12px rgba(14, 54, 70, 0.3);
        }

        .btn-success {
            background: var(--success);
            color: white;
        }
        
        .btn-info {
            background: var(--info);
            color: white;
        }

        .quotation-analysis-container .btn-secondary {
            background: #0E3646;
            color: white;
        }

        .form-content {
            padding: 30px;
        }

        .form-section {
            margin-bottom: 30px;
        }

        .section-title {
            font-size: 18px;
            font-weight: 600;
            color: var(--primary);
            margin-bottom: 20px;
            padding-bottom: 10px;
            border-bottom: 2px solid var(--primary);
            display: flex;
            align-items: center;
            gap: 10px;
        }

        .form-row {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
            gap: 20px;
            margin-bottom: 20px;
        }

        .form-group {
            display: flex;
            flex-direction: column;
        }

        .form-group label {
            font-size: 13px;
            font-weight: 600;
            color: var(--primary);
            margin-bottom: 6px;
        }

        .form-control {
            padding: 10px 12px;
            border: 1px solid var(--border);
            border-radius: 6px;
            font-size: 14px;
            transition: all 0.3s;
        }
        
        .comparison-table-container {
            overflow-x: auto;
            margin-top: 20px;
            border-radius: 8px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.1);
        }

        .comparison-table {
            width: 100%;
            border-collapse: separate;
            border-spacing: 0;
            background: white;
            min-width: 1200px;
        }

        .comparison-table thead th {
            background: var(--primary);
            color: white;
            padding: 15px;
            font-weight: 600;
            position: sticky;
            top: 0;
            z-index: 10;
            text-align: left;
        }

        .comparison-table tbody td {
            padding: 12px;
            border-bottom: 1px solid var(--border);
            border-right: 1px solid var(--border);
            vertical-align: top;
        }

        .comparison-table tbody td:last-child {
            border-right: none;
        }

        .supplier-column {
            min-width: 220px;
            background: #f8f9fa;
        }

        .price-cell {
            font-weight: 600;
            font-size: 15px;
            color: var(--primary);
        }

        .best-price {
            background: #d4edda !important;
            position: relative;
        }

        .best-price::after {
            content: "🏆 Best";
            position: absolute;
            top: 5px;
            right: 5px;
            font-size: 10px;
            background: var(--success);
            color: white;
            padding: 2px 6px;
            border-radius: 10px;
            font-weight: 600;
        }
        
        .tabs {
            display: flex;
            gap: 0;
            border-bottom: 2px solid var(--border);
            margin-bottom: 20px;
        }

        .tab {
            padding: 12px 24px;
            background: none;
            border: none;
            border-bottom: 3px solid transparent;
            cursor: pointer;
            font-weight: 500;
            color: #6c757d;
            transition: all 0.3s;
            font-size: 14px;
        }

        .tab.active {
            color: var(--primary);
            border-bottom-color: var(--primary);
            background: rgba(14, 54, 70, 0.05);
        }

        .info-card {
            background: #e7f3ff;
            border-left: 4px solid var(--info);
            padding: 15px;
            border-radius: 4px;
            margin-bottom: 20px;
        }
        
        .supplier-info-card {
            background: white;
            border: 2px solid var(--border);
            border-radius: 8px;
            padding: 15px;
            margin: 10px 0;
            transition: all 0.3s;
        }

        .supplier-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 15px;
        }

        .supplier-name-large {
            font-size: 18px;
            font-weight: 600;
            color: var(--primary);
        }
        
        .stat-row {
            display: flex;
            gap: 30px;
            margin-top: 10px;
            flex-wrap: wrap;
        }

        .stat-item {
            display: flex;
            flex-direction: column;
            gap: 5px;
        }

        .stat-label {
            font-size: 12px;
            color: #6c757d;
            font-weight: 600;
            text-transform: uppercase;
        }

        .stat-value {
            font-size: 16px;
            font-weight: 600;
            color: var(--primary);
        }
        
        .score-badge {
            display: inline-block;
            padding: 5px 12px;
            border-radius: 20px;
            font-weight: 600;
            font-size: 12px;
        }
        
        .score-excellent { background: #d4edda; color: #155724; }
        .score-good { background: #d1ecf1; color: #0c5460; }
        .score-average { background: #fff3cd; color: #856404; }

      `}),e.jsxs("div",{className:"container mx-auto bg-white rounded-xl shadow-lg overflow-hidden",children:[e.jsxs("div",{className:"header",children:[e.jsx("h1",{children:"📊 Quotation Analysis & Comparison"}),e.jsx("p",{children:"Compare supplier quotations and select the best offer"})]}),e.jsxs("div",{className:"toolbar",children:[e.jsx("div",{className:"form-group",style:{maxWidth:"300px",margin:0},children:e.jsxs("select",{className:"form-control",value:n,onChange:r=>S(r.target.value),children:[e.jsx("option",{value:"",children:"Select RFQ"}),g.map(r=>e.jsxs("option",{value:r.rfq_no,children:[r.rfq_no," -"," ",r.description||r.status||"No Description"]},r.id))]})}),e.jsxs("div",{style:{display:"flex",gap:"10px",flexWrap:"wrap"},children:[e.jsx("button",{className:"btn btn-info",onClick:z,disabled:!n||u,children:u?"Loading...":"📈 Generate Report"}),e.jsx("button",{onClick:()=>window.history.back(),className:"btn btn-secondary",children:"Back to Purchase"})]})]}),e.jsxs("div",{className:"form-content",children:[n&&e.jsxs("div",{className:"form-section",children:[e.jsx("div",{className:"section-title",children:"📋 RFQ Details"}),e.jsxs("div",{className:"form-row",children:[e.jsxs("div",{className:"form-group",children:[e.jsx("label",{children:"RFQ Number"}),e.jsx("input",{type:"text",className:"form-control",value:d.rfq_no||"",readOnly:!0})]}),e.jsxs("div",{className:"form-group",children:[e.jsx("label",{children:"RFQ Date"}),e.jsx("input",{type:"text",className:"form-control",value:d.rfq_date?k(new Date(d.rfq_date),"yyyy-MM-dd"):"",readOnly:!0})]}),e.jsxs("div",{className:"form-group",children:[e.jsx("label",{children:"Status"}),e.jsx("input",{type:"text",className:"form-control",value:d.status||"",readOnly:!0})]}),e.jsxs("div",{className:"form-group",children:[e.jsx("label",{children:"Expiry Date"}),e.jsx("input",{type:"text",className:"form-control",value:d.expiry_date?k(new Date(d.expiry_date),"yyyy-MM-dd"):"",readOnly:!0})]})]})]}),b&&e.jsx("div",{className:"p-4 text-red-600 bg-red-50 rounded mb-4",children:b}),i&&e.jsxs(e.Fragment,{children:[e.jsx("div",{className:"info-card",children:e.jsxs("p",{children:[e.jsx("strong",{children:"📌 Analysis Status:"})," Quotations loaded. Review the comparison below to make your selection."]})}),e.jsxs("div",{className:"tabs",children:[e.jsx("button",{className:`tab ${l==="comparison"?"active":""}`,onClick:()=>m("comparison"),children:"📊 Price Comparison"}),e.jsx("button",{className:`tab ${l==="detailed"?"active":""}`,onClick:()=>m("detailed"),children:"📋 Detailed Analysis"}),e.jsx("button",{className:`tab ${l==="scoring"?"active":""}`,onClick:()=>m("scoring"),children:"⭐ Scoring Matrix"})]}),l==="comparison"&&e.jsx("div",{className:"tab-content active",children:e.jsx("div",{className:"comparison-table-container",children:e.jsxs("table",{className:"comparison-table",children:[e.jsx("thead",{children:e.jsxs("tr",{children:[e.jsx("th",{style:{minWidth:"250px"},children:"Item Details"}),t.map(r=>e.jsx("th",{className:"supplier-column",children:r},r))]})}),e.jsxs("tbody",{children:[i.items.map((r,s)=>{const o=F(r);return e.jsxs("tr",{children:[e.jsxs("td",{children:[e.jsx("strong",{children:r.item_name}),e.jsx("br",{}),e.jsx("small",{style:{color:"#6c757d"},children:r.item_code}),e.jsx("br",{}),e.jsxs("small",{style:{color:"#6c757d"},children:["Qty: ",r.qty," ",r.uom||"Units"]})]}),t.map(c=>{const p=v(r,c);if(!p)return e.jsx("td",{children:"-"},c);const Q=p.unit_price===o;return e.jsxs("td",{className:`price-cell ${Q?"best-price":""}`,children:[e.jsxs("div",{style:{fontSize:"16px",marginBottom:"5px"},children:["$",p.unit_price.toFixed(2)]}),e.jsxs("div",{style:{color:"#6c757d",fontWeight:"normal",fontSize:"13px"},children:["Subtotal: $",p.total.toFixed(2)]}),e.jsxs("div",{style:{marginTop:"5px",color:"var(--primary)"},children:["Total: $",p.total.toFixed(2)]}),e.jsx("div",{style:{marginTop:"8px",fontSize:"12px",fontWeight:"normal"},children:e.jsxs("div",{style:{color:"#28a745"},children:["✓ ",p.delivery_days," days delivery"]})})]},c)})]},s)}),e.jsxs("tr",{style:{background:"var(--primary)",color:"white",fontWeight:700,fontSize:"15px"},children:[e.jsx("td",{children:"GRAND TOTAL"}),t.map(r=>e.jsxs("td",{children:["$",w(r).toLocaleString("en-US",{minimumFractionDigits:2})]},r))]})]})]})})}),l==="detailed"&&e.jsx("div",{className:"tab-content active",children:t.map((r,s)=>e.jsxs("div",{className:"supplier-info-card",children:[e.jsxs("div",{className:"supplier-header",children:[e.jsx("span",{className:"supplier-name-large",children:r}),e.jsx("span",{className:"score-badge score-good",children:"Score: TBD"})]}),e.jsxs("div",{className:"stat-row",children:[e.jsxs("div",{className:"stat-item",children:[e.jsx("span",{className:"stat-label",children:"Total Quoted"}),e.jsxs("span",{className:"stat-value",children:["$",w(r).toLocaleString()]})]}),e.jsxs("div",{className:"stat-item",children:[e.jsx("span",{className:"stat-label",children:"Status"}),e.jsx("span",{className:"stat-value",children:"Active"})]})]})]},s))}),l==="scoring"&&e.jsx("div",{className:"tab-content active",children:e.jsx("div",{className:"comparison-table-container",children:e.jsxs("table",{className:"comparison-table",children:[e.jsx("thead",{children:e.jsxs("tr",{children:[e.jsx("th",{style:{minWidth:"250px"},children:"Criteria"}),e.jsx("th",{style:{width:"120px"},children:"Weight"}),t.map(r=>e.jsx("th",{className:"supplier-column",children:r},r))]})}),e.jsxs("tbody",{children:[e.jsxs("tr",{children:[e.jsx("td",{children:e.jsx("strong",{children:"Price Competitiveness"})}),e.jsx("td",{children:"40%"}),t.map(r=>e.jsx("td",{children:"-"},r))]}),e.jsxs("tr",{children:[e.jsx("td",{children:e.jsx("strong",{children:"Delivery Speed"})}),e.jsx("td",{children:"30%"}),t.map(r=>e.jsx("td",{children:"-"},r))]}),e.jsxs("tr",{children:[e.jsx("td",{children:e.jsx("strong",{children:"Quality / Specs"})}),e.jsx("td",{children:"20%"}),t.map(r=>e.jsx("td",{children:"-"},r))]}),e.jsxs("tr",{children:[e.jsx("td",{children:e.jsx("strong",{children:"Payment Terms"})}),e.jsx("td",{children:"10%"}),t.map(r=>e.jsx("td",{children:"-"},r))]}),e.jsxs("tr",{style:{background:"#f8f9fa",fontWeight:600},children:[e.jsx("td",{children:e.jsx("strong",{children:"TOTAL SCORE"})}),e.jsx("td",{children:"100%"}),t.map(r=>e.jsx("td",{children:"-"},r))]})]})]})})})]})]})]})]}):e.jsx("div",{className:"p-6",children:e.jsx("div",{className:"max-w-3xl mx-auto card",children:e.jsxs("div",{className:"card-body",children:[e.jsx("h1",{className:"text-xl font-semibold mb-2",children:"Quotation Analysis"}),e.jsx("p",{className:"text-sm text-slate-600 mb-4",children:"You do not have permission to view quotation analysis."}),e.jsx("button",{onClick:()=>window.history.back(),className:"btn btn-secondary",children:"Back to Purchase"})]})})})}export{W as default};
