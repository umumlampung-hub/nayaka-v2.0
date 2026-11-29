/**
 * NAYAKA v2.0 — Google Apps Script Backend (gas/Code.gs)
 * Kantor Wilayah Direktorat Jenderal Perbendaharaan Provinsi Lampung
 * Zona Waktu Standar: WIB (Asia/Jakarta)
 *
 * Arsitektur Database 2 File Spreadsheet (Opsi A — 1 Web App GAS Terpadu):
 * - Spreadsheet 1 (Utama / ActiveSpreadsheet): 16 tab operasional inti (Users, Units, Agendas, Vehicles, Loans, dll.)
 * - Spreadsheet 2 (Sekunder): 6 tab Keuangan, ATK & Rumah Dinas (BudgetPlans, BudgetRealizations, AtkItems, AtkRequests, OfficialResidences, ResidenceRequests)
 *
 * Cara pakai:
 * 1. Buat Spreadsheet 1 (Database NAYAKA Utama) -> Ekstensi -> Apps Script -> tempel kode ini ke Code.gs.
 * 2. (Opsional untuk pisah ke 2 file) Buat Spreadsheet 2 (Database Keuangan, ATK & Rumah Dinas), salin ID/URL-nya,
 *    lalu isi variabel SECONDARY_SPREADSHEET_ID di bawah ATAU tempelkan langsung dari menu Pengaturan & Panduan NAYAKA.
 *    (Jika belum diisi, data tetap otomatis disimpan ke Spreadsheet 1 sebagai cadangan aman).
 * 3. Jalankan fungsi inisiasiDatabaseLengkap() sekali untuk membuat seluruh tab & header di kedua spreadsheet.
 * 4. Deploy -> Terapkan baru / Kelola deployment -> Aplikasi Web (Jalankan sebagai: Saya, Akses: Siapa saja / Anyone).
 */

var DRIVE_FOLDER_NAME = 'NAYAKA_Lampung_Storage';

// Tempel ID Spreadsheet Kedua di sini (atau cukup atur melalui menu Pengaturan & Panduan di NAYAKA)
var SECONDARY_SPREADSHEET_ID = '';
var SECONDARY_PROP_KEY = 'NAYAKA_SECONDARY_SPREADSHEET_ID';
var _cachedSecondarySpreadsheet = null;

var SECONDARY_SHEETS = {
  BudgetPlans: true,
  BudgetRealizations: true,
  AtkItems: true,
  AtkRequests: true,
  OfficialResidences: true,
  ResidenceRequests: true
};

