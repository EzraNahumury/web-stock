<?php
/**
 * POST api/pengguna/save.php — tambah atau ubah akun pengguna.
 *
 * Penjaga yang wajib ada, semuanya diperiksa di sisi server:
 *   - hanya admin yang boleh memanggil endpoint ini
 *   - password disimpan sebagai hash, tidak pernah sebagai teks biasa
 *   - username unik dan formatnya dibatasi
 *   - admin aktif terakhir tidak boleh diturunkan perannya atau dinonaktifkan
 *     — kalau itu terjadi, tidak ada lagi yang bisa mengelola aplikasi
 *   - admin tidak bisa menonaktifkan atau menurunkan dirinya sendiri
 *
 * Body: { id?, username, nama_lengkap, role, aktif, password?, akses?, hapus?,
 *          gudang? }
 * Saat mengubah, password kosong berarti "jangan ganti".
 *
 * `akses` adalah daftar id menu yang boleh dibuka akun ini. Array kosong
 * atau tidak dikirim berarti "menu bawaan" — lihat includes/izin.php.
 * Peran admin selalu punya seluruh menu, jadi aksesnya tidak disimpan.
 */

declare(strict_types=1);

require_once __DIR__ . '/../../includes/auth.php';
require_once __DIR__ . '/../../includes/helpers.php';
require_once __DIR__ . '/../../includes/response.php';
require_once __DIR__ . '/../../includes/izin.php';

pasangPenangananGalatApi();
wajibMetode('POST');
wajibAdminApi();

$in = jsonInput();
wajibCsrf($in);

$id       = ambilInt($in, 'id', 0);
$username = mb_strtolower(ambilStr($in, 'username', 50));
$nama     = ambilStr($in, 'nama_lengkap', 100);
$role     = ambilStr($in, 'role', 10);
$aktif    = !empty($in['aktif']) ? 1 : 0;
$password = (string)($in['password'] ?? '');

/* --------------------------- Hak akses ------------------------------ */
// Hanya id menu yang benar-benar dikenal yang disimpan. Nilai asing dibuang
// diam-diam, bukan ditolak: yang penting kolomnya tidak pernah memuat
// sesuatu yang bisa membuka menu di luar daftar.
$menuSah = array_keys(menuIzin());
$akses   = [];
if (isset($in['akses']) && is_array($in['akses'])) {
    foreach ($in['akses'] as $m) {
        if (is_string($m) && in_array($m, $menuSah, true) && !in_array($m, $akses, true)) {
            $akses[] = $m;
        }
    }
}
// Admin selalu punya semua menu, jadi menyimpan daftarnya hanya akan
// menyesatkan saat perannya kelak diturunkan.
$aksesJson = ($role === 'admin' || !$akses) ? null : json_encode(array_values($akses));

/* --------------------------- Hak menghapus --------------------------- */
/* Daftar terpisah, dengan aturan tambahan: hanya menu yang BOLEH DIBUKA akun
 * ini. Hak menghapus di menu yang tidak bisa ia lihat tidak berarti apa-apa,
 * dan menyimpannya hanya membuat layar pengaturan menampilkan centang yang
 * tidak melakukan apa pun. */
$hapus = [];
if (isset($in['hapus']) && is_array($in['hapus'])) {
    $terlihat = $akses ? $akses : menuBawaan();
    foreach ($in['hapus'] as $m) {
        if (is_string($m)
            && in_array($m, $menuSah, true)
            && in_array($m, $terlihat, true)
            && !in_array($m, $hapus, true)
        ) {
            $hapus[] = $m;
        }
    }
}
/* Admin menghapus di mana saja karena perannya; peran "viewer" tidak
 * menghapus di mana pun. Keduanya tidak menyimpan daftar, supaya centang
 * lama tidak hidup kembali diam-diam ketika perannya kelak diubah. */
$hapusJson = ($role !== 'operator' || !$hapus) ? null : json_encode(array_values($hapus));

/* --------------------------- Hak gudang ------------------------------ */
/* Gudang mana saja yang boleh dibuka akun ini. Daftar terpisah dari akses
 * menu, karena keduanya pertanyaan yang berbeda: "boleh membuka menu Barang
 * keluar" dan "boleh melihat barang keluar gudang Solo" tidak saling
 * menyiratkan.
 *
 * Kosong disimpan sebagai NULL, dan NULL berarti gudang bawaan saja — bukan
 * "semua". Lihat gudangSaya() di includes/gudang.php: bawaan "semua" akan
 * membuka seluruh gudang untuk setiap akun lama pada deploy berikutnya tanpa
 * ada yang memutuskan itu. */
$gudangAda = idGudangAda();
$gudang    = [];
if (isset($in['gudang']) && is_array($in['gudang'])) {
    foreach ($in['gudang'] as $g) {
        $g = (int)$g;
        if (in_array($g, $gudangAda, true) && !in_array($g, $gudang, true)) {
            $gudang[] = $g;
        }
    }
}
/* Admin membuka seluruh gudang karena perannya — daftarnya tidak disimpan,
 * supaya centang lama tidak hidup kembali diam-diam bila perannya kelak
 * diturunkan. */
