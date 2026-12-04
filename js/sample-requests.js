window.SampleRequests=(()=>{
  const fields=[
    {label:'No.'},
    {label:'Tarikan'},
    {label:'Document No.'},
    {label:'Season'},
    {label:'Style'},
    {label:'Article'},
    {label:'Size'},
    {label:'Status Sample'},
    {label:'Qty MO'},
    {label:'Description'},
    {label:'Product Category'},
    {label:'Allocation'}
  ];
  const tableFields=[...fields,{label:'File',source:true}];
  const filters=[
    {key:'season',header:'Season',label:'Season',allLabel:'All seasons'},
    {key:'status-sample',header:'Status Sample',label:'Status Sample',allLabel:'All statuses'},
    {key:'product-category',header:'Product Category',label:'Product Ctg',allLabel:'All categories'}
  ];
  const documentNoFieldIndex=fields.findIndex(field=>field.label==='Document No.');
  const dateFieldLabels=new Set(['MO Created','MO Updated','Tgl MO Completed']);
  const headerAliases={
    'Style':['STYLE','Style No.','Style Number','Item No./Style Number'],
    'Article':['ART#','Article #','Article Number','Article No.'],
    'Size':['SIZE'],
    'Status Sample':['Sample Status'],
    'Qty MO':['QTY','Quantity','Order Qty.','Order Qty'],
    'PIC':['MD/PIC','MD','CFT/PIC'],
    'Tarikan':['Tarikan MO'],
    'Description':['ARTWORK DESCRIPTION','Artwork Details'],
    'Color':['COLORWAY','Colorway','Colourway'],
    'MO Created':['MO Created Date','Date MO Created','Created Date','Date Created','MO Created At'],
    'MO Updated':['MO Updated Date','Date MO Updated','Updated Date','Date Updated','MO Updated At'],
    'Tgl MO Completed':['Tgl. MO Completed','Tanggal MO Completed','Tanggal MO Selesai','Date MO Completed','MO Completed Date','MO Completion Date','Completed Date'],
    'Product Category':['Product Ctg','Product Cat','Category'],
    'Doc Status':['Document Status','Doc. Status','Document Status Code','Doc Status Code']
  };
  let renderSequence=0;
  let pendingSourceRow=null;
  let openImportAfterRender=false;
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[char]));
  const normalizeHeader=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();

  function pageHeading(source){
    const canEdit=AppState.canEdit();
    return `<div class="page-heading sample-request-heading"><div><p class="eyebrow">SAMPLE WORKFLOW</p><h1>Sample Request Management</h1><p class="page-subtitle">Active MO files are listed together, with the source file identified on each row.</p><span class="file-category-badge file-category-mo">MO files</span></div><div class="sample-request-heading-actions">${canEdit?`<div class="sample-request-import-actions"><input id="sample-request-file-input" type="file" accept=".xlsx,.xls,.csv" hidden><button id="sample-request-import" class="primary-btn" type="button">⇧ Import MO file</button>${source?.kind==='page'?'<button id="sample-request-use-active" class="select" type="button">Use active workbook</button>':''}</div>`:''}</div></div><p id="sample-request-import-status" class="sample-request-import-status" role="status" hidden></p>`;
  }

  function bindPageImport(app,source){
    const input=app.querySelector('#sample-request-file-input');
    const button=app.querySelector('#sample-request-import');
    if(!button)return;
    const status=app.querySelector('#sample-request-import-status');
    button.onclick=()=>input.click();
    input.onchange=async()=>{
      const file=input.files?.[0];
      if(!file)return;
      try{AppState.requireEditor()}catch(error){App.toast(error.message,'error');return}
      button.disabled=true;
      button.textContent='Importing…';
      status.hidden=false;
      status.classList.remove('is-error');
      status.textContent=`Reading ${file.name}…`;
      try{
        const workbook=await ImportWizard.parseFile(await file.arrayBuffer(),file.name);
        if(!workbook.sheets?.length)throw new Error('The workbook contains no readable worksheets.');
        const importedFile=await SampleData.importPageWorkbook(file.name,workbook);
        let notificationError=null;
        if(AppState.currentUser?.role==='admin'){
          try{await AppState.notifyDepartmentsOfImport(importedFile,'imported')}
          catch(error){notificationError=error.message}
        }
        await render();
        const recordCount=document.getElementById('sample-request-count')?.textContent;
        const importStatus=document.querySelector('#sample-request-import-status');
        if(importStatus)importStatus.hidden=false;
        if(importStatus)importStatus.textContent=recordCount
          ?`${file.name} imported to Files and loaded here: ${recordCount}.`
          :`${file.name} imported to Files. No rows matched the Sample Request Management columns.`;
        App.toast(`${file.name} imported to Files and loaded in Sample Request Management.`);
        if(notificationError)App.toast(`Import succeeded, but department notifications could not be saved: ${notificationError}`,'error');
      }catch(error){
        status.classList.add('is-error');
        status.textContent=`Could not import ${file.name}: ${error.message}`;
        App.toast(`Could not import ${file.name}: ${error.message}`,'error');
        button.disabled=false;
        button.textContent='⇧ Import file';
      }finally{
        input.value='';
      }
    };
    const useActive=app.querySelector('#sample-request-use-active');
    if(useActive)useActive.onclick=async()=>{
      try{AppState.requireEditor()}catch(error){App.toast(error.message,'error');return}
      useActive.disabled=true;
      try{
        await SampleData.clearPageWorkbook();
        render();
      }catch(error){
        useActive.disabled=false;
        App.toast(`Could not switch back to the active workbook: ${error.message}`,'error');
      }
    };
  }

  function openPageSourceRow(entry,displayColumns){
    const drawer=document.getElementById('drawer');
    const canEdit=entry.source.editable&&AppState.canEdit();
    const editButton=canEdit?'<button id="sample-request-row-edit" class="select" type="button">Edit row</button>':'';
    drawer.innerHTML=`<div class="drawer-head"><div><div class="font-semibold">${esc(entry.sheet.name)}</div><div class="text-xs text-slate-500">${esc(entry.source.fileName)} · v${esc(entry.source.versionNo)} · source row ${entry.row.sourceRow}</div></div><div class="drawer-head-actions">${editButton}<button id="drawerClose" class="icon-btn" aria-label="Close row details">×</button></div></div><div class="drawer-body">${displayColumns.map(({header,displayValue})=>`<div class="field-grid"><div class="field-label">${esc(header||'—')}</div><div class="field-value">${sourceRowValueMarkup(header,displayValue)}</div></div>`).join('')}<div class="create-row-actions"><button id="sample-request-view-monitoring" class="select" type="button">View in Sample Room Monitoring</button></div></div>`;
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden','false');
    document.getElementById('drawerBackdrop').classList.add('open');
    document.getElementById('drawerClose').onclick=Drawer.close;
    drawer.querySelector('#sample-request-row-edit')?.addEventListener('click',()=>openPageSourceRowEditor(entry,displayColumns));
    drawer.querySelector('#sample-request-view-monitoring').onclick=()=>SampleRoomMonitoring.openFromRequest(entry.source.id,entry.sheetIndex,entry.row.index);
  }

  function sourceRowValueMarkup(header,displayValue){
    const value=String(displayValue??'');
    const isRasterImage=/^data:image\/(?:png|jpe?g|gif|webp);base64,/i.test(value);
    if(normalizeHeader(header)==='minisheet'&&isRasterImage){
      return `<img class="srm-minisheet-preview" src="${esc(value)}" alt="Minisheet image">`;
    }
    return esc(displayValue);
  }

  function openPageSourceRowEditor(entry,displayColumns){
    const drawer=document.getElementById('drawer');
    const fields=displayColumns.map(({header,sourceIndex,displayValue})=>{
      if(sourceIndex<0)return `<div class="field-grid"><div class="field-label">${esc(header||'—')}</div><div class="field-value">${esc(displayValue)}</div></div>`;
      const rawValue=entry.row.values[sourceIndex];
      const value=dateFieldLabels.has(header)?AppState.formatDateValue(rawValue)||'':String(rawValue??'');
      const type=dateFieldLabels.has(header)?'date':'text';
      return `<label class="edit-row-field"><span>${esc(header||'—')}</span><input class="filter-input" type="${type}" data-page-source-column="${sourceIndex}" value="${esc(value)}"></label>`;
    }).join('');
    drawer.innerHTML=`<div class="drawer-head"><div><div class="font-semibold">Edit row · ${esc(entry.sheet.name)}</div><div class="text-xs text-slate-500">Changes are saved to ${esc(entry.source.fileName)}.</div></div><button id="drawerClose" class="icon-btn" aria-label="Close row editor">×</button></div><div class="drawer-body"><form id="sample-request-row-form"><div class="edit-row-form">${fields}</div><div class="create-row-actions"><button id="sample-request-row-cancel" class="select" type="button">Cancel</button><button id="sample-request-row-save" class="primary-btn" type="submit">Save changes</button></div></form></div>`;
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden','false');
    document.getElementById('drawerBackdrop').classList.add('open');
    drawer.querySelector('#drawerClose').onclick=Drawer.close;
    drawer.querySelector('#sample-request-row-cancel').onclick=()=>openPageSourceRow(entry,displayColumns);
    const form=drawer.querySelector('#sample-request-row-form');
    const saveButton=drawer.querySelector('#sample-request-row-save');
    const inputs=[...form.querySelectorAll('[data-page-source-column]')];
    const initialValues=new Map(inputs.map(input=>[input.dataset.pageSourceColumn,input.value]));
    const updateSaveState=()=>{saveButton.disabled=!inputs.some(input=>input.value!==initialValues.get(input.dataset.pageSourceColumn))};
    inputs.forEach(input=>{
      input.oninput=updateSaveState;
      input.onchange=updateSaveState;
    });
    updateSaveState();
    form.onsubmit=event=>{
      event.preventDefault();
      savePageSourceRow(entry,form,initialValues);
    };
  }

  async function savePageSourceRow(entry,form,initialValues){
    AppState.requireEditor();
    const changes=[...form.querySelectorAll('[data-page-source-column]')]
      .map(input=>({column:Number(input.dataset.pageSourceColumn),value:input.value}))
      .filter(change=>change.value!==initialValues.get(String(change.column)));
    if(!changes.length)return;
    const button=form.querySelector('#sample-request-row-save');
    button.disabled=true;
    button.textContent='Saving…';
    try{
      await SampleData.updateSourceRow(entry.source.id,entry.sheetIndex,entry.row.index,Object.fromEntries(changes.map(change=>[change.column,change.value])));
      App.toast(`Saved ${changes.length} field${changes.length===1?'':'s'} to ${entry.source.fileName}.`);
      Drawer.close();
      render();
    }catch(error){
      button.disabled=false;
      button.textContent='Save changes';
      App.toast(`Could not save the source row: ${error.message}`,'error');
    }
  }

  function sourceColumn(sheet,header){
    const aliases=new Set([header,...(headerAliases[header]||[])].map(normalizeHeader));
    if(header==='Document No.')aliases.add(normalizeHeader('Document Number'));
    return sheet.headers.findIndex(sourceHeader=>aliases.has(normalizeHeader(sourceHeader)));
  }

  function fieldValue(entry,index,rowNumber){
    const column=entry.columns[index];
    const sourceValue=column<0?'':AppState.displayCell(entry.sheet,entry.row.index,column);
    return index===0&&(!sourceValue||sourceValue==='—')?String(rowNumber+1):sourceValue;
  }

  function recordCompleteness(entry){
    return entry.row.values.reduce((count,value,index)=>{
      if(index===0)return count;
      const text=String(value??'').trim();
      return count+(text&&text!=='—'?1:0);
    },0);
  }

  function deduplicateByDocumentNo(entries){
    const sources=new Map();
    entries.forEach(entry=>{
      if(!sources.has(entry.source.id))sources.set(entry.source.id,[]);
      sources.get(entry.source.id).push(entry);
    });
    return [...sources.values()].flatMap(sourceEntries=>{
      const selected=new Map();
      const unnumbered=new Set();
      sourceEntries.forEach(entry=>{
        const column=entry.columns[documentNoFieldIndex];
        const raw=column<0?'':String(entry.row.values[column]??'');
        if(!raw.trim()){
          unnumbered.add(entry);
          return;
        }
        const current=selected.get(raw);
        if(!current||recordCompleteness(entry)>recordCompleteness(current))selected.set(raw,entry);
      });
      const chosen=new Set([...selected.values(),...unnumbered]);
      return sourceEntries.filter(entry=>chosen.has(entry));
    });
  }

  function filterValue(entry,header){
    const index=fields.findIndex(field=>field.label===header);
    if(index<0||entry.columns[index]<0)return '';
    const value=AppState.displayCell(entry.sheet,entry.row.index,entry.columns[index]);
    return String(value??'').trim()==='—'?'':String(value??'').trim();
  }

  async function render(){
    const app=document.getElementById('app');
    const sequence=++renderSequence;
    let source,sources;
    try{source=await SampleData.getRequestSource()}
    catch(error){
      app.innerHTML=`<section class="card empty-export" role="alert"><strong>Could not load Sample Request Management data</strong><span>${esc(error.message)}</span></section>`;
      return;
    }
    try{sources=await SampleData.getSources()}
    catch(error){
      app.innerHTML=`<section class="card empty-export" role="alert"><strong>Could not load imported files</strong><span>${esc(error.message)}</span></section>`;
      return;
    }
    if(sequence!==renderSequence)return;
    let requestSources;
    try{requestSources=await SampleData.getRequestSources()}
    catch(error){
      app.innerHTML=`<section class="card empty-export" role="alert"><strong>Could not load Sample Request Management files</strong><span>${esc(error.message)}</span></section>`;
      return;
    }
    if(sequence!==renderSequence)return;
    if(!requestSources.length){
      app.innerHTML=`${pageHeading(source)}<section class="card empty-export"><strong>${source?'The selected source has no worksheets':'No Sample Request Management source selected'}</strong><span>Import an Excel or CSV file here to use it in Sample Request Management and Sample Room Monitoring.</span></section>`;
      bindPageImport(app,source);
      if(openImportAfterRender){
        openImportAfterRender=false;
        app.querySelector('#sample-request-file-input')?.click();
      }
      return;
    }

    let rows=[];
    let matchedFieldCount=0;
    requestSources.forEach(requestSource=>{
      const sheets=requestSource.workbook?.sheets||[];
      for(let sheetIndex=0;sheetIndex<sheets.length;sheetIndex++){
        const sheet=sheets[sheetIndex];
        const columns=fields.map(field=>sourceColumn(sheet,field.label));
        matchedFieldCount=Math.max(matchedFieldCount,columns.filter((column,index)=>index>0&&column>=0).length);
        if(!columns.some((column,index)=>index>0&&column>=0))continue;
        for(const row of AppState.rowsFor(sheet)){
          const hasValues=columns.some((column,index)=>index>0&&column>=0&&String(row.values[column]??'').trim()!=='');
          if(hasValues){
            rows.push({sheet,sheetIndex,row,columns,source:requestSource});
          }
        }
      }
    });
    rows=deduplicateByDocumentNo(rows);

    const filterOptions=filters.map(filter=>({
      ...filter,
      values:[...new Set(rows.map(entry=>filterValue(entry,filter.header)).filter(Boolean))]
        .sort((a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'}))
    }));
    const lastEntryBySource=new Map();
    rows.forEach(entry=>lastEntryBySource.set(entry.source.id,entry));

    app.innerHTML=`${pageHeading(source)}
      ${matchedFieldCount?`<section class="card sample-request-table-panel" aria-label="Sample request records"><div class="sample-request-table-summary"><strong id="sample-request-count" aria-live="polite">${rows.length} matching ${rows.length===1?'record':'records'}</strong><span>${requestSources.length} file${requestSources.length===1?'':'s'} loaded</span></div>
        <div class="sample-request-filters" aria-label="Filter and search sample requests">${filterOptions.map(filter=>`<label class="sample-request-filter-field" for="sample-request-filter-${filter.key}"><span>${esc(filter.label)}</span><select id="sample-request-filter-${filter.key}" class="select sample-request-filter" data-filter-key="${filter.key}" ${filter.values.length?'':'disabled'}><option value="">${esc(filter.allLabel)}</option>${filter.values.map(value=>`<option value="${esc(value)}">${esc(value)}</option>`).join('')}</select></label>`).join('')}<label class="sample-request-filter-field sample-request-search-field" for="sample-request-search"><span>Search all details</span><input id="sample-request-search" class="filter-input" type="search" placeholder="Search table details" aria-label="Search all details in the sample request table" autocomplete="off"></label></div>
        <div class="grid-scroll sample-request-table-scroll"><table class="data-table sample-requests-table"><thead><tr>${tableFields.map(field=>`<th scope="col">${esc(field.label)}</th>`).join('')}</tr></thead><tbody>${rows.length?`${rows.map((entry,rowNumber)=>{
          const isLastInFile=lastEntryBySource.get(entry.source.id)===entry;
          return `<tr class="sample-request-record ${isLastInFile?'sample-request-file-end':''}" data-request-source="${esc(entry.source.id)}" data-request-sheet="${entry.sheetIndex}" data-request-row="${entry.row.index}" ${filterOptions.map(filter=>`data-filter-${filter.key}="${esc(filterValue(entry,filter.header))}"`).join(' ')} tabindex="0" aria-label="View all data from ${esc(entry.sheet.name)}, source row ${entry.row.sourceRow} in ${esc(entry.source.fileName)}${isLastInFile?', last displayed row in this file':''}">${tableFields.map((field,index)=>{
          if(field.source)return `<td><span class="sample-request-file-indicator" title="${esc(entry.source.fileName)}">${esc(entry.source.fileName)}</span>${isLastInFile?'<span class="sample-request-file-end-label" title="Last row in file">Last row</span>':''}</td>`;
          const value=fieldValue(entry,index,rowNumber);
          const source=index===0?` title="${esc(`${entry.sheet.name} · source row ${entry.row.sourceRow}`)}"`:'';
          return `<td${source}>${esc(value)}</td>`;
        }).join('')}</tr>`;
        }).join('')}<tr class="sample-request-filter-empty" hidden><td class="sample-request-no-matches" colspan="${tableFields.length}">No records match the selected filters.</td></tr>`:`<tr><td class="sample-request-no-matches" colspan="${tableFields.length}">No populated rows match the available sample request columns.</td></tr>`}</tbody></table></div></section>`:
        `<section class="card empty-export sample-request-empty" aria-label="No matching imported columns"><strong>No matching sample request columns</strong><span>This workbook does not contain columns that match the sample request table. Import a workbook with sample request fields to populate it.</span></section>`}`;

    const sourceSummary=app.querySelector('.sample-request-table-summary span');
    if(sourceSummary)sourceSummary.textContent=`${requestSources.length} file${requestSources.length===1?'':'s'} loaded: ${requestSources.map(item=>item.fileName).join(', ')}`;
    bindPageImport(app,source);
    if(openImportAfterRender){
      openImportAfterRender=false;
      app.querySelector('#sample-request-file-input')?.click();
    }

    const filterSelects=[...app.querySelectorAll('.sample-request-filter')];
    const searchInput=app.querySelector('#sample-request-search');
    const records=[...app.querySelectorAll('.sample-request-record')];
    const filterEmpty=app.querySelector('.sample-request-filter-empty');
    const countLabel=app.querySelector('#sample-request-count');
    const applyFilters=()=>{
      const activeFilters=filterSelects.filter(select=>select.value);
      const query=String(searchInput?.value||'').trim().toLocaleLowerCase();
      let visibleCount=0;
      records.forEach(row=>{
        const matchesFilters=activeFilters.every(select=>row.getAttribute(`data-filter-${select.dataset.filterKey}`)===select.value);
        const matchesSearch=!query||row.textContent.toLocaleLowerCase().includes(query);
        const matches=matchesFilters&&matchesSearch;
        row.hidden=!matches;
        if(matches)visibleCount++;
      });
      if(filterEmpty)filterEmpty.hidden=visibleCount!==0;
      if(countLabel)countLabel.textContent=`${visibleCount} matching ${visibleCount===1?'record':'records'}`;
    };
    filterSelects.forEach(select=>select.addEventListener('change',applyFilters));
    if(searchInput)searchInput.addEventListener('input',applyFilters);

    app.querySelectorAll('.sample-request-record').forEach((row,rowNumber)=>{
      const entry=rows[rowNumber];
      const displayColumns=entry.sheet.headers.map((header,column)=>({
        header,
        sourceIndex:column,
        displayValue:AppState.displayCell(entry.sheet,entry.row.index,column)
      }));
      const openDetails=()=>openPageSourceRow(entry,displayColumns);
      row.onclick=openDetails;
      row.onkeydown=event=>{
        if(event.key!=='Enter'&&event.key!==' ')return;
        event.preventDefault();
        openDetails();
      };
    });
    if(pendingSourceRow){
      const target=rows.find(entry=>entry.source.id===pendingSourceRow.sourceId&&entry.sheetIndex===pendingSourceRow.sheetIndex&&entry.row.index===pendingSourceRow.rowIndex);
      pendingSourceRow=null;
      if(target){
        const row=[...app.querySelectorAll('.sample-request-record')].find(item=>
          item.dataset.requestSource===target.source.id
          &&Number(item.dataset.requestSheet)===target.sheetIndex
          &&Number(item.dataset.requestRow)===target.row.index
        );
        if(row){
          row.classList.add('sample-request-source-highlight');
          row.scrollIntoView({block:'center',behavior:'smooth'});
          row.focus({preventScroll:true});
        }
      }else App.toast('The requested source row is not present in the selected workbook.','error');
    }
  }

  async function openRecord(sourceId,sheetIndex,rowIndex){
    try{
      await SampleData.selectSource(sourceId);
      pendingSourceRow={sourceId,sheetIndex,rowIndex};
      Drawer.close();
      App.navigate('sample-requests');
    }catch(error){App.toast(`Could not open the Sample Request Management row: ${error.message}`,'error')}
  }

  function openImportWizard(){
    if(!AppState.canEdit()){
      App.toast('Editor permissions are required to import sample request data.','error');
      return;
    }
    openImportAfterRender=true;
    App.navigate('sample-requests');
  }

  window.addEventListener('srm:data-changed',()=>{
    if(document.querySelector('.nav-item.active[data-route="sample-requests"]'))render();
  });

  return {render,openRecord,openImportWizard};
})();
