/* Dua gudang dalam satu aplikasi: datanya tidak boleh bocor (migrasi 028-040).
 *
 * Ini bukan uji "tombol pemilih gudang muncul". Yang diuji adalah apa yang
 * dijawab SERVER, karena permintaan bisa dikirim langsung ke endpointnya
 * tanpa melewati layar — dan karena bentuk kegagalan di sini sangat jahat:
 * query yang lupa disaring tidak melempar galat apa pun, ia hanya
 * mengembalikan baris gudang lain, dan angkanya baru ketahuan salah berbulan
 * kemudian saat stok opname.
 *
 * Urutan dari yang paling berbahaya bila salah:
 *   1. migrasi tidak mengubah apa pun untuk gudang yang sudah berjalan;
 *   2. transaksi gudang A tidak terlihat dan tidak terhitung di gudang B;
 *   3. stok awal dan ambang minimal berdiri sendiri per gudang;
 *   4. baris gudang lain tidak bisa disentuh lewat tebak-id;
 *   5. log aktivitas terpisah;
 *   6. opname terpisah, dan koreksinya mendarat di gudang yang benar;
 *   7. akun tanpa hak gudang kedua tidak bisa berpindah ke sana;
 *   8. katalog memang BERSAMA — barang baru muncul di dua gudang.
 */
const { execFileSync } = require('child_process');
const B = process.env.UJI_BASE || 'http://127.0.0.1:8099';

function php(kode) {
  return execFileSync('php', ['-r', kode], { cwd: 'C:/web-stock', encoding: 'utf8' }).trim();
}
const nilai = (sql) => php("require 'includes/db.php'; echo (string)dbValue(\"" + sql + "\");");
const exec  = (sql) => php("require 'includes/db.php'; dbExec(\"" + sql + "\"); echo 'ok';");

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
  console.log((ok ? '  OK    ' : '  GAGAL ') + label.padEnd(64)
    + (ok ? JSON.stringify(dapat).slice(0, 55) : 'dapat ' + JSON.stringify(dapat) + ', harap ' + JSON.stringify(harap)));
  if (!ok) { gagal++; }
}

const TANDA = 'UJIGUDANG';
const AKUN  = 'ujigudang_op';
const SANDI = 'RahasiaUji2026';
const AVA   = 1;
const SOLO  = 2;

// Dipakai untuk membersihkan di akhir, apa pun yang terjadi.
const bersihkan = () => {
  php("require 'includes/db.php';"
    + " foreach (['barang_masuk','barang_keluar','retur','pertukaran_barang','deadstok'] as $t) {"
    + "   dbExec(\"DELETE FROM $t WHERE keterangan LIKE '" + TANDA + "%' OR nama LIKE '" + TANDA + "%\\\"\"); }"
    + " echo '';");
};

