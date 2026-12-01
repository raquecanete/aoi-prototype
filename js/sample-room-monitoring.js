window.SampleRoomMonitoring = (() => {
  const pageSizeOptions = [10, 25, 50];
  const mapping = window.SampleData.FIELD_MAPPING;
  const fields = Object.entries(mapping).filter(([label]) => label !== 'Due Date');
  const tableColumns = [
    { header: 'Minisheet', field: 'minisheet' },
    { header: 'EX-FTY', field: 'exFty' },
    { header: 'Ontime/Delay', field: 'onTimeDelay' },
    { header: 'STYLE NAME', field: 'styleName' },
    { header: 'BRAND', field: 'brand' },
    { header: 'Tarikan MO', field: 'tarikan' },
    { header: 'Document No.', field: 'documentNo' },
    { header: 'SEASON', field: 'season' },
    { header: 'STYLE', field: 'style' },
    { header: 'ART#', field: 'article' },
    { header: 'COLORWAY', field: 'colorway' },
    { header: 'SIZE', field: 'size' },
    { header: 'QTY', field: 'quantity' },
    { header: 'Sample Status', field: 'status' },
    { header: 'MD', field: 'pic' },
    { header: 'RCV', field: 'marker', group: 'Marker' },
    { header: 'DATE', field: 'cuttingDate', group: 'Cutting' },
    { header: 'PIC Cutting', field: 'picCutting', group: 'Cutting' },
    { header: 'SEND PANEL', field: 'sendPanel', group: 'Embellishment' },
    { header: 'RCV PANEL', field: 'receivePanel', group: 'Embellishment' },
    { header: 'Secondary Process', field: 'secondaryProcess', group: 'Embellishment' },
    { header: 'LINE', field: 'line', group: 'Sewing' },
    { header: 'NAME OPERATORS', field: 'operators', group: 'Sewing' },
    { header: 'START', field: 'start', group: 'Sewing' },
    { header: 'FINISH', field: 'finish', group: 'Sewing' },
    { header: 'QTY FIN', field: 'quantityFinished' },
    { header: 'BAL SEW', field: 'balanceSewing' },
    { header: 'CFT/PIC', field: 'cftPic' },
    { header: 'Inline QC', field: 'inlineQc' },
    { header: 'Status', field: 'monitoringStatus' },
    { header: 'Material Details', field: 'materialDetails' },
    { header: 'Source', field: 'source' }
  ];
  const view = { query: '', status: '', sort: 'style', direction: 'asc', page: 0, pageSize: 25, scrollTop: 0 };
  let renderId = 0;
  let pendingRecord = null;
  let lastDataset = null;
  let refreshTimer = null;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[char]));
  const normalize = value => String(value ?? '').toLocaleLowerCase().trim();

  function dateLabel(value) {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    }).format(date);
  }

  function sourceLabel(source) {
    return `${source.fileName} · v${source.versionNo}${source.status === 'Archived' ? ' · Archived' : ''}`;
  }

  function openImport() {
    SampleRequests.openImportWizard();
  }

  function renderLoading(app, token) {
    app.innerHTML = `<div class="page-heading"><div><p class="eyebrow">SAMPLE WORKFLOW</p><h1>Sample Room Monitoring</h1><p class="page-subtitle">Loading Sample Request Management data…</p></div></div><section class="card srm-loading" aria-label="Loading sample room data"><div></div><div></div><div></div></section>`;
    return token;
  }

  async function render() {
    const app = document.getElementById('app');
    if (!app) return;
    const token = ++renderId;
    const scroll = app.querySelector('.srm-table-scroll');
    if (scroll) view.scrollTop = scroll.scrollTop;
    renderLoading(app, token);
    try {
      const dataset = await SampleData.getDataset();
      if (token !== renderId) return;
      lastDataset = dataset;
      paint(app, dataset);
      if (pendingRecord) {
        const target = pendingRecord;
        pendingRecord = null;
        const item = await SampleData.getBySourceRow(target.sourceId, target.sheetIndex, target.rowIndex);
        if (item) openDetails(item);
      }
    } catch (error) {
      if (token !== renderId) return;
      app.innerHTML = `<div class="page-heading"><div><p class="eyebrow">SAMPLE WORKFLOW</p><h1>Sample Room Monitoring</h1><p class="page-subtitle">Unable to read the selected Sample Request Management source.</p></div></div><section class="card empty-export" role="alert"><strong>Source data could not be loaded</strong><span>${esc(error.message)}</span><button class="select" id="srm-retry">Try again</button></section>`;
      app.querySelector('#srm-retry').onclick = () => render();
    }
  }

  function paint(app, dataset) {
    const options = dataset.sources || [];
    const selected = dataset.selected;
    if (!options.length && !dataset.warning) {
      const importAction = AppState.canEdit() ? '<button class="primary-btn" id="srm-import-empty" type="button">Import file</button>' : '';
      app.innerHTML = `${heading()}<section class="card empty-export srm-empty"><strong>No Sample Request Management data yet</strong><span>Import a workbook in Sample Request Management to populate this read-only monitoring view.</span>${importAction}</section>`;
      app.querySelector('#srm-import-empty')?.addEventListener('click', openImport);
      return;
    }
    const selectedId = selected?.id || dataset.selection?.sourceId || '';
    const selectOptions = options.map(source => `<option value="${esc(source.id)}" ${source.id === selectedId ? 'selected' : ''}>${esc(sourceLabel(source))}</option>`).join('');
    const sourceMeta = selected
      ? `<span><strong>File</strong> ${esc(selected.fileName)}</span><span><strong>Version</strong> v${esc(selected.versionNo)}</span><span><strong>Imported</strong> ${esc(dateLabel(selected.importedAt))}</span><span><strong>Source rows</strong> ${selected.rowCount}</span><span><strong>Last updated</strong> ${esc(dateLabel(dataset.lastUpdatedAt || selected.lastUpdatedAt))}</span>${selected.unsaved ? '<span class="srm-unsaved-tag">Unsaved data</span>' : ''}`
      : '<span>No current source is selected.</span>';
    app.innerHTML = `${heading()}
      <section class="card srm-source-panel" aria-label="Sample Request Management data source">
        <div class="srm-source-controls">
          <label for="srm-source-select"><span class="srm-control-label">Data source</span><select id="srm-source-select" class="select" aria-label="Select Sample Request Management file or version">${dataset.selection?.sourceId && !options.some(source => source.id === dataset.selection.sourceId) ? `<option value="${esc(dataset.selection.sourceId)}" selected>Unavailable selected source</option>` : ''}${selectOptions}</select></label>
          <label class="srm-combine-toggle"><input id="srm-combine-toggle" type="checkbox" ${dataset.combined || (awaitSelectionCombine()) ? 'checked' : ''}><span>Combine all active files</span></label>
        </div>
        <div class="srm-source-meta">${sourceMeta}</div>
        <p class="srm-readonly-note">${AppState.currentUser?.role === 'admin' ? 'Admin can edit linked source rows from each style.' : 'Sample Room Monitoring is read-only. Edit source data in Sample Request Management.'}</p>
      </section>
      ${dataset.warning ? warningMarkup(dataset) : dataset.records?.length ? renderDashboard(dataset) : emptySourceMarkup(dataset)}
      ${dataset.records?.length ? renderTable(dataset) : ''}
      <section class="card srm-data-quality-link"><span>Source rows vs displayed styles: <strong>${dataset.sourceRows || 0}</strong> vs <strong>${dataset.displayedRows || 0}</strong>. See Data Quality for missing columns, duplicates, unmatched sheets, and reconciliation details.</span><button class="select" type="button" id="srm-quality-link">View Data Quality</button></section>`;
    const sourceSelect = app.querySelector('#srm-source-select');
    const combineToggle = app.querySelector('#srm-combine-toggle');
    const updateCombinedSources = () => {
      const additionalSources = options
        .filter(source => source.id !== sourceSelect.value && source.isCurrent && source.isActive)
        .map(source => source.id);
      return SampleData.setCombine(combineToggle.checked, additionalSources);
    };
    sourceSelect.onchange = event => {
      SampleData.selectSource(event.target.value)
        .then(() => combineToggle.checked ? updateCombinedSources() : undefined)
        .catch(error => App.toast(`Could not switch data source: ${error.message}`, 'error'));
    };
    combineToggle.onchange = () => {
      updateCombinedSources()
        .catch(error => App.toast(`Could not update combined sources: ${error.message}`, 'error'));
    };
    app.querySelector('#srm-quality-link').onclick = () => App.navigate('quality');
    app.querySelector('#srm-import-source')?.addEventListener('click', openImport);
    app.querySelector('#srm-fallback')?.addEventListener('click', async () => {
      if (!window.confirm('Switch to the most recently updated active Sample Request Management source?')) return;
      const fallback = await SampleData.confirmFallbackSource();
      if (!fallback) App.toast('There is no other active source available.', 'error');
    });
    bindDashboard(app, dataset);
    bindTable(app, dataset);
    const tableScroll = app.querySelector('.srm-table-scroll');
    if (tableScroll) tableScroll.scrollTop = view.scrollTop;
  }

  function awaitSelectionCombine() {
    return Boolean(lastDataset?.selection?.combine);
  }

  function heading() {
    return `<div class="page-heading"><div><p class="eyebrow">SAMPLE WORKFLOW</p><h1>Sample Room Monitoring</h1><p class="page-subtitle">Monitor unique styles and all linked request records from Sample Request Management.</p></div><button class="select" id="srm-export" type="button" ${lastDataset?.records?.length ? '' : 'disabled'}>Export CSV</button></div>`;
  }

  function renderDashboard(dataset) {
    const articles = new Set(dataset.records.map(record => record.values.article).filter(value => value && value !== '—'));
    return `<section class="srm-kpis" aria-label="Sample Room Monitoring summary">
      <div class="card srm-kpi"><span>Total styles</span><strong>${dataset.roomItems.length}</strong></div>
      <div class="card srm-kpi"><span>Request records</span><strong>${dataset.records.length}</strong></div>
      <div class="card srm-kpi"><span>Article numbers</span><strong>${articles.size}</strong></div>
      <div class="card srm-kpi"><span>Overdue</span><strong>${dataset.overdue.length}</strong></div>
    </section>`;
  }

  function warningMarkup(dataset) {
    return `<section class="card srm-warning" role="alert"><strong>${dataset.warning.kind === 'archived' ? 'Archived source' : 'Source unavailable'}</strong><span>${esc(dataset.warning.message)} Monitoring will not silently switch to another file.</span><button id="srm-fallback" class="select" type="button">Choose a recent active source</button></section>`;
  }

  function emptySourceMarkup(dataset) {
    if (!dataset.selected) {
      const importAction = AppState.canEdit() ? '<button class="primary-btn" id="srm-import-source" type="button">Import file</button>' : '';
      return `<section class="card empty-export srm-empty"><strong>No Sample Request Management data yet</strong><span>Import a workbook in Sample Request Management to populate this read-only monitoring view.</span>${importAction}</section>`;
    }
    return `<section class="card empty-export srm-empty"><strong>No matching request records</strong><span>${esc(dataset.selected.fileName)} contains no populated rows matching the Sample Request Management field mapping.</span></section>`;
  }

  function filteredGroups(dataset) {
    const query = normalize(view.query);
    const filtered = dataset.roomItems.filter(group => {
      if (view.status && !group.statuses.includes(view.status)) return false;
      if (!query) return true;
      return [group.style, ...group.articleNumbers, ...group.sourceNames, ...group.records.flatMap(record => Object.values(record.values))]
        .some(value => normalize(value).includes(query));
    });
    const valueFor = (group, key) => {
      if (key === 'records') return group.records.length;
      const column = tableColumns.find(item => item.field === key);
      if (!column) return '';
      if (key === 'source') return group.sourceNames.join(', ');
      if (key === 'style') return group.style;
      return [...new Set(group.records.map(record => record.values[key]).filter(value => value && value !== '—'))].join(', ');
    };
    filtered.sort((left, right) => {
      if (view.sort === 'style') {
        const leftMissing = left.style === '—';
        const rightMissing = right.style === '—';
        if (leftMissing !== rightMissing) return leftMissing ? 1 : -1;
      }
      const leftValue = valueFor(left, view.sort);
      const rightValue = valueFor(right, view.sort);
      const comparison = typeof leftValue === 'number' && typeof rightValue === 'number'
        ? leftValue - rightValue
        : String(leftValue).localeCompare(String(rightValue), undefined, { numeric: true, sensitivity: 'base' });
      return view.direction === 'asc' ? comparison : -comparison;
    });
    return filtered;
  }

  function groupedHeaders() {
    const groups = [];
    tableColumns.forEach(column => {
      const label = column.group || '';
      const previous = groups[groups.length - 1];
      if (previous?.label === label) previous.colSpan += 1;
      else groups.push({ label, colSpan: 1 });
    });
    return `<tr class="workbook-group-row" aria-label="Sample room process header groups">${groups.map(group => {
      const className = group.label ? `monitoring-group-${group.label.toLocaleLowerCase()}` : 'monitoring-group-default';
      return `<th scope="colgroup" colspan="${group.colSpan}" class="${className}">${esc(group.label)}</th>`;
    }).join('')}</tr>`;
  }

  function sortHeading(label, key) {
    const marker = view.sort === key ? (view.direction === 'asc' ? ' ↑' : ' ↓') : '';
    return `<th scope="col"><button class="srm-sort" type="button" data-srm-sort="${key}" aria-label="Sort by ${esc(label)}">${esc(label)}${marker}</button></th>`;
  }

  function renderTable(dataset) {
    const groups = filteredGroups(dataset);
    const pageCount = Math.max(1, Math.ceil(groups.length / view.pageSize));
    view.page = Math.min(view.page, pageCount - 1);
    const start = view.page * view.pageSize;
    const visible = groups.slice(start, start + view.pageSize);
    const statusOptions = dataset.statusCounts.map(item => `<option value="${esc(item.status)}" ${view.status === item.status ? 'selected' : ''}>${esc(item.status)}</option>`).join('');
    const body = visible.map(group => `<tr class="srm-style-row" tabindex="0" data-srm-group="${esc(group.id)}" aria-label="Open style ${esc(group.style)} details">${tableColumns.map(column => {
      if (column.field === 'style') {
        return `<td title="${esc(group.style)}"><button class="srm-style-link" type="button" data-srm-open="${esc(group.id)}">${esc(group.style)}</button></td>`;
      }
      if (column.field === 'source') {
        const sourceChips = dataset.combined ? group.sourceNames.map(name => `<span class="srm-source-chip" title="${esc(name)}">${esc(name)}</span>`).join('') : '—';
        return `<td>${sourceChips}</td>`;
      }
      const values = [...new Set(group.records.map(record => record.values[column.field]).filter(value => value && value !== '—'))];
      const fullValue = values.join(' · ') || '—';
      return `<td class="srm-clamp" title="${esc(fullValue)}">${esc(fullValue)}</td>`;
    }).join('')}</tr>`).join('');
    return `<section class="card srm-table-panel" aria-label="Sample Room Monitoring styles">
      <div class="srm-table-toolbar"><strong>${groups.length} ${groups.length === 1 ? 'style' : 'styles'}</strong>
        <label><span>Search</span><input id="srm-search" class="filter-input" type="search" value="${esc(view.query)}" placeholder="Style, article, document, PIC…" aria-label="Search Sample Room Monitoring"></label>
        <label><span>Status</span><select id="srm-status-filter" class="select"><option value="">All statuses</option>${statusOptions}</select></label>
      </div>
      <div class="grid-scroll srm-table-scroll"><table class="data-table srm-table"><thead>${groupedHeaders()}<tr>${tableColumns.map(column => sortHeading(column.header, column.field)).join('')}</tr></thead><tbody>${body || `<tr><td class="sample-request-no-matches" colspan="${tableColumns.length}">No styles match the current search and filters.</td></tr>`}</tbody></table></div>
      <div class="srm-pagination"><span>Showing ${groups.length ? start + 1 : 0}–${Math.min(start + view.pageSize, groups.length)} of ${groups.length}</span><label>Rows per page <select id="srm-page-size" class="select">${pageSizeOptions.map(size => `<option value="${size}" ${view.pageSize === size ? 'selected' : ''}>${size}</option>`).join('')}</select></label><div><button class="select" id="srm-prev" type="button" ${view.page <= 0 ? 'disabled' : ''}>Previous</button><span>Page ${view.page + 1} of ${pageCount}</span><button class="select" id="srm-next" type="button" ${view.page >= pageCount - 1 ? 'disabled' : ''}>Next</button></div></div>
    </section>`;
  }

  function bindDashboard(app, dataset) {
    const exportButton = app.querySelector('#srm-export');
    if (exportButton) {
      exportButton.disabled = !dataset.records?.length;
      exportButton.onclick = () => exportCsv(dataset);
    }
  }

  function bindTable(app, dataset) {
    const search = app.querySelector('#srm-search');
    if (search) search.oninput = () => {
      view.query = search.value;
      view.page = 0;
      rerenderTable(app, dataset);
    };
    const status = app.querySelector('#srm-status-filter');
    if (status) status.onchange = () => {
      view.status = status.value;
      view.page = 0;
      rerenderTable(app, dataset);
    };
    app.querySelectorAll('[data-srm-sort]').forEach(button => {
      button.onclick = () => {
        const key = button.dataset.srmSort;
        view.direction = view.sort === key && view.direction === 'asc' ? 'desc' : 'asc';
        view.sort = key;
        rerenderTable(app, dataset);
      };
    });
    app.querySelectorAll('[data-srm-open]').forEach(button => {
      button.onclick = event => {
        event.stopPropagation();
        const group = dataset.roomItems.find(item => item.id === button.dataset.srmOpen);
        if (group) openDetails(group);
      };
    });
    app.querySelectorAll('[data-srm-group]').forEach(row => {
      const open = () => {
        const group = dataset.roomItems.find(item => item.id === row.dataset.srmGroup);
        if (group) openDetails(group);
      };
      row.onclick = open;
      row.onkeydown = event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        open();
      };
    });
    const pageSize = app.querySelector('#srm-page-size');
    if (pageSize) pageSize.onchange = () => {
      view.pageSize = Number(pageSize.value);
      view.page = 0;
      rerenderTable(app, dataset);
    };
    app.querySelector('#srm-prev')?.addEventListener('click', () => { view.page -= 1; rerenderTable(app, dataset); });
    app.querySelector('#srm-next')?.addEventListener('click', () => { view.page += 1; rerenderTable(app, dataset); });
  }

  function rerenderTable(app, dataset) {
    const oldScroll = app.querySelector('.srm-table-scroll')?.scrollTop || 0;
    const panel = app.querySelector('.srm-table-panel');
    if (!panel) return;
    panel.outerHTML = renderTable(dataset);
    bindTable(app, dataset);
    const nextScroll = app.querySelector('.srm-table-scroll');
    if (nextScroll) nextScroll.scrollTop = oldScroll;
  }

  function alternativesFor(record) {
    const alternatives = [];
    const visit = candidate => {
      (candidate.alternateSources || []).forEach(source => {
        alternatives.push(source);
        visit(source);
      });
    };
    visit(record);
    return alternatives;
  }

  function normalizeHeader(value) {
    return String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function findSourceColumn(sheet, mapping) {
    if (!sheet || !Array.isArray(sheet.headers)) return -1;
    const headers = sheet.headers.map(normalizeHeader);
    for (const expected of mapping.columns) {
      const index = headers.indexOf(normalizeHeader(expected));
      if (index >= 0) return index;
    }
    return -1;
  }

  function recordCard(record, index, canEdit, workbookCache) {
    const sourceRows = record.sourceRows?.length ? record.sourceRows : [record];
    const unsaved = record.unsaved ? '<span class="srm-unsaved-tag">Unsaved data</span>' : '';
    const rowCards = sourceRows.map((row, rowIndex) => {
      const workbook = workbookCache.get(row.sourceId);
      const sheet = workbook?.sheets?.[row.sheetIndex];
      const sourceLinks = `<button class="select srm-open-request" type="button" data-source-id="${esc(row.sourceId)}" data-sheet-index="${row.sheetIndex}" data-row-index="${row.rowIndex}">Open in Sample Request Management · ${esc(row.sheetName)} row ${esc(row.sourceRow)}</button>`;
      if (!canEdit) {
        const entries = fields.map(([label, entry]) => {
          const value = row.values?.[entry.field] || record.values[entry.field] || '—';
          return `<div class="srm-detail-field"><span>${esc(label)}</span><strong class="srm-clamp" title="${esc(value)}">${esc(value)}</strong></div>`;
        }).join('');
        return `<div class="srm-source-row-card"><div class="srm-detail-grid">${entries}</div><div class="srm-record-actions">${sourceLinks}</div></div>`;
      }
      const editableFields = fields.filter(([, entry]) => findSourceColumn(sheet, entry) >= 0);
      if (!editableFields.length) {
        const entries = fields.map(([label, entry]) => {
          const value = row.values?.[entry.field] || record.values[entry.field] || '—';
          return `<div class="srm-detail-field"><span>${esc(label)}</span><strong class="srm-clamp" title="${esc(value)}">${esc(value)}</strong></div>`;
        }).join('');
        return `<div class="srm-source-row-card"><div class="srm-detail-grid">${entries}</div><div class="srm-record-actions">${sourceLinks}</div></div>`;
      }
      const inputs = editableFields.map(([label, entry]) => {
        const columnIndex = findSourceColumn(sheet, entry);
        const rawValue = sheet?.matrix?.[row.rowIndex]?.[columnIndex];
        const value = rawValue === undefined || rawValue === null ? '' : String(rawValue);
        return `<label class="srm-edit-field"><span>${esc(label)}</span><input class="filter-input" type="text" name="${esc(entry.field)}" data-column-index="${columnIndex}" value="${esc(value)}"></label>`;
      }).join('');
      return `<form class="srm-edit-record-form" data-source-id="${esc(row.sourceId)}" data-sheet-index="${row.sheetIndex}" data-row-index="${row.rowIndex}">
        <div class="srm-edit-grid">${inputs}</div>
        <div class="srm-record-actions"><button class="primary-btn" type="submit">Save row</button>${sourceLinks}</div>
      </form>`;
    }).join('');
    return `<section class="srm-record-card"><div class="srm-record-heading"><div><h3>Request ${index + 1} · ${esc(record.fileName)}</h3><span>${esc(record.sheetName)} · row ${esc(record.sourceRow)} · v${esc(record.versionNo)} ${esc(dateLabel(record.versionAt))}</span></div>${unsaved}</div>${rowCards}</section>`;
  }

  function compareMarkup(record) {
    const alternatives = alternativesFor(record);
    if (!alternatives.length) return '';
    return `<details class="srm-compare"><summary>Compare duplicate source records (${alternatives.length})</summary><div class="srm-compare-scroll"><table class="data-table"><thead><tr><th>Field</th><th>${esc(record.fileName)} · v${esc(record.versionNo)}</th>${alternatives.map((item, index) => `<th>${esc(item.fileName)} · v${esc(item.versionNo || '—')} (${index + 1})</th>`).join('')}</tr></thead><tbody>${fields.map(([label, definition]) => `<tr><th>${esc(label)}</th><td>${esc(record.values[definition.field] || '—')}</td>${alternatives.map(item => `<td>${esc(item.values?.[definition.field] || '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
  }

  async function openDetails(group, savedMessage='') {
    const drawer = document.getElementById('drawer');
    if (!drawer) return;
    const sourceInfo = lastDataset?.selected;
    const canEdit = AppState.currentUser?.role === 'admin';
    const workbookCache = new Map();
    const sourceIds = new Set();
    group.records.forEach(record => (record.sourceRows?.length ? record.sourceRows : [record]).forEach(row => sourceIds.add(row.sourceId)));
    await Promise.all([...sourceIds].map(async sourceId => {
      try {
        workbookCache.set(sourceId, await SampleData.getWorkbookForSource(sourceId));
      } catch (error) {
        workbookCache.set(sourceId, null);
      }
    }));
    drawer.innerHTML = `<div class="drawer-head"><div><div class="font-semibold">Style ${esc(group.style)}</div><div class="text-xs text-slate-500">${group.records.length} linked request ${group.records.length === 1 ? 'record' : 'records'} · ${esc(sourceInfo ? sourceLabel(sourceInfo) : 'Combined sources')}</div></div><div class="drawer-head-actions"><button id="drawerClose" class="icon-btn" type="button" aria-label="Close style details">×</button></div></div><div class="drawer-body srm-drawer-body">${savedMessage ? `<div class="srm-save-feedback" role="status">${esc(savedMessage)}</div>` : ''}<p class="srm-readonly-note">${canEdit ? 'Admin edit mode: changes are saved to the Sample Request Management source.' : 'View only. Update source data in Sample Request Management.'}</p><div class="srm-article-summary"><strong>Article Numbers</strong><span>${esc(group.articleNumbers.join(', ') || '—')}</span></div>${group.records.map((record, index) => recordCard(record, index, canEdit, workbookCache)).join('')}${group.records.map(compareMarkup).join('')}</div>`;
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    document.getElementById('drawerBackdrop')?.classList.add('open');
    drawer.querySelector('#drawerClose').onclick = Drawer.close;
    drawer.querySelectorAll('.srm-open-request').forEach(button => {
      button.onclick = () => SampleRequests.openRecord(button.dataset.sourceId, Number(button.dataset.sheetIndex), Number(button.dataset.rowIndex));
    });
    drawer.querySelectorAll('.srm-edit-record-form').forEach(form => {
      form.onsubmit = async event => {
        event.preventDefault();
        try {
          AppState.requireAdmin();
          const changes = {};
          form.querySelectorAll('input[data-column-index]').forEach(input => {
            changes[input.dataset.columnIndex] = input.value;
          });
          await SampleData.updateSourceRow(
            form.dataset.sourceId,
            Number(form.dataset.sheetIndex),
            Number(form.dataset.rowIndex),
            changes
          );
          const refreshed = await SampleData.getDataset();
          const updatedGroup = refreshed.roomItems.find(item => item.id === group.id);
          App.toast('Source row saved and monitoring data updated.', 'success');
          if (updatedGroup) await openDetails(updatedGroup, 'Saved successfully. The monitoring row now shows the updated source values.');
          else App.refresh();
        } catch (error) {
          App.toast(error.message || 'Could not update the source row.', 'error');
        }
      };
    });
    drawer.focus();
  }

  function exportCsv(dataset) {
    try {
      if (!AppState.currentUser) throw new Error('Sign in before exporting Sample Room Monitoring data.');
      const sourceNames = dataset.selectedSources?.map(source => `${source.fileName} v${source.versionNo}`).join('; ')
        || (dataset.selected ? `${dataset.selected.fileName} v${dataset.selected.versionNo}` : 'No source selected');
      const exportedAt = new Date().toISOString();
      const labels = fields.map(([label]) => label);
      const rows = [
        [`Sources: ${sourceNames}`, `Exported: ${exportedAt}`],
        labels.concat(['Source file', 'Source version', 'Sheet', 'Source row']),
        ...dataset.records.map(record => labels.map((_, index) => {
          const definition = fields[index][1];
          return record.values[definition.field] || '—';
        }).concat([record.fileName, record.versionNo, record.sheetName, record.sourceRow]))
      ];
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Sample Room Monitoring');
      XLSX.writeFile(workbook, `sample-room-monitoring-${new Date().toISOString().slice(0, 10)}.csv`, { bookType: 'csv' });
      App.toast('Sample Room Monitoring CSV exported.');
    } catch (error) {
      App.toast(`Sample Room Monitoring export failed: ${error.message}`, 'error');
    }
  }

  function search() {
    const global = document.getElementById('globalSearch');
    if (!global) return;
    view.query = global.value;
    view.page = 0;
    const local = document.getElementById('srm-search');
    if (local) local.value = view.query;
    if (lastDataset) {
      const app = document.getElementById('app');
      rerenderTable(app, lastDataset);
    }
  }

  async function openFromRequest(sourceIdValue, sheetIndex, rowIndex) {
    await SampleData.selectSource(sourceIdValue);
    const item = await SampleData.getBySourceRow(sourceIdValue, sheetIndex, rowIndex);
    if (!item) {
      App.toast('The source row is not present in the selected Sample Room Monitoring data.', 'error');
      return;
    }
    pendingRecord = { sourceId: sourceIdValue, sheetIndex, rowIndex };
    Drawer.close();
    App.navigate('monitoring');
  }

  window.addEventListener('srm:data-changed', () => {
    if (!document.querySelector('.nav-item.active[data-route="monitoring"]')) return;
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => {
      if (document.querySelector('.nav-item.active[data-route="monitoring"]')) render();
    }, 0);
  });

  return { render, search, openFromRequest };
})();
