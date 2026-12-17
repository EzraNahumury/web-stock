<?php
/**
 * POST api/gudang/pilih.php — pindah gudang yang sedang dibuka.
 *
 * Body: { gudang_id }
 *
 * Pilihannya tersimpan di sesi, bukan di URL atau di layar, karena seluruh
 * penyaringan di server membacanya dari sana. Kalau layar yang membawa-bawa
 * nomor gudang di tiap permintaan, satu permintaan yang lupa membawanya akan
 * dilayani dengan gudang bawaan — dan jawabannya tampak wajar.
 *
 * Tidak terdaftar sebagai menu mana pun: memilih gudang bukan menu, dan akun
 * yang boleh membuka dua gudang harus bisa berpindah apa pun menunya.
 */

declare(strict_types=1);

require_once __DIR__ . '/../../includes/auth.php';
require_once __DIR__ . '/../../includes/helpers.php';
require_once __DIR__ . '/../../includes/response.php';

pasangPenangananGalatApi();
wajibMetode('POST');
wajibLoginApi();

$in = jsonInput();
wajibCsrf($in);

$id = ambilInt($in, 'gudang_id', 0);
if ($id <= 0) {
    jsonError('Gudang tidak valid.');
}

/* Penolakannya di setGudangAktif(), yang mencocokkan dengan gudangSaya() —
 * bukan di sini. Satu tempat yang memutuskan, supaya tidak ada jalan kedua
 * yang aturannya ketinggalan. */
if (!setGudangAktif($id)) {
    jsonError('Akun ini tidak diberi akses ke gudang itu.', 403);
}

$g = gudangAktifInfo();

catatAktivitas('update', 'gudang', $g['id'], [
    'aksi'  => 'pindah gudang',
    'ke'    => $g['nama'],
    'kode'  => $g['kode'],
]);

jsonOk([
    'gudang' => $g,
    'pesan'  => 'Gudang aktif: ' . $g['nama'] . '.',
]);
