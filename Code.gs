/**
 * Real Estate CRM (Philippines) - Google Apps Script backend
 * Database: the Google Spreadsheet this script is bound to.
 * Tabs: "Leads" and "Properties" (created automatically on first load).
 */

var TZ = 'Asia/Manila';
// Set CRM_COPY_ID in Apps Script project properties for the read-only copy.
var CRM_COPY_ID = PropertiesService.getScriptProperties().getProperty('CRM_COPY_ID');
var MESSAGE_HEADERS = ['Received_At', 'Channel', 'Sender', 'Message'];

var SCHEMA = {
  Workspace: {
    idField: 'Record_ID',
    prefix: 'WK-',
    headers: ['Record_ID', 'Date_Added', 'Kind', 'Title', 'Date', 'Contact', 'Project', 'Model', 'Agent', 'Status', 'Notes'],
    numeric: [],
    required: ['Kind', 'Title'],
    defaults: {},
    enums: { Kind: ['aftersales', 'calendar', 'posts', 'emails', 'agents', 'support'] }
  },
  Leads: {
    idField: 'Lead_ID',
    prefix: 'LD-',
    headers: ['Lead_ID', 'Date_Added', 'Full_Name', 'Email', 'Phone', 'Lead_Type', 'Status',
              'Budget', 'Preferred_Location', 'Assigned_Agent', 'Notes'],
    numeric: ['Budget'],
    required: ['Full_Name'],
    defaults: { Status: 'New' },
    enums: {
      Lead_Type: ['Buyer', 'Seller', 'Renter'],
      Status: ['New', 'Contacted', 'Viewing Scheduled', 'Offer Made', 'Closed', 'Lost']
    }
  },
  Properties: {
    idField: 'Property_ID',
    prefix: 'PR-',
    headers: ['Property_ID', 'Title', 'Address', 'Property_Type', 'Listing_Type', 'Price', 'Status',
              'Bedrooms', 'Bathrooms', 'Floor_Area_Sqm', 'Notes'],
    numeric: ['Price', 'Bedrooms', 'Bathrooms', 'Floor_Area_Sqm'],
    required: ['Title'],
    defaults: { Status: 'Available' },
    enums: {
      Property_Type: ['Condo', 'House & Lot', 'Commercial', 'Lot'],
      Listing_Type: ['For Sale', 'For Rent'],
      Status: ['Available', 'Reserved', 'Sold', 'Rented']
    }
  }
};

/* ------------------------------------------------------------------ */
/*  Web app entry point                                                */
/* ------------------------------------------------------------------ */

function doGet(e) {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Inner Sparc')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function readCopyTab_(ss, name) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) return [];
  var rows = sheet.getDataRange().getDisplayValues();
  var headers = rows.shift().map(function (header) { return header.trim(); });
  return rows.filter(function (row) {
    return row.some(function (value) { return value.trim() !== ''; });
  }).map(function (row) {
    var record = Object.create(null);
    headers.forEach(function (header, i) { if (header) record[header] = row[i]; });
    return record;
  }).reverse();
}

