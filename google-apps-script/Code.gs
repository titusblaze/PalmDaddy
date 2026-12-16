/**
 * Palm Daddy Sheet API. Add this file to an Apps Script project bound to the
 * PalmDaddy Google Sheet, set Script Property API_KEY, and deploy as a Web App.
 */
function doPost(e) {
  try {
    var input = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var expected = PropertiesService.getScriptProperties().getProperty('API_KEY');
    if (!expected || !input.apiKey || input.apiKey !== expected) {
      return output_({ ok: false, status: 401, error: 'Apps Script API key is invalid.' });
    }

    var action = String(input.action || '');
    if (action === 'ensureTabs') return ensureTabs_(input.sheets || {});
    if (action === 'verifyStaffKey') return verifyStaffKey_(input.staffKey);
    if (action === 'createStaff') return createStaff_(input.staff || {});
    if (action === 'setStaffActive') return setStaffActive_(input.id, input.active);
    if (action === 'writeSettings') return writeSettings_(input.settings || {});
    if (action === 'refreshReports') return refreshReports_();

    var tabName = String(input.tab || '');
    if (['Orders', 'Products', 'Site Settings', 'Reports', 'Staff Access'].indexOf(tabName) === -1) {
      return output_({ ok: false, status: 400, error: 'Unknown sheet tab.' });
    }
    var spreadsheet = getSpreadsheet_();
    var sheet = spreadsheet.getSheetByName(tabName);
    if (!sheet) return output_({ ok: false, status: 404, error: 'Sheet tab is missing. Run Initialize Google Sheets.' });

    if (action === 'readTab') {
      return output_({ ok: true, values: sheet.getLastRow() ? sheet.getRange(1, 1, sheet.getLastRow(), Math.max(1, sheet.getLastColumn())).getDisplayValues() : [] });
    }
    if (action === 'appendRows') {
      var rows = validateRows_(input.values);
      if (rows.length) sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
      return output_({ ok: true, appended: rows.length });
    }
    if (action === 'writeRange') {
      var range = String(input.range || '');
      var values = validateRows_(input.values);
      if (!/^[A-Z]+[1-9][0-9]*(:[A-Z]+[1-9][0-9]*)?$/.test(range) || !values.length) {
        return output_({ ok: false, status: 400, error: 'Invalid sheet range or values.' });
      }
      sheet.getRange(range).setValues(values);
      return output_({ ok: true });
    }
    return output_({ ok: false, status: 404, error: 'Unknown Apps Script action.' });
  } catch (error) {
    return output_({ ok: false, status: 500, error: String(error && error.message || error) });
  }
}

function doGet() {
  return output_({ ok: true, service: 'Palm Daddy Sheet API', message: 'POST requests require the private API key.' });
}

function ensureTabs_(definitions) {
  var spreadsheet = getSpreadsheet_();
  Object.keys(definitions).forEach(function (name) {
    var sheet = spreadsheet.getSheetByName(name) || spreadsheet.insertSheet(name);
    var headers = definitions[name];
    if (!Array.isArray(headers) || !headers.length) return;

    // Preserve existing header names and order. Fill only blank header cells,
    // so adding Payment Mode / Completed At never rewrites existing order data.
    if (!sheet.getLastRow()) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    } else {
      var width = Math.max(sheet.getLastColumn(), headers.length);
      var current = sheet.getRange(1, 1, 1, width).getDisplayValues()[0];
      headers.forEach(function (header, index) {
        if (!String(current[index] || '').trim()) {
          sheet.getRange(1, index + 1).setValue(header);
        }
      });
    }
    sheet.setFrozenRows(1);
  });
  return output_({ ok: true, tabs: Object.keys(definitions) });
}

function getSpreadsheet_() {
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('Bind this Apps Script to the PalmDaddy sheet or set SPREADSHEET_ID.');
  return SpreadsheetApp.openById(id);
}

function verifyStaffKey_(key) {
  key = String(key || '');
  if (!key) return output_({ ok: true, valid: false });
  var sheet = getSpreadsheet_().getSheetByName('Staff Access');
  if (!sheet || sheet.getLastRow() < 2) return output_({ ok: true, valid: false });
  var hash = sha256_(key);
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 6).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][2]) === hash && String(rows[i][3]).toLowerCase() !== 'false') {
      sheet.getRange(i + 2, 6).setValue(new Date().toISOString());
      return output_({ ok: true, valid: true, staffId: rows[i][0], name: rows[i][1] });
    }
  }
  return output_({ ok: true, valid: false });
}