var SHEET_SCHEMAS = {
  Users: ['id', 'username', 'nama', 'email', 'passwordHash', 'salt', 'role', 'unitId', 'kewenanganAset', 'jabatan', 'noHp', 'fotoUrl', 'status', 'resetCode', 'createdAt'],
  Units: ['id', 'kode', 'nama', 'namaPimpinan', 'isActive'],
  Categories: ['id', 'nama', 'warna', 'isActive'],
  Agendas: ['id', 'batchId', 'tanggal', 'waktuMulai', 'waktuSelesai', 'judul', 'kategoriId', 'pimpinanIds', 'unitId', 'lokasi', 'tautanMeeting', 'tautanMateri', 'prioritas', 'status', 'statusUsulanPimpinan', 'catatanSekretaris', 'butuhMobilDinas', 'linkedLoanId', 'delegatedToUserId', 'delegatedToName', 'delegationNote', 'notulensi', 'createdBy', 'createdAt', 'updatedAt'],
  Vehicles: ['id', 'kode', 'nama', 'nopol', 'jenis', 'kapasitas', 'tahun', 'kondisi', 'statusOperasional', 'odometerSaatIni', 'intervalServisKm', 'lastServiceKm', 'lastServiceDate', 'stnkJatuhTempo'],
  Equipment: ['id', 'kode', 'nama', 'kategori', 'spesifikasi', 'serialNumber', 'kondisi', 'statusOperasional'],
  Drivers: ['id', 'userId', 'nama', 'noHp', 'status'],
  Loans: ['id', 'batchId', 'jenisPeminjaman', 'tanggal', 'waktuMulai', 'waktuSelesai', 'pemohonId', 'unitId', 'tujuanDaerah', 'alasanPenggunaan', 'jumlahPenumpang', 'vehicleId', 'equipmentIds', 'driverId', 'usulanDriverId', 'status', 'catatanApproval', 'approvedBy', 'createdAt'],
  Handovers: ['id', 'loanId', 'driverId', 'odometerAwal', 'odometerAkhir', 'kondisiAwal', 'kondisiAkhir', 'kendala', 'buktiFotoUrl', 'waktuSerah', 'waktuKembali', 'petugasSerah', 'petugasTerima'],
  Maintenance: ['id', 'asetTipe', 'asetId', 'jenisPemeliharaan', 'odometerServis', 'tanggalMulai', 'tanggalSelesai', 'deskripsi', 'biaya', 'status', 'dicatatOleh'],
  FuelLogs: ['id', 'vehicleId', 'tanggal', 'jam', 'odometerKm', 'jenisBbm', 'liter', 'nominalBiaya', 'spbu', 'driverId', 'catatan', 'buktiFotoUrl', 'dicatatOlehId', 'dicatatOlehNama', 'createdAt'],
  ActionItems: ['id', 'agendaId', 'judulTugas', 'picUserId', 'picNama', 'unitId', 'tenggat', 'status', 'catatan', 'createdBy', 'createdAt', 'updatedAt'],
  Availabilities: ['id', 'subjekTipe', 'userId', 'driverId', 'subjekNama', 'unitId', 'jabatan', 'jenis', 'tanggalMulai', 'tanggalSelesai', 'sepanjangHari', 'waktuMulai', 'waktuSelesai', 'tujuanAtauKeterangan', 'nomorSuratTugas', 'penggantiNama', 'status', 'catatanApproval', 'approvedBy', 'createdBy', 'createdAt', 'updatedAt'],
  BudgetPlans: ['id', 'tahunAnggaran', 'unitId', 'jenisBelanja', 'kodeAkun', 'namaProgram', 'paguTotal', 'rencanaQ1', 'rencanaQ2', 'rencanaQ3', 'rencanaQ4', 'catatan', 'updatedBy', 'updatedAt'],
  BudgetRealizations: ['id', 'tahunAnggaran', 'unitId', 'planId', 'triwulan', 'tanggal', 'nomorDokumen', 'nominal', 'uraian', 'dicatatOleh', 'createdAt'],
  AtkItems: ['id', 'kode', 'nama', 'kategori', 'satuan', 'stokTersedia', 'stokMinimum', 'keterangan', 'updatedAt'],
  AtkRequests: ['id', 'pemohonId', 'unitId', 'tanggal', 'items', 'keperluan', 'status', 'catatanApproval', 'approvedBy', 'diserahkanOleh', 'waktuSerah', 'createdAt', 'updatedAt'],
  OfficialResidences: ['id', 'kode', 'namaUnit', 'alamat', 'golongan', 'kapasitasKamar', 'kondisi', 'status', 'penghuniUserId', 'penghuniNama', 'tanggalMulaiHuni', 'catatan', 'updatedAt'],
  ResidenceRequests: ['id', 'jenis', 'residenceId', 'pemohonId', 'unitId', 'tanggalPengajuan', 'alasanAtauKeluhan', 'estimasiBiaya', 'status', 'catatanApproval', 'approvedBy', 'createdAt', 'updatedAt'],
  Notifications: ['id', 'targetUserId', 'targetRole', 'judul', 'pesan', 'tipe', 'targetTab', 'targetRecordId', 'isRead', 'createdAt'],
  AuditLog: ['id', 'timestamp', 'userId', 'userNama', 'role', 'aksi', 'entitas', 'recordId', 'alasan', 'detailPerubahan'],
  Settings: ['key', 'value']
};

function extractSpreadsheetId(rawInput) {
  var raw = String(rawInput || '').trim();
  if (!raw) return '';
  var match = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  return raw;
}

