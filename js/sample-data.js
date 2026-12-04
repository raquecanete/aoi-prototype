window.SampleData = (() => {
  const PAGE_SOURCE_KEY = 'sampleRequestsPageWorkbook';
  const SELECTION_KEY = 'sampleRoomMonitoringSelection';
  const NORMALIZE = value => String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const SOURCE_SHEET = 'Any worksheet containing matching Sample Request Management headers';
  const AGGREGATE_ISSUE_CODES = new Set(['duplicate-key', 'conflicting-values', 'unmatched-row', 'cross-source-duplicate']);

  // This is the single mapping from monitoring fields to the established Sample Request Management columns.
  const FIELD_MAPPING = {
    'Minisheet': { field: 'minisheet', columns: ['Minisheet'] },
    'EX-FTY': { field: 'exFty', columns: ['EX-FTY', 'Ex-Factory Date', 'Ex Factory Date'], date: true },
    'Ontime/Delay': { field: 'onTimeDelay', columns: ['Ontime/Delay', 'On Time/Delay'] },
    'Style Name': { field: 'styleName', columns: ['STYLE NAME', 'Style Name', 'Product Name'] },
    'Brand': { field: 'brand', columns: ['BRAND', 'Brand', 'Brand Name'] },
    'Style No.': { field: 'style', columns: ['Style', 'Style No.', 'Style Number', 'Item No./Style Number'], key: true },
    'Article Number': { field: 'article', columns: ['Article', 'Article No.', 'Article Number', 'ART#', 'Article #'], key: true },
    'Document No.': { field: 'documentNo', columns: ['Document No.', 'Document Number'], key: true },
    'Size': { field: 'size', columns: ['Size', 'SIZE'], key: true },
    'Colorway': { field: 'colorway', columns: ['COLORWAY', 'Colorway', 'Colorway Name', 'Colourway'] },
    'Sample Status': { field: 'status', columns: ['Status Sample', 'Sample Status'] },
    'Season': { field: 'season', columns: ['Season', 'SEASON'] },
    'MO Created': { field: 'moCreated', columns: ['MO Created', 'MO Created Date', 'Date MO Created', 'Created Date', 'Date Created', 'MO Created At'], date: true },
    'MO Updated': { field: 'moUpdated', columns: ['MO Updated', 'MO Updated Date', 'Date MO Updated', 'Updated Date', 'Date Updated', 'MO Updated At'], date: true },
    'MO Completed': { field: 'moCompleted', columns: ['Tgl MO Completed', 'Tgl. MO Completed', 'Tanggal MO Completed', 'Tanggal MO Selesai', 'Date MO Completed', 'MO Completed Date', 'MO Completion Date', 'Completed Date'], date: true },
    'Tarikan MO': { field: 'tarikan', columns: ['Tarikan', 'Tarikan MO'], date: true },
    'Quantity': { field: 'quantity', columns: ['Qty MO', 'Quantity', 'QTY MO', 'QTY', 'Order Qty.', 'Order Qty'] },
    'PIC': { field: 'pic', columns: ['PIC', 'MD/PIC', 'CFT/PIC', 'MD'] },
    'Marker': { field: 'marker', columns: ['RCV', 'RCV Marker'], group: 'Marker', date: true },
    'Cutting Date': { field: 'cuttingDate', columns: ['DATE', 'DATE Cutting', 'Date Cutting', 'Cutting Date'], group: 'Cutting', date: true },
    'PIC Cutting': { field: 'picCutting', columns: ['PIC Cutting', 'PIC Cutting Date'], group: 'Cutting' },
    'Send Panel': { field: 'sendPanel', columns: ['SEND PANEL', 'Send Panel', 'Send Panel Artwork', 'SEND Artwork PANEL', 'Send Panel ARTWORK'], group: 'Embellishment', date: true },
    'Receive Panel': { field: 'receivePanel', columns: ['RCV PANEL', 'RCV Panel', 'Rcv Panel', 'Rcv Oanel Artwork', 'RCV Artwork PANEL'], group: 'Embellishment', date: true },
    'Secondary Process': { field: 'secondaryProcess', columns: ['Secondary Process'], group: 'Embellishment' },
    'Line': { field: 'line', columns: ['LINE', 'Line'], group: 'Sewing' },
    'Name Operators': { field: 'operators', columns: ['NAME OPERATORS', 'Operators', 'Name Operators'], group: 'Sewing' },
    'Start': { field: 'start', columns: ['START', 'Start Sewing', 'Start'], group: 'Sewing', date: true },
    'Finish': { field: 'finish', columns: ['FINISH', 'Finish Sewing', 'Finsih Sewing', 'Finish'], group: 'Sewing', date: true },
    'Washing In': { field: 'washingIn', columns: ['WASHING IN', 'Washing In', 'Wash In'], group: 'Washing', date: true },
    'Washing Out': { field: 'washingOut', columns: ['WASHING OUT', 'Washing Out', 'Wash Out'], group: 'Washing', date: true },
    'Quantity Finished': { field: 'quantityFinished', columns: ['QTY FIN', 'QTY FINISH', 'QTY\nFINISH'] },
    'Balance Sewing': { field: 'balanceSewing', columns: ['BAL SEW', 'BAL. SEW', 'BAL.SEW', 'BAL.\nSEW'] },
    'CFT/PIC': { field: 'cftPic', columns: ['CFT/PIC'] },
    'Inline QC': { field: 'inlineQc', columns: ['Inline QC'] },
    'Status': { field: 'monitoringStatus', columns: ['Status', 'Status Shipment'] },
    'Material Details': { field: 'materialDetails', columns: ['Material Details'] },
    'Marker Remark': { field: 'markerRemark', columns: ['Marker Remark'] },
    'Description': { field: 'description', columns: ['Description', 'ARTWORK DESCRIPTION', 'Artwork Details'] },
    'Product Category': { field: 'productCategory', columns: ['Product Category', 'Product Ctg', 'Product Cat', 'Category'] },
    'Color': { field: 'color', columns: ['Color', 'COLORWAY', 'Colorway', 'Colourway'] },
    'Allocation': { field: 'allocation', columns: ['Allocation'] },
    'Document Status': { field: 'documentStatus', columns: ['Doc Status', 'Document Status', 'Doc. Status', 'Document Status Code', 'Doc Status Code'] },
    'Due Date': { field: 'dueDate', columns: ['Due Date'], date: true }
  };
  const MAPPINGS = Object.values(FIELD_MAPPING);
  MAPPINGS.forEach(mapping => { mapping.sheet = SOURCE_SHEET; });
  const mappingByField = new Map(MAPPINGS.map(mapping => [mapping.field, mapping]));
  const keyFields = ['documentNo', 'style', 'article', 'size'];
  let pageSource = null;
  let selection = { sourceId: null, combine: false, combineSourceIds: [] };
  let initialized = false;
  let initializePromise = null;
  let cacheEpoch = 0;
  let editCounter = 0;
  let datasetCache = null;
  let parsedSourceCache = new Map();
  let sourcesCache = null;
  let lastActiveFileId = null;
  const issueMaps = new WeakMap();

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function parsedSourceKey(source) {
    const revision = source.kind === 'page'
      ? source.editCounter || 0
      : source.unsaved ? editCounter : 0;
    return `${source.id}|${source.versionNo || 0}|${revision}`;
  }

  function parsedSource(source) {
    const key = parsedSourceKey(source);
    if (parsedSourceCache.has(key)) return parsedSourceCache.get(key);
    const sourceIssues = [];
    const parsed = readWorkbook(source, sourceIssues);
    const value = {
      source,
      ...parsed,
      records: mergeWithinSource(parsed.records, sourceIssues),
      issues: sourceIssues
    };
    parsedSourceCache.set(key, value);
    while (parsedSourceCache.size > 12) {
      parsedSourceCache.delete(parsedSourceCache.keys().next().value);
    }
    return value;
  }

  function dispatchChange(reason) {
    cacheEpoch += 1;
    datasetCache = null;
    parsedSourceCache.clear();
    sourcesCache = null;
    window.dispatchEvent(new CustomEvent('srm:data-changed', { detail: { reason, revision: cacheEpoch } }));
  }

  function pageSourceId() {
    return pageSource ? pageVersionId(pageSource.fileName, pageSource.versionNo || 1) : null;
  }

  function pageVersionId(fileName, versionNo) {
    return `page:${fileName || 'imported-workbook'}:v${versionNo || 1}`;
  }

  function sourceId(fileId, versionNo) {
    return `file:${fileId}:v${versionNo}`;
  }

  function sourceRowCount(workbook) {
    if (!Array.isArray(workbook?.sheets)) return 0;
    return workbook.sheets.reduce((total, sheet) => {
      if (!Array.isArray(sheet?.matrix)) return total;
      const headerRow = Number.isInteger(sheet.headerRow) ? sheet.headerRow : -1;
      return total + Math.max(0, sheet.matrix.length - (headerRow < 0 ? 0 : headerRow + 1));
    }, 0);
  }

  async function loadPageSource() {
    const record = await AOIDB.get('settings', PAGE_SOURCE_KEY);
    pageSource = record?.value || null;
  }

  async function loadSelection() {
    const record = await AOIDB.get('settings', SELECTION_KEY);
    if (record?.value && typeof record.value === 'object') {
      selection = {
        sourceId: record.value.sourceId || null,
        combine: Boolean(record.value.combine),
        combineSourceIds: Array.isArray(record.value.combineSourceIds) ? record.value.combineSourceIds : []
      };
    }
  }

  async function migratePageSourceToFiles() {
    if (!pageSource?.workbook?.sheets?.length || !AppState.canEdit()) return;
    const fileName = String(pageSource.fileName || pageSource.workbook.fileName || 'Sample Request Management import');
    const files = await AppState.listFiles();
    const hasName = name => files.some(file => file.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    const existing = files.find(file =>
      file.status !== 'Archived' && file.name.toLocaleLowerCase() === fileName.toLocaleLowerCase()
    );
    const uniqueMigrationName = () => {
      let migratedName = `${fileName} (Sample Request Management)`;
      let suffix = 2;
      while (hasName(migratedName)) {
        migratedName = `${fileName} (Sample Request Management ${suffix})`;
        suffix += 1;
      }
      return migratedName;
    };
    let file;
    if (existing) {
      const version = await AppState.getVersion(existing.id, existing.currentVersion);
      if (JSON.stringify(version?.data) === JSON.stringify(pageSource.workbook)) {
        file = existing;
      } else if (!AppState.dirty || AppState.activeFileId !== existing.id) {
        file = (await AppState.updateFile(existing.id, pageSource.workbook, {
          note: 'Migrated from Sample Request Management',
          importCategory: 'MO'
        })).file;
      } else {
        file = await AppState.createFile(pageSource.workbook, {
          name: uniqueMigrationName(),
          originalFileName: fileName,
          note: 'Migrated from Sample Request Management',
          importCategory: 'MO',
          open: false
        });
      }
    } else {
      file = await AppState.createFile(pageSource.workbook, {
        name: hasName(fileName) ? uniqueMigrationName() : fileName,
        originalFileName: fileName,
        note: 'Migrated from Sample Request Management',
        importCategory: 'MO',
        open: false
      });
    }

    const legacyPrefix = `page:${fileName}`;
    if (selection.sourceId === legacyPrefix || selection.sourceId?.startsWith(`${legacyPrefix}:v`)) {
      selection.sourceId = sourceId(file.id, file.currentVersion);
    }
    selection.combineSourceIds = selection.combineSourceIds.filter(id =>
      id !== legacyPrefix && !id.startsWith(`${legacyPrefix}:v`)
    );
    pageSource = null;
    await AOIDB.delete('settings', PAGE_SOURCE_KEY);
    await persistSelection();
    sourcesCache = null;
  }

  async function initialize() {
    if (initialized) return;
    if (initializePromise) return initializePromise;
    initializePromise = (async () => {
      await AOIDB.ready;
      await AppState.ready;
      lastActiveFileId = AppState.activeFileId;
      await Promise.all([loadPageSource(), loadSelection()]);
      await migratePageSourceToFiles();
      if (pageSource && selection.sourceId === `page:${pageSource.fileName}`) {
        selection.sourceId = pageSourceId();
        await persistSelection();
      }
      initialized = true;
      await ensureDefaultSource();
    })();
    try {
      await initializePromise;
    } finally {
      initializePromise = null;
    }
  }

  async function persistSelection() {
    await AOIDB.put('settings', { key: SELECTION_KEY, value: clone(selection) });
  }

  async function buildSources() {
    if (sourcesCache?.epoch === cacheEpoch) return sourcesCache.sources;
    const files = await AppState.listFiles();
    const sources = [];
    for (const file of files) {
      if (file.status === 'Archived') continue;
      const versions = await AppState.versionsFor(file.id);
      versions.sort((left, right) => Number(right.versionNo) - Number(left.versionNo));
      for (const version of versions) {
        const isCurrent = Number(version.versionNo) === Number(file.currentVersion);
        const activeUnsaved = isCurrent && AppState.activeFileId === file.id && AppState.dirty;
        const workbook = activeUnsaved ? AppState.data : version.data;
        sources.push({
          id: sourceId(file.id, version.versionNo),
          kind: 'file',
          fileId: file.id,
          fileName: file.name,
          status: file.status || 'Active',
          versionNo: version.versionNo,
          importedAt: file.importedAt || version.createdAt,
          versionAt: version.createdAt,
          lastUpdatedAt: activeUnsaved ? new Date().toISOString() : file.lastModifiedAt || version.createdAt,
          rowCount: sourceRowCount(workbook),
          isCurrent,
          isActive: isCurrent && file.status !== 'Archived',
          importCategory: file.importCategory,
          unsaved: Boolean(activeUnsaved),
          creatorName: version.createdByName || '',
          note: version.note || ''
        });
      }
    }
    if (pageSource) {
      const currentVersion = {
        fileName: pageSource.fileName,
        versionNo: pageSource.versionNo || 1,
        importedAt: pageSource.importedAt || '',
        versionAt: pageSource.updatedAt || pageSource.importedAt || '',
        lastUpdatedAt: pageSource.updatedAt || pageSource.importedAt || '',
        editCounter: pageSource.editCounter || 0,
        workbook: pageSource.workbook,
        isCurrent: true
      };
      [...(pageSource.versions || []), currentVersion].forEach(version => {
        const isCurrent = Boolean(version.isCurrent);
        sources.push({
          id: pageVersionId(version.fileName, version.versionNo),
          kind: 'page',
          fileName: version.fileName || 'Sample Request Management import',
          status: 'Active',
          versionNo: version.versionNo || 1,
          importedAt: version.importedAt || '',
          versionAt: version.versionAt || version.lastUpdatedAt || version.importedAt || '',
          lastUpdatedAt: version.lastUpdatedAt || version.versionAt || version.importedAt || '',
          editCounter: version.editCounter || 0,
          rowCount: sourceRowCount(version.workbook),
          isCurrent,
          isActive: isCurrent,
          unsaved: false
        });
      });
    }
    sourcesCache = { epoch: cacheEpoch, sources };
    return sources;
  }

  async function ensureDefaultSource() {
    if (selection.sourceId) return;
    const sources = await buildSources();
    const preferred = sources.find(source => source.kind === 'page' && source.isCurrent && source.isActive)
      || sources.find(source => source.isActive && source.fileId === AppState.activeFileId)
      || sources.filter(source => source.isActive).sort((a, b) => Date.parse(b.lastUpdatedAt || '') - Date.parse(a.lastUpdatedAt || ''))[0];
    if (preferred) {
      selection.sourceId = preferred.id;
      await persistSelection();
    }
  }

  async function getSources() {
    await initialize();
    return (await buildSources()).map(source => ({ ...source }));
  }

  async function getSelection() {
    await initialize();
    return { ...selection, combineSourceIds: [...selection.combineSourceIds] };
  }

  async function saveSelection(nextSelection) {
    await initialize();
    selection = {
      ...selection,
      ...nextSelection,
      combineSourceIds: Array.isArray(nextSelection.combineSourceIds)
        ? [...new Set(nextSelection.combineSourceIds)]
        : selection.combineSourceIds
    };
    await persistSelection();
    dispatchChange('selection');
  }

  async function selectSource(id) {
    await saveSelection({ sourceId: id || null });
  }

  async function setCombine(combine, combineSourceIds) {
    await saveSelection({ combine: Boolean(combine), combineSourceIds });
  }

  async function importPageWorkbook(fileName, workbook) {
    AppState.requireEditor();
    if (!workbook?.sheets?.length) throw new Error('The workbook contains no readable worksheets.');
    const cleanFileName = String(fileName || workbook.fileName || 'Sample Request Management import');
    const previousSelection = (await buildSources()).find(source => source.id === selection.sourceId);
    const files = await AppState.listFiles();
    const existingNames = new Set(files.map(file => file.name.toLocaleLowerCase()));
    let storedName = cleanFileName;
    let suffix = 2;
    while (existingNames.has(storedName.toLocaleLowerCase())) {
      const extensionIndex = cleanFileName.lastIndexOf('.');
      const base = extensionIndex > 0 ? cleanFileName.slice(0, extensionIndex) : cleanFileName;
      const extension = extensionIndex > 0 ? cleanFileName.slice(extensionIndex) : '';
      storedName = `${base} (${suffix})${extension}`;
      suffix += 1;
    }
    const file = await AppState.createFile(workbook, {
      name: storedName,
      originalFileName: cleanFileName,
      note: 'Imported from Sample Request Management',
      importCategory: 'MO',
      open: false
    });
    if (!file || file.status === 'Archived') {
      throw new Error('The imported workbook was not saved to the Files library.');
    }
    pageSource = null;
    await AOIDB.delete('settings', PAGE_SOURCE_KEY);
    sourcesCache = null;
    const activeMoSources = (await buildSources())
      .filter(source => source.kind === 'file' && source.isCurrent && source.isActive && source.importCategory === 'MO')
      .sort((left, right) => String(left.importedAt || '').localeCompare(String(right.importedAt || '')));
    const selectedSource = activeMoSources.find(source =>
      source.fileId === (previousSelection?.fileId || file.id)
    ) || activeMoSources.find(source => source.fileId === file.id);
    selection.sourceId = selectedSource?.id || sourceId(file.id, file.currentVersion);
    selection.combine = activeMoSources.length > 1;
    selection.combineSourceIds = activeMoSources
      .filter(source => source.id !== selection.sourceId)
      .map(source => source.id);
    await persistSelection();
    dispatchChange('import');
    return file;
  }

  async function clearPageWorkbook() {
    AppState.requireEditor();
    await AOIDB.delete('settings', PAGE_SOURCE_KEY);
    pageSource = null;
    sourcesCache = null;
    selection.sourceId = null;
    selection.combineSourceIds = selection.combineSourceIds.filter(id => !id.startsWith('page:'));
    await persistSelection();
    await ensureDefaultSource();
    dispatchChange('page-source-removed');
  }

  async function getSourceById(id) {
    await initialize();
    const sources = await buildSources();
    const descriptor = sources.find(source => source.id === id);
    if (!descriptor) return null;
    if (descriptor.kind === 'page') {
      const currentId = pageSourceId();
      const version = descriptor.id === currentId
        ? pageSource
        : pageSource?.versions?.find(item => pageVersionId(item.fileName, item.versionNo) === descriptor.id);
      return { ...descriptor, workbook: version?.workbook || null, editable: descriptor.id === currentId };
    }
    const file = await AppState.getFile(descriptor.fileId);
    if (!file) return null;
    const isCurrent = Number(file.currentVersion) === Number(descriptor.versionNo);
    const unsaved = isCurrent && AppState.activeFileId === file.id && AppState.dirty;
    const version = isCurrent && AppState.activeFileId === file.id
      ? AppState.activeVersion
      : await AppState.getVersion(file.id, descriptor.versionNo);
    return {
      ...descriptor,
      status: file.status || descriptor.status,
      fileName: file.name || descriptor.fileName,
      importCategory: file.importCategory,
      workbook: unsaved ? AppState.data : version?.data || null,
      unsaved,
      editable: isCurrent && file.status !== 'Archived'
    };
  }

  async function getRequestSource(id) {
    await initialize();
    const sources = await buildSources();
    const requestedId = id || selection.sourceId;
    if (requestedId) return getSourceById(requestedId);
    const active = sources.find(source => source.isActive && source.fileId === AppState.activeFileId);
    return active ? getSourceById(active.id) : null;
  }

  async function getRequestSources() {
    await initialize();
    const sources = await buildSources();
    const selected = sources.find(source => source.id === selection.sourceId);
    const activeMoSources = sources
      .filter(source => source.kind === 'file' && source.isCurrent && source.isActive && source.importCategory === 'MO')
      .sort((left, right) => String(left.importedAt || '').localeCompare(String(right.importedAt || '')));
    const orderedSources = selected && activeMoSources.some(source => source.id === selected.id)
      ? [selected, ...activeMoSources.filter(source => source.id !== selected.id)]
      : activeMoSources;
    if (orderedSources.length) {
      return Promise.all(orderedSources.map(source => getSourceById(source.id)));
    }
    const active = await getActiveSelection();
    return active.warning ? [] : active.selectedSources;
  }

  function applyRowChanges(sheet, rowIndex, changes, newColumns) {
    Object.entries(newColumns).forEach(([header, value]) => {
      let columnIndex = sheet.headers.findIndex(item =>
        String(item ?? '').trim().toLocaleLowerCase() === header.toLocaleLowerCase()
      );
      if (columnIndex < 0) {
        columnIndex = sheet.headers.length;
        sheet.headers.push(header);
        sheet.matrix.forEach((values, matrixRowIndex) => {
          values.push('');
          if (!Array.isArray(sheet.cellMeta)) sheet.cellMeta = [];
          if (!Array.isArray(sheet.cellMeta[matrixRowIndex])) sheet.cellMeta[matrixRowIndex] = [];
          sheet.cellMeta[matrixRowIndex].push(null);
        });
        if (Number.isInteger(sheet.headerRow) && sheet.headerRow >= 0 && sheet.matrix[sheet.headerRow]) {
          sheet.matrix[sheet.headerRow][columnIndex] = header;
        }
        sheet.columnCount = sheet.headers.length;
        sheet.endColumn = Number(sheet.startColumn || 0) + sheet.columnCount - 1;
      }
      sheet.matrix[rowIndex][columnIndex] = value;
      if (!Array.isArray(sheet.cellMeta)) sheet.cellMeta = [];
      if (!Array.isArray(sheet.cellMeta[rowIndex])) sheet.cellMeta[rowIndex] = [];
      sheet.cellMeta[rowIndex][columnIndex] = null;
    });
    Object.entries(changes).forEach(([column, value]) => {
      const columnIndex = Number(column);
      sheet.matrix[rowIndex][columnIndex] = value;
      if (!Array.isArray(sheet.cellMeta)) sheet.cellMeta = [];
      if (!Array.isArray(sheet.cellMeta[rowIndex])) sheet.cellMeta[rowIndex] = [];
      sheet.cellMeta[rowIndex][columnIndex] = null;
    });
  }

  async function updateSourceRow(id, sheetIndex, rowIndex, changes, newColumns = {}) {
    const role = AppState.currentUser?.role;
    const restrictedGroup = AppState.monitoringGroupForRole(role);
    const departmentEdit = Boolean(restrictedGroup);
    if (departmentEdit) AppState.requireDepartment(role);
    else AppState.requireEditor();
    const source = await getSourceById(id);
    const sheet = source?.workbook?.sheets?.[sheetIndex];
    if (!sheet) throw new Error('The selected source row is no longer available.');
    if (!Number.isInteger(rowIndex) || !Array.isArray(sheet.matrix?.[rowIndex])) {
      throw new Error('The selected source row is no longer available.');
    }
    if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw new Error('Row changes must be a set of worksheet column values.');
    const normalizedChanges = {};
    const columnCount = Number.isInteger(sheet.columnCount) ? sheet.columnCount : sheet.headers?.length || 0;
    Object.entries(changes).forEach(([column, value]) => {
      const columnIndex = Number(column);
      if (!Number.isInteger(columnIndex) || columnIndex < 0 || columnIndex >= columnCount || typeof value !== 'string') {
        throw new Error('A row change contains an invalid worksheet column or value.');
      }
      normalizedChanges[columnIndex] = value;
    });
    if (!newColumns || typeof newColumns !== 'object' || Array.isArray(newColumns)) {
      throw new Error('New worksheet columns must be a set of header and value pairs.');
    }
    const normalizedNewColumns = {};
    Object.entries(newColumns).forEach(([header, value]) => {
      const cleanHeader = header.trim();
      if (!cleanHeader || typeof value !== 'string') {
        throw new Error('A new worksheet column contains an invalid header or value.');
      }
      normalizedNewColumns[cleanHeader] = value;
    });
    if (departmentEdit) {
      const allowedHeaders = MAPPINGS
        .filter(item => item.group === restrictedGroup)
        .flatMap(item => item.columns)
        .map(NORMALIZE);
      const changedColumns = Object.keys(normalizedChanges);
      const newFieldHeaders = Object.keys(normalizedNewColumns);
      const onlyDepartmentColumns = changedColumns.every(column =>
        allowedHeaders.includes(NORMALIZE(sheet.headers[Number(column)]))
      ) && newFieldHeaders.every(header => allowedHeaders.includes(NORMALIZE(header)));
      if ((!changedColumns.length && !newFieldHeaders.length) || !onlyDepartmentColumns) {
        throw new Error(`${AppState.roleName(role)} accounts can only edit fields in the ${restrictedGroup} group.`);
      }
      if (rowIndex <= (Number.isInteger(sheet.headerRow) ? sheet.headerRow : 0)) {
        throw new Error(`${AppState.roleName(role)} accounts can only edit a data row, not a worksheet header.`);
      }
    }
    if (!Object.keys(normalizedChanges).length && !Object.keys(normalizedNewColumns).length) return;
    if (!source.editable) throw new Error('Only the current, unarchived Sample Request Management source can be edited.');
    if (source.kind === 'page') {
      const pageSheet = pageSource.workbook.sheets[sheetIndex];
      applyRowChanges(pageSheet, rowIndex, normalizedChanges, normalizedNewColumns);
      pageSource.updatedAt = new Date().toISOString();
      pageSource.editCounter = (Number(pageSource.editCounter) || 0) + 1;
      pageSource.unsaved = false;
      await AOIDB.put('settings', { key: PAGE_SOURCE_KEY, value: pageSource });
      dispatchChange('page-row-edited');
      return;
    }
    if (departmentEdit) {
      await AppState.updateDepartmentRowInPlace(source.fileId, source.versionNo, sheetIndex, rowIndex, normalizedChanges, normalizedNewColumns);
    } else {
      await AppState.updateRowInPlace(source.fileId, source.versionNo, sheetIndex, rowIndex, normalizedChanges, normalizedNewColumns);
    }
    dispatchChange('row-edited');
  }

  async function appendSourceRow(id, sheetIndex, values) {
    AppState.requireAdmin();
    const source = await getSourceById(id);
    const sheet = source?.workbook?.sheets?.[sheetIndex];
    if (!sheet || !Array.isArray(sheet.matrix)) throw new Error('The selected worksheet is no longer available.');
    if (!source.editable || (source.kind !== 'page' && AppState.activeFileId !== source.fileId)) {
      throw new Error('Select the active, unarchived Sample Request Management source before adding a row.');
    }
    if (!Array.isArray(values) || values.length !== sheet.columnCount || values.some(value => typeof value !== 'string')) {
      throw new Error('The new row must contain a text value for every worksheet column.');
    }

    const rowIndex = sheet.matrix.length;
    if (source.kind === 'page') {
      const previousId = pageSourceId();
      const previousVersion = {
        fileName: pageSource.fileName,
        versionNo: pageSource.versionNo || 1,
        importedAt: pageSource.importedAt || '',
        versionAt: pageSource.updatedAt || pageSource.importedAt || '',
        lastUpdatedAt: pageSource.updatedAt || pageSource.importedAt || '',
        editCounter: pageSource.editCounter || 0,
        workbook: clone(pageSource.workbook),
        isCurrent: false
      };
      pageSource.versions = [...(pageSource.versions || []), previousVersion].slice(-12);
      sheet.matrix.push(values);
      if (!Array.isArray(sheet.cellMeta)) sheet.cellMeta = [];
      sheet.cellMeta.push(values.map(() => null));
      sheet.endRow = Number(sheet.startRow || 0) + sheet.matrix.length - 1;
      pageSource.versionNo = (Number(pageSource.versionNo) || 1) + 1;
      pageSource.updatedAt = new Date().toISOString();
      pageSource.editCounter = 0;
      pageSource.unsaved = false;
      const nextId = pageSourceId();
      if (selection.sourceId === previousId) selection.sourceId = nextId;
      selection.combineSourceIds = selection.combineSourceIds.map(sourceId => sourceId === previousId ? nextId : sourceId);
      await AOIDB.put('settings', { key: PAGE_SOURCE_KEY, value: pageSource });
      await persistSelection();
    } else {
      await AppState.appendRow(sheetIndex, values);
    }
    dispatchChange('row-added');
    return rowIndex;
  }

  async function getWorkbookForSource(id) {
    const source = await getSourceById(id);
    return source?.workbook || null;
  }

  function missingValue(value) {
    return value === undefined || value === null || String(value).trim() === '';
  }

  function formattedValue(sheet, rowIndex, columnIndex, mapping) {
    if (columnIndex < 0) return '—';
    const raw = sheet.matrix?.[rowIndex]?.[columnIndex];
    if (missingValue(raw)) return '—';
    if (mapping.date) {
      const iso = AppState.formatDateValue(raw);
      if (iso) {
        const [year, month, day] = iso.split('-').map(Number);
        return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
          .format(new Date(Date.UTC(year, month - 1, day)));
      }
    }
    const shown = AppState.displayCell(sheet, rowIndex, columnIndex);
    return shown === '—' || shown === '#N/A' ? shown : String(shown);
  }

  function addIssue(issues, issue) {
    let issueMap = issueMaps.get(issues);
    if (!issueMap) {
      issueMap = new Map();
      issueMaps.set(issues, issueMap);
    }
    const key = AGGREGATE_ISSUE_CODES.has(issue.code)
      ? `${issue.code}|${issue.sourceId || ''}`
      : `${issue.code}|${issue.sourceId || ''}|${issue.detail}`;
    const existing = issueMap.get(key);
    if (existing) {
      existing.count += 1;
      if (AGGREGATE_ISSUE_CODES.has(issue.code)) {
        existing.detail = issue.code === 'unmatched-row'
          ? `${existing.count} rows in ${issue.fileName || 'the source'} have no usable Document No., Article, or Style-and-Size join key and were retained as distinct records.`
          : `${existing.count} ${issue.code === 'duplicate-key' ? 'duplicate request keys were merged' : issue.code === 'cross-source-duplicate' ? 'duplicate request keys across files were removed from the table; the primary file copy is shown and alternatives retained' : 'conflicting source values were found'}.`;
      }
      return;
    }
    const record = { ...issue, key, count: 1 };
    issueMap.set(key, record);
    issues.push(record);
    console.warn(`[Sample Room Monitoring] ${issue.detail}`);
  }

  function readWorkbook(source, issues) {
    const workbook = source?.workbook;
    if (!Array.isArray(workbook?.sheets)) {
      addIssue(issues, { code: 'missing-sheets', sourceId: source?.id, detail: `${source?.fileName || 'Source'} has no readable worksheets.` });
      return { records: [], missing: Object.values(FIELD_MAPPING).map(mapping => mapping.field), sourceRows: 0, mappedSheets: [] };
    }
    const records = [];
    const available = new Set();
    const missing = new Set();
    const mappedSheets = [];
    let matchedSheets = 0;
    let sourceRows = 0;
    workbook.sheets.forEach((sheet, sheetIndex) => {
      if (!Array.isArray(sheet?.matrix)) {
        addIssue(issues, { code: 'invalid-sheet', sourceId: source.id, detail: `${source.fileName}: worksheet ${sheet?.name || sheetIndex + 1} has no row matrix.` });
        return;
      }
      const headers = Array.isArray(sheet.headers) ? sheet.headers : [];
      const columns = {};
      MAPPINGS.forEach(mapping => {
        const accepted = new Set(mapping.columns.map(NORMALIZE));
        columns[mapping.field] = headers.findIndex(header => accepted.has(NORMALIZE(header)));
        if (columns[mapping.field] >= 0) available.add(mapping.field);
      });
      if (Object.values(columns).every(column => column < 0)) {
        addIssue(issues, { code: 'unmatched-sheet', sourceId: source.id, detail: `${source.fileName}: worksheet ${sheet.name || sheetIndex + 1} has no Sample Request Management columns and was not included.` });
        return;
      }
      matchedSheets += 1;
      mappedSheets.push(String(sheet.name || `Sheet ${sheetIndex + 1}`));
      const headerRow = Number.isInteger(sheet.headerRow) ? sheet.headerRow : -1;
      const firstDataRow = headerRow < 0 ? 0 : headerRow + 1;
      for (let rowIndex = firstDataRow; rowIndex < sheet.matrix.length; rowIndex += 1) {
        const row = sheet.matrix[rowIndex];
        if (!Array.isArray(row)) {
          addIssue(issues, { code: 'invalid-row', sourceId: source.id, detail: `${source.fileName} · ${sheet.name || 'worksheet'} row ${rowIndex + 1} is not a row of cells.` });
          continue;
        }
        sourceRows += 1;
        const values = {};
        MAPPINGS.forEach(mapping => {
          values[mapping.field] = formattedValue(sheet, rowIndex, columns[mapping.field], mapping);
        });
        if (Object.values(values).every(value => value === '—')) continue;
        const id = `${source.id}|${sheetIndex}|${rowIndex}`;
        const record = {
          id,
          sourceId: source.id,
          fileId: source.fileId || null,
          fileName: source.fileName,
          versionNo: source.versionNo,
          versionAt: source.versionAt || source.lastUpdatedAt || '',
          importedAt: source.importedAt || '',
          unsaved: Boolean(source.unsaved),
          sheetName: String(sheet.name || `Sheet ${sheetIndex + 1}`),
          sheetIndex,
          rowIndex,
          sourceRow: Number(sheet.startRow || 0) + rowIndex + 1,
          values
        };
        const keyValues = keyFields.filter(field => values[field] && values[field] !== '—' && values[field] !== '#N/A').map(field => [field, values[field]]);
        const hasJoinKey = Boolean(values.documentNo && values.documentNo !== '—' && values.documentNo !== '#N/A')
          || Boolean(values.article && values.article !== '—' && values.article !== '#N/A')
          || Boolean(values.style && values.style !== '—' && values.style !== '#N/A' && values.size && values.size !== '—' && values.size !== '#N/A');
        record.key = hasJoinKey
          ? keyValues.map(([field, value]) => `${field}:${NORMALIZE(value)}`).join('|')
          : `row:${id}`;
        if (!hasJoinKey) {
          addIssue(issues, { code: 'unmatched-row', sourceId: source.id, fileName: source.fileName, detail: `${source.fileName} · ${sheet.name || 'worksheet'} row ${record.sourceRow} has no Document No., Style-and-Size, or Article key and was retained as a distinct record.` });
        }
        records.push(record);
      }
    });
    MAPPINGS.forEach(mapping => {
      if (!matchedSheets || !available.has(mapping.field)) missing.add(mapping.field);
    });
    for (const [label, mapping] of Object.entries(FIELD_MAPPING)) {
      if (missing.has(mapping.field)) {
        addIssue(issues, { code: 'missing-column', sourceId: source.id, detail: `${source.fileName}: missing ${label} (expected ${mapping.columns.join(' / ')}).` });
      }
    }
    return { records, missing: [...missing], sourceRows, mappedSheets };
  }

  function mergeWithinSource(rows, issues) {
    const merged = new Map();
    rows.forEach(record => {
      const existing = merged.get(record.key);
      if (!existing) {
        merged.set(record.key, { ...record, sourceRows: [record], alternateSources: [] });
        return;
      }
      addIssue(issues, { code: 'duplicate-key', sourceId: record.sourceId, detail: `${record.fileName}: duplicate request key ${record.key} was combined from multiple rows.` });
      Object.keys(record.values).forEach(field => {
        if ((existing.values[field] === '—' || !existing.values[field]) && record.values[field] !== '—') {
          existing.values[field] = record.values[field];
        } else if (record.values[field] !== '—' && existing.values[field] !== record.values[field]) {
          addIssue(issues, { code: 'conflicting-values', sourceId: record.sourceId, detail: `${record.fileName}: key ${record.key} has conflicting ${field} values; the first non-empty value is displayed.` });
        }
      });
      existing.sourceRows.push(record);
    });
    return [...merged.values()];
  }

  function identityValue(value) {
    const text = String(value ?? '').trim();
    return !text || text === '—' || text === '#N/A' ? '' : NORMALIZE(text);
  }

  function requestIdentity(record) {
    const values = record.values || {};
    const documentNo = identityValue(values.documentNo);
    if (documentNo) return { key: `document:${documentNo}`, fields: ['style', 'article', 'size'] };
    const article = identityValue(values.article);
    if (article) return { key: `article:${article}`, fields: ['style', 'size'] };
    const style = identityValue(values.style);
    const size = identityValue(values.size);
    return style && size ? { key: `style-size:${style}|${size}`, fields: [] } : null;
  }

  function hasCompatibleIdentity(left, right, fields) {
    return fields.every(field => {
      const leftValue = identityValue(left.values?.[field]);
      const rightValue = identityValue(right.values?.[field]);
      return !leftValue || !rightValue || leftValue === rightValue;
    });
  }

  function deduplicateRequestRecords(records, issues) {
    const candidatesByIdentity = new Map();
    const result = [];
    records.forEach(record => {
      const identity = requestIdentity(record);
      if (!identity) {
        result.push(record);
        return;
      }
      const candidate = { ...record, alternateSources: [...(record.alternateSources || [])] };
      const candidates = candidatesByIdentity.get(identity.key) || [];
      const existing = candidates.find(item => hasCompatibleIdentity(item, candidate, identity.fields));
      if (!existing) {
        candidates.push(candidate);
        candidatesByIdentity.set(identity.key, candidates);
        result.push(candidate);
        return;
      }
      const crossSource = existing.sourceId !== record.sourceId;
      addIssue(issues, {
        code: crossSource ? 'cross-source-duplicate' : 'duplicate-key',
        sourceId: record.sourceId,
        fileName: record.fileName,
        detail: `${record.fileName}: duplicate request key ${record.key} was found ${crossSource ? 'in another file' : 'again'}.`
      });
      existing.alternateSources.push(candidate);
    });
    return result;
  }

  function makeGroups(records) {
    const groups = new Map();
    records.forEach(record => {
      const style = record.values.style;
      const styleKey = style === '—' ? `missing:${record.id}` : NORMALIZE(style);
      const groupKey = `${record.sourceId}|${styleKey}`;
      if (!groups.has(groupKey)) {
        groups.set(groupKey, { id: groupKey, style: style === '—' ? '—' : style, sourceOrder: record.sourceOrder, records: [], articleNumbers: new Set(), sourceNames: new Set(), statuses: new Set(), seasons: new Set() });
      }
      const group = groups.get(groupKey);
      group.records.push(record);
      if (record.values.article !== '—') group.articleNumbers.add(record.values.article);
      group.sourceNames.add(record.fileName);
      if (record.values.status !== '—') group.statuses.add(record.values.status);
      if (record.values.season !== '—') group.seasons.add(record.values.season);
    });
    const grouped = [...groups.values()].map(group => ({
      ...group,
      sourceFirstRow: Math.min(...group.records.flatMap(record =>
        (record.sourceRows?.length ? record.sourceRows : [record]).map(row => Number(row.sourceRow) || 0)
      )),
      sourceLastRow: Math.max(...group.records.flatMap(record =>
        (record.sourceRows?.length ? record.sourceRows : [record]).map(row => Number(row.sourceRow) || 0)
      )),
      articleNumbers: [...group.articleNumbers],
      sourceNames: [...group.sourceNames],
      statuses: [...group.statuses],
      seasons: [...group.seasons]
    }));
    const firstGroupBySource = new Map();
    const lastGroupBySource = new Map();
    grouped.forEach(group => {
      const sourceId = group.records[0]?.sourceId;
      const first = firstGroupBySource.get(sourceId);
      if (!first || group.sourceFirstRow < first.sourceFirstRow) firstGroupBySource.set(sourceId, group);
      const current = lastGroupBySource.get(sourceId);
      if (!current || group.sourceLastRow > current.sourceLastRow) lastGroupBySource.set(sourceId, group);
    });
    return grouped.map(group => ({
      ...group,
      isFirstInSource: firstGroupBySource.get(group.records[0]?.sourceId) === group,
      isLastInSource: lastGroupBySource.get(group.records[0]?.sourceId) === group
    }));
  }

  async function getActiveSelection() {
    await initialize();
    const sources = await buildSources();
    const selected = sources.find(source => source.id === selection.sourceId);
    if (!selected) {
      return {
        sources, selected: null,
        warning: selection.sourceId ? { kind: 'missing', message: 'The selected source was deleted or is no longer available.' } : null,
        selectedSources: []
      };
    }
    if (selected.status === 'Archived') {
      return {
        sources, selected,
        warning: { kind: 'archived', message: `${selected.fileName} is archived and cannot be used until it is restored.` },
        selectedSources: []
      };
    }
    const ids = selection.combine ? [...new Set([selected.id, ...selection.combineSourceIds])] : [selected.id];
    const selectedSources = [];
    for (const id of ids) {
      const descriptor = sources.find(source => source.id === id);
      if (!descriptor || descriptor.status === 'Archived') continue;
      const source = await getSourceById(id);
      if (source?.workbook) selectedSources.push(source);
    }
    return { sources, selected, warning: null, selectedSources };
  }

  async function getDataset() {
    await initialize();
    const active = await getActiveSelection();
    const cacheKey = `${cacheEpoch}|${selection.sourceId}|${selection.combine}|${selection.combineSourceIds.join(',')}|${AppState.dirty ? 'dirty' : 'saved'}`;
    if (datasetCache?.key === cacheKey) return datasetCache.value;
    const issues = [];
    if (active.warning) {
      const value = {
        sources: active.sources,
        selected: active.selected,
        selection: { ...selection, combineSourceIds: [...selection.combineSourceIds] },
        selectedSources: [],
        warning: active.warning,
        records: [],
        roomItems: [],
        statusCounts: [],
        overdue: [],
        missingData: [],
        qualityIssues: [],
        sourceRows: 0,
        displayedRows: 0,
        combined: false
      };
      datasetCache = { key: cacheKey, value };
      return value;
    }
    const parsedSources = active.selectedSources.map(source => parsedSource(source));
    parsedSources.forEach(parsed => parsed.issues.forEach(issue => {
      const { key, ...plainIssue } = issue;
      addIssue(issues, plainIssue);
    }));
    const records = deduplicateRequestRecords(parsedSources.flatMap((item, sourceOrder) =>
      item.records.map(record => ({ ...record, sourceOrder }))
    ), issues);
    const sourceRows = parsedSources.reduce((sum, item) => sum + item.sourceRows, 0);
    const roomItems = makeGroups(records);
    const statusMap = new Map();
    records.forEach(record => {
      const status = record.values.status === '—' ? 'Not specified' : record.values.status;
      statusMap.set(status, (statusMap.get(status) || 0) + 1);
    });
    const statusCounts = [...statusMap].map(([status, count]) => ({ status, count }))
      .sort((a, b) => a.status.localeCompare(b.status, undefined, { sensitivity: 'base' }));
    const missingData = parsedSources.map(item => ({
      sourceId: item.source.id,
      fileName: item.source.fileName,
      sheets: item.mappedSheets || [],
      columns: item.missing.map(field => ({
        label: Object.keys(FIELD_MAPPING).find(label => FIELD_MAPPING[label].field === field),
        expected: mappingByField.get(field)?.columns || []
      }))
    })).filter(item => item.columns.length);
    if (selection.combine && active.selectedSources.length < 2) {
      addIssue(issues, { code: 'combine-sources', detail: 'Combine files is on, but fewer than two available sources are selected.' });
    }
    if (sourceRows !== records.length) {
      addIssue(issues, { code: 'reconciliation', detail: `Source rows (${sourceRows}) differ from displayed request records (${records.length}); duplicate keys are merged and blank rows are omitted.` });
    }
    if (sourceRows !== roomItems.length) {
      addIssue(issues, { code: 'style-grouping', detail: `Source rows (${sourceRows}) differ from displayed styles (${roomItems.length}) because multiple request records are grouped under a single Style No.; rows without a Style remain separate.` });
    }
    const dueDateMapping = mappingByField.get('dueDate');
    const dueDatePresent = parsedSources.some(item => !item.missing.includes(dueDateMapping.field));
    const overdue = dueDatePresent ? records.filter(record => {
      const due = record.values.dueDate;
      if (due === '—') return false;
      const date = Date.parse(due);
      return Number.isFinite(date) && date < Date.now() && record.values.moCompleted === '—';
    }) : [];
    const value = {
      sources: active.sources,
      selected: active.selected,
      selection: { ...selection, combineSourceIds: [...selection.combineSourceIds] },
      selectedSources: active.selectedSources,
      warning: null,
      records,
      roomItems,
      statusCounts,
      overdue,
      missingData,
      mappedSheets: [...new Set(parsedSources.flatMap(item => item.mappedSheets || []))],
      qualityIssues: issues.map(({ key, ...issue }) => issue),
      sourceRows,
      displayedRows: roomItems.length,
      recordCount: records.length,
      combined: Boolean(selection.combine && active.selectedSources.length > 1),
      lastUpdatedAt: active.selectedSources.map(source => source.lastUpdatedAt).sort().pop() || ''
    };
    datasetCache = { key: cacheKey, value };
    return value;
  }

  async function getRequests() {
    return (await getDataset()).records;
  }

  async function getRoomItems() {
    return (await getDataset()).roomItems;
  }

  async function getStatusCounts() {
    return (await getDataset()).statusCounts;
  }

  async function getOverdue() {
    return (await getDataset()).overdue;
  }

  async function getById(id) {
    const dataset = await getDataset();
    return dataset.roomItems.find(item => item.id === id) || dataset.records.find(item => item.id === id) || null;
  }

  async function getBySourceRow(sourceIdValue, sheetIndex, rowIndex) {
    const dataset = await getDataset();
    const record = dataset.records.find(item => item.sourceId === sourceIdValue && item.sourceRows?.some(row => row.sheetIndex === sheetIndex && row.rowIndex === rowIndex))
      || dataset.records.find(item => item.sourceId === sourceIdValue && item.sheetIndex === sheetIndex && item.rowIndex === rowIndex);
    if (!record) return null;
    return dataset.roomItems.find(item => item.records.some(candidate => candidate.id === record.id)) || record;
  }

  async function getQualityReport() {
    const dataset = await getDataset();
    return {
      issues: dataset.qualityIssues,
      missingData: dataset.missingData,
      sourceRows: dataset.sourceRows,
      mappedSheets: dataset.mappedSheets || [],
      recordCount: dataset.recordCount || 0,
      displayedRows: dataset.displayedRows,
      selected: dataset.selected,
      warning: dataset.warning
    };
  }

  async function getMapping() {
    return Object.entries(FIELD_MAPPING).map(([label, mapping]) => ({
      label,
      sheet: mapping.sheet,
      columns: [...mapping.columns],
      field: mapping.field
    }));
  }

  async function confirmFallbackSource() {
    await initialize();
    const sources = await buildSources();
    const fallback = sources.filter(source => source.isActive && source.status !== 'Archived' && source.id !== selection.sourceId)
      .sort((a, b) => Date.parse(b.lastUpdatedAt || '') - Date.parse(a.lastUpdatedAt || ''))[0];
    if (!fallback) return null;
    selection.sourceId = fallback.id;
    selection.combine = false;
    selection.combineSourceIds = [];
    await persistSelection();
    dispatchChange('fallback-selected');
    return fallback;
  }

  window.addEventListener('appstate:change', async event => {
    editCounter += 1;
    const file = event.detail?.file;
    const activeId = file?.id || null;
    if (initialized && activeId && activeId !== lastActiveFileId) {
      const previousActiveId = lastActiveFileId;
      const previousPrefix = previousActiveId ? `file:${previousActiveId}:` : null;
      const followsPrevious = previousPrefix
        ? selection.sourceId?.startsWith(previousPrefix)
        : selection.sourceId?.startsWith('file:');
      if (!selection.sourceId || followsPrevious || (selection.sourceId && selection.sourceId.startsWith('file:') && !previousPrefix)) {
        let previousFile = null;
        try {
          if (previousActiveId) previousFile = await AppState.getFile(previousActiveId);
        } catch (error) {
          App.toast(`Could not verify the previous Sample Request Management source: ${error.message}`, 'error');
        }
        if (!previousActiveId || (previousFile && previousFile.status !== 'Archived')) {
          selection.sourceId = sourceId(file.id, file.currentVersion);
          try {
            await persistSelection();
            dispatchChange('active-source-changed');
          } catch (error) {
            App.toast(`Could not select the active Sample Request Management file: ${error.message}`, 'error');
          }
        }
      }
    }
    lastActiveFileId = activeId;
    if (file && Number(file.currentVersion) > 1) {
      const previousId = sourceId(file.id, Number(file.currentVersion) - 1);
      const nextId = sourceId(file.id, file.currentVersion);
      let changed = false;
      if (selection.sourceId === previousId) {
        selection.sourceId = nextId;
        changed = true;
      }
      if (selection.combineSourceIds.includes(previousId)) {
        selection.combineSourceIds = selection.combineSourceIds.map(id => id === previousId ? nextId : id);
        changed = true;
      }
      if (changed) {
        persistSelection()
          .then(() => dispatchChange('version-created'))
          .catch(error => App.toast(`Could not update the selected Sample Request Management version: ${error.message}`, 'error'));
      }
    }
    dispatchChange('appstate');
  });

  return {
    FIELD_MAPPING,
    initialize,
    getSources,
    getSelection,
    selectSource,
    setCombine,
    importPageWorkbook,
    clearPageWorkbook,
    getRequestSource,
    getRequestSources,
    getWorkbookForSource,
    updateSourceRow,
    appendSourceRow,
    getDataset,
    getRequests,
    getRoomItems,
    getStatusCounts,
    getOverdue,
    getById,
    getBySourceRow,
    getQualityReport,
    getMapping,
    confirmFallbackSource,
    refresh: dispatchChange
  };
})();
