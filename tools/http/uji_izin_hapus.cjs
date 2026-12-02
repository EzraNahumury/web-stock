/* Hak menghapus, per akun dan per menu (migrasi 026 + 027).
 *
 * Sampai sekarang penghapusan terkunci pada peran admin, di seluruh menu
 * sekaligus. Yang diuji di sini bukan "tombolnya muncul" — layar hanya
 * merapikan tampilan — tapi apa yang diterima dan ditolak SERVER, karena
 * permintaan bisa dikirim langsung ke endpointnya tanpa melewati layar.
 *
 * Yang paling penting dibuktikan, berurutan dari yang paling berbahaya bila
 * salah:
 *   - akun yang belum diberi apa pun TIDAK berubah perilakunya oleh migrasi;
 *   - hak di satu menu TIDAK bocor ke menu lain;
 *   - mencabut akses menu ikut mencabut hak hapusnya;
 *   - peran "hanya baca" tetap tidak menghapus apa pun walau kolomnya terisi;
 *   - catatan penghapusan log tidak bisa dihapus oleh yang bukan admin.
 */
const { execFileSync } = require('child_process');
const B = process.env.UJI_BASE || 'http://127.0.0.1:8099';

function php(kode) {
  return execFileSync('php', ['-r', kode], { cwd: 'C:/web-stock', encoding: 'utf8' }).trim();
}
const nilai = (sql) => php("require 'includes/db.php'; echo (string)dbValue(\"" + sql + "\");");

async function login(user, pass) {
  let r = await fetch(B + '/login.php');
  let kuki = (r.headers.getSetCookie() || []).map(c => c.split(';')[0]);
  const csrf = ((await r.text()).match(/name="_csrf" value="([^"]+)"/) || [])[1];
  r = await fetch(B + '/login.php', {
    method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: kuki.join('; ') },
    body: new URLSearchParams({ username: user, password: pass, _csrf: csrf })
  });
  const baru = (r.headers.getSetCookie() || []).map(c => c.split(';')[0]);
  if (baru.length) { kuki = baru; }
  const cookie = kuki.join('; ');
  const html = await (await fetch(B + '/index.php', { headers: { Cookie: cookie } })).text();
  return { cookie, token: (html.match(/window\.CSRF_TOKEN = "([^"]+)"/) || [])[1] };
}
async function get(s, path) {
  const res = await fetch(B + '/api/' + path, { headers: { Cookie: s.cookie } });
  const t = await res.text();
  let j = null; try { j = JSON.parse(t); } catch (e) {}
  return { status: res.status, body: j, teks: t.slice(0, 300) };
}
async function post(s, path, body) {
  const res = await fetch(B + '/api/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: s.cookie },
    body: JSON.stringify(Object.assign({ _csrf: s.token }, body))
  });
  const t = await res.text();
  let j = null; try { j = JSON.parse(t); } catch (e) {}
  return { status: res.status, body: j, teks: t.slice(0, 400) };
}

let gagal = 0;
function cek(label, dapat, harap) {
  const ok = JSON.stringify(dapat) === JSON.stringify(harap);
  console.log((ok ? '  OK    ' : '  GAGAL ') + label.padEnd(62)
    + (ok ? JSON.stringify(dapat).slice(0, 60) : 'dapat ' + JSON.stringify(dapat) + ', harap ' + JSON.stringify(harap)));
  if (!ok) { gagal++; }
}

const TANDA = 'UJIHAPUS';
const AKUN  = 'ujihapus_op';
const SANDI = 'RahasiaUji2026';