$gudangJson = ($role === 'admin' || !$gudang) ? null : json_encode(array_values($gudang));

/* ------------------------- Validasi dasar --------------------------- */
if ($username === '' || $nama === '') {
    jsonError('Username dan nama lengkap wajib diisi.');
}
if (!preg_match('/^[a-z0-9._-]{3,50}$/', $username)) {
    jsonError('Username 3-50 karakter, hanya huruf kecil, angka, titik, - dan _.');
}
if (!in_array($role, array_keys(peranIzin()), true)) {
    jsonError('Peran tidak dikenal.');
}

$bentrok = dbOne('SELECT id FROM users WHERE username = ? AND id <> ? LIMIT 1', [$username, $id]);
if ($bentrok !== null) {
    jsonError('Username "' . $username . '" sudah dipakai.');
}

$adminAktif = (int)dbValue("SELECT COUNT(*) FROM users WHERE role = 'admin' AND aktif = 1");

/* ----------------------------- Ubah --------------------------------- */
if ($id > 0) {
    $lama = dbOne('SELECT * FROM users WHERE id = ?', [$id]);
    if ($lama === null) {
        jsonError('Pengguna tidak ditemukan.', 404);
    }

    $iniSaya      = ($id === userId());
    $adminSemula  = ($lama['role'] === 'admin' && (int)$lama['aktif'] === 1);
    $jadiBukanAdmin = ($role !== 'admin' || $aktif === 0);

    // Jangan sampai aplikasi kehilangan admin terakhirnya.
    if ($adminSemula && $jadiBukanAdmin && $adminAktif <= 1) {
        jsonError(
            'Ini satu-satunya admin yang aktif. Angkat admin lain dulu sebelum '
            . 'mengubah peran atau menonaktifkan akun ini.',
            409
        );
    }
    // Mengunci diri sendiri di luar aplikasi.
    if ($iniSaya && $jadiBukanAdmin) {
        jsonError('Tidak bisa menurunkan peran atau menonaktifkan akun sendiri.', 409);
    }

    if ($password !== '') {
        if (strlen($password) < 8) {
            jsonError('Password minimal 8 karakter.');
        }
        dbExec(
            'UPDATE users SET username = ?, nama_lengkap = ?, role = ?, aktif = ?, akses = ?,
                    hapus = ?, gudang = ?, password_hash = ?
              WHERE id = ?',
            [$username, $nama, $role, $aktif, $aksesJson, $hapusJson, $gudangJson,
             password_hash($password, PASSWORD_DEFAULT), $id]
        );
    } else {
        dbExec(
            'UPDATE users SET username = ?, nama_lengkap = ?, role = ?, aktif = ?, akses = ?,
                    hapus = ?, gudang = ?
              WHERE id = ?',
            [$username, $nama, $role, $aktif, $aksesJson, $hapusJson, $gudangJson, $id]
        );
    }

    catatAktivitas('update', 'pengguna', $id, [
        'username'      => $username,
        'role'          => $role,
        'aktif'         => $aktif,
        'akses'         => $akses ? implode(', ', $akses) : 'bawaan',
        'boleh_hapus'   => $hapusJson === null ? 'tidak ada' : implode(', ', $hapus),
        'gudang'        => $gudangJson === null ? 'bawaan' : implode(', ', $gudang),
        'ganti_sandi'   => $password !== '',
        'sebelum'       => ['username' => $lama['username'], 'role' => $lama['role'], 'aktif' => (int)$lama['aktif']],
    ]);

    jsonOk([
        'id'    => $id,
        'pesan' => $password !== ''
            ? 'Akun tersimpan, password diganti.'
            : 'Akun tersimpan.',
    ]);
}

/* ---------------------------- Tambah -------------------------------- */
if (strlen($password) < 8) {
    jsonError('Password minimal 8 karakter untuk akun baru.');
}

dbExec(
    'INSERT INTO users (username, password_hash, nama_lengkap, role, aktif, akses, hapus, gudang)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [$username, password_hash($password, PASSWORD_DEFAULT), $nama, $role, $aktif,
     $aksesJson, $hapusJson, $gudangJson]
);
$baruId = dbLastId();

catatAktivitas('create', 'pengguna', $baruId, [
    'username'    => $username,
    'role'        => $role,
    'akses'       => $akses ? implode(', ', $akses) : 'bawaan',
    'boleh_hapus' => $hapusJson === null ? 'tidak ada' : implode(', ', $hapus),
    'gudang'      => $gudangJson === null ? 'bawaan' : implode(', ', $gudang),
]);

jsonOk(['id' => $baruId, 'pesan' => 'Akun "' . $username . '" dibuat.']);
