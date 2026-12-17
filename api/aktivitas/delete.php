<?php
/**
 * POST api/aktivitas/delete.php — singkirkan baris log aktivitas dari layar.
 *
 * SOFT DELETE
 * Barisnya tidak dibuang dari database; deleted_at diisi dan daftar maupun
 * ekspor PDF menyaringnya. Di tabel ini alasannya lebih kuat daripada di
 * tabel mana pun: yang dihapus adalah catatan siapa melakukan apa, jadi
 * salah hapus tidak meninggalkan apa pun untuk ditelusuri kemudian.
 *
 * DUA BENTUK
 *   { id }            satu baris
 *   { dari, sampai }  seluruh baris pada rentang tanggal itu
 *
 * Bentuk rentang selalu dijalankan dua langkah: tanpa `konfirmasi` ia hanya
 * MENGHITUNG dan mengembalikan jumlahnya, tidak menghapus apa pun. Rentang
 * tanggal yang keliru ketik bisa menyapu berbulan-bulan jejak sekaligus, dan
 * angkanya harus terbaca lebih dulu oleh orang yang menekan tombolnya.
 *
 * CATATAN PENGHAPUSAN TIDAK BISA DIHAPUS OPERATOR
 * Penghapusan ini sendiri dicatat ke activity_log sebagai entitas
 * "aktivitas". Baris berentitas itu hanya boleh dihapus admin — kalau tidak,
 * satu akun bisa menghapus jejak, lalu menghapus jejak penghapusannya, dan
 * log berhenti berarti apa-apa. Yang diminta adalah hak menyingkirkan
 * catatan, bukan hak menghilangkan diri dari log.
 *
 * Body: { id? , dari?, sampai?, konfirmasi? }
 */

declare(strict_types=1);

require_once __DIR__ . '/../../includes/auth.php';
require_once __DIR__ . '/../../includes/helpers.php';
require_once __DIR__ . '/../../includes/response.php';

pasangPenangananGalatApi();
wajibMetode('POST');
// Bukan wajibAdminApi(): haknya ditentukan lapisan izin lewat bendera hapus
// pada menu "aktivitas" di petaEndpoint(), supaya admin bisa memberikannya
// ke akun tertentu tanpa mengangkatnya jadi admin.
wajibLoginApi();

/* Sapuan sekali jalan dibatasi. Bukan karena berat — satu UPDATE ber-rentang
 * tidak berat — tapi supaya rentang yang keliru ketik berhenti dengan pesan,
 * bukan dengan log yang sudah telanjur kosong. */
const MAKS_HAPUS_AKTIVITAS = 2000;

$in = jsonInput();
wajibCsrf($in);

$id     = ambilInt($in, 'id', 0);
$dari   = trim((string)($in['dari']   ?? ''));
$sampai = trim((string)($in['sampai'] ?? ''));

$bolehEntitasAktivitas = adalahAdmin();

/* ----------------------------- Satu baris ----------------------------- */

if ($id > 0) {
    /* Penyaring gudang di sini menjaga, bukan merapikan: id datang dari
      * permintaan, dan tanpa syarat ini sebuah akun bisa menghapus jejak
      * gudang yang tidak boleh dibukanya hanya dengan menebak nomornya. */
    $baris = dbOne(
        'SELECT id, aksi, entitas, created_at FROM activity_log
          WHERE id = ? AND deleted_at IS NULL AND ' . sqlGudang(),
        [$id]
    );
    if ($baris === null) {
        jsonError('Baris aktivitas tidak ditemukan, atau sudah dihapus.', 404);
    }
    if ($baris['entitas'] === 'aktivitas' && !$bolehEntitasAktivitas) {
        jsonError('Catatan penghapusan log hanya bisa dihapus admin.', 403);
    }

    dbExec('UPDATE activity_log SET deleted_at = NOW() WHERE id = ? AND ' . sqlGudang(), [$id]);
    catatAktivitas('delete', 'aktivitas', $id, [
        'jumlah' => 1,
        'aksi_dihapus'    => (string)$baris['aksi'],
        'entitas_dihapus' => (string)$baris['entitas'],
        'waktu'           => (string)$baris['created_at'],
    ]);

    jsonOk(['pesan' => 'Satu baris aktivitas dihapus.', 'jumlah' => 1]);
}

/* ---------------------------- Rentang tanggal -------------------------- */

if ($dari === '' || $sampai === '') {
    jsonError('Sebutkan id barisnya, atau rentang tanggal dari dan sampai.');
}
// Keduanya sudah dipastikan tidak kosong di atas, jadi ambilTanggal() di sini
// hanya memvalidasi bentuknya dan tidak mungkin mengembalikan tanggal hari ini.
$dari   = ambilTanggal($in, 'dari');
$sampai = ambilTanggal($in, 'sampai');
if ($dari === null || $sampai === null) {
    jsonError('Tanggal tidak valid. Pakai format YYYY-MM-DD.');
}
if ($dari > $sampai) {
    jsonError('Tanggal "dari" melewati tanggal "sampai".');
}

/* created_at bertipe DATETIME, jadi dibandingkan sebagai tanggal — bukan
 * BETWEEN pada nilai mentahnya, yang akan memotong hari terakhir di jam
 * 00.00 dan diam-diam melewatkan hampir seluruh isinya. */
$where  = 'WHERE deleted_at IS NULL AND ' . sqlGudang()
        . ' AND DATE(created_at) BETWEEN ? AND ?';
$params = [$dari, $sampai];

if (!$bolehEntitasAktivitas) {
    $where .= " AND entitas <> 'aktivitas'";
}

$jumlah = (int)dbValue('SELECT COUNT(*) FROM activity_log ' . $where, $params);

if ($jumlah === 0) {
    jsonError('Tidak ada aktivitas pada rentang tanggal itu.', 404);
}
if ($jumlah > MAKS_HAPUS_AKTIVITAS) {
    jsonError(
        'Terlalu banyak sekaligus: ' . number_format($jumlah, 0, ',', '.')
            . ' baris, batasnya ' . number_format(MAKS_HAPUS_AKTIVITAS, 0, ',', '.')
            . '. Persempit rentang tanggalnya lalu ulangi.',
        422
    );
}

// Langkah pertama: hanya melaporkan jumlahnya. Tidak ada yang dihapus.
if (empty($in['konfirmasi'])) {
    jsonOk([
        'konfirmasi_perlu' => true,
        'jumlah'  => $jumlah,
        'dari'    => $dari,
        'sampai'  => $sampai,
        'pesan'   => $jumlah . ' baris aktivitas akan disingkirkan dari daftar.',
    ]);
}

// Yang dilaporkan adalah jumlah baris yang BENAR-BENAR berubah, bukan angka
// hasil hitungan tadi: keduanya hampir selalu sama, dan ketika tidak sama
// yang kedua itulah yang benar.
$terhapus = dbExec('UPDATE activity_log SET deleted_at = NOW() ' . $where, $params);

catatAktivitas('delete', 'aktivitas', null, [
    'jumlah' => $terhapus,
    'dari'   => $dari,
    'sampai' => $sampai,
]);

jsonOk([
    'pesan'  => $terhapus . ' baris aktivitas dihapus.',
    'jumlah' => $terhapus,
]);