function createStaff_(staff) {
  var name = String(staff.name || '').trim();
  if (!staff.id || name.length < 2 || !/^[a-f0-9]{64}$/i.test(String(staff.keyHash || ''))) {
    return output_({ ok: false, status: 400, error: 'Invalid staff access record.' });
  }
  var sheet = getSpreadsheet_().getSheetByName('Staff Access');
  sheet.appendRow([staff.id, safeText_(name), staff.keyHash, true, staff.createdAt || new Date().toISOString(), '']);
  return output_({ ok: true });
}

function setStaffActive_(id, active) {
  var sheet = getSpreadsheet_().getSheetByName('Staff Access');
  if (!sheet || sheet.getLastRow() < 2) return output_({ ok: false, status: 404, error: 'Staff member was not found.' });
  var ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getDisplayValues();
  for (var i = 0; i < ids.length; i++) {
    if (ids[i][0] === String(id)) {
      sheet.getRange(i + 2, 4).setValue(Boolean(active));
      return output_({ ok: true });
    }
  }
  return output_({ ok: false, status: 404, error: 'Staff member was not found.' });
}

function writeSettings_(settings) {
  var sheet = getSpreadsheet_().getSheetByName('Site Settings');
  if (!sheet || sheet.getLastRow() < 2) return output_({ ok: true, updated: 0 });
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getDisplayValues();
  var updated = 0;
  Object.keys(settings).forEach(function (key) {
    var value = safeText_(String(settings[key] == null ? '' : settings[key]).trim());
    if (value.length > 5000) throw new Error('Setting value is too long.');
    for (var i = 0; i < rows.length; i++) {
      if (rows[i][0] === key) {
        sheet.getRange(i + 2, 2).setValue(value);
        updated++;
        break;
      }
    }
  });
  return output_({ ok: true, updated: updated });
}

function refreshReports_() {
  var spreadsheet = getSpreadsheet_();
  var orderSheet = spreadsheet.getSheetByName('Orders');
  var reportSheet = spreadsheet.getSheetByName('Reports');
  if (!orderSheet || !reportSheet) return output_({ ok: true, rows: 0 });
  var data = orderSheet.getDataRange().getValues();
  var orders = {};
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    if (!row[0]) continue;
    var order = orders[row[0]] || (orders[row[0]] = { id: row[0], createdAt: row[1], total: Number(row[15] || 0), received: Number(row[17] || 0), status: String(row[16] || 'New'), units: 0 });
    order.units += Number(row[12] || 0);
    order.received = Number(row[17] || 0);
    order.status = String(row[16] || 'New');
  }
  var grouped = { Daily: {}, Monthly: {} };
  Object.keys(orders).forEach(function (id) {
    var order = orders[id];
    var date = new Date(order.createdAt);
    if (isNaN(date.getTime())) return;
    var day = Utilities.formatDate(date, 'Asia/Kolkata', 'yyyy-MM-dd');
    [ ['Daily', day], ['Monthly', day.slice(0, 7)] ].forEach(function (pair) {
      var period = pair[0], key = pair[1];
      var bucket = grouped[period][key] || (grouped[period][key] = { orders: 0, cancelled: 0, revenue: 0, received: 0, units: 0 });
      if (order.status === 'Cancelled') bucket.cancelled++;
      else { bucket.orders++; bucket.revenue += order.total; bucket.received += order.received; bucket.units += order.units; }
    });
  });
  var outputRows = [];
  ['Daily', 'Monthly'].forEach(function (period) {
    Object.keys(grouped[period]).sort().forEach(function (key) {
      var x = grouped[period][key];
      outputRows.push([period, key, x.orders, x.cancelled, x.revenue, x.received, x.units, x.orders ? Math.round(x.revenue / x.orders) : 0]);
    });
  });
  reportSheet.clearContents();
  reportSheet.getRange(1, 1, 1, 8).setValues([['Period', 'Date', 'Orders', 'Cancelled Orders', 'Revenue', 'Amount Received', 'Units Sold', 'Average Order Value']]);
  if (outputRows.length) reportSheet.getRange(2, 1, outputRows.length, 8).setValues(outputRows);
  reportSheet.setFrozenRows(1);
  return output_({ ok: true, rows: outputRows.length });
}

function sha256_(value) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8);
  return digest.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function validateRows_(rows) {
  if (!Array.isArray(rows) || rows.length > 1000 || rows.some(function (row) { return !Array.isArray(row) || row.length > 26; })) {
    throw new Error('Invalid sheet row data.');
  }
  if (!rows.length) return [];
  var width = rows[0].length;
  if (rows.some(function (row) { return row.length !== width; })) throw new Error('Sheet rows must have matching column counts.');
  return rows.map(function (row) { return row.map(function (value) { return typeof value === 'string' ? safeText_(value) : value; }); });
}

function safeText_(value) {
  return /^[=+\-@]/.test(value) ? "'" + value : value;
}

function output_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