(async () => {
  const A = await login('admin', 'admin123');
  if (!A.token) { console.log('Gagal masuk ke ' + B); process.exit(1); }

  const brg = JSON.parse(php(
    "require 'includes/db.php'; echo json_encode(dbOne(\"SELECT id, barcode, nama FROM master_barang"
    + " WHERE deleted_at IS NULL AND barcode <> '' ORDER BY id LIMIT 1\"));"));

  // Stok disiapkan supaya penghapusan barang keluar punya sesuatu untuk digeser.
  php("require 'includes/db.php'; db()->prepare('INSERT INTO barang_masuk"
    + " (tanggal, master_id, barcode, nama, jumlah, keterangan) VALUES (?,?,?,?,?,?)')"
    + "->execute([date('Y-m-d'), " + brg.id + ", '" + brg.barcode + "', '" + TANDA + "', 500, '" + TANDA + "']); echo 'ok';");

  const buatKeluar = async () => (await post(A, 'keluar/create.php', {
    tanggal: '2026-12-03', barcode: brg.barcode, nama: brg.nama, jumlah: 1,
    keterangan: 'Pesanan MP', no_pesanan: TANDA
  })).body.id;

  /* ================================================================== */
  console.log('\n=== 1. migrasi tidak mengubah akun yang sudah ada ===');
  /* Ini yang paling mudah salah: menambah kolom izin baru lalu, tanpa
     disadari, memberi semua operator hak yang dulu tidak dimilikinya. */

  let r = await post(A, 'pengguna/save.php', {
    id: 0, username: AKUN, nama_lengkap: 'Operator Uji', role: 'operator',
    aktif: true, password: SANDI, akses: ['keluar', 'master', 'retur', 'aktivitas']
  });
  cek('akun operator dibuat tanpa hak hapus', r.status, 200);
  const uid = Number(nilai("SELECT id FROM users WHERE username = '" + AKUN + "'"));

  const O = await login(AKUN, SANDI);
  cek('operator bisa masuk', !!O.token, true);

  const idKeluar = await buatKeluar();
  r = await post(O, 'keluar/delete.php', { id: idKeluar });
  cek('operator baru TIDAK bisa menghapus barang keluar', r.status, 403);
  cek('barisnya memang masih ada',
      nilai("SELECT COUNT(*) FROM barang_keluar WHERE id = " + idKeluar + " AND deleted_at IS NULL"), '1');

  /* ================================================================== */
  console.log('\n=== 2. hak satu menu tidak bocor ke menu lain ===');
  /* Inti dari "per menu". Kalau gagal di sini, fiturnya sama saja dengan
     mengangkat orangnya jadi admin — yang justru ingin dihindari. */

  r = await post(A, 'pengguna/save.php', {
    id: uid, username: AKUN, nama_lengkap: 'Operator Uji', role: 'operator',
    aktif: true, password: '', akses: ['keluar', 'master', 'retur', 'aktivitas'],
    hapus: ['keluar']
  });
  cek('admin memberi hak hapus hanya untuk Barang keluar', r.status, 200);

  const O2 = await login(AKUN, SANDI);
  const stokSebelum = Number(nilai("SELECT COALESCE(SUM(jumlah),0) FROM barang_keluar"
    + " WHERE master_id = " + brg.id + " AND deleted_at IS NULL"));

  r = await post(O2, 'keluar/delete.php', { id: idKeluar });
  cek('kini BISA menghapus barang keluar', r.status, 200);
  cek('stoknya benar-benar bergeser balik',
      Number(nilai("SELECT COALESCE(SUM(jumlah),0) FROM barang_keluar"
        + " WHERE master_id = " + brg.id + " AND deleted_at IS NULL")),
      stokSebelum - 1);

  r = await post(O2, 'master/delete.php', { id: brg.id });
  cek('TIDAK bocor ke master barang', r.status, 403);
  cek('barang masternya utuh',
      nilai("SELECT COUNT(*) FROM master_barang WHERE id = " + brg.id + " AND deleted_at IS NULL"), '1');

  r = await post(O2, 'aktivitas/delete.php', { dari: '2026-12-01', sampai: '2026-12-31' });
  cek('TIDAK bocor ke log aktivitas', r.status, 403);

  /* ================================================================== */
  console.log('\n=== 3. mencabut akses menu ikut mencabut hak hapusnya ===');
  /* Dua kolom terpisah, jadi mudah sekali tertinggal: admin mencabut menunya
     dan mengira selesai, padahal centang hapusnya masih tersimpan. */

  await post(A, 'pengguna/save.php', {
    id: uid, username: AKUN, nama_lengkap: 'Operator Uji', role: 'operator',
    aktif: true, password: '', akses: ['master', 'retur', 'aktivitas'],
    hapus: ['keluar']
  });
  const O3 = await login(AKUN, SANDI);
  const idKeluar2 = await buatKeluar();
  r = await post(O3, 'keluar/delete.php', { id: idKeluar2 });
  cek('menu dicabut -> hak hapusnya ikut mati', r.status, 403);
  cek('alasan yang disebut adalah menunya, bukan hak hapusnya',
      /tidak punya akses ke menu/.test(r.body && r.body.error || ''), true);

  /* ================================================================== */
  console.log('\n=== 4. peran "hanya baca" tetap tidak menghapus apa pun ===');
  await post(A, 'pengguna/save.php', {
    id: uid, username: AKUN, nama_lengkap: 'Operator Uji', role: 'viewer',
    aktif: true, password: '', akses: ['keluar', 'master', 'retur', 'aktivitas'],
    hapus: ['keluar', 'master', 'retur', 'aktivitas']
  });
  const V = await login(AKUN, SANDI);
  r = await post(V, 'keluar/delete.php', { id: idKeluar2 });
  cek('viewer ditolak walau seluruh menu dicentang hapus', r.status, 403);
  cek('kolomnya memang tidak disimpan untuk viewer',
      nilai("SELECT COALESCE(hapus,'null') FROM users WHERE id = " + uid), 'null');

  /* ================================================================== */
  console.log('\n=== 5. hapus log aktivitas ===');
  await post(A, 'pengguna/save.php', {
    id: uid, username: AKUN, nama_lengkap: 'Operator Uji', role: 'operator',
    aktif: true, password: '', akses: ['keluar', 'master', 'retur', 'aktivitas'],
    hapus: ['aktivitas']
  });
  const L = await login(AKUN, SANDI);

  // Beberapa baris log dengan tanggal yang dikarang, supaya rentangnya pasti
  // hanya mengenai baris uji ini dan bukan aktivitas sungguhan hari ini.
  php("require 'includes/db.php'; $st = db()->prepare('INSERT INTO activity_log"
    + " (user_id, aksi, entitas, detail, ip, created_at) VALUES (?,?,?,?,?,?)');"
    + " for ($i = 0; $i < 5; $i++) { $st->execute([null, 'update', 'opname',"
    + " '{\"t\":\"" + TANDA + "\"}', '127.0.0.1', '2019-07-01 10:0' . $i . ':00']); }"
    + " echo 'ok';");

  let d = await get(L, 'aktivitas/list.php?dari=2019-07-01&sampai=2019-07-01');
  cek('lima baris uji terlihat', d.body.total, 5);

  console.log('\n--- rentang: tanpa konfirmasi tidak menghapus apa pun ---');
  r = await post(L, 'aktivitas/delete.php', { dari: '2019-07-01', sampai: '2019-07-01' });
  cek('dilaporkan jumlahnya lebih dulu', r.body && r.body.jumlah, 5);
  cek('ditandai perlu konfirmasi', r.body && r.body.konfirmasi_perlu, true);
  cek('dan memang belum ada yang terhapus',
      nilai("SELECT COUNT(*) FROM activity_log WHERE created_at LIKE '2019-07-01%' AND deleted_at IS NULL"), '5');

  console.log('\n--- dengan konfirmasi ---');
  r = await post(L, 'aktivitas/delete.php',
                 { dari: '2019-07-01', sampai: '2019-07-01', konfirmasi: true });
  cek('lima baris dihapus', r.body && r.body.jumlah, 5);
  cek('hilang dari daftar',
      (await get(L, 'aktivitas/list.php?dari=2019-07-01&sampai=2019-07-01')).body.total, 0);
  cek('tapi datanya masih ada di tabel — soft delete',
      nilai("SELECT COUNT(*) FROM activity_log WHERE created_at LIKE '2019-07-01%'"), '5');

  const pdf = await fetch(B + '/api/export/pdf.php?jenis=aktivitas&dari=2019-07-01&sampai=2019-07-01',
                          { headers: { Cookie: L.cookie } });
  const teksPdf = Buffer.from(await pdf.arrayBuffer()).toString('latin1');
  cek('dan tidak ikut tercetak di PDF', teksPdf.indexOf(TANDA), -1);

  /* ================================================================== */
  console.log('\n=== 6. jejak penghapusan tidak bisa ikut dihapus operator ===');
  /* Tanpa ini satu akun bisa menghapus jejak, lalu menghapus jejak
     penghapusannya, dan log berhenti berarti apa-apa. */
  const idJejak = Number(nilai("SELECT id FROM activity_log WHERE entitas = 'aktivitas'"
    + " AND deleted_at IS NULL ORDER BY id DESC LIMIT 1"));
  cek('penghapusan tadi memang tercatat', idJejak > 0, true);

  r = await post(L, 'aktivitas/delete.php', { id: idJejak });
  cek('operator ditolak menghapus catatan penghapusan', r.status, 403);

  /* Lewat rentang pun tidak bisa: barisnya disaring keluar, bukan ikut tersapu.
     Tanggalnya ditanyakan ke DATABASE, bukan ke Date() di sini dan bukan ke
     date() di PHP polos. Keduanya menjawab UTC — yang di pagi hari waktu
     Indonesia masih tanggal kemarin — sedangkan created_at ditulis oleh
     database dengan zona waktunya sendiri. Meleset satu hari membuat
     rentangnya tidak mengenai apa pun dan penegasannya berakhir 0 == 0:
     lolos tanpa menguji apa pun. Yang menulis tanggalnya, itu yang ditanya. */
  const hariIni = nilai('SELECT CURDATE()');
  const jejakSQL = "SELECT COUNT(*) FROM activity_log WHERE entitas = 'aktivitas'"
    + " AND deleted_at IS NULL AND DATE(created_at) = '" + hariIni + "'";

  cek('ada jejak hari ini yang bisa tersapu', Number(nilai(jejakSQL)) > 0, true);

  r = await post(L, 'aktivitas/delete.php', { dari: hariIni, sampai: hariIni });
  if (r.body && r.body.konfirmasi_perlu) {
    await post(L, 'aktivitas/delete.php', { dari: hariIni, sampai: hariIni, konfirmasi: true });
  }
  /* Ditegaskan pada BARISNYA, bukan pada jumlahnya: sapuan itu sendiri
     mencatat jejak baru, jadi jumlahnya memang naik. Yang harus dibuktikan
     adalah baris jejak yang tadi tetap hidup. */
  cek('sapuan rentang pun melewatinya',
      nilai("SELECT COUNT(*) FROM activity_log WHERE id = " + idJejak
            + " AND deleted_at IS NULL"), '1');

  r = await post(A, 'aktivitas/delete.php', { id: idJejak });
  cek('admin tetap bisa', r.status, 200);

  /* ================================================================== */
  console.log('\n=== 7. admin tidak terpengaruh sama sekali ===');
  const idKeluar3 = await buatKeluar();
  r = await post(A, 'master/delete.php', { id: 0 });
  cek('admin tetap sampai ke endpoint hapus master (ditolak karena id, bukan izin)',
      r.status !== 403, true);
  r = await post(A, 'keluar/delete.php', { id: idKeluar3 });
  cek('admin tetap bisa menghapus barang keluar', r.status, 200);

  /* ================================================================== */
  console.log('\n=== Kembalikan keadaan semula ===');
  php("require 'includes/db.php';"
    + " db()->exec(\"DELETE FROM barang_keluar WHERE no_pesanan = '" + TANDA + "'\");"
    + " db()->exec(\"DELETE FROM barang_masuk WHERE keterangan = '" + TANDA + "'\");"
    + " db()->exec(\"DELETE FROM activity_log WHERE created_at LIKE '2019-07-01%'\");"
    + " db()->exec(\"DELETE FROM activity_log WHERE entitas IN ('aktivitas','pengguna','keluar','masuk','master')\");"
    + " db()->exec(\"DELETE FROM users WHERE username = '" + AKUN + "'\");"
    + " echo 'ok';");
  cek('akun uji terhapus', nilai("SELECT COUNT(*) FROM users WHERE username = '" + AKUN + "'"), '0');
  cek('baris uji terhapus',
      nilai("SELECT COUNT(*) FROM barang_keluar WHERE no_pesanan = '" + TANDA + "'"), '0');

  console.log(gagal ? '\nADA ' + gagal + ' YANG GAGAL' : '\nSEMUA LOLOS');
  process.exit(gagal ? 1 : 0);
})();
