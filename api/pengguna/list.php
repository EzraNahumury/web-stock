<?php
/**
 * GET api/pengguna/list.php — daftar akun yang bisa masuk ke aplikasi.
 *
 * Hash password TIDAK PERNAH dikirim ke klien, bahkan untuk admin.
 */

declare(strict_types=1);

require_once __DIR__ . '/../../includes/auth.php';
require_once __DIR__ . '/../../includes/helpers.php';
require_once __DIR__ . '/../../includes/response.php';
require_once __DIR__ . '/../../includes/izin.php';

pasangPenangananGalatApi();
wajibMetode('GET');
wajibAdminApi();

$rows = dbAll('
    SELECT id, username, nama_lengkap, role, akses, hapus, gudang, aktif, last_login_at, created_at
      FROM users
     ORDER BY role, username');

$saya      = userId();
$menuSah   = array_keys(menuIzin());
$gudangAda = idGudangAda();
$gudangNama = [];
foreach (daftarGudang() as $g) {
    $gudangNama[(int)$g['id']] = (string)$g['nama'];
}

foreach ($rows as &$r) {
    $r['id']       = (int)$r['id'];
    $r['aktif']    = (int)$r['aktif'];
    $r['ini_saya'] = ((int)$r['id'] === $saya);

    // Daftar mentah dikirim apa adanya untuk mengisi form, ditambah daftar
    // efektifnya supaya tabel bisa menyebut apa yang benar-benar terbuka.
    $akses = ($r['akses'] === null || $r['akses'] === '') ? null : json_decode($r['akses'], true);
    $r['akses'] = is_array($akses) ? array_values(array_intersect($akses, $menuSah)) : [];

    /* Hak hapus. Admin menghapus di mana saja karena perannya, jadi layarnya
     * menampilkan seluruh menu tercentang dan tidak bisa diubah; peran lain
     * memakai daftar tersimpan, dipotong ke menu yang memang bisa ia buka. */
    $hapus = (!isset($r['hapus']) || $r['hapus'] === null || $r['hapus'] === '')
        ? null
        : json_decode($r['hapus'], true);
    $r['hapus'] = is_array($hapus) ? array_values(array_intersect($hapus, $menuSah)) : [];

    if ($r['role'] === 'admin') {
        $r['akses_efektif'] = array_merge($menuSah, menuAdminSaja());
    } elseif ($r['akses']) {
        $r['akses_efektif'] = $r['akses'];
    } else {
        $r['akses_efektif'] = menuBawaan();
    }

    /* Yang benar-benar berlaku, dipotong ke menu yang terbuka — sama persis
     * dengan hapusSaya() di includes/izin.php. Tabel menyebut angka ini, dan
     * angka itu harus sama dengan yang ditegakkan server. */
    if ($r['role'] === 'admin') {
        $r['hapus_efektif'] = array_merge($menuSah, menuAdminSaja());
    } elseif ($r['role'] === 'viewer') {
        $r['hapus_efektif'] = [];
    } else {
        $r['hapus_efektif'] = array_values(
            array_intersect($r['hapus'], $r['akses_efektif'])
        );
    }

    /* Hak gudang. Bentuknya sama dengan hak hapus: daftar mentah untuk
     * mengisi form, daftar efektif untuk tabel. Bawaannya GUDANG_BAWAAN
     * saja, bukan seluruhnya — sama persis dengan gudangSaya() di
     * includes/gudang.php, supaya yang tertulis di layar adalah yang
     * benar-benar ditegakkan server. */
    $gd = (!isset($r['gudang']) || $r['gudang'] === null || $r['gudang'] === '')
        ? null
        : json_decode((string)$r['gudang'], true);
    $r['gudang'] = is_array($gd)
        ? array_values(array_intersect(array_map('intval', $gd), $gudangAda))
        : [];

    if ($r['role'] === 'admin') {
        $r['gudang_efektif'] = $gudangAda;
    } elseif ($r['gudang']) {
        $r['gudang_efektif'] = $r['gudang'];
    } else {
        $r['gudang_efektif'] = in_array(GUDANG_BAWAAN, $gudangAda, true) ? [GUDANG_BAWAAN] : [];
    }
    $r['gudang_label'] = implode(', ', array_map(
        static function ($id) use ($gudangNama) { return $gudangNama[$id] ?? ('Gudang ' . $id); },
        $r['gudang_efektif']
    ));

    $r['boleh_tulis'] = $r['role'] !== 'viewer';
}
unset($r);

$adminAktif = (int)dbValue("SELECT COUNT(*) FROM users WHERE role = 'admin' AND aktif = 1");

jsonOk([
    'rows'         => $rows,
    'total'        => count($rows),
    'gudang_opsi'  => daftarGudang(),
    'admin_aktif'  => $adminAktif,
    'saya'         => $saya,
    'menu_options' => menuIzin(),
    'menu_grup'    => menuGrup(),
    'menu_bawaan'  => menuBawaan(),
    'peran_options'=> peranIzin(),
]);