function resolveSecondarySpreadsheetId() {
  var propId = '';
  try {
    propId = PropertiesService.getScriptProperties().getProperty(SECONDARY_PROP_KEY) || '';
  } catch (e) {}
  var effective = extractSpreadsheetId(propId || SECONDARY_SPREADSHEET_ID);
  var primaryId = '';
  try {
    primaryId = SpreadsheetApp.getActiveSpreadsheet().getId();
  } catch (e) {}
  if (!effective || effective === primaryId) return '';
  return effective;
}

function getTargetSpreadsheet(sheetName) {
  var primary = SpreadsheetApp.getActiveSpreadsheet();
  if (!SECONDARY_SHEETS[sheetName]) {
    return primary;
  }
  var secId = resolveSecondarySpreadsheetId();
  if (!secId) {
    return primary;
  }
  if (_cachedSecondarySpreadsheet && _cachedSecondarySpreadsheet.getId() === secId) {
    return _cachedSecondarySpreadsheet;
  }
  try {
    _cachedSecondarySpreadsheet = SpreadsheetApp.openById(secId);
    return _cachedSecondarySpreadsheet;
  } catch (err) {
    return primary;
  }
}

/**
 * Mengambil sheet berdasarkan nama; otomatis membuat sheet & header pada Spreadsheet 1 atau 2 (Auto-Provisioning).
 */
function getSheet(sheetName) {
  var ss = getTargetSpreadsheet(sheetName);
  var sheet = ss.getSheetByName(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    if (headers && headers.length > 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length)
        .setBackground('#092653')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  } else if (headers && headers.length > 0 && sheet.getLastColumn() > 0) {
    // Sinkronkan kolom baru otomatis jika sheet sudah ada dari versi sebelumnya
    var existingHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var missing = [];
    for (var i = 0; i < headers.length; i++) {
      if (existingHeaders.indexOf(headers[i]) === -1) {
        missing.push(headers[i]);
      }
    }
    if (missing.length > 0) {
      var startCol = existingHeaders.length + 1;
      sheet.getRange(1, startCol, 1, missing.length).setValues([missing]);
      sheet.getRange(1, startCol, 1, missing.length)
        .setBackground('#092653')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
    }
  }
  return sheet;
}

/**
 * Menginisialisasi seluruh tab Spreadsheet 2 (Keuangan, ATK & Rumah Dinas) jika ID Spreadsheet 2 sudah dikonfigurasi.
 */
function inisiasiSpreadsheetKedua() {
  var secId = resolveSecondarySpreadsheetId();
  if (!secId) {
    return { ok: false, message: 'SECONDARY_SPREADSHEET_ID belum diisi; tab dicadangkan di Spreadsheet 1.' };
  }
  var secNames = Object.keys(SECONDARY_SHEETS);
  for (var i = 0; i < secNames.length; i++) {
    getSheet(secNames[i]);
  }
  return { ok: true, message: '6 tab Spreadsheet Kedua berhasil diinisiasi.' };
}

/**
 * Menginisialisasi seluruh 22 tab database (Spreadsheet 1 & 2) beserta header dan data awal.
 */
