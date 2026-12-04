window.SampleRoomMonitoring = (() => {
  const pageSizeOptions = [10, 25, 50];
  const mapping = window.SampleData.FIELD_MAPPING;
  const departmentFields = {
    Marker: 'RCV',
    Cutting: 'DATE and PIC Cutting',
    Embellishment: 'SEND PANEL, RCV PANEL, and SECONDARY PROCESS',
    Sewing: 'LINE, NAME OPERATORS, START, and FINISH',
    Washing: 'WASHING IN and WASHING OUT'
  };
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
    { header: 'WASHING IN', field: 'washingIn', group: 'Washing' },
    { header: 'WASHING OUT', field: 'washingOut', group: 'Washing' },
    { header: 'QTY FIN', field: 'quantityFinished' },
    { header: 'BAL SEW', field: 'balanceSewing' },
    { header: 'CFT/PIC', field: 'cftPic' },
    { header: 'Inline QC', field: 'inlineQc' },
    { header: 'Status', field: 'monitoringStatus' },
    { header: 'Material Details', field: 'materialDetails' },
    { header: 'File', field: 'source' }
  ];
  const monitoringTableColumns = [...tableColumns];
  const searchableFields = tableColumns
    .filter(column => column.field !== 'minisheet')
    .map(column => column.field);
  const view = { query: '', status: '', markerQueue: 'all', sort: 'source', direction: 'asc', page: 0, pageSize: 25, scrollTop: 0, fullscreen: false, highlightGroupId: null };
  let renderId = 0;
  let pendingRecord = null;
  let pendingHighlight = null;
  let lastDataset = null;
  let refreshTimer = null;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[char]));
  const normalize = value => String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim();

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
      const previousSourceIds = lastDataset?.selectedSources?.map(source => source.id) || [];
      const sourceIds = dataset.selectedSources?.map(source => source.id) || [];
      if (lastDataset && JSON.stringify(previousSourceIds) !== JSON.stringify(sourceIds)) {
        view.sort = 'source';
        view.direction = 'asc';
        view.page = 0;
      }
      let highlightedGroupId = null;
      if (pendingHighlight) {
        const target = pendingHighlight;
        pendingHighlight = null;
        view.query = '';
        view.status = '';
        view.markerQueue = 'all';
        view.sort = 'source';
        view.direction = 'asc';
        view.page = 0;
        const item = await SampleData.getBySourceRow(target.sourceId, target.sheetIndex, target.rowIndex);
        if (item) {
          const groups = filteredGroups(dataset);
          const targetIndex = groups.findIndex(group => group.id === item.id);
          if (targetIndex >= 0) {
            highlightedGroupId = item.id;
            view.highlightGroupId = item.id;
            view.page = Math.floor(targetIndex / view.pageSize);
          } else {
            App.toast('The updated row is not visible in Sample Room Monitoring.', 'error');
          }
        } else {
          App.toast('The updated source row could not be found in Sample Room Monitoring.', 'error');
        }
      } else {
        view.highlightGroupId = null;
      }
      lastDataset = dataset;
      paint(app, dataset);
      if (highlightedGroupId) {
        const targetRow = [...app.querySelectorAll('[data-srm-group]')]
          .find(row => row.dataset.srmGroup === highlightedGroupId);
        targetRow?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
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
      const group = AppState.monitoringGroupForRole();
      const importAction = AppState.canEdit() ? '<button class="primary-btn" id="srm-import-empty" type="button">Import file</button>' : '';
      const message = group
        ? `Ask an Admin to import a workbook to populate the ${esc(group)} Dashboard.`
        : 'Import a workbook in Sample Request Management to populate this read-only monitoring view.';
      app.innerHTML = `${heading()}<section class="card empty-export srm-empty"><strong>No Sample Request Management data yet</strong><span>${message}</span>${importAction}</section>`;
      app.querySelector('#srm-import-empty')?.addEventListener('click', openImport);
      return;
    }
    const selectedId = selected?.id || dataset.selection?.sourceId || '';
    const selectOptions = options.map(source => `<option value="${esc(source.id)}" ${source.id === selectedId ? 'selected' : ''}>${esc(sourceLabel(source))}</option>`).join('');
    const sourceMeta = selected
      ? `<span><strong>File</strong> ${esc(selected.fileName)}</span><span><strong>Version</strong> v${esc(selected.versionNo)}</span><span><strong>Imported</strong> ${esc(dateLabel(selected.importedAt))}</span><span><strong>Source rows</strong> ${selected.rowCount}</span><span><strong>Last updated</strong> ${esc(dateLabel(dataset.lastUpdatedAt || selected.lastUpdatedAt))}</span>${selected.unsaved ? '<span class="srm-unsaved-tag">Unsaved data</span>' : ''}`
      : '<span>No current source is selected.</span>';
    app.innerHTML = `${heading()}
      ${AppState.currentUser?.role === 'marker' ? renderMarkerQueue(dataset) : ''}
      <section class="card srm-source-panel" aria-label="Sample Request Management data source">
        <div class="srm-source-controls">
          <label for="srm-source-select"><span class="srm-control-label">Data source</span><select id="srm-source-select" class="select" aria-label="Select Sample Request Management file or version">${dataset.selection?.sourceId && !options.some(source => source.id === dataset.selection.sourceId) ? `<option value="${esc(dataset.selection.sourceId)}" selected>Unavailable selected source</option>` : ''}${selectOptions}</select></label>
          <label class="srm-combine-toggle"><input id="srm-combine-toggle" type="checkbox" ${dataset.combined || (awaitSelectionCombine()) ? 'checked' : ''}><span>Combine all active files</span></label>
        </div>
        <div class="srm-source-meta">${sourceMeta}</div>
        <p class="srm-readonly-note">${monitoringEditNote()}</p>
      </section>
      ${dataset.warning ? warningMarkup(dataset) : dataset.records?.length ? '' : emptySourceMarkup(dataset)}
      ${dataset.records?.length ? renderTable(dataset) : ''}
      <section class="card srm-data-quality-link"><span>Source rows: <strong>${dataset.sourceRows || 0}</strong> · Request records: <strong>${dataset.recordCount || 0}</strong> · Displayed styles: <strong>${dataset.displayedRows || 0}</strong></span></section>`;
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

  function hasMarkerRcv(record) {
    const value = String(record.values.marker ?? '').trim();
    return Boolean(value && value !== '—' && value !== '#N/A');
  }

  function markerQueueFor(group) {
    return group.records.every(hasMarkerRcv) ? 'received' : 'pending';
  }

  function renderMarkerQueue(dataset) {
    const groups = dataset.roomItems || [];
    const received = groups.filter(group => markerQueueFor(group) === 'received').length;
    const pending = groups.length - received;
    const queueCards = [
      { key: 'all', label: 'All styles', value: groups.length, description: 'Every style in this source' },
      { key: 'pending', label: 'Needs RCV', value: pending, description: 'Waiting for marker update' },
      { key: 'received', label: 'RCV complete', value: received, description: 'All linked rows have RCV' }
    ];
    return `<section class="srm-marker-queue" aria-label="Marker RCV work queue">
      <div class="srm-marker-queue-heading"><div><p class="eyebrow">MARKER WORK QUEUE</p><h2>RCV overview</h2></div><p>Select a queue to focus the table. Open a style to enter or update its RCV date.</p></div>
      <div class="srm-marker-queue-cards">${queueCards.map(card => `<button class="srm-marker-queue-card ${view.markerQueue === card.key ? 'is-active' : ''}" type="button" data-marker-queue="${card.key}" aria-pressed="${view.markerQueue === card.key}" ${groups.length ? '' : 'disabled'}><span class="srm-marker-queue-label">${card.label}</span><strong>${card.value}</strong><span class="srm-marker-queue-description">${card.description}</span></button>`).join('')}</div>
    </section>`;
  }

  function heading() {
    const role = AppState.currentUser?.role;
    const group = AppState.monitoringGroupForRole(role);
    const title = group ? `${group} Dashboard` : 'Sample Room Monitoring';
    const subtitle = group
      ? `View sample room progress and update only ${departmentFields[group]} in the ${group} group. Select a style to edit its linked request rows.`
      : 'Monitor unique styles and all linked request records from Sample Request Management.';
    const exportButton = group ? '' : `<button class="select" id="srm-export" type="button" ${lastDataset?.records?.length ? '' : 'disabled'}>Export CSV</button>`;
    return `<div class="page-heading"><div><p class="eyebrow">SAMPLE WORKFLOW</p><h1>${title}</h1><p class="page-subtitle">${subtitle}</p></div>${exportButton}</div>`;
  }

  function monitoringEditNote() {
    const role = AppState.currentUser?.role;
    const group = AppState.monitoringGroupForRole(role);
    if (role === 'admin') return 'Admin can edit linked source rows from each style.';
    if (group) return `${AppState.roleName(role)} accounts can edit only ${departmentFields[group]} on current, unarchived Sample Room Monitoring rows.`;
    return 'Sample Room Monitoring is read-only. Edit source data in Sample Request Management.';
  }

  function warningMarkup(dataset) {
    return `<section class="card srm-warning" role="alert"><strong>${dataset.warning.kind === 'archived' ? 'Archived source' : 'Source unavailable'}</strong><span>${esc(dataset.warning.message)} Monitoring will not silently switch to another file.</span><button id="srm-fallback" class="select" type="button">Choose a recent active source</button></section>`;
  }

  function emptySourceMarkup(dataset) {
    if (!dataset.selected) {
      const group = AppState.monitoringGroupForRole();
      if (group) {
        return `<section class="card empty-export srm-empty"><strong>No Sample Request Management data yet</strong><span>Ask an Admin to import a workbook to populate the ${esc(group)} Dashboard.</span></section>`;
      }
      const importAction = AppState.canEdit() ? '<button class="primary-btn" id="srm-import-source" type="button">Import file</button>' : '';
      return `<section class="card empty-export srm-empty"><strong>No Sample Request Management data yet</strong><span>Import a workbook in Sample Request Management to populate this read-only monitoring view.</span>${importAction}</section>`;
    }
    return `<section class="card empty-export srm-empty"><strong>No matching request records</strong><span>${esc(dataset.selected.fileName)} contains no populated rows matching the Sample Request Management field mapping.</span></section>`;
  }

  function filteredGroups(dataset) {
    const terms = normalize(view.query).split(/\s+/).filter(Boolean);
    const filtered = dataset.roomItems.filter(group => {
      if (AppState.currentUser?.role === 'marker' && view.markerQueue !== 'all' && markerQueueFor(group) !== view.markerQueue) return false;
      if (view.status && !group.statuses.includes(view.status)) return false;
      if (!terms.length) return true;
      const searchable = normalize([
        group.style,
        ...group.articleNumbers,
        ...group.seasons,
        ...group.statuses,
        ...group.sourceNames,
        ...group.records.flatMap(record => [
          record.fileName,
          record.versionNo,
          record.sheetName,
          record.sourceRow,
          ...searchableFields.map(field => groupCellValue(record, field))
        ])
      ].join(' '));
      return terms.every(term => searchable.includes(term));
    });
    const valueFor = (group, key) => {
      if (key === 'records') return group.records.length;
      const column = tableColumns.find(item => item.field === key);
      if (!column) return '';
      if (key === 'source') return `${String(group.sourceOrder).padStart(6, '0')}|${String(group.sourceFirstRow).padStart(10, '0')}`;
      if (key === 'style') return group.style;
      if (key === 'documentNo') return uniqueDocumentNumbers(group).join(' ');
      if (key === 'balanceSewing') return group.records.map(record => groupCellValue(record, key)).join(' ');
      return [...new Set(group.records.map(record => record.values[key]).filter(value => value && value !== '—'))].join(', ');
    };
    filtered.sort((left, right) => {
      if (view.sort === 'source' && view.direction === 'asc') {
        const sourceOrder = left.sourceOrder - right.sourceOrder;
        if (sourceOrder) return sourceOrder;
        if (left.isLastInSource !== right.isLastInSource) return left.isLastInSource ? 1 : -1;
        return left.sourceFirstRow - right.sourceFirstRow;
      }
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

  function uniqueDocumentNumbers(group) {
    return [...new Set(group.records
      .map(record => String(record.values.documentNo ?? ''))
      .filter(value => value.trim() && value !== '—' && value !== '#N/A'))];
  }

  function groupCellValue(record, field) {
    if (field === 'balanceSewing') {
      const quantity = parseQuantity(record.values.quantity);
      const finished = parseQuantity(record.values.quantityFinished);
      if (quantity !== null && finished !== null) return String(quantity - finished);
    }
    return record.values[field] || '—';
  }

  function parseQuantity(value) {
    const normalized = String(value ?? '').replace(/,/g, '').trim();
    if (!normalized) return null;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function groupedHeaders() {
    const groups = [];
    monitoringTableColumns.forEach(column => {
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
    const documentColumnIndex = monitoringTableColumns.findIndex(column => column.field === 'documentNo');
    const body = visible.map(group => {
      const documentNumbers = uniqueDocumentNumbers(group);
      const notificationHighlight = view.highlightGroupId === group.id;
      const parentRow = `<tr class="srm-style-row ${group.isFirstInSource && group.sourceOrder > 0 ? 'srm-source-first-row' : ''} ${group.isLastInSource ? 'srm-source-last-row' : ''} ${notificationHighlight ? 'srm-notification-target' : ''}" tabindex="0" data-srm-group="${esc(group.id)}" aria-label="Open style ${esc(group.style)} details${notificationHighlight ? ', updated by a user' : ''}${group.isFirstInSource && group.sourceOrder > 0 ? ', new file starts here' : ''}${group.isLastInSource ? ', last displayed row in this file' : ''}">${monitoringTableColumns.map(column => {
      if (column.field === 'style') {
        return `<td title="${esc(group.style)}"><button class="srm-style-link" type="button" data-srm-open="${esc(group.id)}">${esc(group.style)}</button></td>`;
      }
      if (column.field === 'documentNo') {
        return `<td>${documentNumbers.length ? `<button class="srm-mo-count" type="button" data-srm-expand="${esc(group.id)}" aria-expanded="false" title="View ${documentNumbers.length} MO${documentNumbers.length === 1 ? '' : 's'}">${documentNumbers.length} MO${documentNumbers.length === 1 ? '' : 's'} <span aria-hidden="true">⌄</span></button>` : '—'}</td>`;
      }
      if (column.field === 'source') {
        const sourceChips = group.sourceNames.map(name => `<span class="srm-source-chip" title="${esc(name)}">${esc(name)}</span>`).join('') || '—';
        const startMarker = group.isFirstInSource && group.sourceOrder > 0
          ? '<span class="srm-source-start-label" title="Newly imported file starts here">New file</span>'
          : '';
        return `<td>${sourceChips}${startMarker}${group.isLastInSource ? '<span class="srm-source-end-label" title="Last row in file">Last row</span>' : ''}</td>`;
      }
      if (column.field === 'minisheet') {
        const image = group.records.map(record => record.values.minisheet).find(value => String(value || '').startsWith('data:image/'));
        return `<td>${image ? `<img class="srm-minisheet-thumb" src="${esc(image)}" alt="Minisheet">` : '—'}</td>`;
      }
      const values = [...new Set(group.records.map(record => groupCellValue(record, column.field)).filter(value => value && value !== '—'))];
      const fullValue = values.join(' · ') || '—';
      if (column.field === 'marker' && AppState.currentUser?.role === 'marker') {
        const complete = markerQueueFor(group) === 'received';
        return `<td class="srm-marker-cell" title="${esc(fullValue)}"><span class="srm-marker-value">${esc(fullValue)}</span><span class="srm-marker-state ${complete ? 'is-complete' : 'is-pending'}">${complete ? 'RCV entered' : 'Needs RCV'}</span><button class="srm-marker-edit" type="button" data-srm-marker-edit="${esc(group.id)}">${complete ? 'Update RCV' : 'Enter RCV'}</button></td>`;
      }
      return `<td class="srm-clamp" title="${esc(fullValue)}">${esc(fullValue)}</td>`;
      }).join('')}</tr>`;
      const documentRows = documentNumbers.map(documentNo => {
        const record = group.records.find(item => item.values.documentNo === documentNo);
        const sourceRow = record?.sourceRows?.[0] || record;
        const cells = monitoringTableColumns.map((column, index) => {
          if (column.field === 'source') {
            const recordRows = record?.sourceRows?.length ? record.sourceRows : [record];
            const isLastInSource = group.isLastInSource && recordRows.some(row => Number(row?.sourceRow) === group.sourceLastRow);
            return `<td><span class="srm-source-chip" title="${esc(record?.fileName || '')}">${esc(record?.fileName || '—')}</span>${isLastInSource ? '<span class="srm-source-end-label" title="Last row in file">Last row</span>' : ''}</td>`;
          }
          if (index !== documentColumnIndex) return '<td></td>';
          return `<td class="srm-document-cell"><button class="srm-document-link" type="button" data-srm-document="${esc(group.id)}" data-source-id="${esc(sourceRow?.sourceId || '')}" data-sheet-index="${esc(sourceRow?.sheetIndex ?? '')}" data-row-index="${esc(sourceRow?.rowIndex ?? '')}">${esc(documentNo)}</button></td>`;
        }).join('');
        return `<tr class="srm-document-row" data-srm-document-parent="${esc(group.id)}" hidden>${cells}</tr>`;
      }).join('');
      return parentRow + documentRows;
    }).join('');
    return `<section class="card srm-table-panel ${view.fullscreen ? 'is-fullscreen' : ''}" aria-label="Sample Room Monitoring styles">
      <div class="srm-table-toolbar"><strong>${groups.length} ${groups.length === 1 ? 'style' : 'styles'}</strong>
        <label><span>Search</span><input id="srm-search" class="filter-input" type="search" value="${esc(view.query)}" placeholder="Any field: style, article, document, PIC, source…" aria-label="Search all Sample Room Monitoring fields"></label>
        <label><span>Status</span><select id="srm-status-filter" class="select"><option value="">All statuses</option>${statusOptions}</select></label>
        <div class="srm-table-actions"><button class="select srm-fullscreen-btn" type="button" id="srm-fullscreen">${view.fullscreen ? '<svg class="srm-fullscreen-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/></svg><span>Exit full screen</span>' : '<svg class="srm-fullscreen-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg><span>Full screen</span>'}</button>${AppState.currentUser?.role === 'admin' && dataset.selected?.isCurrent && dataset.selected?.isActive && dataset.selected?.fileId === AppState.activeFileId ? '<button class="primary-btn" type="button" id="srm-add-row">＋ Add row</button>' : ''}</div>
      </div>
      <div class="grid-scroll srm-table-scroll"><table class="data-table srm-table"><thead>${groupedHeaders()}<tr>${monitoringTableColumns.map(column => column.field === 'source' ? '<th scope="col" aria-label="Source file"></th>' : sortHeading(column.header, column.field)).join('')}</tr></thead><tbody>${body || `<tr><td class="sample-request-no-matches" colspan="${monitoringTableColumns.length}">${AppState.currentUser?.role === 'marker' && view.markerQueue !== 'all' ? `No styles ${view.markerQueue === 'pending' ? 'are waiting for RCV.' : 'have RCV entered for every linked row.'}` : 'No styles match the current search and filters.'}</td></tr>`}</tbody></table></div>
      <div class="srm-pagination"><span>Showing ${groups.length ? start + 1 : 0}–${Math.min(start + view.pageSize, groups.length)} of ${groups.length}</span><label>Rows per page <select id="srm-page-size" class="select">${pageSizeOptions.map(size => `<option value="${size}" ${view.pageSize === size ? 'selected' : ''}>${size}</option>`).join('')}</select></label><div><button class="select" id="srm-prev" type="button" ${view.page <= 0 ? 'disabled' : ''}>Previous</button><span>Page ${view.page + 1} of ${pageCount}</span><button class="select" id="srm-next" type="button" ${view.page >= pageCount - 1 ? 'disabled' : ''}>Next</button></div></div>
    </section>`;
  }

  function bindDashboard(app, dataset) {
    const exportButton = app.querySelector('#srm-export');
    if (exportButton) {
      exportButton.disabled = !dataset.records?.length;
      exportButton.onclick = () => exportCsv(dataset);
    }
    app.querySelectorAll('[data-marker-queue]').forEach(button => {
      button.onclick = () => {
        view.markerQueue = button.dataset.markerQueue;
        view.page = 0;
        app.querySelectorAll('[data-marker-queue]').forEach(card => {
          const active = card.dataset.markerQueue === view.markerQueue;
          card.classList.toggle('is-active', active);
          card.setAttribute('aria-pressed', String(active));
        });
        rerenderTable(app, dataset, true);
      };
    });
  }

  function bindTable(app, dataset) {
    const search = app.querySelector('#srm-search');
    if (search) search.oninput = () => {
      view.query = search.value;
      view.page = 0;
      rerenderTable(app, dataset, true);
    };
    const status = app.querySelector('#srm-status-filter');
    if (status) status.onchange = () => {
      view.status = status.value;
      view.page = 0;
      rerenderTable(app, dataset, true);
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
    app.querySelectorAll('[data-srm-marker-edit]').forEach(button => {
      button.onclick = event => {
        event.stopPropagation();
        const group = dataset.roomItems.find(item => item.id === button.dataset.srmMarkerEdit);
        if (group) openDetails(group);
      };
    });
    app.querySelectorAll('[data-srm-expand]').forEach(button => {
      button.onclick = event => {
        event.stopPropagation();
        const expanded = button.getAttribute('aria-expanded') === 'true';
        button.setAttribute('aria-expanded', String(!expanded));
        button.querySelector('span').textContent = expanded ? '⌄' : '⌃';
        app.querySelectorAll('[data-srm-document-parent]').forEach(row => {
          if (row.dataset.srmDocumentParent === button.dataset.srmExpand) row.hidden = expanded;
        });
      };
      button.onkeydown = event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        button.click();
      };
    });
    app.querySelectorAll('[data-srm-document]').forEach(button => {
      button.onclick = event => {
        event.stopPropagation();
        if (!button.dataset.sourceId) return;
        SampleRequests.openRecord(button.dataset.sourceId, Number(button.dataset.sheetIndex), Number(button.dataset.rowIndex));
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
    app.querySelector('#srm-fullscreen')?.addEventListener('click', () => {
      view.fullscreen = !view.fullscreen;
      rerenderTable(app, dataset);
    });
    app.querySelector('#srm-add-row')?.addEventListener('click', () => openAddRow(dataset));
  }

  function rerenderTable(app, dataset, resetScroll = false) {
    const activeSearch = app.querySelector('#srm-search');
    const restoreSearchFocus = document.activeElement === activeSearch;
    const selection = restoreSearchFocus
      ? { start: activeSearch.selectionStart, end: activeSearch.selectionEnd, direction: activeSearch.selectionDirection }
      : null;
    const oldScroll = resetScroll ? 0 : app.querySelector('.srm-table-scroll')?.scrollTop || 0;
    const panel = app.querySelector('.srm-table-panel');
    if (!panel) return;
    panel.outerHTML = renderTable(dataset);
    bindTable(app, dataset);
    const nextScroll = app.querySelector('.srm-table-scroll');
    if (nextScroll) nextScroll.scrollTop = oldScroll;
    view.scrollTop = oldScroll;
    if (restoreSearchFocus) {
      const nextSearch = app.querySelector('#srm-search');
      nextSearch?.focus({ preventScroll: true });
      if (nextSearch && selection && selection.start !== null && selection.end !== null) {
        nextSearch.setSelectionRange(selection.start, selection.end, selection.direction);
      }
    }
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

  const editorOptions = {
    onTimeDelay: ['Yes', 'No'],
    brand: ['Puma', 'Jako', 'New Era', 'Victoria Secret', 'Aru', 'Smoothlink', 'SHCC', 'LFC', 'Bad Birdie', 'TBL', 'Oros', 'KETL', 'Admiral', 'Foundry', 'Manors', 'Kawa', 'ZeekSack', 'Stussy', 'Zorali', 'Adidas', 'Others'],
    monitoringStatus: ['Waiting MO to Release', 'Waiting Marker to Release', 'Waiting Embro Panel', 'Waiting Printing Panel', 'Waiting Quilting Panel', 'Waiting Template Panel', 'Waiting Materials', 'Process Cutting', 'Wait Space Sewing', 'Sewing', 'Under Finishing', 'CFT inspection', 'Send to Packing', 'Send to MD', 'Shipped', 'Cancel', 'Hold', 'Dropped', 'Others'],
    picCutting: ['Team Asfuri', 'Bulk'],
    secondaryProcess: ['Heatransfer', 'Printing', 'Embroidery', 'Bonding', 'Template', 'Seam Sealing', 'Laser Cut', 'Quilting', 'Washing']
  };
  const editorPlaceholders = {
    exFty: 'Choose the ex-factory date',
    styleName: 'Enter the style name',
    tarikan: 'Choose the Tarikan MO date',
    documentNo: 'Enter the document number',
    season: 'Enter the season',
    style: 'Enter the style number',
    article: 'Enter the article number',
    size: 'Enter the size',
    quantity: 'Enter the quantity',
    pic: 'Enter the MD / PIC name',
    marker: 'Choose the marker received date',
    cuttingDate: 'Choose the cutting date',
    sendPanel: 'Choose the panel send date',
    receivePanel: 'Choose the panel received date',
    line: 'Enter the sewing line',
    operators: 'Enter the operator name',
    start: 'Choose the sewing start date',
    finish: 'Choose the sewing finish date',
    washingIn: 'Choose the washing-in date',
    washingOut: 'Choose the washing-out date',
    quantityFinished: 'Enter the finished quantity',
    cftPic: 'Enter the CFT / PIC name',
    inlineQc: 'Enter the inline QC details',
    materialDetails: 'Enter the material details'
  };
  const editorHints = {
    exFty: 'Choose the ex-factory date.',
    tarikan: 'Choose the Tarikan MO date.',
    marker: 'Choose the marker received date.',
    cuttingDate: 'Choose the cutting date.',
    sendPanel: 'Choose the panel send date.',
    receivePanel: 'Choose the panel received date.',
    start: 'Choose the sewing start date.',
    finish: 'Choose the sewing finish date.',
    washingIn: 'Choose the washing-in date.',
    washingOut: 'Choose the washing-out date.'
  };

  function editorControl(header, columnIndex, rawValue, mapping, newColumn = '') {
    const raw = rawValue === undefined || rawValue === null || rawValue === '—' ? '' : String(rawValue);
    const value = mapping?.date ? AppState.formatDateValue(raw) || '' : raw;
    const columnAttribute = Number.isInteger(columnIndex)
      ? `data-column-index="${columnIndex}"`
      : `data-new-column="${esc(newColumn)}"`;
    if (normalizeHeader(header) === 'minisheet') {
      const preview = value.startsWith('data:image/') ? `<img class="srm-minisheet-preview" src="${esc(value)}" alt="Minisheet preview">` : '';
      return `<div class="srm-minisheet-control"><input class="filter-input" type="hidden" ${columnAttribute} value="${esc(value)}"><input class="filter-input srm-minisheet-file" type="file" accept="image/png,image/jpeg,image/gif,image/webp" aria-label="Upload Minisheet image"><div class="srm-minisheet-preview-wrap">${preview}</div><button class="select srm-remove-minisheet" type="button" ${value ? '' : 'hidden'}>Remove image</button></div>`;
    }
    const options = Object.entries(editorOptions).find(([field]) =>
      mapping?.field === field
    )?.[1];
    if (mapping?.field === 'brand') {
      const brands = options.filter(option => option !== 'Others');
      const customValue = value && !brands.includes(value) ? value : '';
      return `<div class="srm-brand-control"><select class="select" name="brand" ${columnAttribute} data-srm-brand-select><option value="">Select a brand</option>${brands.map(brand => `<option value="${esc(brand)}" ${brand === value ? 'selected' : ''}>${esc(brand)}</option>`).join('')}<option value="Others" ${customValue ? 'selected' : ''}>Others</option></select><input class="filter-input" type="text" data-srm-brand-custom value="${esc(customValue)}" placeholder="Type a brand name" ${customValue ? '' : 'hidden'} ${customValue ? 'required' : ''}></div>`;
    }
    if (options) {
      const values = options.includes(value) || !value ? options : [value, ...options];
      const prompt = mapping.field === 'onTimeDelay' ? 'Select Yes or No'
        : mapping.field === 'picCutting' ? 'Select a cutting PIC'
          : mapping.field === 'secondaryProcess' ? 'Select a secondary process'
            : mapping.field === 'monitoringStatus' ? 'Select a monitoring status'
              : 'Select a brand';
      return `<select class="select" name="${esc(mapping.field)}" ${columnAttribute}><option value="">${prompt}</option>${values.map(option => `<option value="${esc(option)}" ${option === value ? 'selected' : ''}>${esc(option)}</option>`).join('')}</select>`;
    }
    const type = mapping?.date ? 'date' : 'text';
    const placeholder = value ? '' : editorPlaceholders[mapping?.field] || `Enter ${header.toLowerCase()}`;
    const hint = editorHints[mapping?.field] || '';
    return `<input class="filter-input" type="${type}" name="${esc(mapping?.field || header)}" ${columnAttribute} value="${esc(value)}" placeholder="${esc(placeholder)}" title="${esc(hint || placeholder)}">`;
  }

  function bindBrandControls(container) {
    container.querySelectorAll('.srm-brand-control').forEach(control => {
      const select = control.querySelector('[data-srm-brand-select]');
      const customInput = control.querySelector('[data-srm-brand-custom]');
      const updateCustomInput = () => {
        const isOther = select.value === 'Others';
        customInput.hidden = !isOther;
        customInput.required = isOther;
        if (isOther) customInput.focus();
      };
      select.addEventListener('change', updateCustomInput);
      customInput.addEventListener('input', () => { select.dataset.dirty = 'true'; });
      updateCustomInput();
    });
  }

  function editorValue(control) {
    if (control.matches('[data-srm-brand-select]') && control.value === 'Others') {
      const value = control.closest('.srm-brand-control')?.querySelector('[data-srm-brand-custom]')?.value.trim();
      if (!value) throw new Error('Type a brand name after selecting Others.');
      return value;
    }
    return control.value;
  }

  function recordCard(record, index, role, workbookCache, editableSourceIds) {
    const sourceRows = record.sourceRows?.length ? [record.sourceRows[0]] : [record];
    const unsaved = record.unsaved ? '<span class="srm-unsaved-tag">Unsaved data</span>' : '';
    const rowCards = sourceRows.map(row => {
      const workbook = workbookCache.get(row.sourceId);
      const sheet = workbook?.sheets?.[row.sheetIndex];
      const sourceLinks = AppState.isDepartmentRole(role) ? '' : `<button class="select srm-open-request" type="button" data-source-id="${esc(row.sourceId)}" data-sheet-index="${row.sheetIndex}" data-row-index="${row.rowIndex}">Open in Sample Request Management · ${esc(row.sheetName)} row ${esc(row.sourceRow)}</button>`;
      let hasEditableFields = false;
      const entries = tableColumns.map(column => {
        const mapping = fields.find(([, entry]) => entry.field === column.field)?.[1];
        const columnIndex = sheet && mapping ? findSourceColumn(sheet, mapping) : -1;
        const rawValue = columnIndex >= 0 ? sheet.matrix?.[row.rowIndex]?.[columnIndex] : undefined;
        const displayValue = column.field === 'source'
          ? record.fileName || '—'
          : column.field === 'balanceSewing'
            ? groupCellValue(record, column.field)
            : columnIndex >= 0
              ? AppState.displayCell(sheet, row.rowIndex, columnIndex)
              : record.values[column.field] || '—';
        const image = column.field === 'minisheet' && String(displayValue).startsWith('data:image/');
        const displayMarkup = image
          ? `<img class="srm-minisheet-preview" src="${esc(displayValue)}" alt="Minisheet">`
          : `<strong class="srm-clamp" title="${esc(displayValue)}">${esc(displayValue)}</strong>`;
        const roleCanEditField = AppState.canEditMonitoringGroup(role, column.group);
        const editable = roleCanEditField
          && editableSourceIds.has(row.sourceId)
          && sheet
          && mapping
          && column.field !== 'balanceSewing';
        if (editable) hasEditableFields = true;
        const header = columnIndex >= 0 ? sheet.headers[columnIndex] : mapping?.columns[0] || column.header;
        const control = editable
          ? columnIndex >= 0
            ? editorControl(header, columnIndex, rawValue, mapping)
            : editorControl(header, null, '', mapping, header)
          : '';
        return editable
          ? `<label class="srm-edit-field"><span>${esc(column.header)}</span>${control}${editorHints[mapping.field] ? `<small class="srm-edit-hint">${esc(editorHints[mapping.field])}</small>` : ''}</label>`
          : `<div class="srm-detail-field"><span>${esc(column.header)}</span>${displayMarkup}</div>`;
      }).join('');
      const detailGrid = `<div class="srm-detail-grid">${entries}</div>`;
      return hasEditableFields && sheet
        ? `<form class="srm-edit-record-form" data-source-id="${esc(row.sourceId)}" data-sheet-index="${row.sheetIndex}" data-row-index="${row.rowIndex}">${detailGrid}<div class="srm-record-actions"><button class="primary-btn" type="submit">${role === 'marker' ? 'Save RCV' : AppState.isDepartmentRole(role) ? `Save ${esc(AppState.roleName(role))} fields` : 'Save row'}</button>${sourceLinks}</div></form>`
        : `<div class="srm-source-row-card">${detailGrid}<div class="srm-record-actions">${sourceLinks}</div></div>`;
    }).join('');
    return `<section class="srm-record-card"><div class="srm-record-heading"><div><h3>Request ${index + 1} · ${esc(record.fileName)}</h3><span>${esc(record.sheetName)} · row ${esc(record.sourceRow)} · v${esc(record.versionNo)} ${esc(dateLabel(record.versionAt))}</span></div>${unsaved}</div>${rowCards}</section>`;
  }

  function compareMarkup(record) {
    const alternatives = alternativesFor(record);
    if (!alternatives.length) return '';
    const compareFields = tableColumns.filter(column => column.field !== 'source');
    return `<details class="srm-compare"><summary>Compare duplicate source records (${alternatives.length})</summary><div class="srm-compare-scroll"><table class="data-table"><thead><tr><th>Field</th><th>${esc(record.fileName)} · v${esc(record.versionNo)}</th>${alternatives.map((item, index) => `<th>${esc(item.fileName)} · v${esc(item.versionNo || '—')} (${index + 1})</th>`).join('')}</tr></thead><tbody>${compareFields.map(column => `<tr><th>${esc(column.header)}</th><td>${esc(record.values[column.field] || '—')}</td>${alternatives.map(item => `<td>${esc(item.values?.[column.field] || '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
  }

  function closeDetailsModal() {
    const modal = document.getElementById('srmDetailsModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  function bindMinisheetControls(modal) {
    modal.querySelectorAll('.srm-minisheet-file').forEach(input => {
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) return;
        if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type) || file.size > 10 * 1024 * 1024) {
          App.toast('Choose a PNG, JPEG, GIF, or WebP image up to 10 MB.', 'error');
          input.value = '';
          return;
        }
        const reader = new FileReader();
        reader.onerror = () => App.toast('Could not read the Minisheet image.', 'error');
        reader.onload = () => {
          const valueInput = input.closest('.srm-minisheet-control').querySelector('[data-column-index], [data-new-column]');
          const previewWrap = input.parentElement.querySelector('.srm-minisheet-preview-wrap');
          const remove = input.parentElement.querySelector('.srm-remove-minisheet');
          if (!valueInput || typeof reader.result !== 'string') return;
          valueInput.value = reader.result;
          valueInput.dataset.dirty = 'true';
          previewWrap.innerHTML = `<img class="srm-minisheet-preview" src="${esc(reader.result)}" alt="Minisheet preview">`;
          remove.hidden = false;
        };
        reader.readAsDataURL(file);
      };
    });
    modal.querySelectorAll('.srm-remove-minisheet').forEach(button => {
      button.onclick = () => {
        const control = button.closest('.srm-minisheet-control');
        const valueInput = control.querySelector('[data-column-index], [data-new-column]');
        valueInput.value = '';
        valueInput.dataset.dirty = 'true';
        control.querySelector('.srm-minisheet-file').value = '';
        control.querySelector('.srm-minisheet-preview-wrap').innerHTML = '';
        button.hidden = true;
      };
    });
  }

  async function openAddRow(dataset) {
    try {
      AppState.requireAdmin();
      const selected = dataset.selected;
      if (!selected?.isCurrent || !selected.isActive || selected.fileId !== AppState.activeFileId) {
        throw new Error('Select the active, unarchived workbook before adding a monitoring row.');
      }
      const source = await SampleData.getRequestSource(selected.id);
      if (!source?.editable || !source.workbook?.sheets?.length) {
        throw new Error('The selected source cannot be edited.');
      }
      const candidates = source.workbook.sheets.map((sheet, sheetIndex) => ({
        sheet,
        sheetIndex,
        mapped: fields.filter(([, mapping]) => findSourceColumn(sheet, mapping) >= 0).length
      })).filter(item => item.mapped > 0).sort((a, b) => b.mapped - a.mapped);
      const target = candidates[0];
      if (!target || !Number.isInteger(target.sheet.columnCount)) {
        throw new Error('No worksheet with Sample Room Monitoring columns is available.');
      }
      const modal = document.getElementById('srmDetailsModal') || document.createElement('div');
      modal.id = 'srmDetailsModal';
      modal.className = 'srm-details-modal is-open';
      modal.setAttribute('aria-hidden', 'false');
      if (!modal.isConnected) document.body.appendChild(modal);
      const controls = target.sheet.headers.map((header, columnIndex) => {
        const mapping = fields.find(([, entry]) => entry.columns.some(candidate => normalizeHeader(candidate) === normalizeHeader(header)))?.[1];
        const hint = editorHints[mapping?.field] ? `<small class="srm-edit-hint">${esc(editorHints[mapping.field])}</small>` : '';
        return `<label class="srm-edit-field"><span>${esc(header||'—')}</span>${editorControl(header, columnIndex, '', mapping)}${hint}</label>`;
      }).join('');
      modal.innerHTML = `<section class="srm-details-dialog" role="dialog" aria-modal="true" aria-labelledby="srmAddRowTitle" tabindex="-1"><header class="srm-details-heading"><div><h2 id="srmAddRowTitle">Add monitoring row</h2><span>${esc(target.sheet.name)} · new row at end of worksheet</span></div><button id="srmDetailsClose" class="icon-btn" type="button" aria-label="Close add row form">×</button></header><div class="srm-details-body"><p class="srm-readonly-note">Enter a Document No., Style, or Article Number to identify the new request.</p><form class="srm-add-row-form" data-source-id="${esc(selected.id)}" data-sheet-index="${target.sheetIndex}"><div class="srm-edit-grid">${controls}</div><div class="srm-record-actions"><button class="primary-btn" type="submit">Add row</button></div></form></div></section>`;
      modal.onclick = event => { if (event.target === modal) closeDetailsModal(); };
      modal.querySelector('#srmDetailsClose').onclick = closeDetailsModal;
      modal.querySelector('.srm-details-dialog').focus();
      bindMinisheetControls(modal);
      const form = modal.querySelector('.srm-add-row-form');
      bindBrandControls(form);
      form.onsubmit = async event => {
        event.preventDefault();
        const values = Array(target.sheet.columnCount).fill('');
        try {
          form.querySelectorAll('[data-column-index]').forEach(control => {
            values[Number(control.dataset.columnIndex)] = editorValue(control);
          });
        } catch (error) {
          App.toast(error.message, 'error');
          return;
        }
        const hasIdentity = fields
          .filter(([label, definition]) => ['Document No.', 'Style No.', 'Article Number'].includes(label))
          .some(([, definition]) => {
            const column = findSourceColumn(target.sheet, definition);
            return column >= 0 && String(values[column] || '').trim() !== '';
          });
        if (!hasIdentity) {
          App.toast('Enter a Document No., Style, or Article Number.', 'error');
          return;
        }
        const button = form.querySelector('[type="submit"]');
        button.disabled = true;
        button.textContent = 'Adding…';
        try {
          await SampleData.appendSourceRow(selected.id, target.sheetIndex, values);
          closeDetailsModal();
          await render();
          App.toast('Monitoring row added to the selected source.', 'success');
        } catch (error) {
          button.disabled = false;
          button.textContent = 'Add row';
          App.toast(`Could not add monitoring row: ${error.message}`, 'error');
        }
      };
    } catch (error) {
      App.toast(`Could not open the add-row form: ${error.message}`, 'error');
    }
  }

  async function openDetails(group, savedMessage='') {
    let modal = document.getElementById('srmDetailsModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'srmDetailsModal';
      modal.className = 'srm-details-modal';
      modal.setAttribute('aria-hidden', 'true');
      document.body.appendChild(modal);
    }
    const sourceInfo = (lastDataset?.sources || []).find(source => source.id === group.records[0]?.sourceId)
      || lastDataset?.selected;
    const role = AppState.currentUser?.role;
    const editableSourceIds = new Set((lastDataset?.sources || [])
      .filter(source => source.isCurrent && source.status !== 'Archived'
        && (!AppState.isDepartmentRole(role) || source.kind === 'page' || source.importCategory === 'MO'))
      .map(source => source.id));
    const workbookCache = new Map();
    const sourceIds = new Set();
    group.records.forEach(record => (record.sourceRows?.length ? record.sourceRows : [record]).forEach(row => sourceIds.add(row.sourceId)));
    try {
      await Promise.all([...sourceIds].map(async sourceId => {
        workbookCache.set(sourceId, await SampleData.getWorkbookForSource(sourceId));
      }));
    } catch (error) {
      App.toast(`Could not load the source row details: ${error.message}`, 'error');
      return;
    }
    const departmentGroup = AppState.monitoringGroupForRole(role);
    const editNote = role === 'admin'
      ? 'Admin can edit current, unarchived source rows. Archived and older versions are view-only.'
      : departmentGroup
        ? `${AppState.roleName(role)} accounts can edit only ${departmentFields[departmentGroup]} on current, unarchived Sample Room Monitoring rows.`
        : 'View only. Update source data in Sample Request Management.';
    modal.innerHTML = `<section class="srm-details-dialog" role="dialog" aria-modal="true" aria-labelledby="srmDetailsTitle" tabindex="-1"><header class="srm-details-heading"><div><h2 id="srmDetailsTitle">Style ${esc(group.style)}</h2><span>${group.records.length} linked request ${group.records.length === 1 ? 'record' : 'records'} · ${esc(sourceInfo ? sourceLabel(sourceInfo) : 'Combined sources')}</span></div><button id="srmDetailsClose" class="icon-btn" type="button" aria-label="Close style details">×</button></header><div class="srm-details-body">${savedMessage ? `<div class="srm-save-feedback" role="status">${esc(savedMessage)}</div>` : ''}<p class="srm-readonly-note">${editNote}</p><div class="srm-article-summary"><strong>Article Numbers</strong><span>${esc(group.articleNumbers.join(', ') || '—')}</span></div>${group.records.map((record, index) => recordCard(record, index, role, workbookCache, editableSourceIds)).join('')}${group.records.map(compareMarkup).join('')}</div></section>`;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    modal.onclick = event => { if (event.target === modal) closeDetailsModal(); };
    modal.querySelector('#srmDetailsClose').onclick = closeDetailsModal;
    const dialog = modal.querySelector('.srm-details-dialog');
    dialog.focus();
    bindMinisheetControls(modal);
    bindBrandControls(modal);
    modal.querySelectorAll('[data-column-index]:not([type="hidden"]), [data-new-column]:not([type="hidden"])').forEach(control => {
      const eventName = control.tagName === 'SELECT' ? 'change' : 'input';
      control.addEventListener(eventName, () => { control.dataset.dirty = 'true'; });
    });
    modal.querySelectorAll('.srm-open-request').forEach(button => {
      button.onclick = () => {
        closeDetailsModal();
        SampleRequests.openRecord(button.dataset.sourceId, Number(button.dataset.sheetIndex), Number(button.dataset.rowIndex));
      };
    });
    modal.querySelectorAll('.srm-edit-record-form').forEach(form => {
      form.onsubmit = async event => {
        event.preventDefault();
        try {
          if (role === 'admin') AppState.requireAdmin();
          else AppState.requireDepartment(role);
          const changes = {};
          const newColumns = {};
          form.querySelectorAll('[data-dirty="true"]').forEach(input => {
            if (input.hasAttribute('data-column-index')) changes[input.dataset.columnIndex] = editorValue(input);
            else if (input.hasAttribute('data-new-column')) newColumns[input.dataset.newColumn] = editorValue(input);
          });
          if (!Object.keys(changes).length && !Object.keys(newColumns).length) {
            App.toast('No changes to save.', 'info');
            return;
          }
          await SampleData.updateSourceRow(
            form.dataset.sourceId,
            Number(form.dataset.sheetIndex),
            Number(form.dataset.rowIndex),
            changes,
            newColumns
          );
          const refreshed = await SampleData.getDataset();
          lastDataset = refreshed;
          const app = document.getElementById('app');
          if (app) {
            const queue = app.querySelector('.srm-marker-queue');
            if (queue) {
              queue.outerHTML = renderMarkerQueue(refreshed);
              bindDashboard(app, refreshed);
            }
            rerenderTable(app, refreshed);
          }
          const updatedGroup = refreshed.roomItems.find(item => item.id === group.id);
          App.toast('Source row saved and monitoring data updated.', 'success');
          if (updatedGroup) await openDetails(updatedGroup, 'Saved successfully. The monitoring row now shows the updated source values.');
          else App.refresh();
        } catch (error) {
          App.toast(error.message || 'Could not update the source row.', 'error');
        }
      };
    });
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
      rerenderTable(app, lastDataset, true);
    }
  }

  async function openFromRequest(sourceIdValue, sheetIndex, rowIndex, options = {}) {
    await SampleData.selectSource(sourceIdValue);
    const item = await SampleData.getBySourceRow(sourceIdValue, sheetIndex, rowIndex);
    if (!item) {
      App.toast('The source row is not present in the selected Sample Room Monitoring data.', 'error');
      return;
    }
    if (options.highlight) {
      pendingRecord = null;
      pendingHighlight = { sourceId: sourceIdValue, sheetIndex, rowIndex };
    } else {
      pendingHighlight = null;
      pendingRecord = { sourceId: sourceIdValue, sheetIndex, rowIndex };
    }
    Drawer.close();
    App.navigate('monitoring');
  }

  async function openFromNotification(notification) {
    if (!notification) throw new Error('The notification details are unavailable.');
    const file = notification.fileId
      ? await AppState.getFile(notification.fileId)
      : (await AppState.listFiles()).find(item => item.name === notification.fileName);
    if (!file) throw new Error('The workbook for this update is no longer available.');
    const source = (await SampleData.getSources()).find(item =>
      item.fileId === file.id && item.isCurrent && item.isActive
    );
    if (!source) throw new Error('The workbook is not available in Sample Room Monitoring.');
    const version = await AppState.getVersion(file.id, source.versionNo);
    const sheets = version?.data?.sheets || [];
    const sheetIndex = Number.isInteger(notification.sheetIndex)
      ? notification.sheetIndex
      : sheets.findIndex(sheet => sheet.name === notification.sheetName);
    const sheet = sheets[sheetIndex];
    if (!sheet) throw new Error('The worksheet for this update could not be found.');
    const rowIndex = Number.isInteger(notification.rowIndex)
      ? notification.rowIndex
      : Number(notification.rowNumber) - 1 - Number(sheet.startRow || 0);
    if (!Number.isInteger(rowIndex) || rowIndex < 0 || !Array.isArray(sheet.matrix?.[rowIndex])) {
      throw new Error('The updated row could not be found in the current workbook version.');
    }
    await openFromRequest(source.id, sheetIndex, rowIndex, { highlight: true });
  }

  window.addEventListener('srm:data-changed', () => {
    if (!document.querySelector('.nav-item.active[data-route="monitoring"]')) return;
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => {
      if (document.querySelector('.nav-item.active[data-route="monitoring"]')) render();
    }, 0);
  });

  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (document.getElementById('srmDetailsModal')?.classList.contains('is-open')) {
      closeDetailsModal();
      return;
    }
    if (view.fullscreen) {
      view.fullscreen = false;
      if (lastDataset) rerenderTable(document.getElementById('app'), lastDataset);
    }
  });

  return { render, search, openFromRequest, openFromNotification };
})();
