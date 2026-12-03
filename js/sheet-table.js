window.SheetTable=(()=>{
  const styleHeaders=[
    'Season','Brand','RBU','Style','Style Name','Colorway Count','Dev Type',
    'Gender','Age Group','Unit Type','Size Table','Base Size','Product Type',
    'Product Category','SMV','Merchandiser','Pattern Maker','CFT','IE/TSD','OPD',
    'Buy-Ready Date','EMC Approval Date','Last Updated BOM'
  ];
  const monitoringHeaders=[
    'Minisheet','EX-FTY','Ontime/Delay','STYLE NAME','BRAND','Tarikan MO',
    'Document No.','SEASON','STYLE','ART#','COLORWAY','SIZE','QTY',
    'Sample Status','MD','RCV','DATE','PIC Cutting','SEND PANEL','RCV PANEL',
    'Secondary Process','LINE','NAME OPERATORS','START','FINISH','QTY FIN',
    'BAL SEW','CFT/PIC','Inline QC','Status','Material Details'
  ];
  const monitoringHeaderGroups=[
    {label:'Marker',headers:['RCV']},
    {label:'Cutting',headers:['DATE','PIC Cutting']},
    {label:'Embellishment',headers:['SEND PANEL','RCV PANEL','Secondary Process']},
    {label:'Sewing',headers:['LINE','NAME OPERATORS','START','FINISH']}
  ];
  const styleSourceHeaders={
    'Brand':['Brand','Brand Name'],
    'Style Name':['Style Name','styleName'],
    'Colorway Count':['Colorway Count','ColorwayCount'],
    'Dev Type':['Dev Type','Development Type','devType'],
    'Merchandiser':['Merchandiser','User'],
    'IE/TSD':['IE/TSD','IE TSD'],
    'Buy-Ready Date':['Buy-Ready Date','Buy Ready Date'],
    'EMC Approval Date':['EMC Approval Date','EMC Approval'],
    'Last Updated BOM':['Last Updated BOM'],
    'Article Number/Colourways':['Article Number/Colourways','Article Number / Colourways','Article Number/Colorways','Article No. / Colourways','Article/Colourways'],
    'Article Number':['Article Number','Article No.','Article No','Article #'],
    'Colourways':['Colourways','Colorways'],
    'Fabrics':['Fabrics','Fabric','Fabric Details','Fabric Composition'],
    'Trims':['Trims','Trim','Trim Details'],
    'Size Breakdown':['Size Breakdown','Size Break Down','Size Distribution'],
    'Product Analysis':['Product Analysis','Product Details Analysis'],
    'Attach picture':['Attach picture','Attach Picture','Picture','Image','Image URL','Photo'],
    'Notes/Remarks':['Notes/Remarks','Notes / Remarks','Notes','Remarks','Comments']
  };
  const styleDetailHeaders=[
    'Fabrics','Trims','Size Breakdown','Product Analysis',
    'Attach picture','Notes/Remarks'
  ];
  const monitoringSourceHeaders={
    'EX-FTY':['EX-FTY','Ex-Factory Date','Ex Factory Date'],
    'Ontime/Delay':['Ontime/Delay','On Time/Delay'],
    'STYLE NAME':['STYLE NAME','Style Name','Product Name'],
    'BRAND':['BRAND','Brand','Brand Name'],
    'Tarikan MO':['Tarikan MO'],
    'SEASON':['SEASON','Season'],
    'STYLE':['STYLE','Style'],
    'ART#':['ART#','Article #','Article Number','Article No.'],
    'COLORWAY':['COLORWAY','Colorway','Colorway Name','Colourway'],
    'SIZE':['SIZE','Size'],
    'QTY':['QTY','QTY MO','Order Qty.','Order Qty'],
    'Sample Status':['Sample Status','Status Sample'],
    'MD':['MD','MD/PIC','Merchandiser'],
    'RCV':['RCV','RCV Marker'],
    'DATE':['DATE','DATE Cutting','Cutting Date'],
    'PIC Cutting':['PIC Cutting','PIC Cutting Date'],
    'SEND PANEL':['SEND PANEL','Send Panel','Send Panel Artwork','SEND Artwork PANEL'],
    'RCV PANEL':['RCV PANEL','RCV Panel','Rcv Panel','Rcv Oanel Artwork','RCV Artwork PANEL'],
    'Secondary Process':['Secondary Process'],
    'LINE':['LINE','Line'],
    'NAME OPERATORS':['NAME OPERATORS','Operators','Name Operators'],
    'START':['START','Start Sewing'],
    'FINISH':['FINISH','Finish Sewing'],
    'QTY FIN':['QTY FIN','QTY FINISH','QTY\nFINISH'],
    'BAL SEW':['BAL SEW','BAL. SEW','BAL.SEW','BAL.\nSEW'],
    'CFT/PIC':['CFT/PIC'],
    'Inline QC':['Inline QC'],
    'Status':['Status','Status Shipment','Shipment Status'],
    'Material Details':['Material Details']
  };
  const views={
    styles:{title:'Style Management',description:'Browse every imported style record and all of its source columns.',suggest:/style/i},
    requests:{title:'Imported File',description:'Browse, review, and search rows from every worksheet in the active workbook.',suggest:null},
    monitoring:{title:'Sample Room Monitoring',description:'View one row per Style No. and open a style to see every monitoring record and Article Number.',suggest:/sample|monitor/i}
  };
  const states={};
  const mergeRangesCache=new WeakMap();
  let lastMonitoringTrigger=null;
  let monitoringNavigationHooked=false;
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[char]));
  const normalizeHeader=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  function isCreatedByMetadataRow(row){
    const text=row.values.map(value=>String(value??'').trim()).filter(Boolean).join(' ').toLocaleLowerCase();
    return text.includes('createdby')&&text.includes('midware_plm');
  }
  function rowsForMode(mode,sheet){
    const rows=AppState.rowsFor(sheet);
    return mode==='monitoring'?rows.filter(row=>!isCreatedByMetadataRow(row)):rows;
  }
  function sourceIndexFor(mode,sheet,header){
    const aliasMap=mode==='styles'?styleSourceHeaders:mode==='monitoring'?monitoringSourceHeaders:null;
    const aliases=aliasMap?(aliasMap[header]||[header]):[header];
    for(const alias of aliases){
      const normalizedAlias=normalizeHeader(alias);
      const index=sheet.headers.findIndex(sourceHeader=>normalizeHeader(sourceHeader)===normalizedAlias);
      if(index>=0)return index;
    }
    return -1;
  }
  function columnsFor(mode,sheet){
    if(mode==='styles')return styleHeaders.map(header=>({header,sourceIndex:sourceIndexFor(mode,sheet,header)}));
    if(mode==='monitoring')return monitoringHeaders.map(header=>({header,sourceIndex:sourceIndexFor(mode,sheet,header)}));
    return sheet.headers.map((header,sourceIndex)=>({header,sourceIndex}));
  }
  function groupHeadersFor(columns){
    const groups=[];
    columns.forEach(({header})=>{
      const group=monitoringHeaderGroups.find(item=>item.headers.includes(header));
      const entry={label:group?.label||'',key:group?.label||''};
      const previous=groups[groups.length-1];
      if(previous&&previous.label===entry.label&&previous.key===entry.key)previous.colSpan+=1;
      else groups.push({...entry,colSpan:1});
    });
    return groups;
  }
  function groupHeaderClass(label){
    if(label==='Marker')return 'monitoring-group-marker';
    if(label==='Cutting')return 'monitoring-group-cutting';
    if(label==='Embellishment')return 'monitoring-group-embellishment';
    if(label==='Sewing')return 'monitoring-group-sewing';
    return 'monitoring-group-default';
  }
  function excelColumnIndex(label){
    let value=0;
    for(const character of label.toUpperCase())value=value*26+character.charCodeAt(0)-64;
    return value-1;
  }
  function mergeRangesByColumn(sheet){
    if(mergeRangesCache.has(sheet))return mergeRangesCache.get(sheet);
    const ranges=new Map();
    (sheet.merges||[]).forEach(reference=>{
      const match=String(reference).match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i);
      if(!match)return;
      const range={
        startColumn:excelColumnIndex(match[1]),
        startRow:Number(match[2])-1,
        endColumn:excelColumnIndex(match[3]),
        endRow:Number(match[4])-1
      };
      for(let column=range.startColumn;column<=range.endColumn;column++){
        if(!ranges.has(column))ranges.set(column,[]);
        ranges.get(column).push(range);
      }
    });
    mergeRangesCache.set(sheet,ranges);
    return ranges;
  }
  function monitoringCellValue(sheet,row,column){
    if(column<0)return '—';
    const value=AppState.displayCell(sheet,row.index,column);
    if(value!==''&&value!=='—')return String(value).trim();
    const absoluteRow=sheet.startRow+row.index;
    const absoluteColumn=sheet.startColumn+column;
    const range=(mergeRangesByColumn(sheet).get(absoluteColumn)||[])
      .find(item=>absoluteRow>=item.startRow&&absoluteRow<=item.endRow);
    if(!range)return value;
    const anchorRow=range.startRow-sheet.startRow;
    const anchorColumn=range.startColumn-sheet.startColumn;
    if(anchorRow===row.index&&anchorColumn===column)return value;
    return AppState.displayCell(sheet,anchorRow,anchorColumn);
  }
  function normalizedStyleKey(value){
    return String(value??'').trim().replace(/\s+/g,' ').toLocaleLowerCase();
  }
  function uniqueDisplayValues(values){
    const seen=new Set();
    return values.reduce((result,value)=>{
      const clean=String(value??'').trim();
      if(!clean||clean==='—')return result;
      const key=clean.toLocaleLowerCase();
      if(seen.has(key))return result;
      seen.add(key);
      result.push(clean);
      return result;
    },[]);
  }
  function monitoringStyleGroups(sheet,rows,columns){
    const styleColumn=sourceIndexFor('monitoring',sheet,'STYLE');
    const articleColumn=sourceIndexFor('monitoring',sheet,'ART#');
    const grouped=new Map();
    rows.forEach(row=>{
      const styleValue=styleColumn<0?'':monitoringCellValue(sheet,row,styleColumn);
      const styleKey=normalizedStyleKey(styleValue);
      const key=styleKey||`missing-style-row-${row.index}`;
      if(!grouped.has(key)){
        grouped.set(key,{
          id:grouped.size,
          key,
          label:styleKey?String(styleValue).trim():`No Style No. · Row ${row.sourceRow}`,
          rows:[],
          cells:[],
          articles:[]
        });
      }
      grouped.get(key).rows.push(row);
    });
    return [...grouped.values()].map(group=>{
      group.cells=columns.map(({sourceIndex})=>sourceIndex<0
        ?[]
        :uniqueDisplayValues(group.rows.map(row=>monitoringCellValue(sheet,row,sourceIndex))));
      group.articles=articleColumn<0?[]:uniqueDisplayValues(group.rows.map(row=>monitoringCellValue(sheet,row,articleColumn)));
      return group;
    });
  }
  function monitoringGroupMatches(group,sheet,query,state,brandIndex,seasonIndex){
    const queryMatch=!query||normalizedStyleKey(group.label).includes(query)||
      group.rows.some(row=>sheet.headers.some((_,column)=>
        monitoringCellValue(sheet,row,column).toLocaleLowerCase().includes(query)
      ));
    const brandMatch=brandIndex<0||!state.brand||group.rows.some(row=>monitoringCellValue(sheet,row,brandIndex)===state.brand);
    const seasonMatch=seasonIndex<0||!state.season||group.rows.some(row=>monitoringCellValue(sheet,row,seasonIndex)===state.season);
    return queryMatch&&brandMatch&&seasonMatch;
  }
  function monitoringCellSummary(values){
    if(!values.length)return '—';
    return values.length>1?`${values[0]} (+${values.length-1} more)`:values[0];
  }
  function monitoringGroupSortValue(group,column){
    return group.cells[column]?.join(' | ')||'';
  }
  function openMonitoringStyleDetail(sheet,sheetIndex,group,trigger){
    const drawer=document.getElementById('drawer');
    const detailColumns=detailColumnsFor('monitoring',sheet);
    const articleNumbers=group.articles;
    const canEdit=AppState.canEdit();
    const headerGroups=groupHeadersFor(detailColumns);
    const groupHeaderRow=`<tr class="workbook-group-row" aria-label="Worksheet header groups">${headerGroups.map(({label,colSpan})=>`<th scope="colgroup" colspan="${colSpan}" class="${groupHeaderClass(label)}">${esc(label)}</th>`).join('')}${canEdit?'<th class="monitoring-group-default" aria-hidden="true"></th>':''}</tr>`;
    const headers=`<tr class="workbook-column-row">${detailColumns.map(({header})=>`<th scope="col">${esc(header)}</th>`).join('')}${canEdit?'<th scope="col">Actions</th>':''}</tr>`;
    const records=group.rows.map(row=>`<tr>${detailColumns.map(({sourceIndex})=>{
      const value=sourceIndex<0?'—':monitoringCellValue(sheet,row,sourceIndex);
      return `<td title="${esc(value)}">${esc(value)}</td>`;
    }).join('')}${canEdit?`<td><button type="button" class="select" data-monitoring-edit-row="${row.index}">Edit row</button></td>`:''}</tr>`).join('');
    drawer.innerHTML=`<div class="drawer-head"><div><div class="font-semibold">Style No. ${esc(group.label)}</div><div class="text-xs text-slate-500">${group.rows.length} monitoring record${group.rows.length===1?'':'s'} · ${articleNumbers.length} unique Article Number${articleNumbers.length===1?'':'s'} · ${esc(sheet.name)}</div></div><div class="drawer-head-actions"><button id="monitoringStyleClose" class="icon-btn" type="button" aria-label="Close style details">×</button></div></div>
      <div class="drawer-body monitoring-style-detail">
        <section class="monitoring-article-panel" aria-label="Article numbers linked to this style"><div class="style-tab-heading"><div><h3>Article Numbers</h3><p>${articleNumbers.length} unique Article Number${articleNumbers.length===1?'':'s'}</p></div></div>${articleNumbers.length?`<div class="style-filterbar monitoring-article-list">${articleNumbers.map(article=>`<span class="style-status-chip">${esc(article)}</span>`).join('')}</div>`:'<p>No Article Numbers were found for this style.</p>'}</section>
        <section><div class="style-tab-heading"><div><h3>All monitoring records</h3><p>${group.rows.length} record${group.rows.length===1?'':'s'} linked to this style</p></div></div><div class="grid-scroll style-detail-table-wrap"><table class="data-table workbook-table"><thead>${groupHeaderRow}${headers}</thead><tbody>${records}</tbody></table></div></section>
      </div>`;
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden','false');
    drawer.setAttribute('role','dialog');
    drawer.setAttribute('aria-modal','true');
    drawer.setAttribute('aria-label',`Monitoring details for style ${group.label}`);
    drawer.dataset.monitoringStyleDetail='true';
    document.getElementById('drawerBackdrop').classList.add('open');
    lastMonitoringTrigger=trigger;
    drawer.querySelector('#monitoringStyleClose').onclick=()=>closeMonitoringStyleDetail();
    drawer.querySelectorAll('[data-monitoring-edit-row]').forEach(button=>button.onclick=()=>{
      delete drawer.dataset.monitoringStyleDetail;
      drawer.removeAttribute('role');
      drawer.removeAttribute('aria-modal');
      drawer.removeAttribute('aria-label');
      lastMonitoringTrigger=null;
      Drawer.open(sheetIndex,Number(button.dataset.monitoringEditRow),detailColumnsFor('monitoring',sheet));
    });
    drawer.querySelector('#monitoringStyleClose').focus();
  }
  function closeMonitoringStyleDetail(restoreFocus=true){
    const drawer=document.getElementById('drawer');
    if(drawer.dataset.monitoringStyleDetail!=='true')return;
    Drawer.close();
    delete drawer.dataset.monitoringStyleDetail;
    drawer.removeAttribute('role');
    drawer.removeAttribute('aria-modal');
    drawer.removeAttribute('aria-label');
    if(restoreFocus&&lastMonitoringTrigger?.isConnected)lastMonitoringTrigger.focus();
    lastMonitoringTrigger=null;
  }
  function installMonitoringNavigationHook(){
    if(monitoringNavigationHooked||typeof App==='undefined'||typeof App.navigate!=='function')return;
    const originalNavigate=App.navigate;
    App.navigate=route=>{
      if(route!=='monitoring')closeMonitoringStyleDetail(false);
      return originalNavigate(route);
    };
    monitoringNavigationHooked=true;
  }
  document.addEventListener('keydown',event=>{
    const drawer=document.getElementById('drawer');
    if(event.key!=='Escape'||drawer?.dataset.monitoringStyleDetail!=='true')return;
    event.preventDefault();
    event.stopImmediatePropagation();
    closeMonitoringStyleDetail();
  },true);
  document.getElementById('drawerBackdrop').addEventListener('click',()=>{
    if(document.getElementById('drawer').dataset.monitoringStyleDetail==='true')closeMonitoringStyleDetail();
  });
  function detailColumnsFor(mode,sheet){
    const columns=columnsFor(mode,sheet);
    if(mode==='monitoring'){
      const represented=new Set(columns.filter(({sourceIndex})=>sourceIndex>=0).map(({sourceIndex})=>sourceIndex));
      sheet.headers.forEach((header,sourceIndex)=>{
        if(!represented.has(sourceIndex))columns.push({header:header||`Column ${sourceIndex+1}`,sourceIndex});
      });
      return columns;
    }
    if(mode!=='styles')return columns;
    const combinedArticleIndex=sourceIndexFor(mode,sheet,'Article Number/Colourways');
    let articleColumns;
    if(combinedArticleIndex>=0){
      articleColumns=[{header:'Article Number/Colourways',sourceIndex:combinedArticleIndex}];
    }else{
      articleColumns=['Article Number','Colourways']
        .map(header=>({header,sourceIndex:sourceIndexFor(mode,sheet,header)}))
        .filter(({sourceIndex})=>sourceIndex>=0);
      if(!articleColumns.length)articleColumns=[{header:'Article Number/Colourways',sourceIndex:-1}];
    }
    return columns.concat(articleColumns,styleDetailHeaders.map(header=>({header,sourceIndex:sourceIndexFor(mode,sheet,header)})));
  }
  function stateFor(mode){
    if(!states[mode])states[mode]={sheetName:null,page:1,size:25,sortIndex:-1,dir:1,brand:'',season:'',version:''};
    return states[mode];
  }
  function initialSheetIndex(mode,sheets){
    const suggestion=views[mode].suggest;
    if(mode==='styles'||mode==='monitoring'){
      const categories=mode==='styles'?styleHeaders:monitoringHeaders;
      const suggestedIndex=suggestion?sheets.findIndex(sheet=>suggestion.test(sheet.name)):-1;
      let bestIndex=-1,bestScore=0;
      sheets.forEach((sheet,index)=>{
        const score=categories.filter(header=>sourceIndexFor(mode,sheet,header)>=0).length;
        if(score>bestScore){bestScore=score;bestIndex=index}
      });
      if(suggestedIndex>=0&&bestIndex>=0){
        const suggestedScore=categories.filter(header=>sourceIndexFor(mode,sheets[suggestedIndex],header)>=0).length;
        if(suggestedScore===bestScore)return suggestedIndex;
      }
      if(bestIndex>=0)return bestIndex;
    }
    if(suggestion){const match=sheets.findIndex(sheet=>suggestion.test(sheet.name));if(match>=0)return match}
    return 0;
  }
  function getSheet(mode){
    const sheets=AppState.data.sheets;
    const state=stateFor(mode);
    if(state.version!==AppState.data.importedAt){
      state.version=AppState.data.importedAt;
      state.sheetName=sheets[initialSheetIndex(mode,sheets)]?.name||null;
      state.page=1;state.sortIndex=-1;state.brand='';state.season='';
    }
    let index=sheets.findIndex(sheet=>sheet.name===state.sheetName);
    if(index<0)index=initialSheetIndex(mode,sheets);
    state.sheetName=sheets[index]?.name||null;
    return {sheet:sheets[index],index,state};
  }
  function render(mode){
    installMonitoringNavigationHook();
    const app=document.getElementById('app');
    const config=views[mode],sheets=AppState.data.sheets;
    if(document.getElementById('drawer')?.dataset.monitoringStyleDetail==='true'){
      closeMonitoringStyleDetail(false);
    }
    if(!sheets.length){
      app.innerHTML=`<section class="empty-workspace"><div class="empty-topline"><span class="eyebrow">WORKBOOK DATA</span><span class="workspace-status"><i></i> Awaiting import</span></div><div class="empty-hero"><div class="empty-copy"><p class="empty-kicker">NO WORKBOOK LOADED</p><h1>${esc(config.title)}</h1><p>Import an Excel workbook to view its complete sheets, rows, and columns here. This page will show only imported data.</p><div class="empty-actions"><button id="emptySheetImport" class="primary-btn large">Import workbook <span>→</span></button></div></div></div></section>`;
      document.getElementById('emptySheetImport').onclick=()=>App.navigate('import');
      return;
    }
    const {sheet,index,state}=getSheet(mode);
    const rows=rowsForMode(mode,sheet);
    const preamble=AppState.preambleFor(sheet);
    const preambleHtml=mode==='requests'&&preamble.length?`<div class="sheet-preamble" aria-label="Worksheet report parameters">${preamble.map(row=>`<div class="sheet-preamble-row">${row.values.map((value,column)=>value===''||value===null||value===undefined?'':`<span class="sheet-preamble-cell">${esc(AppState.displayCell(sheet,row.index,column))}</span>`).join('')}</div>`).join('')}</div>`:'';
    const brandIndex=sourceIndexFor(mode,sheet,'Brand');
    const seasonIndex=sourceIndexFor(mode,sheet,'Season');
    const brands=brandIndex<0?[]:mode==='monitoring'?uniqueMonitoringValues(sheet,rows,brandIndex):uniqueValues(rows,brandIndex);
    const seasons=seasonIndex<0?[]:mode==='monitoring'?uniqueMonitoringValues(sheet,rows,seasonIndex):uniqueValues(rows,seasonIndex);
    const storedCategory=AppState.activeFile?.importCategory;
    const importCategory=['MO','CSI'].includes(storedCategory)?storedCategory:mode==='requests'?'CSI':null;
    const categoryBadge=importCategory?`<span class="file-category-badge file-category-${importCategory.toLocaleLowerCase()}">${importCategory} files</span>`:'';
    app.innerHTML=`<div class="sheet-view-heading"><div><p class="eyebrow">IMPORTED WORKBOOK</p><h1>${esc(config.title)}</h1><p class="page-subtitle">${esc(config.description)}</p>${mode==='requests'?categoryBadge:''}</div><div class="sheet-source"><span>Source file</span><strong title="${esc(AppState.data.fileName)}">${esc(AppState.data.fileName)}</strong></div></div>
    ${preambleHtml}
    <section class="card sheet-browser">
      <div class="sheet-toolbar">
        <div><label for="sheetSelect" class="sheet-label">Worksheet</label><select id="sheetSelect" class="select">${sheets.map((item,i)=>`<option value="${i}" ${i===index?'selected':''}>${esc(item.name)} · ${rowsForMode(mode,item).length} rows · ${item.columnCount} columns</option>`).join('')}</select></div>
        <div class="sheet-row-count"><strong id="sheetCount"></strong><span>${mode==='monitoring'?'styles':'rows'} in this worksheet</span></div>
      </div>
      <div class="sheet-filterbar">
        <div class="filters">${brandIndex<0?'':`<select id="sheetBrand" class="select" aria-label="Filter by brand"><option value="">All brands</option>${brands.map(value=>`<option value="${esc(value)}">${esc(value)}</option>`).join('')}</select>`}${seasonIndex<0?'':`<select id="sheetSeason" class="select" aria-label="Filter by season"><option value="">All seasons</option>${seasons.map(value=>`<option value="${esc(value)}">${esc(value)}</option>`).join('')}</select>`}</div>
        <div class="flex gap-2"><select id="sheetPageSize" class="select" aria-label="Rows per page"><option value="25">25 rows</option><option value="50">50 rows</option><option value="100">100 rows</option></select><button id="sheetClearFilters" class="select">Clear filters</button></div>
      </div>
      <div class="grid-scroll sheet-table-scroll"><table class="data-table workbook-table"><thead id="sheetHead"></thead><tbody id="sheetBody"></tbody></table></div>
      <div class="sheet-pager"><span id="sheetPagerLabel"></span><div><button id="sheetPrevious" class="select" aria-label="Previous page">‹</button><button id="sheetNext" class="select" aria-label="Next page">›</button></div></div>
    </section>`;
    document.getElementById('sheetSelect').onchange=event=>{
      state.sheetName=sheets[Number(event.target.value)].name;
      state.page=1;state.sortIndex=-1;state.brand='';state.season='';
      render(mode);
    };
    document.getElementById('sheetPageSize').value=String(state.size);
    document.getElementById('sheetPageSize').onchange=event=>{state.size=Number(event.target.value);state.page=1;renderTable(mode)};
    const brandSelect=document.getElementById('sheetBrand');
    if(brandSelect){brandSelect.value=state.brand;brandSelect.onchange=event=>{state.brand=event.target.value;state.page=1;renderTable(mode)}}
    const seasonSelect=document.getElementById('sheetSeason');
    if(seasonSelect){seasonSelect.value=state.season;seasonSelect.onchange=event=>{state.season=event.target.value;state.page=1;renderTable(mode)}}
    document.getElementById('sheetClearFilters').onclick=()=>{
      state.brand='';state.season='';state.page=1;
      if(brandSelect)brandSelect.value='';
      if(seasonSelect)seasonSelect.value='';
      renderTable(mode);
    };
    document.getElementById('sheetPrevious').onclick=()=>{if(state.page>1){state.page--;renderTable(mode)}};
    document.getElementById('sheetNext').onclick=()=>{state.page++;renderTable(mode)};
    renderTable(mode);
  }
  function uniqueValues(rows,columnIndex){
    return [...new Set(rows.map(row=>String(row.values[columnIndex]??'').trim()).filter(Boolean))]
      .sort((a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'}));
  }
  function uniqueMonitoringValues(sheet,rows,columnIndex){
    return uniqueDisplayValues(rows.map(row=>monitoringCellValue(sheet,row,columnIndex)))
      .sort((a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'}));
  }
  function selectSheet(mode,index){
    const sheet=AppState.data.sheets[index];
    if(!sheet)return;
    const state=stateFor(mode);
    state.version=AppState.data.importedAt;
    state.sheetName=sheet.name;
    state.page=1;state.sortIndex=-1;state.brand='';state.season='';
    render(mode);
  }
  function renderTable(mode){
    const head=document.getElementById('sheetHead');
    if(!head)return;
    const {sheet,index,state}=getSheet(mode);
    const localBrand=document.getElementById('sheetBrand'),localSeason=document.getElementById('sheetSeason');
    if(localBrand)localBrand.value=state.brand;
    if(localSeason)localSeason.value=state.season;
    const rows=rowsForMode(mode,sheet);
    const columns=columnsFor(mode,sheet);
    const query=(document.getElementById('globalSearch')?.value||'').trim().toLocaleLowerCase();
    const brandIndex=sourceIndexFor(mode,sheet,'Brand'),seasonIndex=sourceIndexFor(mode,sheet,'Season');
    let filtered;
    let groups=[];
    if(mode==='monitoring'){
      groups=monitoringStyleGroups(sheet,rows,columns);
      filtered=groups.filter(group=>monitoringGroupMatches(group,sheet,query,state,brandIndex,seasonIndex));
      if(state.sortIndex>=0)filtered.sort((a,b)=>
        monitoringGroupSortValue(a,state.sortIndex).localeCompare(monitoringGroupSortValue(b,state.sortIndex),undefined,{numeric:true,sensitivity:'base'})*state.dir||
        a.label.localeCompare(b.label,undefined,{numeric:true,sensitivity:'base'})
      );
    }else{
      filtered=AppState.searchRows(sheet,query).filter(row=>
        (brandIndex<0||!state.brand||String(row.values[brandIndex]??'').trim()===state.brand)&&
        (seasonIndex<0||!state.season||String(row.values[seasonIndex]??'').trim()===state.season)
      );
      if(state.sortIndex>=0){
        const sourceIndex=columns[state.sortIndex]?.sourceIndex??-1;
        filtered.sort((a,b)=>String(sourceIndex<0?'':a.values[sourceIndex]??'').localeCompare(String(sourceIndex<0?'':b.values[sourceIndex]??''),undefined,{numeric:true,sensitivity:'base'})*state.dir||a.index-b.index);
      }
    }
    const count=filtered.length,pages=Math.max(1,Math.ceil(count/state.size));
    if(state.page>pages)state.page=pages;
    const visible=filtered.slice((state.page-1)*state.size,state.page*state.size);
    document.getElementById('sheetCount').textContent=String(mode==='monitoring'?groups.length:rows.length);
    document.getElementById('sheetPagerLabel').textContent=count
      ?`${(state.page-1)*state.size+1}–${Math.min(state.page*state.size,count)} of ${count} ${mode==='monitoring'?'styles':'rows'}`
      :`0 of 0 ${mode==='monitoring'?'styles':'rows'}`;
    document.getElementById('sheetPrevious').disabled=state.page<=1;
    document.getElementById('sheetNext').disabled=state.page>=pages;
    const groupHeaders=mode==='monitoring'?groupHeadersFor(columns):[];
    const groupHeaderRow=groupHeaders.length?`<tr class="workbook-group-row" aria-label="Worksheet header groups">${groupHeaders.map(({label,colSpan})=>`<th scope="colgroup" colspan="${colSpan}" class="${groupHeaderClass(label)}">${esc(label)}</th>`).join('')}</tr>`:'';
    head.innerHTML=`${groupHeaderRow}<tr class="${mode==='monitoring'?'workbook-column-row':''}">${columns.map(({header},column)=>`<th data-sort-column="${column}" title="${esc(header)}">${esc(header)} <span>↕</span></th>`).join('')}</tr>`;
    document.getElementById('sheetBody').innerHTML=mode==='monitoring'
      ?visible.length?visible.map(group=>`<tr data-monitoring-group="${group.id}" tabindex="0" aria-label="Open details for Style No. ${esc(group.label)}">${columns.map(({sourceIndex},column)=>{
        const values=group.cells[column]||[];
        const summary=monitoringCellSummary(values);
        const fullValue=values.join(' · ')||'—';
        const raw=sourceIndex<0?null:group.rows[0]?.values[sourceIndex];
        const numeric=typeof raw==='number'||typeof raw==='string'&&raw.trim()!==''&&Number.isFinite(Number(raw));
        if(sourceIndex>=0&&sourceIndex===sourceIndexFor('monitoring',sheet,'STYLE')){
          return `<td title="${esc(fullValue)}"><button type="button" class="style-number-link" data-monitoring-open="${group.id}" aria-label="Open details for Style No. ${esc(group.label)}">${esc(group.label)}</button></td>`;
        }
        return `<td class="${numeric?'numeric-cell':''}" title="${esc(fullValue)}">${esc(summary)}</td>`;
      }).join('')}</tr>`).join('')
      :`<tr><td class="import-no-errors" colspan="${columns.length}">No styles match this search and filter combination.</td></tr>`
      :visible.map(row=>`<tr data-row-index="${row.index}">${columns.map(({sourceIndex})=>{
        const raw=sourceIndex<0?null:row.values[sourceIndex];
        const value=sourceIndex<0?'—':AppState.displayCell(sheet,row.index,sourceIndex);
        const numeric=typeof raw==='number'||typeof raw==='string'&&raw.trim()!==''&&Number.isFinite(Number(raw));
        return `<td class="${numeric?'numeric-cell':''}" title="${esc(value)}">${esc(value)}</td>`;
      }).join('')}</tr>`).join('');
    head.querySelectorAll('[data-sort-column]').forEach(th=>th.onclick=()=>{
      const column=Number(th.dataset.sortColumn);
      state.dir=state.sortIndex===column?state.dir*-1:1;
      state.sortIndex=column;renderTable(mode);
    });
    if(mode==='monitoring'){
      document.getElementById('sheetBody').querySelectorAll('[data-monitoring-open]').forEach(button=>button.onclick=()=>{
        const group=groups[Number(button.dataset.monitoringOpen)];
        if(group)openMonitoringStyleDetail(sheet,index,group,button);
      });
      document.getElementById('sheetBody').querySelectorAll('[data-monitoring-group]').forEach(row=>{
        const open=()=>openMonitoringStyleDetail(sheet,index,groups[Number(row.dataset.monitoringGroup)],row);
        row.onclick=event=>{if(!event.target.closest('button,a'))open()};
        row.onkeydown=event=>{
          if(event.key!=='Enter'&&event.key!==' ')return;
          if(event.target.closest('button,a'))return;
          event.preventDefault();
          open();
        };
      });
    }else{
      document.getElementById('sheetBody').querySelectorAll('tr').forEach(row=>row.onclick=()=>Drawer.open(index,Number(row.dataset.rowIndex),detailColumnsFor(mode,sheet)));
    }
  }
  function search(mode){renderTable(mode)}
  function currentSheetIndex(mode){return getSheet(mode).index}
  return {render,search,selectSheet,currentSheetIndex};
})();