function inisiasiDatabaseLengkap() {
  var names = Object.keys(SHEET_SCHEMAS);
  for (var i = 0; i < names.length; i++) {
    getSheet(names[i]);
  }

  var unitsSheet = getSheet('Units');
  if (unitsSheet.getLastRow() <= 1) {
    unitsSheet.getRange(2, 1, 6, 5).setValues([
      ['unit-kanwil', 'KANWIL', 'Kepala Kantor Wilayah', 'Kepala Kanwil DJPb Lampung', true],
      ['unit-umum', 'UMUM', 'Bagian Umum', 'Kepala Bagian Umum', true],
      ['unit-ppa1', 'PPA I', 'Bidang PPA I', 'Kepala Bidang PPA I', true],
      ['unit-ppa2', 'PPA II', 'Bidang PPA II', 'Kepala Bidang PPA II', true],
      ['unit-skki', 'SKKI', 'Bidang SKKI', 'Kepala Bidang SKKI', true],
      ['unit-papk', 'PAPK', 'Bidang PAPK', 'Kepala Bidang PAPK', true]
    ]);
  }

  var catSheet = getSheet('Categories');
  if (catSheet.getLastRow() <= 1) {
    catSheet.getRange(2, 1, 5, 4).setValues([
      ['cat-rakor', 'Rapat Koordinasi', '#092653', true],
      ['cat-monev', 'Monitoring & Evaluasi', '#183D6B', true],
      ['cat-kunker', 'Kunjungan Kerja', '#D9AA43', true],
      ['cat-seremonial', 'Seremonial & FGD', '#0F766E', true],
      ['cat-internal', 'Internal Kantor', '#475569', true]
    ]);
  }

  var settingsSheet = getSheet('Settings');
  if (settingsSheet.getLastRow() <= 1) {
    settingsSheet.getRange(2, 1, 4, 2).setValues([
      ['waAdminName', 'Admin TURT Kanwil Lampung'],
      ['waAdminPhone', '6281270001234'],
      ['meetingRooms', JSON.stringify(['Ruang Rapat Utama Lt. 2', 'Ruang Rapat Lantai 1', 'Aula Krakatau', 'Ruang Rapat Bidang PPA', 'Virtual / Zoom Meeting'])],
      ['kopSignatoryName', 'Kepala Bagian Umum']
    ]);
  }

  return {
    ok: true,
    secondaryConfigured: Boolean(resolveSecondarySpreadsheetId()),
    message: 'Inisiasi seluruh sheet NAYAKA (Spreadsheet 1 & 2) selesai.'
  };
}

function sheetToObjects(sheetName) {
  var sheet = getSheet(sheetName);
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  var headers = data[0];
  var tz = 'Asia/Jakarta';
  var dateCols = {
    tanggal: true,
    tanggalMulai: true,
    tanggalSelesai: true,
    tenggat: true,
    lastServiceDate: true,
    stnkJatuhTempo: true,
    tanggalMulaiHuni: true,
    tanggalPengajuan: true
  };
  var timeCols = { waktuMulai: true, waktuSelesai: true, jam: true };
  var arrayCols = { pimpinanIds: true, equipmentIds: true, items: true };
  var keyField = sheetName === 'Settings' ? 'key' : 'id';
  var rows = [];
  for (var r = 1; r < data.length; r++) {
    var obj = {};
    var hasAnyValue = false;
    for (var c = 0; c < headers.length; c++) {
      var col = headers[c];
      var val = data[r][c];
      if (val !== '' && val !== null && val !== undefined) {
        hasAnyValue = true;
      }
      if (val instanceof Date) {
        if (timeCols[col]) {
          val = Utilities.formatDate(val, tz, 'HH:mm');
        } else if (dateCols[col]) {
          val = Utilities.formatDate(val, tz, 'yyyy-MM-dd');
        } else {
          val = val.toISOString();
        }
      } else if (typeof val === 'string' && (val.indexOf('[') === 0 || val.indexOf('{') === 0)) {
        try {
          val = JSON.parse(val);
        } catch (e) {}
      }
      if (arrayCols[col] && !Array.isArray(val)) {
        val = val ? String(val).split(',').map(function(s) { return s.trim(); }).filter(Boolean) : [];
      }
      obj[col] = val;
    }
    if (hasAnyValue && String(obj[keyField] || '').trim() !== '') {
      rows.push(obj);
    }
  }
  return rows;
}

