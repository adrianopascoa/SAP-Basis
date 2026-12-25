export function buildServiceNowBookmarkletCode(appOrigin: string): string {
  const safeOrigin = (() => {
    try {
      const parsed = new URL(appOrigin);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Fallback below
    }
    return 'http://localhost:3001';
  })();

  // Self-contained script injected into ServiceNow (handles Shadow DOM + iframes)
  const source = `(function(){
var HOST_ID='sap-basis-capture-host';
var BM_VER='2';
var STORAGE_KEY='sap_basis_bm_state_v1';
var MAX_HIST=30;
var APP_ORIGIN=${JSON.stringify(safeOrigin)};
var SHIELD_SVG='<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
  +'<path d="M12 1.8L3.5 5.2v6.4c0 5.1 3.6 9.1 8.5 10.6 4.9-1.5 8.5-5.5 8.5-10.6V5.2L12 1.8z" fill="#238aed"/>'
  +'<path d="M9.1 10.2V8.4a2.9 2.9 0 0 1 5.8 0v1.8" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/>'
  +'<rect x="7.5" y="10" width="9" height="6.8" rx="1.6" fill="#fff"/>'
  +'<circle cx="12" cy="12.9" r="1.15" fill="#238aed"/>'
  +'<path d="M12 13.8v1.5" stroke="#238aed" stroke-width="1.35" stroke-linecap="round"/>'
  +'<path d="M4 11.9h3.5M16.5 11.9h3.5M4.7 14.1h2.8M16.5 14.1h2.8" stroke="#fff" stroke-width="1.1" stroke-linecap="butt"/>'
  +'</svg>';

var existing=document.getElementById(HOST_ID);
if(existing){
  if(existing.dataset.ver===BM_VER){
    var wasHidden=existing.dataset.minimized==='1';
    existing.dataset.minimized=wasHidden?'0':'1';
    var panelRef=existing.shadowRoot&&existing.shadowRoot.querySelector('.panel');
    if(panelRef) panelRef.classList.toggle('hidden',!wasHidden);
    return;
  }
  if(typeof window.__sapBasisBmCleanup==='function'){
    try{window.__sapBasisBmCleanup();}catch(e){}
  } else {
    existing.remove();
  }
}

var GROUPS=[
  {g:'Solicitante e Chamado (ARM / BRM)',f:[
    {k:'abertoPor',l:'Solicitante'},
    {k:'cargoSolicitante',l:'Cargo Solicitante'},
    {k:'deptSolicitante',l:'Dept. Solicitante'},
    {k:'chamado',l:'Chamado'},
    {k:'grcRequestNumber',l:'Nº solicitação GRC'},
    {k:'aprovador1',l:'1º Aprovador'},
    {k:'aprovador2',l:'2º Aprovador'}
  ]},
  {g:'Usuário e Acesso (ARM)',f:[
    {k:'nomeCompleto',l:'Nome Completo'},
    {k:'usuarioSap',l:'Usuário SAP'},
    {k:'usuarioCopiaSap',l:'Usuário Cópia SAP'},
    {k:'cargo',l:'Cargo'},
    {k:'departamento',l:'Departamento'},
    {k:'perfil',l:'Perfil',m:1},
    {k:'dePerfil',l:'De Perfil',m:1},
    {k:'paraPerfil',l:'Para Perfil',m:1},
    {k:'prorrogarPerfil',l:'Prorrogar Perfil',m:1},
    {k:'ambiente',l:'Ambiente'},
    {k:'usuarioAd',l:'Usuário AD (SNC)'},
    {k:'questionario',l:'Questionário',m:1}
  ]},
  {g:'Manutenção de Função (BRM)',f:[
    {k:'perfilMestre',l:'Perfil Mestre'},
    {k:'perfilDerivado',l:'Perfil Derivado'},
    {k:'transacoesUtilizadas',l:'Transações utilizadas',m:1},
    {k:'transacoes',l:'Transações a incluir',m:1},
    {k:'objetoNivelOrg',l:'Objeto / Nível Org.',m:1},
    {k:'detalhesServiceNow',l:'Detalhes ServiceNow',m:1}
  ]},
  {g:'Delegação (ARM)',f:[
    {k:'delegarPerfil',l:'Delegar Perfil',m:1},
    {k:'usuarioAtualAprovador',l:'Usuário Atual Aprovador'},
    {k:'nomeAtualAprovadorCargo',l:'Nome/Cargo Atual Aprovador'},
    {k:'usuarioNovoAprovador',l:'Usuário Novo Aprovador'},
    {k:'nomeNovoAprovadorCargo',l:'Nome/Cargo Novo Aprovador'}
  ]}
];
var BY_KEY={};
GROUPS.forEach(function(gr){gr.f.forEach(function(it){BY_KEY[it.k]=it;});});

var ARM_TYPES=[
  'Criação de usuário',
  'Troca de perfil',
  'Delegação de aprovações',
  'Prorrogação de acesso',
  'Atribuição de perfil',
  'Remoção de perfil'
];

var BRM_TYPES=[
  'Modificar função Mestre',
  'Modificar função derivada',
  'Remediação CI',
  'Remediação Keyuser'
];

function loadState(){
  try{
    var raw=localStorage.getItem(STORAGE_KEY);
    if(raw){
      var p=JSON.parse(raw);
      return {
        fields:p&&typeof p.fields==='object'&&p.fields?p.fields:{},
        history:Array.isArray(p&&p.history)?p.history:[],
        origin:(p&&typeof p.origin==='string'&&p.origin)||APP_ORIGIN
      };
    }
  }catch(e){}
  return {fields:{},history:[],origin:APP_ORIGIN};
}
function saveState(){
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}catch(e){}
}
function encodePayload(obj){
  var bytes=new TextEncoder().encode(JSON.stringify(obj));
  var bin='';
  for(var i=0;i<bytes.length;i++) bin+=String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'');
}
function fmtDate(iso){
  try{return new Date(iso).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});}catch(e){return '';}
}
function norm(s){
  return String(s||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').trim();
}
function copyTextFallback(text){
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).catch(function(){
      var ta=document.createElement('textarea');
      ta.value=text;ta.style.cssText='position:fixed;opacity:0;';
      document.body.appendChild(ta);ta.select();
      try{document.execCommand('copy');}catch(e){}
      ta.remove();
    });
    return;
  }
  var ta=document.createElement('textarea');
  ta.value=text;ta.style.cssText='position:fixed;opacity:0;';
  document.body.appendChild(ta);ta.select();
  try{document.execCommand('copy');}catch(e){}
  ta.remove();
}

function mapFieldsForBrm(src){
  var out={};
  if(src.abertoPor) out.nomeSolicitante=src.abertoPor;
  if(src.chamado) out.numeroChamado=src.chamado;
  if(src.usuarioSap) out.usuarioSap=src.usuarioSap;
  if(src.ambiente) out.ambiente=src.ambiente;
  if(src.transacoesUtilizadas) out.transacoesUtilizadas=src.transacoesUtilizadas;
  if(src.transacoes) out.transacoes=src.transacoes;
  if(src.objetoNivelOrg) out.objetoNivelOrg=src.objetoNivelOrg;
  if(src.perfilMestre) out.perfilMestre=src.perfilMestre;
  else if(src.perfil) out.perfilMestre=src.perfil;
  if(src.perfilDerivado) out.perfilDerivado=src.perfilDerivado;
  if(src.detalhesServiceNow) out.detalhesServiceNow=src.detalhesServiceNow;
  return out;
}

var state=loadState();
var captureOn=true;
var activeTab='fields';
var sendTarget='ARM';
var toastTimer=null;
var pickerEl=null;

var host=document.createElement('div');
host.id=HOST_ID;
host.dataset.ver=BM_VER;
host.dataset.minimized='0';
host.style.cssText='position:fixed;bottom:16px;right:16px;z-index:2147483647;';
var shadow=host.attachShadow({mode:'open'});

var css=[
  '*{box-sizing:border-box;font-family:"Segoe UI",system-ui,-apple-system,sans-serif;}',
  '.hidden{display:none!important;}',
  '.fab{position:fixed;bottom:16px;right:16px;background:#003865;color:#fff;border:1px solid #60a5fa;border-radius:999px;padding:6px 12px 6px 8px;font-size:12px;font-weight:700;cursor:pointer;box-shadow:0 8px 24px rgba(0,20,45,.35);display:flex;align-items:center;gap:7px;}',
  '.logo{width:19px;height:19px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;}',
  '.logo svg{width:100%;height:100%;display:block;}',
  '.logo-h{width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center;border-radius:6px;background:#fff;padding:2px;flex-shrink:0;}',
  '.logo-h svg{width:100%;height:100%;display:block;}',
  '.dot{width:8px;height:8px;border-radius:999px;background:#22c55e;flex-shrink:0;}',
  '.dot.off{background:#94a3b8;}',
  '.panel{position:fixed;bottom:56px;right:16px;width:360px;max-height:78vh;display:flex;flex-direction:column;background:#f4f6f9;color:#1e293b;border:1px solid #cbd5e1;border-radius:12px;box-shadow:0 20px 45px rgba(15,23,42,.35);overflow:hidden;}',
  '.hdr{background:#003865;color:#fff;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;}',
  '.hdr-l{display:flex;align-items:center;gap:8px;}',
  '.hdr-title{font-size:13px;font-weight:700;}',
  '.hdr-sub{font-size:10.5px;color:#bfdbfe;}',
  '.hdr-btns{display:flex;gap:4px;}',
  '.ib{background:rgba(255,255,255,.14);border:none;color:#fff;border-radius:6px;padding:4px 7px;font-size:12px;cursor:pointer;}',
  '.ib:hover{background:rgba(255,255,255,.26);}',
  '.bar{background:#fff;border-bottom:1px solid #e2e8f0;padding:8px 12px;display:flex;align-items:center;justify-content:space-between;font-size:11.5px;}',
  '.cap-btn{border:none;border-radius:999px;padding:4px 10px;font-size:11px;font-weight:700;cursor:pointer;background:#dcfce7;color:#15803d;}',
  '.cap-btn.off{background:#e2e8f0;color:#475569;}',
  '.tabs{display:flex;background:#e2e8f0;padding:4px 8px 0;gap:4px;border-bottom:1px solid #cbd5e1;}',
  '.tab{flex:1;background:transparent;border:none;border-radius:7px 7px 0 0;padding:6px;font-size:11.5px;font-weight:600;color:#475569;cursor:pointer;}',
  '.tab.active{background:#f4f6f9;color:#003865;border:1px solid #cbd5e1;border-bottom-color:#f4f6f9;margin-bottom:-1px;}',
  '.body{flex:1;overflow-y:auto;padding:10px 12px;}',
  '.empty{background:#fff;border:1px dashed #cbd5e1;border-radius:8px;padding:14px;text-align:center;font-size:11.5px;color:#64748b;line-height:1.4;}',
  '.tip{margin-top:8px;padding:7px;border-radius:6px;background:#fffbeb;border:1px solid #fde68a;color:#92400e;font-size:10.5px;text-align:left;}',
  '.item{background:#fff;border:1px solid #cbd5e1;border-radius:8px;padding:7px 9px;margin-bottom:6px;}',
  '.item-h{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:3px;}',
  '.lbl{font-size:11px;font-weight:700;color:#003865;}',
  '.x{background:none;border:none;color:#94a3b8;font-size:15px;cursor:pointer;line-height:1;}',
  '.x:hover{color:#dc2626;}',
  '.inp{width:100%;font-size:11.5px;padding:4px 6px;border:1px solid #e2e8f0;border-radius:5px;background:#f8fafc;color:#1e293b;resize:vertical;}',
  '.inp:focus{outline:none;border-color:#0f62fe;background:#fff;}',
  '.ftr{background:#fff;border-top:1px solid #e2e8f0;padding:8px 12px;display:flex;gap:6px;}',
  '.btn-p{flex:1;background:#0f62fe;color:#fff;border:none;border-radius:7px;padding:8px 10px;font-size:12px;font-weight:700;cursor:pointer;}',
  '.btn-p:hover:not(:disabled){background:#0043ce;}',
  '.btn-p:disabled{opacity:.45;cursor:not-allowed;}',
  '.btn-s{background:#f1f5f9;color:#003865;border:1px solid #cbd5e1;border-radius:7px;padding:6px 9px;font-size:11px;font-weight:600;cursor:pointer;}',
  '.btn-s:hover{background:#e2e8f0;}',
  '.badge{background:#eff6ff;color:#0f62fe;border:1px solid #bfdbfe;border-radius:999px;padding:1px 6px;font-size:10px;font-weight:700;}',
  '.badge-brm{background:#f0fdf4;color:#15803d;border:1px solid #bbf7d0;}',
  '.h-meta{display:flex;flex-wrap:wrap;gap:5px;font-size:10.5px;color:#64748b;margin-bottom:5px;align-items:center;}',
  '.h-prev{font-size:10.5px;color:#334155;background:#f8fafc;border:1px solid #e2e8f0;border-radius:5px;padding:4px 6px;margin-bottom:6px;max-height:44px;overflow:hidden;}',
  '.h-acts{display:flex;gap:6px;}',
  '.picker{position:fixed;width:305px;max-height:380px;display:flex;flex-direction:column;background:#fff;color:#1e293b;border:1px solid #cbd5e1;border-radius:11px;box-shadow:0 16px 38px rgba(15,23,42,.32);overflow:hidden;z-index:2147483647;}',
  '.pk-h{background:#003865;color:#fff;padding:8px 10px;display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700;}',
  '.pk-prev{padding:6px 10px;background:#f1f5f9;border-bottom:1px solid #e2e8f0;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
  '.pk-s{margin:6px 8px;padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:11.5px;outline:none;}',
  '.pk-s:focus{border-color:#0f62fe;}',
  '.pk-l{overflow-y:auto;padding:2px 6px 8px;flex:1;}',
  '.pk-g{font-size:9.5px;font-weight:700;text-transform:uppercase;color:#64748b;padding:6px 5px 3px;}',
  '.pk-r{display:flex;gap:4px;margin-bottom:2px;}',
  '.pk-b{flex:1;text-align:left;background:#fff;border:1px solid transparent;border-radius:6px;padding:5px 7px;font-size:11.5px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;color:#1e293b;}',
  '.pk-b:hover{background:#eff6ff;border-color:#bfdbfe;color:#003865;}',
  '.pk-plus{background:#eff6ff;border:1px solid #bfdbfe;color:#0f62fe;border-radius:5px;padding:4px 7px;font-weight:700;font-size:11px;cursor:pointer;}',
  '.saved{font-size:9.5px;font-weight:700;color:#15803d;background:#dcfce7;padding:1px 5px;border-radius:999px;}',
  '.modal-bg{position:absolute;inset:0;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:8px;}',
  '.modal{display:flex;flex-direction:column;background:#fff;width:100%;border-radius:10px;border:1px solid #cbd5e1;padding:10px;max-height:100%;overflow:hidden;}',
  '.seg{display:flex;flex-shrink:0;background:#e2e8f0;padding:3px;border-radius:8px;gap:3px;margin:5px 0 7px;}',
  '.seg-b{flex:1;border:none;border-radius:6px;padding:5px 8px;font-size:11.5px;font-weight:700;color:#475569;background:transparent;cursor:pointer;}',
  '.seg-b.active{background:#fff;color:#003865;box-shadow:0 1px 2px rgba(0,0,0,.1);}',
  '.m-types{display:grid;grid-template-columns:1fr 1fr;gap:5px;flex:1;min-height:0;overflow-y:auto;}',
  '.t-btn{width:100%;text-align:left;background:#f8fafc;border:1px solid #cbd5e1;border-radius:7px;padding:6px 8px;margin:0;font-size:11px;line-height:1.25;font-weight:700;color:#003865;cursor:pointer;display:flex;align-items:center;}',
  '.t-btn:hover{background:#eff6ff;border-color:#0f62fe;}',
  '.m-opts{flex-shrink:0;background:#fff;border-top:1px solid #e2e8f0;margin-top:7px;padding-top:6px;display:flex;flex-direction:column;gap:4px;}',
  '.m-opt{display:flex;gap:6px;align-items:center;font-size:11px;cursor:pointer;line-height:1.2;}',
  '.m-opt input{margin:0;flex-shrink:0;}',
  '.toast{position:fixed;bottom:60px;left:16px;background:#003865;color:#fff;border:1px solid #0f62fe;border-radius:9px;padding:8px 12px;font-size:12px;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,.3);z-index:2147483647;}'
].join('');

shadow.innerHTML='<style>'+css+'</style>'
  +'<button class="fab" type="button"><span class="logo">'+SHIELD_SVG+'</span><span class="dot"></span><span class="fab-txt">Basis Capture</span></button>'
  +'<div class="panel">'
    +'<div class="hdr"><div class="hdr-l"><span class="logo-h">'+SHIELD_SVG+'</span><div><div class="hdr-title">Basis Capture</div><div class="hdr-sub">ServiceNow → ARM / BRM</div></div></div>'
    +'<div class="hdr-btns"><button class="ib min-btn" type="button" title="Minimizar">—</button><button class="ib close-all" type="button" title="Fechar">×</button></div></div>'
    +'<div class="bar"><span>Seleção de texto:</span><button class="cap-btn" type="button">Captura ativa</button></div>'
    +'<div class="tabs"><button class="tab t-fields active" type="button">Campos (0)</button><button class="tab t-hist" type="button">Histórico (0)</button></div>'
    +'<div class="body p-fields"></div>'
    +'<div class="body p-hist hidden"></div>'
    +'<div class="ftr f-fields"><button class="btn-s clr-btn" type="button">Limpar</button><button class="btn-p send-btn" type="button" disabled>Enviar (ARM / BRM)</button></div>'
    +'<div class="modal-bg hidden"><div class="modal">'
      +'<div class="item-h" style="flex-shrink:0;margin-bottom:2px"><span class="lbl" style="font-size:13px">Escolha o destino e tipo</span><button class="x m-close" type="button">×</button></div>'
      +'<div class="seg"><button class="seg-b seg-arm active" type="button">ARM</button><button class="seg-b seg-brm" type="button">BRM</button></div>'
      +'<div class="m-types"></div>'
      +'<div class="m-opts">'
        +'<label class="m-opt" style="color:#003865;font-weight:600"><input type="checkbox" class="pwa-copy-mode"/><span>Copiar para PWA (não abre aba)</span></label>'
        +'<label class="m-opt" style="color:#475569"><input type="checkbox" class="clr-after" checked/><span>Limpar campos após enviar</span></label>'
      +'</div>'
    +'</div></div>'
  +'</div>'
  +'<div class="toast hidden"></div>';

var fab=shadow.querySelector('.fab');
var dot=shadow.querySelector('.dot');
var fabTxt=shadow.querySelector('.fab-txt');
var panel=shadow.querySelector('.panel');
var capBtn=shadow.querySelector('.cap-btn');
var tFields=shadow.querySelector('.t-fields');
var tHist=shadow.querySelector('.t-hist');
var pFields=shadow.querySelector('.p-fields');
var pHist=shadow.querySelector('.p-hist');
var fFields=shadow.querySelector('.f-fields');
var clrBtn=shadow.querySelector('.clr-btn');
var sendBtn=shadow.querySelector('.send-btn');
var modalBg=shadow.querySelector('.modal-bg');
var segArm=shadow.querySelector('.seg-arm');
var segBrm=shadow.querySelector('.seg-brm');
var mTypes=shadow.querySelector('.m-types');
var pwaCopyMode=shadow.querySelector('.pwa-copy-mode');
var clrAfter=shadow.querySelector('.clr-after');
var toastEl=shadow.querySelector('.toast');

function showToast(msg){
  toastEl.textContent=msg;
  toastEl.classList.remove('hidden');
  if(toastTimer) clearTimeout(toastTimer);
  toastTimer=setTimeout(function(){toastEl.classList.add('hidden');},2400);
}

function closePicker(){
  if(pickerEl){pickerEl.remove();pickerEl=null;}
}

function setCapture(on){
  captureOn=!!on;
  capBtn.textContent=captureOn?'Captura ativa':'Pausada';
  capBtn.classList.toggle('off',!captureOn);
  dot.classList.toggle('off',!captureOn);
  if(!captureOn) closePicker();
}

function switchTab(tab){
  activeTab=tab;
  var isF=tab==='fields';
  tFields.classList.toggle('active',isF);
  tHist.classList.toggle('active',!isF);
  pFields.classList.toggle('hidden',!isF);
  pHist.classList.toggle('hidden',isF);
  fFields.classList.toggle('hidden',!isF);
}

function renderSendTypes(){
  var isArm=sendTarget==='ARM';
  segArm.classList.toggle('active',isArm);
  segBrm.classList.toggle('active',!isArm);
  mTypes.innerHTML='';
  var list=isArm?ARM_TYPES:BRM_TYPES;
  list.forEach(function(rt){
    var b=document.createElement('button');b.type='button';b.className='t-btn';b.textContent=rt;
    b.onclick=function(){sendToTarget(sendTarget,rt,Object.assign({},state.fields),clrAfter.checked,!!(pwaCopyMode&&pwaCopyMode.checked));};
    mTypes.appendChild(b);
  });
}

function sendToTarget(target,subType,fieldsObj,clearAfter,copyOnly){
  var clean={};
  Object.keys(fieldsObj||{}).forEach(function(k){
    var v=fieldsObj[k];
    if(typeof v==='string'&&v.trim()) clean[k]=v.trim();
  });

  var isBrm=target==='BRM';
  var payload=isBrm
    ? {tipo:subType,fields:mapFieldsForBrm(clean),source:'basis-capture'}
    : {requestType:subType,fields:clean,source:'basis-capture'};
  var encoded=encodePayload(payload);

  var histItem={
    id:Date.now()+'-'+Math.random().toString(36).slice(2,6),
    sentAt:new Date().toISOString(),
    target:target,
    requestType:subType,
    fields:clean
  };
  state.history=[histItem].concat(state.history).slice(0,MAX_HIST);
  if(clearAfter) state.fields={};
  saveState();
  renderAll();
  modalBg.classList.add('hidden');

  if(copyOnly){
    var prefix=isBrm?'SAPBASIS_BRM:':'SAPBASIS_ARM:';
    copyTextFallback(prefix+encoded);
    showToast('Copiado! Vá ao PWA ('+target+') e clique em "Colar do ServiceNow"');
    return;
  }

  var url=isBrm
    ? state.origin+'/#/brm-manutencao?brmImport='+encoded
    : state.origin+'/#/arm-grc?armImport='+encoded;
  window.open(url,'_blank');
  showToast('Enviado para '+target+' ('+subType+')');
}

function renderAll(){
  var fEntries=Object.keys(state.fields).filter(function(k){return typeof state.fields[k]==='string'&&state.fields[k].trim();});
  tFields.textContent='Campos ('+fEntries.length+')';
  tHist.textContent='Histórico ('+state.history.length+')';
  fabTxt.textContent='Basis Capture'+(fEntries.length?' ('+fEntries.length+')':'');
  sendBtn.disabled=fEntries.length===0;
  clrBtn.disabled=fEntries.length===0;

  pFields.innerHTML='';
  if(fEntries.length===0){
    pFields.innerHTML='<div class="empty"><strong>Selecione qualquer texto</strong> no chamado do ServiceNow para guardar em um campo da ARM ou BRM.<div class="tip">Se a janela de envio for bloqueada, permita <strong>Pop-ups e redirecionamentos</strong> para o ServiceNow.</div></div>';
  } else {
    fEntries.forEach(function(k){
      var meta=BY_KEY[k]||{l:k,m:0};
      var card=document.createElement('div');card.className='item';
      var h=document.createElement('div');h.className='item-h';
      var l=document.createElement('span');l.className='lbl';l.textContent=meta.l;h.appendChild(l);
      var rm=document.createElement('button');rm.type='button';rm.className='x';rm.textContent='×';
      rm.onclick=function(){delete state.fields[k];saveState();renderAll();};
      h.appendChild(rm);card.appendChild(h);
      var inp=document.createElement(meta.m?'textarea':'input');
      inp.className='inp';if(meta.m) inp.rows=2;else inp.type='text';
      inp.value=state.fields[k];
      inp.onchange=function(){
        var v=inp.value.trim();
        if(v) state.fields[k]=v;else delete state.fields[k];
        saveState();renderAll();
      };
      card.appendChild(inp);pFields.appendChild(card);
    });
  }

  pHist.innerHTML='';
  if(state.history.length===0){
    pHist.innerHTML='<div class="empty">Nenhum envio registrado ainda. Todo envio para ARM ou BRM ficará salvo aqui para reenviar quando precisar.</div>';
  } else {
    var top=document.createElement('div');top.className='item-h';top.style.marginBottom='6px';
    var sp=document.createElement('span');sp.style.cssText='font-size:11px;color:#475569';sp.textContent=state.history.length+' envio(s)';
    var clh=document.createElement('button');clh.type='button';clh.className='btn-s';clh.textContent='Limpar histórico';
    clh.onclick=function(){state.history=[];saveState();renderAll();};
    top.appendChild(sp);top.appendChild(clh);pHist.appendChild(top);

    state.history.forEach(function(entry){
      var f=entry.fields||{};
      var ks=Object.keys(f);
      var tgt=entry.target==='BRM'?'BRM':'ARM';
      var card=document.createElement('div');card.className='item';
      var h=document.createElement('div');h.className='item-h';
      var t=document.createElement('span');t.className='lbl';t.textContent=f.chamado||f.abertoPor||f.nomeCompleto||'Envio '+tgt;
      var rm=document.createElement('button');rm.type='button';rm.className='x';rm.textContent='×';
      rm.onclick=function(){state.history=state.history.filter(function(x){return x.id!==entry.id;});saveState();renderAll();};
      h.appendChild(t);h.appendChild(rm);card.appendChild(h);
      var m=document.createElement('div');m.className='h-meta';
      var bg=document.createElement('span');bg.className='badge'+(tgt==='BRM'?' badge-brm':'');bg.textContent=tgt+' · '+(entry.requestType||'');
      var dt=document.createElement('span');dt.textContent=ks.length+' campo(s) · '+fmtDate(entry.sentAt);
      m.appendChild(bg);m.appendChild(dt);card.appendChild(m);
      if(ks.length){
        var pv=document.createElement('div');pv.className='h-prev';
        pv.textContent=ks.slice(0,3).map(function(k){return (BY_KEY[k]?BY_KEY[k].l:k)+': '+String(f[k]).slice(0,45);}).join(' · ');
        card.appendChild(pv);
      }
      var ac=document.createElement('div');ac.className='h-acts';
      var ld=document.createElement('button');ld.type='button';ld.className='btn-s';ld.style.flex='1';ld.textContent='Carregar';
      ld.onclick=function(){state.fields=Object.assign({},f);saveState();renderAll();switchTab('fields');};
      var rs=document.createElement('button');rs.type='button';rs.className='btn-p';rs.style.cssText='flex:1;padding:5px 8px;font-size:11px';rs.textContent='Reenviar';
      rs.onclick=function(){sendToTarget(tgt,entry.requestType,f,false,!!(pwaCopyMode&&pwaCopyMode.checked));};
      ac.appendChild(ld);ac.appendChild(rs);card.appendChild(ac);
      pHist.appendChild(card);
    });
  }
}

function openPicker(text,x,y){
  closePicker();
  var pk=document.createElement('div');pk.className='picker';
  pk.style.left=Math.max(10,Math.min(x,window.innerWidth-315))+'px';
  pk.style.top=Math.max(10,Math.min(y,window.innerHeight-390))+'px';
  pk.innerHTML='<div class="pk-h"><span>Guardar no campo (ARM / BRM)</span><button class="x pk-x" type="button" style="color:#fff">×</button></div>'
    +'<div class="pk-prev"></div><input class="pk-s" type="text" placeholder="Filtrar campo..." /><div class="pk-l"></div>';
  var prev=pk.querySelector('.pk-prev');prev.textContent='Texto: '+text;prev.title=text;
  pk.querySelector('.pk-x').onclick=closePicker;
  var inp=pk.querySelector('.pk-s');
  var list=pk.querySelector('.pk-l');
  function fill(q){
    var nq=norm(q);list.innerHTML='';
    GROUPS.forEach(function(gr){
      var ms=gr.f.filter(function(it){return !nq||norm(it.l+' '+gr.g).indexOf(nq)>=0;});
      if(!ms.length) return;
      var gt=document.createElement('div');gt.className='pk-g';gt.textContent=gr.g;list.appendChild(gt);
      ms.forEach(function(it){
        var r=document.createElement('div');r.className='pk-r';
        var b=document.createElement('button');b.type='button';b.className='pk-b';
        var sp=document.createElement('span');sp.textContent=it.l;b.appendChild(sp);
        if(state.fields[it.k]){var sv=document.createElement('span');sv.className='saved';sv.textContent='Salvo';b.appendChild(sv);}
        b.onclick=function(){state.fields[it.k]=text;saveState();renderAll();showToast('Salvo em "'+it.l+'"');closePicker();};
        r.appendChild(b);
        if(it.m&&state.fields[it.k]){
          var pl=document.createElement('button');pl.type='button';pl.className='pk-plus';pl.textContent='+';pl.title='Adicionar linha';
          pl.onclick=function(){state.fields[it.k]+='\\n'+text;saveState();renderAll();showToast('Adicionado em "'+it.l+'"');closePicker();};
          r.appendChild(pl);
        }
        list.appendChild(r);
      });
    });
  }
  fill('');inp.oninput=function(){fill(inp.value);};
  shadow.appendChild(pk);pickerEl=pk;
}

function getSelectionFromWin(win,ev){
  try{
    var act=win.document.activeElement;
    if(act&&act.shadowRoot&&act.shadowRoot.activeElement) act=act.shadowRoot.activeElement;
    if(act&&(act.tagName==='INPUT'||act.tagName==='TEXTAREA')&&typeof act.selectionStart==='number'&&act.selectionStart!==act.selectionEnd){
      var tx=String(act.value||'').slice(act.selectionStart,act.selectionEnd).trim();
      if(tx){
        var r=act.getBoundingClientRect();
        return {text:tx,x:(ev&&typeof ev.clientX==='number'&&ev.clientX>0)?ev.clientX:r.left+12,y:(ev&&typeof ev.clientY==='number'&&ev.clientY>0)?ev.clientY+12:r.bottom+8};
      }
    }
    var sel=win.getSelection?win.getSelection():null;
    if(sel&&!sel.isCollapsed){
      var t=sel.toString().trim();
      if(t){
        var rx=(ev&&typeof ev.clientX==='number'&&ev.clientX>0)?ev.clientX:160;
        var ry=(ev&&typeof ev.clientY==='number'&&ev.clientY>0)?ev.clientY+12:140;
        try{
          if(sel.rangeCount>0){
            var br=sel.getRangeAt(0).getBoundingClientRect();
            if(br&&(br.width>0||br.height>0)){rx=br.left;ry=br.bottom+8;}
          }
        }catch(e){}
        return {text:t,x:rx,y:ry};
      }
    }
  }catch(e){}
  return null;
}

function findFramesDeep(root,out){
  try{
    if(!root||!root.querySelectorAll) return;
    var walker=root.querySelectorAll('iframe,frame');
    for(var i=0;i<walker.length;i++) out.push(walker[i]);
    var all=root.querySelectorAll('*');
    for(var j=0;j<all.length;j++){
      var el=all[j];
      if(el&&el.shadowRoot) findFramesDeep(el.shadowRoot,out);
    }
  }catch(e){}
}

var boundDocs=new WeakSet();
var lastSelectedText='';
function handleWinSelection(win,ev){
  if(!captureOn) return;
  if(ev&&ev.composedPath&&ev.composedPath().indexOf(host)>=0) return;
  setTimeout(function(){
    var info=getSelectionFromWin(win,ev);
    if(!info) return;
    if(info.text===lastSelectedText&&pickerEl) return;
    lastSelectedText=info.text;
    var ox=info.x,oy=info.y;
    var cur=win;
    try{
      while(cur&&cur!==window&&cur.frameElement){
        var fr=cur.frameElement.getBoundingClientRect();
        ox+=fr.left;oy+=fr.top;
        cur=cur.parent;
      }
    }catch(e){}
    openPicker(info.text,ox,oy);
  },30);
}

function bindWin(win){
  try{
    if(!win||!win.document) return;
    if(!boundDocs.has(win.document)){
      boundDocs.add(win.document);
      win.document.addEventListener('mouseup',function(ev){handleWinSelection(win,ev);},true);
      win.document.addEventListener('keyup',function(ev){if(ev.shiftKey) handleWinSelection(win,ev);},true);
      win.document.addEventListener('keydown',function(ev){if(ev.key==='Escape') closePicker();},true);
    }
    var frames=[];
    findFramesDeep(win.document,frames);
    for(var i=0;i<frames.length;i++){
      try{
        var cw=frames[i].contentWindow;
        if(cw) bindWin(cw);
        if(!frames[i].dataset.sapBasisBound){
          frames[i].dataset.sapBasisBound='1';
          frames[i].addEventListener('load',function(){
            try{if(this.contentWindow) bindWin(this.contentWindow);}catch(e){}
          });
        }
      }catch(e){}
    }
  }catch(e){}
}

function cleanupAll(){
  closePicker();
  if(pollId) clearInterval(pollId);
  if(mo) mo.disconnect();
  host.remove();
}
segArm.onclick=function(){sendTarget='ARM';renderSendTypes();};
segBrm.onclick=function(){sendTarget='BRM';renderSendTypes();};
fab.onclick=function(){var h=panel.classList.toggle('hidden');host.dataset.minimized=h?'1':'0';};
shadow.querySelector('.min-btn').onclick=function(){panel.classList.add('hidden');host.dataset.minimized='1';};
shadow.querySelector('.close-all').onclick=cleanupAll;
capBtn.onclick=function(){setCapture(!captureOn);};
tFields.onclick=function(){switchTab('fields');};
tHist.onclick=function(){switchTab('history');};
clrBtn.onclick=function(){state.fields={};saveState();renderAll();};
sendBtn.onclick=function(){renderSendTypes();modalBg.classList.remove('hidden');};
shadow.querySelector('.m-close').onclick=function(){modalBg.classList.add('hidden');};

renderAll();
renderSendTypes();
bindWin(window);
var pollId=setInterval(function(){bindWin(window);},1500);
var mo=new MutationObserver(function(){bindWin(window);});
mo.observe(document.documentElement,{childList:true,subtree:true});
window.__sapBasisBmCleanup=cleanupAll;
document.documentElement.appendChild(host);
})();`;

  return `javascript:${encodeURIComponent(source)}`;
}
