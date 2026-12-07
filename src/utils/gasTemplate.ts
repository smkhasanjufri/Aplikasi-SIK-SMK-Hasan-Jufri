import type { SchoolProfile } from '../types';

export function generateGoogleAppsScriptCode(school: SchoolProfile): string {
  const safeName = (school.name || 'SMK Negeri 1 Indonesia').replace(/'/g, "\\'");
  const safeHeader = (school.institutionHeader || 'PEMERINTAH PROVINSI / DINAS PENDIDIKAN').replace(/'/g, "\\'");
  const safeNpsn = (school.npsn || '20100001').replace(/'/g, "\\'");
  const safeAddress = (school.address || 'Jl. Pendidikan No. 1').replace(/'/g, "\\'");
  const safeCity = (school.city || 'Jakarta').replace(/'/g, "\\'");
  const safeHead = (school.headmasterName || 'Kepala Sekolah').replace(/'/g, "\\'");
  const safeNip = (school.headmasterNip || '-').replace(/'/g, "\\'");
  const safeUnit = (school.letterUnitCode || 'SIK').replace(/'/g, "\\'");

  return `/**
 * ============================================================================
 * GOOGLE APPS SCRIPT BACKEND — SISTEM SURAT IZIN SISWA (SIK SEKOLAH)
 * Database: Google Sheets (Otomatis membuat 4 tab: Users, Siswa, SuratIzin, ProfilSekolah)
 * ============================================================================
 * Mendukung 2 mode sekaligus:
 * A. Sebagai API Database untuk Web App ini (?action=bootstrap / doPost syncAll)
 * B. Sebagai Aplikasi Web Standalone di Google Apps Script (tambahkan file Index.html)
 * ============================================================================
 */

const SHEET_NAMES = {
  USERS: 'Users',
  SISWA: 'Siswa',
  SURAT: 'SuratIzin',
  PROFIL: 'ProfilSekolah',
};

function setupDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  ensureSheet(ss, SHEET_NAMES.USERS, [
    'id', 'name', 'username', 'role', 'active', 'createdAt', 'passwordHash'
  ]);

  ensureSheet(ss, SHEET_NAMES.SISWA, [
    'id', 'nisn', 'nis', 'name', 'className', 'major', 'parentName', 'parentPhone', 'address', 'active'
  ]);

  ensureSheet(ss, SHEET_NAMES.SURAT, [
    'id', 'letterNumber', 'sequenceNumber', 'studentId', 'studentName',
    'studentNisn', 'studentClass', 'permitType', 'date', 'startTime',
    'endTime', 'reason', 'escortName', 'escortRelation', 'status',
    'createdBy', 'createdAt', 'approvedBy', 'approvedAt', 'rejectionNote'
  ]);

  const profilSheet = ensureSheet(ss, SHEET_NAMES.PROFIL, ['key', 'value']);

  if (profilSheet.getLastRow() === 1) {
    const defaults = [
      ['name', '${safeName}'],
      ['institutionHeader', '${safeHeader}'],
      ['npsn', '${safeNpsn}'],
      ['address', '${safeAddress}'],
      ['city', '${safeCity}'],
      ['headmasterName', '${safeHead}'],
      ['headmasterNip', '${safeNip}'],
      ['letterUnitCode', '${safeUnit}']
    ];
    profilSheet.getRange(2, 1, defaults.length, 2).setNumberFormat('@').setValues(defaults);
  }
}

function ensureSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#0F4C75').setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  } else {
    const existingHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    headers.forEach((h) => {
      if (existingHeaders.indexOf(h) === -1) {
        const nextCol = sheet.getLastColumn() + 1;
        sheet.getRange(1, nextCol).setValue(h).setFontWeight('bold').setBackground('#0F4C75').setFontColor('#FFFFFF');
        existingHeaders.push(h);
      }
    });
  }
  return sheet;
}

function doGet(e) {
  const action = e && e.parameter && e.parameter.action;
  if (!action) {
    try {
      return HtmlService.createHtmlOutputFromFile('Index')
        .setTitle('${safeName} — Sistem Surat Izin Siswa')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
    } catch (_err) {
      return jsonResponse({ ok: true, service: 'SIK Sekolah Google Apps Script API', hint: 'Tambahkan Index.html untuk tampilan standalone.' });
    }
  }
  if (action === 'ping') {
    return jsonResponse({ ok: true, service: 'SIK Sekolah Google Apps Script', timestamp: new Date().toISOString() });
  }
  if (action === 'bootstrap') {
    setupDatabase();
    return jsonResponse({
      ok: true,
      students: readSheetObjects(SHEET_NAMES.SISWA),
      letters: readSheetObjects(SHEET_NAMES.SURAT),
      school: readKeyValueSheet(SHEET_NAMES.PROFIL),
      users: readSheetObjects(SHEET_NAMES.USERS)
    });
  }
  return jsonResponse({ ok: false, error: 'Action tidak dikenali' });
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const action = body.action;

    if (action === 'syncAll') {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      setupDatabase();
      if (Array.isArray(body.students)) {
        overwriteSheetObjects(ss.getSheetByName(SHEET_NAMES.SISWA), body.students);
      }
      if (Array.isArray(body.letters)) {
        overwriteSheetObjects(ss.getSheetByName(SHEET_NAMES.SURAT), body.letters);
      }
      if (Array.isArray(body.users)) {
        const safeUsers = body.users.map((u) => ({
          id: u.id,
          name: u.name,
          username: u.username,
          role: u.role,
          active: u.active,
          createdAt: u.createdAt,
          passwordHash: u.passwordHash || '',
        }));
        overwriteSheetObjects(ss.getSheetByName(SHEET_NAMES.USERS), safeUsers);
      }
      if (body.school) {
        const profilSheet = ss.getSheetByName(SHEET_NAMES.PROFIL);
        const entries = [];
        Object.entries(body.school).forEach(([k, v]) => {
          const valStr = v === undefined || v === null ? '' : String(v);
          if ((k === 'logoUrl' || k === 'kopSuratUrl') && valStr.length > 40000) {
            const chunkSize = 40000;
            const totalChunks = Math.ceil(valStr.length / chunkSize);
            if (totalChunks <= 12) {
              for (let i = 0; i < totalChunks; i++) {
                entries.push(['__chunk_' + k + '_' + i, valStr.slice(i * chunkSize, (i + 1) * chunkSize)]);
              }
            }
          } else {
            entries.push([k, valStr]);
          }
        });
        if (profilSheet.getLastRow() > 1) {
          profilSheet.getRange(2, 1, profilSheet.getLastRow() - 1, 2).clearContent();
        }
        if (entries.length > 0) {
          profilSheet.getRange(2, 1, entries.length, 2).setNumberFormat('@').setValues(entries);
        }
      }
      return jsonResponse({ ok: true, syncedAt: new Date().toISOString() });
    }

    if (action === 'addLetter' && body.letter) {
      return jsonResponse(gasSaveLetter(body.letter));
    }

    if (action === 'updateLetterStatus' && body.id) {
      return jsonResponse(gasUpdateLetterStatus(body.id, body.status, body.rejectionNote, body.approvedBy));
    }

    return jsonResponse({ ok: false, error: 'Action POST tidak valid' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

/* --- Fungsi Helper google.script.run untuk Index.html Standalone --- */
function gasBootstrap() {
  setupDatabase();
  return {
    students: readSheetObjects(SHEET_NAMES.SISWA),
    letters: readSheetObjects(SHEET_NAMES.SURAT),
    school: readKeyValueSheet(SHEET_NAMES.PROFIL),
  };
}

function gasSaveLetter(letter) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.SURAT);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const row = headers.map((h) => letter[h] !== undefined ? String(letter[h]) : '');
  const nextRow = sheet.getLastRow() + 1;
  sheet.getRange(nextRow, 1, 1, headers.length).setNumberFormat('@').setValues([row]);
  return { ok: true, letter };
}

function gasUpdateLetterStatus(id, status, rejectionNote, approvedBy) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.SURAT);
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idCol = headers.indexOf('id');
  const statusCol = headers.indexOf('status');
  const approverCol = headers.indexOf('approvedBy');
  const approvedAtCol = headers.indexOf('approvedAt');
  const noteCol = headers.indexOf('rejectionNote');

  for (let r = 1; r < data.length; r++) {
    if (String(data[r][idCol]) === String(id)) {
      sheet.getRange(r + 1, statusCol + 1).setValue(status);
      if (approverCol >= 0) sheet.getRange(r + 1, approverCol + 1).setValue(approvedBy || 'Petugas');
      if (approvedAtCol >= 0) sheet.getRange(r + 1, approvedAtCol + 1).setValue(new Date().toISOString());
      if (noteCol >= 0) sheet.getRange(r + 1, noteCol + 1).setValue(rejectionNote || '');
      return { ok: true };
    }
  }
  return { ok: false, error: 'Surat tidak ditemukan' };
}

function readSheetObjects(sheetName) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
  return data.slice(1).map((row) => {
    const obj = {};
    headers.forEach((h, i) => {
      const val = row[i];
      if (val instanceof Date) {
        if (h === 'date') {
          obj[h] = Utilities.formatDate(val, tz, 'yyyy-MM-dd');
        } else if (h === 'startTime' || h === 'endTime') {
          obj[h] = Utilities.formatDate(val, tz, 'HH:mm');
        } else {
          obj[h] = val.toISOString();
        }
      } else {
        obj[h] = val;
      }
    });
    return obj;
  });
}

function readKeyValueSheet(sheetName) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return {};
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  const obj = {};
  const chunks = {};
  data.forEach(([k, v]) => {
    if (!k) return;
    const keyStr = String(k);
    const m = /^__chunk_(logoUrl|kopSuratUrl)_(\\d+)$/.exec(keyStr);
    if (m) {
      if (!chunks[m[1]]) chunks[m[1]] = [];
      chunks[m[1]][Number(m[2])] = String(v || '');
    } else {
      obj[keyStr] = v;
    }
  });
  Object.keys(chunks).forEach((field) => {
    obj[field] = chunks[field].join('');
  });
  return obj;
}

function overwriteSheetObjects(sheet, items) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).clearContent();
  }
  if (!items.length) return;
  const rows = items.map((item) => headers.map((h) => {
    const v = item[h];
    if (v === undefined || v === null) return '';
    if (typeof v === 'boolean') return v;
    return String(v);
  }));
  const range = sheet.getRange(2, 1, rows.length, headers.length);
  range.setNumberFormat('@');
  range.setValues(rows);
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
}

export function generateGasIndexHtml(school: SchoolProfile): string {
  const schoolName = (school.name || 'SMK Negeri 1 Nusantara')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${schoolName} — Portal Surat Izin Siswa</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; background: #f8fafc; color: #0f172a; }
    header { background: #0F4C75; color: #fff; padding: 16px 24px; display: flex; justify-content: space-between; align-items: center; }
    main { max-width: 1080px; margin: 24px auto; padding: 0 16px; display: grid; gap: 20px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; }
    label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 4px; }
    input, select, textarea { width: 100%; box-sizing: border-box; padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 6px; margin-bottom: 12px; font-size: 14px; }
    button { background: #0F4C75; color: #fff; border: 0; border-radius: 6px; padding: 9px 14px; font-weight: 600; cursor: pointer; }
    button.secondary { background: #fff; color: #0F4C75; border: 1px solid #cbd5e1; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 10px; border-bottom: 1px solid #e2e8f0; }
    .mono { font-family: ui-monospace, monospace; }
  </style>
</head>
<body>
  <header>
    <div>
      <strong>${schoolName}</strong>
      <div style="font-size:12px;opacity:.85">Portal Surat Izin Siswa · Google Apps Script</div>
    </div>
    <button class="secondary" onclick="loadData()">Muat Ulang Sheet</button>
  </header>
  <main>
    <section class="card">
      <h2 style="margin-top:0">Buat Surat Izin Baru</h2>
      <form onsubmit="submitLetter(event)">
        <label>Pilih Siswa</label>
        <select id="stuSelect" required></select>
        <label>Jenis Izin</label>
        <select id="permitType">
          <option value="SIK">Surat Izin Keluar (SIK)</option>
          <option value="Sakit">Izin Sakit</option>
          <option value="Izin Keluarga">Izin Keperluan Keluarga</option>
          <option value="Dispensasi">Dispensasi Kegiatan</option>
        </select>
        <label>Tanggal &amp; Jam Keluar</label>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <input id="permitDate" type="date" required />
          <input id="startTime" type="time" value="09:00" required />
        </div>
        <label>Alasan Izin</label>
        <textarea id="reason" rows="2" required placeholder="Keterangan keperluan izin..."></textarea>
        <button type="submit">Simpan ke Google Sheet</button>
      </form>
    </section>
    <section class="card">
      <h2 style="margin-top:0">Daftar Surat Izin &amp; Persetujuan SIK</h2>
      <table>
        <thead>
          <tr><th>Nomor Surat</th><th>Siswa</th><th>Jenis</th><th>Status</th><th>Aksi</th></tr>
        </thead>
        <tbody id="lettersBody"></tbody>
      </table>
    </section>
  </main>
  <script>
    let STATE = { students: [], letters: [], school: {} };
    document.getElementById('permitDate').value = new Date().toISOString().slice(0, 10);

    function loadData() {
      google.script.run.withSuccessHandler(function(res) {
        STATE = res;
        render();
      }).gasBootstrap();
    }

    function render() {
      const sel = document.getElementById('stuSelect');
      sel.innerHTML = '';
      STATE.students.forEach(function(s) {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = s.name + ' (' + s.className + ')';
        sel.appendChild(opt);
      });

      const tbody = document.getElementById('lettersBody');
      tbody.innerHTML = '';
      STATE.letters.forEach(function(l) {
        const tr = document.createElement('tr');
        const tdNum = document.createElement('td'); tdNum.className = 'mono'; tdNum.textContent = l.letterNumber;
        const tdStu = document.createElement('td'); tdStu.textContent = l.studentName + ' (' + l.studentClass + ')';
        const tdType = document.createElement('td'); tdType.textContent = l.permitType;
        const tdSt = document.createElement('td'); tdSt.textContent = l.status;
        const tdAct = document.createElement('td');
        if (l.status === 'Menunggu') {
          const btn = document.createElement('button');
          btn.textContent = 'Setujui SIK';
          btn.onclick = function() {
            google.script.run.withSuccessHandler(loadData).gasUpdateLetterStatus(l.id, 'Disetujui', '', 'Guru Piket');
          };
          tdAct.appendChild(btn);
        }
        tr.append(tdNum, tdStu, tdType, tdSt, tdAct);
        tbody.appendChild(tr);
      });
    }

    function submitLetter(e) {
      e.preventDefault();
      const stu = STATE.students.find(function(s) { return s.id === document.getElementById('stuSelect').value; });
      if (!stu) return alert('Isi data siswa di tab Siswa terlebih dahulu.');
      const seq = STATE.letters.length + 1;
      const dateStr = document.getElementById('permitDate').value;
      const unit = STATE.school.letterUnitCode ? '-' + STATE.school.letterUnitCode : '';
      const num = String(seq).padStart(3, '0') + '/' + document.getElementById('permitType').value + unit + '/' + dateStr.slice(0, 4);
      const payload = {
        id: 'let-' + Date.now(),
        letterNumber: num,
        sequenceNumber: seq,
        studentId: stu.id,
        studentName: stu.name,
        studentNisn: stu.nisn,
        studentClass: stu.className,
        permitType: document.getElementById('permitType').value,
        date: dateStr,
        startTime: document.getElementById('startTime').value,
        endTime: 'Selesai',
        reason: document.getElementById('reason').value,
        escortName: stu.parentName || '-',
        escortRelation: 'Orang Tua / Wali',
        status: 'Menunggu',
        createdBy: 'Petugas GAS',
        createdAt: new Date().toISOString()
      };
      google.script.run.withSuccessHandler(function() {
        document.getElementById('reason').value = '';
        loadData();
      }).gasSaveLetter(payload);
    }

    loadData();
  </script>
</body>
</html>`;
}