function upsertRow(sheetName, record) {
  if (sheetName === 'Settings' && record && record.key === 'secondarySpreadsheetId') {
    var parsedSecId = extractSpreadsheetId(record.value);
    try {
      if (parsedSecId) {
        PropertiesService.getScriptProperties().setProperty(SECONDARY_PROP_KEY, parsedSecId);
      } else {
        PropertiesService.getScriptProperties().deleteProperty(SECONDARY_PROP_KEY);
      }
      _cachedSecondarySpreadsheet = null;
      if (parsedSecId) {
        inisiasiSpreadsheetKedua();
      }
    } catch (e) {}
    record = { key: 'secondarySpreadsheetId', value: parsedSecId };
  }

  var sheet = getSheet(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  if (!headers) throw new Error('Sheet tidak dikenal: ' + sheetName);
  var keyField = sheetName === 'Settings' ? 'key' : 'id';
  var keyVal = record[keyField];
  var values = sheet.getDataRange().getValues();
  var targetRow = -1;
  var keyIdx = headers.indexOf(keyField);

  for (var r = 1; r < values.length; r++) {
    if (String(values[r][keyIdx]) === String(keyVal)) {
      targetRow = r + 1;
      break;
    }
  }

  var rowValues = headers.map(function(h) {
    var v = record[h];
    if (v === undefined || v === null) return '';
    if (typeof v === 'object') return JSON.stringify(v);
    return v;
  });

  if (targetRow > 0) {
    sheet.getRange(targetRow, 1, 1, headers.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }
  return record;
}

function replaceSheetRows(sheetName, records) {
  var headers = SHEET_SCHEMAS[sheetName];
  if (!headers) throw new Error('Sheet tidak dikenal: ' + sheetName);

  var list = Array.isArray(records) ? records : [];
  if (sheetName === 'Settings') {
    for (var s = 0; s < list.length; s++) {
      if (list[s] && list[s].key === 'secondarySpreadsheetId') {
        var parsedSecId = extractSpreadsheetId(list[s].value);
        try {
          if (parsedSecId) {
            PropertiesService.getScriptProperties().setProperty(SECONDARY_PROP_KEY, parsedSecId);
          } else {
            PropertiesService.getScriptProperties().deleteProperty(SECONDARY_PROP_KEY);
          }
          _cachedSecondarySpreadsheet = null;
          if (parsedSecId) inisiasiSpreadsheetKedua();
        } catch (e) {}
      }
    }
  }

  var sheet = getSheet(sheetName);
  var lastRow = sheet.getLastRow();
  var colsToClear = Math.max(sheet.getLastColumn(), headers.length);
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, colsToClear).clearContent();
  }

  if (list.length === 0) return 0;

  var formatted = [];
  for (var i = 0; i < list.length; i++) {
    var rec = list[i];
    if (!rec || typeof rec !== 'object') continue;
    if (sheetName === 'Settings' && String(rec.key || '') === 'gasWebAppUrl') continue;
    formatted.push(headers.map(function(h) {
      var v = rec[h];
      if (v === undefined || v === null) return '';
      if (typeof v === 'object') return JSON.stringify(v);
      return v;
    }));
  }

  if (formatted.length > 0) {
    sheet.getRange(2, 1, formatted.length, headers.length).setValues(formatted);
  }
  return formatted.length;
}