function readCrmCopy_() {
  var ss = SpreadsheetApp.openById(CRM_COPY_ID);
  if (!ss.getSheetByName('GMerged_Leads')) throw new Error('The CRM copy is missing GMerged_Leads.');
  var stages = {
    'Inquiry Stage': 'New', 'Qualifying Stage': 'Contacted', 'Presentation Stage': 'Offer Made',
    'Site Tour': 'Viewing Scheduled', 'Closed Sales': 'Closed', 'Closed Lost': 'Lost'
  };
  var leads = readCopyTab_(ss, 'GMerged_Leads').filter(function (row) { return row.id && row.name; }).map(function (row) {
    var date = row.dateAdded || row.createdAt || '';
    return {
      Lead_ID: row.id, Full_Name: row.name, Email: row.email || '', Phone: row.contact || '',
      Status: stages[row.stage] || row.stage || 'New',
      Budget: Number(String(row.budget || '').replace(/[\u20b1,\s]/g, '')) || 0,
      Preferred_Location: row.location || '', Assigned_Agent: row.agent || row.assignedAgent || '',
      Date_Added: normalizeCopyDate_(date), Notes: row.notes || ''
    };
  });
  var workspace = [];
  [
    ['Aftersales_Tracker', 'aftersales', function (r) { return { Record_ID: r.id, Title: r.buyerName, Project: r.project, Model: r.houseModel, Agent: r.agent, Status: r.currentStage }; }],
    ['Agent_Calendar_Notes', 'calendar', function (r) { return { Record_ID: r.noteId, Title: r.note, Date: normalizeCopyDate_(r.date), Contact: r.agentEmail }; }],
    ['Email Campaigns', 'emails', function (r) { return { Record_ID: r['Campaign ID'], Title: r.Subject, Date: normalizeCopyDate_(r['Created At']), Contact: r['Recipient Value'], Status: r.Status }; }],
    ['Agents', 'agents', function (r) { return { Record_ID: r.email, Title: r.name, Contact: r.contact || r.email, Status: r.status }; }]
  ].forEach(function (source) {
    readCopyTab_(ss, source[0]).forEach(function (row) {
      var item = source[2](row);
      if (item.Title) { item.Kind = source[1]; workspace.push(item); }
    });
  });
  var active = leads.filter(function (row) { return row.Status !== 'Closed' && row.Status !== 'Lost'; });
  return {
    leads: leads, properties: [], messages: [], workspace: workspace,
    kpis: { activeLeads: active.length, pipelineValue: active.reduce(function (sum, row) { return sum + row.Budget; }, 0),
      availableProperties: 0, closedDeals: leads.filter(function (row) { return row.Status === 'Closed'; }).length }
  };
}

function normalizeCopyDate_(value) {
  if (!value) return '';
  var iso = /^\d{4}-\d{2}-\d{2}/.exec(value);
  if (iso) return iso[0];
  var date = new Date(value);
  return isNaN(date.getTime()) ? '' : Utilities.formatDate(date, TZ, 'yyyy-MM-dd');
}

/* ------------------------------------------------------------------ */
/*  Database setup                                                     */
/* ------------------------------------------------------------------ */

/**
 * Creates the Leads and Properties tabs (with formatted headers) if missing.
 */
function initializeDatabase_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  getMessageSheet_(ss);
  var createdAny = false;

  Object.keys(SCHEMA).forEach(function (name) {
    var cfg = SCHEMA[name];
    var sheet = ss.getSheetByName(name);
    var isNew = false;

    if (!sheet) {
      sheet = ss.insertSheet(name);
      isNew = true;
      createdAny = true;
    }

    var width = cfg.headers.length;
    var firstRow = sheet.getRange(1, 1, 1, width).getValues()[0];
    var rowIsBlank = firstRow.every(function (c) { return c === ''; });

    if (isNew || rowIsBlank) {
      sheet.getRange(1, 1, 1, width).setValues([cfg.headers])
        .setFontWeight('bold')
        .setBackground('#f3f3f3');
      sheet.setFrozenRows(1);
      applyColumnFormats_(sheet, cfg);
    }
  });

  // Remove the empty default sheet that comes with a brand-new spreadsheet.
  if (createdAny) {
    var def = ss.getSheetByName('Sheet1');
    if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) {
      ss.deleteSheet(def);
    }
  }
}