(async () => {
  const A = await login('admin', 'admin123');
  if (!A.token) { console.log('Gagal masuk ke ' + B); process.exit(1); }

  const pindah = async (s, id) => (await post(s, 'gudang/pilih.php', { gudang_id: id }));

  const brg = JSON.parse(php(
    "require 'includes/db.php'; echo json_encode(dbOne(\"SELECT id, barcode, nama FROM master_barang"
    + " WHERE deleted_at IS NULL AND barcode <> '' ORDER BY id LIMIT 1\"));"));

  /* ================================================================== */
  console.log('\n=== 1. migrasi tidak mengubah gudang yang sudah berjalan ===');
  /* Paling mudah salah: menambah dimensi gudang lalu, tanpa disadari,
     memindahkan atau menyembunyikan data yang sudah ada bertahun-tahun. */

  cek('seluruh barang_masuk lama milik gudang 1',
      nilai('SELECT COUNT(*) FROM barang_masuk WHERE gudang_id <> 1'), '0');
  cek('seluruh barang_keluar lama milik gudang 1',
      nilai('SELECT COUNT(*) FROM barang_keluar WHERE gudang_id <> 1'), '0');
  cek('seluruh log lama milik gudang 1',
      nilai('SELECT COUNT(*) FROM activity_log WHERE gudang_id <> 1'), '0');
  cek('stok awal AVA utuh (tidak ada yang hilang saat pindah tabel)',
      nilai('SELECT COUNT(*) FROM gudang_barang WHERE gudang_id = 1'),
      nilai('SELECT COUNT(*) FROM master_barang'));
  cek('gudang Solo lahir kosong',
      nilai('SELECT COUNT(*) FROM gudang_barang WHERE gudang_id = 2'), '0');
  cek('admin masuk ke gudang 1 secara bawaan',
      (await get(A, 'gudang/list.php')).body.aktif.id, AVA);

  /* ================================================================== */
  console.log('\n=== 2. transaksi tidak bocor antar gudang ===');

  await pindah(A, AVA);
  const masukAva = await post(A, 'masuk/create.php', {
    tanggal: '2026-12-10', barcode: brg.barcode, nama: brg.nama,
    jumlah: 700, keterangan: 'Barang Baru'
  });
  cek('catat masuk 700 di AVA', masukAva.status, 200);

  await pindah(A, SOLO);
  const masukSolo = await post(A, 'masuk/create.php', {
    tanggal: '2026-12-10', barcode: brg.barcode, nama: brg.nama,
    jumlah: 11, keterangan: 'Barang Baru'
  });
  cek('catat masuk 11 di Solo', masukSolo.status, 200);

  const idAva  = masukAva.body.id;
  const idSolo = masukSolo.body.id;

  cek('baris AVA tersimpan dengan gudang_id 1',
      nilai('SELECT gudang_id FROM barang_masuk WHERE id = ' + idAva), '1');
  cek('baris Solo tersimpan dengan gudang_id 2',
      nilai('SELECT gudang_id FROM barang_masuk WHERE id = ' + idSolo), '2');

  // Daftar: baris gudang lain tidak boleh muncul sama sekali.
  const daftarSolo = await get(A, 'masuk/list.php?q=' + brg.barcode);
  cek('daftar masuk di Solo tidak memuat baris AVA',
      daftarSolo.body.rows.filter(r => r.id === idAva).length, 0);
  cek('daftar masuk di Solo memuat barisnya sendiri',
      daftarSolo.body.rows.filter(r => r.id === idSolo).length, 1);

  await pindah(A, AVA);
  const daftarAva = await get(A, 'masuk/list.php?q=' + brg.barcode);
  cek('daftar masuk di AVA tidak memuat baris Solo',
      daftarAva.body.rows.filter(r => r.id === idSolo).length, 0);

  /* ================================================================== */
  console.log('\n=== 3. stok dihitung per gudang, bukan digabung ===');
  /* Ini jantungnya. Kalau agregat lupa disaring, stok Solo akan memuat
     seluruh mutasi AVA — dan angkanya tetap tampak masuk akal. */

  const stokDi = async (g) => {
    await pindah(A, g);
    const r = await get(A, 'dashboard/stats.php?q=' + brg.barcode);
    const baris = r.body.rows.find(x => x.id === brg.id);
    return baris ? baris.stok_akhir : null;
  };

  const sAva  = await stokDi(AVA);
  const sSolo = await stokDi(SOLO);

  // Solo lahir tanpa stok awal dan hanya menerima 11 unit.
  cek('stok barang ini di Solo = persis yang dicatat di Solo', sSolo, 11);
  cek('stok AVA jauh lebih besar (punya stok awal + riwayatnya)', sAva > 700, true);
  cek('stok dua gudang tidak sama', sAva === sSolo, false);

  // Angka yang sama lewat jalur lain: menu Riwayat.
  await pindah(A, SOLO);
  const riwSolo = await get(A, 'riwayat/list.php?q=' + brg.barcode);
  const rowSolo = riwSolo.body.rows.find(x => x.master_id === brg.id);
  cek('Riwayat Solo: stok awal nol', rowSolo.stok_awal, 0);
  cek('Riwayat Solo: masuk hanya 11', rowSolo.masuk, 11);
  cek('Riwayat Solo: stok akhir cocok dengan dashboard', rowSolo.stok_akhir, sSolo);

  /* ================================================================== */
  console.log('\n=== 4. stok awal & ambang minimal berdiri sendiri ===');

  await pindah(A, SOLO);
  let r = await post(A, 'minimal/save.php', { id: brg.id, stok_minimal: 77 });
  cek('setel ambang 77 di Solo', r.status, 200);

  const ambangDi = async (g) => {
    await pindah(A, g);
    const d = await get(A, 'minimal/list.php?q=' + brg.barcode);
    const b = d.body.rows.find(x => x.id === brg.id);
    return b ? b.stok_minimal : null;
  };
  cek('ambang di Solo = 77', await ambangDi(SOLO), 77);
  cek('ambang di AVA TIDAK ikut berubah', (await ambangDi(AVA)) === 77, false);
  cek('baris ambang Solo benar-benar tersimpan terpisah',
      nilai('SELECT stok_minimal FROM gudang_barang WHERE gudang_id = 2 AND master_id = ' + brg.id), '77');
  cek('stok awal Solo tetap nol walau ambangnya diisi',
      nilai('SELECT stok_awal FROM gudang_barang WHERE gudang_id = 2 AND master_id = ' + brg.id), '0');

  /* ================================================================== */
  console.log('\n=== 5. baris gudang lain tidak bisa disentuh lewat id ===');
  /* Nomor baris dikirim dari permintaan. Tanpa penyaring gudang di jalur
     ambil-lewat-id, menebak nomor saja sudah cukup untuk menghapus atau
     menggeser stok gudang sebelah. */

  await pindah(A, SOLO);
  r = await post(A, 'masuk/delete.php', { id: idAva });
  cek('hapus baris AVA dari dalam Solo ditolak', r.status, 404);
  cek('barisnya memang masih hidup',
      nilai('SELECT COUNT(*) FROM barang_masuk WHERE id = ' + idAva + ' AND deleted_at IS NULL'), '1');

  r = await post(A, 'masuk/delete.php', { id: idSolo });
  cek('hapus barisnya sendiri tetap boleh', r.status, 200);

  /* ================================================================== */
  console.log('\n=== 6. log aktivitas terpisah ===');

  const logSolo = await get(A, 'aktivitas/list.php?q=');
  const adaAva  = logSolo.body.rows.filter(x => x.gudang_id && x.gudang_id !== SOLO).length;
  cek('log yang tampil di Solo tidak memuat baris gudang lain', adaAva, 0);
  cek('jumlah log Solo < jumlah log AVA (AVA punya riwayat panjang)',
      Number(nilai('SELECT COUNT(*) FROM activity_log WHERE gudang_id = 2 AND deleted_at IS NULL'))
        < Number(nilai('SELECT COUNT(*) FROM activity_log WHERE gudang_id = 1 AND deleted_at IS NULL')),
      true);

  // Baris log AVA tidak boleh bisa dihapus dari dalam Solo.
  const idLogAva = nilai('SELECT id FROM activity_log WHERE gudang_id = 1'
    + " AND deleted_at IS NULL ORDER BY id DESC LIMIT 1");
  r = await post(A, 'aktivitas/delete.php', { id: Number(idLogAva) });
  cek('hapus log AVA dari dalam Solo ditolak', r.status, 404);
  cek('log AVA itu masih utuh',
      nilai('SELECT COUNT(*) FROM activity_log WHERE id = ' + idLogAva + ' AND deleted_at IS NULL'), '1');

  /* ================================================================== */
  console.log('\n=== 7. opname terpisah, koreksinya mendarat di gudang benar ===');

  await pindah(A, SOLO);
  r = await post(A, 'opname/save.php', {
    nama: TANDA + ' SOLO', periode: 'DESEMBER 2026',
    tanggal: '2026-12-15', kategori: '', status: 'berjalan'
  });
  cek('buat sesi opname di Solo', r.status, 200);
  const sesiSolo = r.body.id;
  cek('sesinya milik gudang 2',
      nilai('SELECT gudang_id FROM opname_sesi WHERE id = ' + sesiSolo), '2');

  await pindah(A, AVA);
  const daftarOpAva = await get(A, 'opname/list.php');
  cek('sesi Solo tidak terlihat dari AVA',
      daftarOpAva.body.rows.filter(x => x.id === sesiSolo).length, 0);
  r = await get(A, 'opname/detail.php?id=' + sesiSolo);
  cek('detail sesi Solo ditolak dari AVA', r.status, 404);

  // Penyesuaian stok: barisnya harus lahir di gudang 2, bukan di gudang aktif.
  await pindah(A, SOLO);
  const itemSolo = JSON.parse(php(
    "require 'includes/db.php'; echo json_encode(dbOne('SELECT id FROM opname_item"
    + " WHERE sesi_id = " + sesiSolo + " AND master_id = " + brg.id + " LIMIT 1'));"));
  const koreksiDiG1 = () => nilai(
    "SELECT (SELECT COUNT(*) FROM barang_masuk  WHERE gudang_id = 1"
    + " AND keterangan = 'Penyesuaian Opname' AND master_id = " + brg.id
    + " AND tanggal = CURDATE() AND deleted_at IS NULL)"
    + " + (SELECT COUNT(*) FROM barang_keluar WHERE gudang_id = 1"
    + " AND keterangan = 'Penyesuaian Opname' AND master_id = " + brg.id
    + " AND tanggal = CURDATE() AND deleted_at IS NULL)");
  const koreksiG1Awal = koreksiDiG1();

  if (itemSolo && itemSolo.id) {
    r = await post(A, 'opname/item.php', {
      id: Number(itemSolo.id), stok_hitung: 3, penyesuaian: 'Stok Disesuaikan'
    });
    cek('sesuaikan satu baris opname Solo', r.status, 200);
    /* Arahnya sengaja TIDAK dipaku ke masuk atau keluar. Stok sistem Solo
       bergantung pada apa yang masih hidup saat sesi dibuat — bagian 5 di
       atas sudah menghapus satu barisnya — jadi koreksinya bisa menambah
       atau mengurangi. Yang diuji di sini bukan arahnya, melainkan GUDANG
       tempat baris koreksinya mendarat. Versi pertama uji ini memaku arahnya
       ke barang_keluar dan gagal; yang keliru penegasannya, bukan aplikasinya. */
    const koreksiDi = (g) => nilai(
      "SELECT (SELECT COUNT(*) FROM barang_masuk  WHERE gudang_id = " + g
      + " AND keterangan = 'Penyesuaian Opname' AND master_id = " + brg.id
      + " AND tanggal = CURDATE() AND deleted_at IS NULL)"
      + " + (SELECT COUNT(*) FROM barang_keluar WHERE gudang_id = " + g
      + " AND keterangan = 'Penyesuaian Opname' AND master_id = " + brg.id
      + " AND tanggal = CURDATE() AND deleted_at IS NULL)");
    cek('baris koreksinya lahir di gudang 2', koreksiDi(2), '1');
    /* Dibandingkan dengan hitungan SEBELUM penyesuaian, bukan dengan nol.
       Suite opname lain berjalan lebih dulu di baterai yang sama dan sah
       meninggalkan koreksi bertanggal hari ini di gudang 1 untuk barang yang
       sama. Menuntut nol di sini membuat uji ini gagal karena pekerjaan
       suite lain, bukan karena ada yang bocor. */
    cek('koreksi Solo tidak menambah apa pun di gudang 1', koreksiDi(1), koreksiG1Awal);
    cek('stok Solo sesudah dikoreksi = hitungan fisiknya', await stokDi(SOLO), 3);
  }

  /* ================================================================== */
  console.log('\n=== 8. akun tanpa hak gudang kedua tidak bisa ke sana ===');

  await pindah(A, AVA);
  r = await post(A, 'pengguna/save.php', {
    username: AKUN, nama_lengkap: 'Uji Gudang', role: 'operator',
    aktif: 1, password: SANDI, akses: ['dashboard', 'masuk', 'keluar']
  });
  cek('buat operator tanpa hak gudang', r.status, 200);
  const idOp = r.body.id;

  let O = await login(AKUN, SANDI);
  cek('operator baru mendarat di gudang bawaan',
      (await get(O, 'gudang/list.php')).body.aktif.id, AVA);
  cek('daftar gudang yang bisa dibukanya hanya satu',
      (await get(O, 'gudang/list.php')).body.rows.length, 1);
  r = await pindah(O, SOLO);
  cek('pindah ke Solo ditolak', r.status, 403);
  cek('masih di AVA sesudah ditolak',
      (await get(O, 'gudang/list.php')).body.aktif.id, AVA);

  // Diberi haknya, lalu dicoba lagi.
  r = await post(A, 'pengguna/save.php', {
    id: idOp, username: AKUN, nama_lengkap: 'Uji Gudang', role: 'operator',
    aktif: 1, akses: ['dashboard', 'masuk', 'keluar'], gudang: [AVA, SOLO]
  });
  cek('beri hak dua gudang', r.status, 200);
  O = await login(AKUN, SANDI);
  cek('sekarang dua gudang terbuka baginya',
      (await get(O, 'gudang/list.php')).body.rows.length, 2);
  cek('dan pindah ke Solo diterima', (await pindah(O, SOLO)).status, 200);

  // Mencabut haknya harus berlaku pada permintaan berikutnya, bukan menunggu
  // logout — sama seperti pencabutan menu.
  await post(A, 'pengguna/save.php', {
    id: idOp, username: AKUN, nama_lengkap: 'Uji Gudang', role: 'operator',
    aktif: 1, akses: ['dashboard', 'masuk', 'keluar'], gudang: [AVA]
  });
  cek('sesudah dicabut, sesinya jatuh kembali ke AVA tanpa logout',
      (await get(O, 'gudang/list.php')).body.aktif.id, AVA);

  // Gudang asing (nomor yang tidak ada) tidak boleh diterima.
  cek('nomor gudang asing ditolak', (await pindah(A, 99)).status, 403);

  /* ================================================================== */
  console.log('\n=== 9. katalog memang BERSAMA ===');
  /* Yang dipisah angkanya, bukan daftar barangnya. Kalau bagian ini gagal,
     berarti pemisahannya kebablasan: tiap gudang jadi punya katalog sendiri,
     dan itu bukan yang diminta. */

  await pindah(A, AVA);
  r = await post(A, 'master/save.php', {
    sku: TANDA, barcode: TANDA + '-001', nama: TANDA + ' BARANG BERSAMA',
    stok_awal: 50, stok_minimal: 5, kategori: ''
  });
  cek('tambah barang baru dari AVA', r.status, 200);
  const idBaru = r.body.id;

  await pindah(A, SOLO);
  const cariSolo = await get(A, 'master/list.php?q=' + TANDA);
  const diSolo = cariSolo.body.rows.find(x => x.id === idBaru);
  cek('barang itu LANGSUNG ada di katalog Solo', !!diSolo, true);
  cek('tapi stok awalnya di Solo nol, bukan 50', diSolo ? diSolo.stok_awal : null, 0);
  cek('dan ambangnya di Solo nol, bukan 5', diSolo ? diSolo.stok_minimal : null, 0);
  cek('stok awal 50 tercatat untuk AVA saja',
      nilai('SELECT stok_awal FROM gudang_barang WHERE gudang_id = 1 AND master_id = ' + idBaru), '50');

  /* ================================================================== */
  console.log('\n=== 10. bersih-bersih ===');

  await pindah(A, AVA);
  php("require 'includes/db.php';"
    + " dbExec('DELETE FROM opname_item WHERE sesi_id = " + sesiSolo + "');"
    + " dbExec('DELETE FROM opname_sesi WHERE id = " + sesiSolo + "');"
    + " dbExec('DELETE FROM gudang_barang WHERE master_id = " + idBaru + "');"
    + " dbExec('DELETE FROM master_barang WHERE id = " + idBaru + "');"
    + " dbExec('DELETE FROM users WHERE username = \\'" + AKUN + "\\'');"
    + " dbExec('DELETE FROM barang_masuk  WHERE id IN (" + idAva + ", " + idSolo + ")');"
    + " dbExec('DELETE FROM barang_keluar WHERE gudang_id = 2');"
    + " dbExec('DELETE FROM barang_masuk  WHERE gudang_id = 2');"
    + " dbExec('DELETE FROM gudang_barang WHERE gudang_id = 2');"
    + " dbExec('DELETE FROM activity_log  WHERE gudang_id = 2');"
    + " echo '';");

  cek('tidak ada sisa data gudang 2',
      nilai('SELECT (SELECT COUNT(*) FROM barang_masuk WHERE gudang_id = 2)'
          + ' + (SELECT COUNT(*) FROM barang_keluar WHERE gudang_id = 2)'
          + ' + (SELECT COUNT(*) FROM gudang_barang WHERE gudang_id = 2)'), '0');
  cek('tidak ada akun uji tersisa',
      nilai("SELECT COUNT(*) FROM users WHERE username = '" + AKUN + "'"), '0');

  console.log('\n' + (gagal === 0 ? 'SEMUA LOLOS' : gagal + ' GAGAL'));
  process.exit(gagal === 0 ? 0 : 1);
})().catch(e => { bersihkan(); console.error(e); process.exit(1); });