function deleteRowById(sheetName, idVal) {
  var sheet = getSheet(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  var keyField = sheetName === 'Settings' ? 'key' : 'id';
  var keyIdx = headers.indexOf(keyField);
  var values = sheet.getDataRange().getValues();
  for (var r = values.length - 1; r >= 1; r--) {
    if (String(values[r][keyIdx]) === String(idVal)) {
      sheet.deleteRow(r + 1);
      return true;
    }
  }
  return false;
}

function timesOverlap(s1, e1, s2, e2) {
  return s1 < e2 && s2 < e1;
}

function checkAgendaConflictServer(candidate) {
  var agendas = sheetToObjects('Agendas');
  var isVirtual = /virtual|zoom|gmeet|teams|online/i.test(String(candidate.lokasi || ''));
  for (var i = 0; i < agendas.length; i++) {
    var item = agendas[i];
    if (String(item.id) === String(candidate.id)) continue;
    if (item.status === 'DIBATALKAN' || item.status === 'DITUNDA') continue;
    if (String(item.tanggal) !== String(candidate.tanggal)) continue;
    if (!timesOverlap(candidate.waktuMulai, candidate.waktuSelesai, item.waktuMulai, item.waktuSelesai)) continue;

    var candLeaders = Array.isArray(candidate.pimpinanIds) ? candidate.pimpinanIds : [];
    var itemLeaders = Array.isArray(item.pimpinanIds) ? item.pimpinanIds : [];
    for (var l = 0; l < candLeaders.length; l++) {
      if (itemLeaders.indexOf(candLeaders[l]) !== -1) {
        return 'Bentrok jadwal pimpinan pada ' + candidate.tanggal + ' (' + item.judul + ')';
      }
    }

    var itemVirtual = /virtual|zoom|gmeet|teams|online/i.test(String(item.lokasi || ''));
    if (!isVirtual && !itemVirtual && String(item.lokasi).toLowerCase() === String(candidate.lokasi).toLowerCase()) {
      return 'Bentrok ruang rapat "' + candidate.lokasi + '" pada ' + candidate.tanggal + ' (' + item.judul + ')';
    }
  }
  return null;
}

function uploadBase64ToDrive(base64Data, filename, mimeType) {
  var folders = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(DRIVE_FOLDER_NAME);
  var raw = base64Data.indexOf('base64,') !== -1 ? base64Data.split('base64,')[1] : base64Data;
  var blob = Utilities.newBlob(Utilities.base64Decode(raw), mimeType || 'image/jpeg', filename || ('nayaka_' + Date.now() + '.jpg'));
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1000';
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'ping';
    if (action === 'init') {
      return jsonResponse(inisiasiDatabaseLengkap());
    }
    if (action === 'getAll') {
      var result = {};
      var names = Object.keys(SHEET_SCHEMAS);
      for (var i = 0; i < names.length; i++) {
        result[names[i]] = sheetToObjects(names[i]);
      }
      return jsonResponse({
        ok: true,
        timestamp: new Date().toISOString(),
        secondaryConfigured: Boolean(resolveSecondarySpreadsheetId()),
        data: result
      });
    }
    return jsonResponse({ ok: true, app: 'NAYAKA v2.0 GAS Backend', timezone: 'Asia/Jakarta' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents || '{}');
    var action = body.action || '';

    if (action === 'init') {
      return jsonResponse(inisiasiDatabaseLengkap());
    }

    if (action === 'upsert') {
      if (body.sheet === 'Agendas' && body.record && body.record.status !== 'DIBATALKAN' && body.record.status !== 'DITUNDA') {
        var conflict = checkAgendaConflictServer(body.record);
        if (conflict) return jsonResponse({ ok: false, error: conflict });
      }
      var saved = upsertRow(body.sheet, body.record);
      return jsonResponse({ ok: true, record: saved });
    }

    if (action === 'delete') {
      var deleted = deleteRowById(body.sheet, body.id);
      return jsonResponse({ ok: true, deleted: deleted });
    }

    if (action === 'syncBatch') {
      var ops = Array.isArray(body.operations) ? body.operations : [];
      var processed = 0;
      for (var i = 0; i < ops.length; i++) {
        var op = ops[i];
        if (op.type === 'upsert') {
          upsertRow(op.sheet, op.record);
          processed++;
        } else if (op.type === 'delete') {
          deleteRowById(op.sheet, op.id);
          processed++;
        }
      }
      return jsonResponse({ ok: true, processed: processed });
    }

    if (action === 'replaceAll') {
      var sheetsPayload = body.sheets || {};
      var restoredSheets = 0;
      var restoredRows = 0;
      var sheetKeys = Object.keys(sheetsPayload);
      for (var k = 0; k < sheetKeys.length; k++) {
        var sName = sheetKeys[k];
        if (!SHEET_SCHEMAS[sName]) continue;
        restoredRows += replaceSheetRows(sName, sheetsPayload[sName]);
        restoredSheets++;
      }
      return jsonResponse({ ok: true, restoredSheets: restoredSheets, restoredRows: restoredRows });
    }

    if (action === 'uploadDriveFile') {
      var url = uploadBase64ToDrive(body.base64Data, body.filename, body.mimeType);
      return jsonResponse({ ok: true, url: url });
    }

    return jsonResponse({ ok: false, error: 'Aksi tidak dikenali: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
