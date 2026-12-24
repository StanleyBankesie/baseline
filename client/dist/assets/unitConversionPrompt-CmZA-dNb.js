import{S as u,b as A}from"./index-wv72xrV0.js";let y=null,x=0;const E=3e4;function k(){y=null,x=0}async function U(o){if(Array.isArray(o)&&o.length>0)return o;const n=Date.now();if(Array.isArray(y)&&n-x<E)return y;try{const f=await A.get("/inventory/unit-conversions"),d=Array.isArray(f.data?.items)?f.data.items:[];return y=d,x=n,d}catch{return Array.isArray(o)?o:[]}}function p(o){return String(o??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}async function z({itemId:o,item:n=null,itemLabel:f="",defaultUom:d="",conversions:S=null}={}){const C=Number(o||n?.id||0);if(!C)return null;const g=(await U(S)||[]).filter(t=>Number(t.item_id)===C&&Number(t.is_active??1)===1&&Number(t.conversion_factor)>0&&String(t.from_uom||"").trim()&&String(t.to_uom||"").trim()&&String(t.from_uom).toUpperCase()!==String(t.to_uom).toUpperCase());if(g.length===0)return null;const b=String(d||n?.uom||g[0].to_uom||"PCS").trim(),i=[...g].sort((t,e)=>{const r=String(t.to_uom).toUpperCase()===b.toUpperCase()?0:1,c=String(e.to_uom).toUpperCase()===b.toUpperCase()?0:1;return r-c});f||n&&(n.item_code&&`${n.item_code}`,`${n.item_name||""}`);const $=i.map((t,e)=>`<option value="${e}">${p(t.from_uom)} → ${p(t.to_uom)} (1 ${p(t.from_uom)} = ${Number(t.conversion_factor).toLocaleString()} ${p(t.to_uom)})</option>`).join(""),_=i[0],q=`
    <div style="text-align:left; font-size:13px; color:#334155;">
      ${i.length>1?`<div style="margin-bottom:10px;">
               <select id="swal-uc-select" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px; background:#fff; color:#0f172a;">
                 ${$}
               </select>
             </div>`:""}
      <div>
        <input
          id="swal-uc-qty"
          type="number"
          step="any"
          min="0"
          placeholder="Enter quantity in ${p(_.from_uom)}"
          style="width:100%; box-sizing:border-box; padding:10px 12px; border:1px solid #cbd5e1; border-radius:8px; font-size:14px; font-weight:500; color:#0f172a; outline:none;"
        />
      </div>
    </div>
  `,v=await u.fire({title:`<span id="swal-uc-title" style="font-size:16px; font-weight:600; color:#0f172a;">Enter quantity in ${p(_.from_uom)}</span>`,html:q,width:380,padding:"1.25rem",showCancelButton:!0,confirmButtonText:"Apply Quantity",cancelButtonText:`Keep ${b}`,buttonsStyling:!1,focusConfirm:!1,didOpen:()=>{const t=u.getPopup(),e=t.querySelector("#swal-uc-select"),r=t.querySelector("#swal-uc-qty"),c=t.querySelector("#swal-uc-title"),s=u.getConfirmButton(),a=u.getCancelButton(),m=["background:#0E3646","color:#ffffff","border:1px solid #0E3646","border-radius:9999px","padding:8px 20px","font-size:13px","font-weight:600","cursor:pointer","margin:0 6px","box-shadow:0 1px 2px rgba(0,0,0,0.12)","transition:background-color 0.15s ease"].join(";");s&&s.setAttribute("style",m),a&&a.setAttribute("style",m);const w=()=>{const l=e?Number(e.value||0):0;return i[l]||i[0]},h=()=>{const l=w();c&&(c.textContent=`Enter quantity in ${l.from_uom}`),r&&(r.placeholder=`Enter quantity in ${l.from_uom}`)};e&&e.addEventListener("change",h),r&&(r.addEventListener("keydown",l=>{l.key==="Enter"&&(l.preventDefault(),u.clickConfirm())}),setTimeout(()=>r.focus(),40)),h()},preConfirm:()=>{const t=u.getPopup(),e=t.querySelector("#swal-uc-select"),r=t.querySelector("#swal-uc-qty"),c=e?Number(e.value||0):0,s=i[c]||i[0],a=Number(r?.value);if(!Number.isFinite(a)||a<=0)return u.showValidationMessage(`Please enter a valid quantity in ${s.from_uom}`),!1;const m=Number(s.conversion_factor);return{convertedQty:Math.round(a*m*1e4)/1e4,targetUom:String(s.to_uom),inputQty:a,fromUom:String(s.from_uom),factor:m}}});return v.isConfirmed&&v.value?v.value:null}export{k as i,z as p};
