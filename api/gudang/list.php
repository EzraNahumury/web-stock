<?php
/**
 * GET api/gudang/list.php — gudang yang boleh dibuka akun ini.
 *
 * Dipakai pemilih gudang di sidebar, dan layar Pengguna untuk menggambar
 * kotak centang hak gudang.
 *
 * Parameter: semua=1  seluruh gudang, bukan hanya milik akun ini. Hanya
 *            admin, karena hanya admin yang mengatur hak akun lain.
 */

declare(strict_types=1);

require_once __DIR__ . '/../../includes/auth.php';
require_once __DIR__ . '/../../includes/helpers.php';
require_once __DIR__ . '/../../includes/response.php';

pasangPenangananGalatApi();
wajibMetode('GET');
wajibLoginApi();

$semua = !empty($_GET['semua']);
if ($semua) {
    wajibAdminApi();
}

$rows = $semua ? daftarGudang() : daftarGudangSaya();
$out  = [];
foreach ($rows as $g) {
    $out[] = [
        'id'   => (int)$g['id'],
        'kode' => (string)$g['kode'],
        'nama' => (string)$g['nama'],
    ];
}

jsonOk([
    'rows'   => $out,
    'aktif'  => gudangAktifInfo(),
    'total'  => count($out),
]);