function getMessageSheet_(ss) {
  var sheet = ss.getSheetByName('Messages') || ss.insertSheet('Messages');
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, MESSAGE_HEADERS.length).setValues([MESSAGE_HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readMessages_() {
  var sheet = getMessageSheet_(SpreadsheetApp.getActiveSpreadsheet());
  var last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, MESSAGE_HEADERS.length).getDisplayValues()
    .filter(function (row) { return row[3].trim() !== ''; })
    .reverse().map(function (row) {
      var message = {};
      MESSAGE_HEADERS.forEach(function (header, i) { message[header] = row[i]; });
      return message;
    });
}

function applyColumnFormats_(sheet, cfg) {
  var rows = Math.max(sheet.getMaxRows() - 1, 1);
  cfg.headers.forEach(function (h, i) {
    var range = sheet.getRange(2, i + 1, rows, 1);
    if (h === 'Date_Added') {
      range.setNumberFormat('yyyy-mm-dd hh:mm');
    } else if (h === 'Budget' || h === 'Price') {
      range.setNumberFormat('"₱"#,##0.##');
    } else if (h === 'Bedrooms' || h === 'Bathrooms') {
      range.setNumberFormat('0');
    } else if (h === 'Floor_Area_Sqm') {
      range.setNumberFormat('#,##0.##');
    } else {
      // Plain text keeps phone numbers like 0917... and stops "=..." being run as formulas.
      range.setNumberFormat('@');
    }
  });
}

function getSheet_(name) {
  if (!Object.prototype.hasOwnProperty.call(SCHEMA, name)) {
    throw new Error('Unknown sheet: ' + name);
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    initializeDatabase_();
    sheet = ss.getSheetByName(name);
  }
  return sheet;
}

/* ------------------------------------------------------------------ */
/*  Reading data                                                       */
/* ------------------------------------------------------------------ */

function serialize_(v) {
  if (v instanceof Date) {
    return Utilities.formatDate(v, TZ, 'yyyy-MM-dd HH:mm');
  }
  return v;
}

/** Returns every row of a sheet as an array of objects, most recent first. */
function readSheet_(name) {
  var cfg = SCHEMA[name];
  var sheet = getSheet_(name);
  var last = sheet.getLastRow();
  if (last < 2) return [];

  var values = sheet.getRange(2, 1, last - 1, cfg.headers.length).getValues();
  var out = [];
  for (var i = values.length - 1; i >= 0; i--) {
    var row = values[i];
    var empty = row.every(function (c) { return c === ''; });
    if (empty) continue;
    var obj = {};
    for (var j = 0; j < cfg.headers.length; j++) {
      obj[cfg.headers[j]] = serialize_(row[j]);
    }
    out.push(obj);
  }
  return out;
}

function toNumber_(v) {
  var n = Number(v);
  return isNaN(n) ? 0 : n;
}

/**
 * Returns all leads and properties plus summary KPIs.
 */
function getInitialData() {
  if (CRM_COPY_ID) return readCrmCopy_();
  var leads = readSheet_('Leads');
  var properties = readSheet_('Properties');

  var activeLeads = 0;
  var pipelineValue = 0;
  var closedDeals = 0;
  leads.forEach(function (l) {
    if (l.Status === 'Closed') {
      closedDeals++;
    } else if (l.Status !== 'Lost') {
      activeLeads++;
      pipelineValue += toNumber_(l.Budget);
    }
  });

  var availableProperties = properties.filter(function (p) {
    return p.Status === 'Available';
  }).length;

  return {
    messages: readMessages_(),
    workspace: readSheet_('Workspace'),
    leads: leads,
    properties: properties,
    kpis: {
      activeLeads: activeLeads,
      pipelineValue: pipelineValue,
      availableProperties: availableProperties,
      closedDeals: closedDeals
    }
  };
}

/* ------------------------------------------------------------------ */
/*  Writing data                                                       */
/* ------------------------------------------------------------------ */

function has_(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/**
 * Validates and normalises the fields sent by the client.
 * Only keys present in dataObj are returned (so partial updates work).
 */
function clean_(name, dataObj, requireAll) {
  var cfg = SCHEMA[name];
  var input = dataObj || {};
  var out = {};

  cfg.headers.forEach(function (h) {
    if (h === cfg.idField || h === 'Date_Added') return;
    if (!has_(input, h)) return;

    var v = input[h];
    var label = h.replace(/_/g, ' ');

    if (cfg.numeric.indexOf(h) > -1) {
      if (v === '' || v === null || v === undefined) {
        out[h] = '';
        return;
      }
      var n = Number(String(v).replace(/[₱,\s]/g, ''));
      if (isNaN(n) || n < 0) {
        throw new Error(label + ' must be a number that is zero or higher.');
      }
      out[h] = n;
      return;
    }

    v = (v === null || v === undefined) ? '' : String(v).trim();
    if (cfg.enums[h] && v !== '' && cfg.enums[h].indexOf(v) < 0) {
      throw new Error('"' + v + '" is not a valid ' + label + '.');
    }
    out[h] = v;
  });

  cfg.required.forEach(function (r) {
    var label = r.replace(/_/g, ' ');
    if (requireAll && !out[r]) {
      throw new Error(label + ' is required.');
    }
    if (!requireAll && has_(out, r) && !out[r]) {
      throw new Error(label + ' cannot be empty.');
    }
  });

  return out;
}

function nextId_(sheet, cfg) {
  var last = sheet.getLastRow();
  var max = 0;
  if (last >= 2) {
    var ids = sheet.getRange(2, 1, last - 1, 1).getValues();
    ids.forEach(function (r) {
      var s = String(r[0]);
      if (s.indexOf(cfg.prefix) === 0) {
        var n = parseInt(s.substring(cfg.prefix.length), 10);
        if (!isNaN(n) && n > max) max = n;
      }
    });
  }
  var num = String(max + 1);
  while (num.length < 4) num = '0' + num;
  return cfg.prefix + num;
}

/** Returns the 1-based sheet row for an ID, or -1. */
function findRow_(sheet, id) {
  var last = sheet.getLastRow();
  if (last < 2) return -1;
  var ids = sheet.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) return i + 2;
  }
  return -1;
}

