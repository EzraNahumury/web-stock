<?php
/**
 * POST api/master/save.php — tambah atau ubah master barang.
 * Body: { id?, sku, barcode, nama, stok_awal, stok_minimal, kategori }
 *
 * Katalognya dipakai bersama seluruh gudang: nama, barcode, SKU, dan
 * kategori yang disimpan di sini berlaku di mana saja. Dua angkanya tidak —
 * stok awal dan ambang minimal adalah keadaan satu rak, jadi keduanya
 * disimpan ke gudang_barang milik gudang yang sedang dibuka, dan mengubah
 * keduanya di satu gudang tidak menyentuh gudang lain.
 */

declare(strict_types=1);

require_once __DIR__ . '/../../includes/auth.php';
require_once __DIR__ . '/../../includes/helpers.php';
require_once __DIR__ . '/../../includes/response.php';
require_once __DIR__ . '/../../includes/izin.php';

pasangPenangananGalatApi();
wajibMetode('POST');
wajibLoginApi();

$in = jsonInput();
wajibCsrf($in);

$id = ambilInt($in, 'id', 0);
if ($id > 0 && !bolehUbahCatatan()) {
    jsonError('Mengubah data barang yang sudah tersimpan hanya bisa dilakukan admin.', 403);
}

$sku         = ambilStr($in, 'sku', 50);
$barcode     = ambilStr($in, 'barcode', 50);
$nama        = ambilStr($in, 'nama', 255);
$stokAwal    = ambilInt($in, 'stok_awal', 0);
$stokMinimal = ambilInt($in, 'stok_minimal', 0);
$kategori    = ambilStr($in, 'kategori', 30);

// --- Validasi -------------------------------------------------------------
if ($barcode === '' || $nama === '') {
    jsonError('Barcode dan nama barang wajib diisi.');
}
if ($stokAwal < 0 || $stokMinimal < 0) {
    jsonError('Stok awal dan stok minimal tidak boleh negatif.');
}
// Kategori boleh kosong — audit D7: seluruh data seed berkategori kosong,
// jadi memaksa kategori akan diam-diam mengubah data lama saat diedit.
if ($kategori !== '' && !in_array($kategori, daftarKategori(), true)) {
    jsonError('Kategori tidak dikenal.');
}

// Barcode harus unik, kecuali terhadap dirinya sendiri saat mengubah.
$bentrok = dbOne(
    'SELECT id, nama FROM master_barang WHERE barcode = ? AND id <> ? AND deleted_at IS NULL LIMIT 1',
    [$barcode, $id]
);
if ($bentrok !== null) {
    jsonError('Barcode "' . $barcode . '" sudah dipakai barang lain: ' . $bentrok['nama']);
}

// --- Simpan ---------------------------------------------------------------
if ($id > 0) {
    $lama = dbOne('SELECT * FROM master_barang WHERE id = ? AND deleted_at IS NULL', [$id]);
    if ($lama === null) {
        jsonError('Barang tidak ditemukan.', 404);
    }

    // Barcode yang diisi manual dianggap asli lagi.
    $asli = ($barcode !== $lama['barcode']) ? 1 : (int)$lama['barcode_asli'];

    $gudangId = gudangAktif();
    $stokLama = dbOne(
        'SELECT stok_awal, stok_minimal FROM gudang_barang
          WHERE gudang_id = ? AND master_id = ?',
        [$gudangId, $id]
    );

    dbExec(
        'UPDATE master_barang
            SET sku = ?, barcode = ?, nama = ?, kategori = ?, barcode_asli = ?
          WHERE id = ?',
        [$sku, $barcode, $nama, $kategori, $asli, $id]
    );
    simpanStokGudang($gudangId, $id, $stokAwal, $stokMinimal);

    catatAktivitas('update', 'master', $id, [
        'nama'    => $nama,
        'barcode' => $barcode,
        'sebelum' => [
            'nama'         => $lama['nama'],
            'barcode'      => $lama['barcode'],
            'stok_awal'    => (int)($stokLama['stok_awal'] ?? 0),
            'stok_minimal' => (int)($stokLama['stok_minimal'] ?? 0),
        ],
    ]);

    jsonOk(['id' => $id, 'pesan' => 'Perubahan tersimpan.']);
}

dbExec(
    'INSERT INTO master_barang (sku, barcode, nama, kategori, barcode_asli)
     VALUES (?, ?, ?, ?, 1)',
    [$sku, $barcode, $nama, $kategori]
);
$baruId = dbLastId();

/* Barangnya langsung ada di katalog seluruh gudang — itu memang maksud
 * katalog bersama. Yang TIDAK ikut adalah stok awal dan ambangnya: angka
 * yang diketik di sini adalah isi rak gudang yang sedang dibuka, bukan isi
 * rak gudang sebelah. Gudang lain melihat barang yang sama dengan stok nol,
 * sampai ada yang mengisinya di sana. */
simpanStokGudang(gudangAktif(), $baruId, $stokAwal, $stokMinimal);

catatAktivitas('create', 'master', $baruId, ['nama' => $nama, 'barcode' => $barcode]);

jsonOk(['id' => $baruId, 'pesan' => 'Barang ditambahkan.']);