/**
 * Adds a record to "Leads" or "Properties" and returns the refreshed dataset.
 */
function addRecord(sheetName, dataObj) {
  if (CRM_COPY_ID) throw new Error('The CRM spreadsheet copy is connected in read-only mode.');
  var cfg = SCHEMA[sheetName];
  if (!cfg) throw new Error('Unknown sheet: ' + sheetName);

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sheet = getSheet_(sheetName);
    var data = clean_(sheetName, dataObj, true);

    Object.keys(cfg.defaults).forEach(function (k) {
      if (!data[k]) data[k] = cfg.defaults[k];
    });

    var row = cfg.headers.map(function (h) {
      if (h === cfg.idField) return nextId_(sheet, cfg);
      if (h === 'Date_Added') return new Date();
      return has_(data, h) ? data[h] : '';
    });

    var target = sheet.getLastRow() + 1;
    sheet.getRange(target, 1, 1, row.length).setValues([row]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return getInitialData();
}

/**
 * Updates a record by Lead_ID / Property_ID. The ID and Date_Added never change.
 * Fields missing from dataObj are left as they are.
 */
function updateRecord(sheetName, id, dataObj) {
  if (CRM_COPY_ID) throw new Error('The CRM spreadsheet copy is connected in read-only mode.');
  var cfg = SCHEMA[sheetName];
  if (!cfg) throw new Error('Unknown sheet: ' + sheetName);

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sheet = getSheet_(sheetName);
    var rowNum = findRow_(sheet, id);
    if (rowNum === -1) throw new Error('Record ' + id + ' was not found. It may have been deleted.');

    var data = clean_(sheetName, dataObj, false);
    var range = sheet.getRange(rowNum, 1, 1, cfg.headers.length);
    var row = range.getValues()[0];

    cfg.headers.forEach(function (h, i) {
      if (h === cfg.idField || h === 'Date_Added') return;
      if (has_(data, h)) row[i] = data[h];
    });

    range.setValues([row]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return getInitialData();
}

/**
 * Deletes the row matching the ID and returns the refreshed dataset.
 */
function deleteRecord(sheetName, id) {
  if (CRM_COPY_ID) throw new Error('The CRM spreadsheet copy is connected in read-only mode.');
  var cfg = SCHEMA[sheetName];
  if (!cfg) throw new Error('Unknown sheet: ' + sheetName);

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sheet = getSheet_(sheetName);
    var rowNum = findRow_(sheet, id);
    if (rowNum === -1) throw new Error('Record ' + id + ' was not found. It may have been deleted.');
    sheet.deleteRow(rowNum);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return getInitialData();
}
