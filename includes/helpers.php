<?php
/**
 * includes/helpers.php — validasi, sanitasi, dan logika stok bersama.
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/config.php';
require_once __DIR__ . '/db.php';
// Dimuat di sini, bukan di tiap endpoint: hampir setiap query di aplikasi
// ini perlu disaring per gudang, dan penyaring yang harus diingat untuk
// di-require lebih dulu adalah penyaring yang suatu saat lupa dipakai.
require_once __DIR__ . '/gudang.php';

/**
 * URL aset dengan penangkal cache dari waktu ubah berkasnya.
 *
 * .htaccess menyimpan CSS/JS di cache browser selama 7 hari. Sebelumnya
 * penangkalnya memakai APP_VERSI — konstanta yang tidak pernah berubah —
 * sehingga setiap deploy mengirim berkas baru yang tidak pernah diambil
 * browser sampai cache-nya kedaluwarsa sendiri.
 *
 * Memakai filemtime() membuat URL-nya berubah otomatis begitu isinya
 * berubah, tanpa perlu menaikkan nomor versi secara manual.
 */
function aset(string $relatif): string
{
    $penuh = dirname(__DIR__) . '/' . ltrim($relatif, '/');
    $cap = is_file($penuh) ? (string)filemtime($penuh) : APP_VERSI;
    return $relatif . '?v=' . $cap;
}

/** Escape untuk keluaran HTML. */
function e(?string $s): string
{
    return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Ambil string dari array input, sudah di-trim dan dibatasi panjangnya. */
function ambilStr(array $src, string $key, int $maks = 255): string
{
    $v = $src[$key] ?? '';
    if (!is_scalar($v)) {
        return '';
    }
    return mb_substr(trim((string)$v), 0, $maks);
}

/** Ambil bilangan bulat dari array input. */
function ambilInt(array $src, string $key, int $default = 0): int
{
    $v = $src[$key] ?? $default;
    if (is_string($v)) {
        $v = trim($v);
    }
    return is_numeric($v) ? (int)$v : $default;
}

/**
 * Validasi tanggal ISO (yyyy-mm-dd). Kembalikan tanggal hari ini bila kosong,
 * atau null bila formatnya salah.
 */
function ambilTanggal(array $src, string $key): ?string
{
    $v = trim((string)($src[$key] ?? ''));
    if ($v === '') {
        return date('Y-m-d');
    }
    $d = DateTime::createFromFormat('Y-m-d', $v);
    if (!$d || $d->format('Y-m-d') !== $v) {
        return null;
    }
    return $v;
}

/** Pastikan nilai ada di dalam daftar pilihan; bila tidak, pakai yang pertama. */
function pilihanValid(string $nilai, array $daftar): string
{
    return in_array($nilai, $daftar, true) ? $nilai : $daftar[0];
}

/** Nomor halaman minimal 1. */
function ambilHalaman(): int
{
    return max(1, (int)($_GET['page'] ?? 1));
}

/* -------------------------------------------------------------------------
 * Logika stok
 * ---------------------------------------------------------------------- */

/**
 * Potongan SQL penentu status stok — dipakai bersama oleh dashboard dan
 * validasi, supaya aturannya hanya ada di satu tempat.
 *
 * Perbedaan dari prototipe (audit D4): stok_minimal = 0 berarti ambangnya
 * BELUM DIATUR, bukan kritis. Tanpa ini seluruh 1.404 item seed berstatus
 * kritis sejak aplikasi dibuka, dan peringatannya jadi tidak berarti.
 */
function sqlStatusStok(string $ekspresiAkhir = 'stok_akhir', string $kolomMin = 'COALESCE(g.stok_minimal, 0)'): string
{
    return "CASE
        WHEN $kolomMin = 0 THEN 'belum_diatur'
        WHEN $ekspresiAkhir <= $kolomMin THEN 'kritis'
        WHEN $ekspresiAkhir <= $kolomMin * " . AMBANG_RENDAH . " THEN 'rendah'
        ELSE 'aman'
    END";
}

/**
 * Ekspresi SQL untuk MENYARING satu status stok — tanpa membandingkan teks.
 *
 * KENAPA BUKAN "status = ?"
 * sqlStatusStok() menghasilkan CASE yang isinya literal teks. Membandingkannya
 * dengan parameter berarti mengadu dua nilai yang sama-sama COERCIBLE, dan
 * MySQL menolak itu bila collationnya berbeda:
 *
 *   1267 Illegal mix of collations (utf8mb4_unicode_ci,COERCIBLE)
 *                               and (utf8mb4_general_ci,COERCIBLE)
 *
 * Di server produksi collation_connection-nya utf8mb4_unicode_ci, sedangkan
 * parameter prepared statement memakai collation bawaan charsetnya,
 * utf8mb4_general_ci. Jadi memilih status apa pun di Dashboard gagal 500 di
 * sana, sementara di mesin pengembangan — yang keduanya kebetulan sama —
 * berjalan mulus. Berminggu-minggu tidak ketemu karena yang diuji selalu
 * bentuk querynya, bukan collationnya.
 *
 * Perbandingan teksnya dihapus sama sekali: statusnya dihitung ulang sebagai
 * syarat angka. Tidak ada teks, tidak ada collation, tidak ada yang bisa
 * bertabrakan. Lebih cepat juga — penyaringnya bisa langsung di WHERE, tanpa
 * perlu membungkus seluruh pilihan dalam tabel turunan.
 *
 * @param  string $status  salah satu dari daftar statusStokSah()
 * @return string ekspresi boolean SQL, atau '' bila statusnya tidak dikenal
 */
function sqlKondisiStatus(string $status, string $ekspresiAkhir, string $kolomMin = 'COALESCE(g.stok_minimal, 0)'): string
{
    $ambang = AMBANG_RENDAH;

    switch ($status) {
        case 'belum_diatur':
            return "$kolomMin = 0";
        case 'kritis':
            return "$kolomMin > 0 AND $ekspresiAkhir <= $kolomMin";
        case 'rendah':
            return "$kolomMin > 0 AND $ekspresiAkhir > $kolomMin"
                 . " AND $ekspresiAkhir <= $kolomMin * $ambang";
        case 'aman':
            return "$kolomMin > 0 AND $ekspresiAkhir > $kolomMin * $ambang";
        default:
            return '';
    }
}

/** Status stok yang dikenal — satu daftar, dipakai bersama. */
function statusStokSah(): array
{
    return ['kritis', 'rendah', 'aman', 'belum_diatur'];
}

/**
 * Ekspresi SQL stok akhir = stok awal + masuk - keluar.
 *
 * Ketiga sukunya milik SATU gudang. Stok awal tidak lagi diambil dari
 * master_barang: katalog dipakai bersama dua gudang, sedangkan isi raknya
 * tidak. Angkanya ada di gudang_barang, yang di-LEFT JOIN oleh
 * sqlJoinAgregat() sebagai alias `g`.
 *
 * COALESCE pada stok awal bukan basa-basi: gudang baru sengaja lahir tanpa
 * satu baris pun di gudang_barang, dan "belum pernah diisi" memang berarti
 * nol. Tanpa COALESCE seluruh stoknya menjadi NULL, bukan nol, dan setiap
 * perbandingan terhadapnya diam-diam menjadi tidak-benar.
 *
 * WAJIB dipakai bersama sqlJoinAgregat() — alias g, i, dan o berasal dari
 * sana.
 */
function sqlStokAkhir(): string
{
    return 'COALESCE(g.stok_awal, 0) + COALESCE(i.total, 0) - COALESCE(o.total, 0)';
}

/** Ekspresi SQL ambang minimal gudang yang sedang dibuka. */
function sqlStokMinimal(): string
{
    return 'COALESCE(g.stok_minimal, 0)';
}

/** Ekspresi SQL stok awal gudang yang sedang dibuka. */
function sqlStokAwal(): string
{
    return 'COALESCE(g.stok_awal, 0)';
}

/**
 * Stok akhir sebagai subquery berkorelasi, untuk query yang tidak bisa
 * memakai JOIN agregat.
 *
 * Beberapa query menyusun WHERE-nya sendiri atau sudah mengandung JOIN lain
 * yang akan menggandakan baris bila ditambah join agregat. Sebelumnya tiap
 * query seperti itu menyalin sendiri rumus "stok awal + masuk - keluar" —
 * lima salinan, dan salinan kelima adalah tempat penyaring gudang akan
 * terlewat tanpa ada yang tahu. Sekarang rumusnya satu.
 *
 * @param string $kolomMaster ekspresi SQL yang menunjuk id master barang
 */
function sqlStokAkhirKorelasi(string $kolomMaster = 'm.id'): string
{
    require_once __DIR__ . '/gudang.php';
    $gd = (int)gudangAktif();

    return '(COALESCE((SELECT gb.stok_awal FROM gudang_barang gb
                        WHERE gb.master_id = ' . $kolomMaster . '
                          AND gb.gudang_id = ' . $gd . '), 0)
           + COALESCE((SELECT SUM(bm.jumlah) FROM barang_masuk bm
                        WHERE bm.master_id = ' . $kolomMaster . '
                          AND bm.deleted_at IS NULL
                          AND bm.gudang_id = ' . $gd . '), 0)
           - COALESCE((SELECT SUM(bk.jumlah) FROM barang_keluar bk
                        WHERE bk.master_id = ' . $kolomMaster . '
                          AND bk.deleted_at IS NULL
                          AND bk.gudang_id = ' . $gd . '), 0))';
}

/**
 * JOIN stok awal + ambang minimal gudang aktif. Alias `g`.
 *
 * Dipisah dari sqlJoinAgregat() karena ada query yang butuh ambangnya saja
 * tanpa butuh stok akhir — menyaring "barang yang ambangnya belum diatur",
 * misalnya. Memaksa query itu memakai sqlJoinAgregat() berarti menjalankan
 * dua GROUP BY atas seluruh tabel transaksi hanya untuk membaca satu kolom.
 */
function sqlJoinStokGudang(): string
{
    require_once __DIR__ . '/gudang.php';
    return '
        LEFT JOIN gudang_barang g
               ON g.master_id = m.id AND g.gudang_id = ' . (int)gudangAktif() . ' ';
}

/**
 * JOIN stok awal + agregat masuk & keluar, seluruhnya untuk gudang aktif.
 *
 * Nomor gudang ditanam langsung ke dalam SQL, bukan lewat parameter. Itu
 * disengaja: fungsi ini mengembalikan potongan SQL yang disisipkan ke
 * belasan query dengan daftar parameter masing-masing, dan menyelipkan satu
 * parameter baru ke tengah daftar yang sudah ada adalah cara paling mudah
 * menggeser urutan parameter tanpa ada yang menyadarinya. Nilainya aman
 * ditanam: gudangAktif() mengembalikan int yang sudah dicocokkan dengan
 * daftar gudang di database, bukan teks dari permintaan.
 */
function sqlJoinAgregat(): string
{
    require_once __DIR__ . '/gudang.php';
    $gd = (int)gudangAktif();

    return sqlJoinStokGudang() . '
        LEFT JOIN (
            SELECT master_id, SUM(jumlah) AS total
            FROM barang_masuk WHERE deleted_at IS NULL AND master_id IS NOT NULL
              AND gudang_id = ' . $gd . '
            GROUP BY master_id
        ) i ON i.master_id = m.id
        LEFT JOIN (
            SELECT master_id, SUM(jumlah) AS total
            FROM barang_keluar WHERE deleted_at IS NULL AND master_id IS NOT NULL
              AND gudang_id = ' . $gd . '
            GROUP BY master_id
        ) o ON o.master_id = m.id';
}

/**
 * Stok akhir satu item berdasarkan master_id.
 */
function stokAkhirItem(int $masterId, ?int $gudangId = null): int
{
    require_once __DIR__ . '/gudang.php';
    $gd = $gudangId === null ? gudangAktif() : $gudangId;

    $row = dbOne(
        'SELECT COALESCE((SELECT stok_awal FROM gudang_barang
                           WHERE master_id = m.id AND gudang_id = ?), 0)
              + COALESCE((SELECT SUM(jumlah) FROM barang_masuk
                           WHERE master_id = m.id AND deleted_at IS NULL AND gudang_id = ?), 0)
              - COALESCE((SELECT SUM(jumlah) FROM barang_keluar
                           WHERE master_id = m.id AND deleted_at IS NULL AND gudang_id = ?), 0)
              AS akhir
         FROM master_barang m WHERE m.id = ?',
        [$gd, $gd, $gd, $masterId]
    );
    return $row ? (int)$row['akhir'] : 0;
}

/* -------------------------------------------------------------------------
 * Kategori
 *
 * Daftarnya kini tersimpan di tabel `kategori`, bukan konstanta PHP, supaya
 * bisa dikelola lewat menu Master. KATEGORI_OPTIONS di config/config.php
 * hanya dipakai sebagai cadangan bila tabelnya belum ada (mis. database
 * lama yang belum menjalankan 003_kategori_pengguna.sql).
 * ---------------------------------------------------------------------- */

/** @return string[] nama kategori aktif, terurut */
function daftarKategori(): array
{
    static $cache = null;
    if ($cache !== null) {
        return $cache;
    }
    try {
        $rows = dbAll('SELECT nama FROM kategori
                        WHERE deleted_at IS NULL AND aktif = 1
                        ORDER BY urutan, nama');
        $cache = array_column($rows, 'nama');
    } catch (Throwable $e) {
        error_log('Tabel kategori belum ada, memakai daftar bawaan: ' . $e->getMessage());
        $cache = KATEGORI_OPTIONS;
    }
    return $cache;
}

/**
 * Arah keterangan yang dikenal, beserta tempat nilainya dipakai.
 *
 * Satu daftar untuk semuanya, supaya daftar pilihan, penyimpanan, dan
 * penghapusan tidak mungkin berbeda pendapat tentang arah mana yang ada dan
 * kolom mana yang menyimpannya. Retur menyimpannya di kolom `status`, bukan
 * `keterangan` — itulah satu-satunya alasan kolomnya ikut disebut di sini.
 *
 * @return array<string, array{tabel: string, kolom: string, label: string}>
 */
function arahKeterangan(): array
{
    return [
        'masuk'  => ['tabel' => 'barang_masuk',  'kolom' => 'keterangan', 'label' => 'Barang masuk'],
        'keluar' => ['tabel' => 'barang_keluar', 'kolom' => 'keterangan', 'label' => 'Barang keluar'],
        'retur'  => ['tabel' => 'retur',         'kolom' => 'status',     'label' => 'Retur'],
    ];
}

/**
 * Keterangan retur mana yang mengembalikan barang ke stok.
 *
 * Dulu hanya satu nama yang menambah stok, dipaku di config sebagai
 * STATUS_RETUR_MASUK. Begitu daftarnya bisa dikelola dari menu Master,
 * keterangan yang baru ditambahkan diam-diam tidak pernah menambah stok —
 * dan tidak ada yang memberi tahu. Sekarang sifat itu melekat pada
 * keterangannya sendiri, lewat kolom `tambah_stok`.
 *
 * Bila tabelnya belum ada atau kolomnya belum sempat dibuat migrasi, yang
 * dipakai kembali nilai lama: tepat satu nama, STATUS_RETUR_MASUK. Perilaku
 * lama lebih baik daripada tidak ada perilaku sama sekali.
 *
 * @return string[] nama keterangan yang menambah stok
 */
function keteranganTambahStok(): array
{
    static $cache = null;
    if ($cache !== null) {
        return $cache;
    }

    try {
        $rows = dbAll(
            "SELECT nama FROM keterangan
              WHERE jenis = 'retur' AND tambah_stok = 1
                AND aktif = 1 AND deleted_at IS NULL
              ORDER BY urutan, nama"
        );
        $cache = array_column($rows, 'nama');
    } catch (Throwable $e) {
        error_log('Kolom tambah_stok belum ada, memakai nilai lama: ' . $e->getMessage());
        $cache = [STATUS_RETUR_MASUK];
    }

    return $cache;
}

/** Apakah retur berketerangan ini menambah stok? */
function returMenambahStok(string $keterangan): bool
{
    return in_array($keterangan, keteranganTambahStok(), true);
}

/**
 * Daftar pilihan keterangan untuk satu arah transaksi.
 *
 * Dibaca dari tabel keterangan supaya bisa dikelola dari menu Master.
 * Bila tabelnya belum ada — misal saat migrasi belum sempat jalan — daftar
 * lama di config.php dipakai sebagai cadangan, sehingga form transaksi
 * tidak pernah kehilangan pilihannya.
 *
 * @param string $jenis 'masuk', 'keluar', atau 'retur'
 * @return string[]
 */
function daftarKeterangan(string $jenis): array
{
    static $cache = [];
    if (isset($cache[$jenis])) {
        return $cache[$jenis];
    }

    if ($jenis === 'retur') {
        $bawaan = STATUS_RETUR;
    } else {
        $bawaan = $jenis === 'masuk' ? KET_MASUK : KET_KELUAR;
    }

    try {
        $rows = dbAll(
            'SELECT nama FROM keterangan
              WHERE jenis = ? AND deleted_at IS NULL AND aktif = 1
              ORDER BY urutan, nama',
            [$jenis]
        );
        $daftar = array_column($rows, 'nama');
        // Daftar kosong berarti admin menonaktifkan semuanya. Form tanpa
        // pilihan sama sekali tidak bisa dipakai, jadi daftar bawaan
        // dipakai kembali.
        $cache[$jenis] = $daftar ?: $bawaan;
    } catch (Throwable $e) {
        error_log('Tabel keterangan belum ada, memakai daftar bawaan: ' . $e->getMessage());
        $cache[$jenis] = $bawaan;
    }
    return $cache[$jenis];
}

/** Cari master berdasarkan barcode. */
function cariMasterByBarcode(string $barcode): ?array
{
    if ($barcode === '') {
        return null;
    }
    return dbOne(
        'SELECT id, sku, barcode, nama, kategori
           FROM master_barang WHERE barcode = ? AND deleted_at IS NULL LIMIT 1',
        [$barcode]
    );
}

/**
 * Cari master berdasarkan SKU.
 *
 * SKU TIDAK dijamin unik di master — data sumbernya memuat beberapa yang
 * kembar — jadi yang dikembalikan daftar, bukan satu baris. Pemanggilnya
 * yang memutuskan: satu kecocokan boleh dipakai, lebih dari satu harus
 * ditanyakan, karena menebak salah satunya berarti memotong stok barang
 * yang salah.
 *
 * Yang barcodenya kosong dilewati: hasil pencarian ini dipakai untuk
 * mengisi barcode sebuah baris, jadi baris master tanpa barcode tidak
 * menolong apa pun.
 *
 * @return array daftar baris master, paling banyak $batas
 */
function cariMasterBySku(string $sku, int $batas = 2): array
{
    if ($sku === '') {
        return [];
    }
    return dbAll(
        "SELECT id, sku, barcode, nama, kategori
           FROM master_barang
          WHERE sku = ? AND barcode <> '' AND deleted_at IS NULL
          ORDER BY id LIMIT " . max(1, $batas),
        [$sku]
    );
}

/**
 * Cari barang lewat barcode, lalu SKU sebagai cadangan.
 *
 * Lembar kerja gudang — baik retur maupun catatan barang rusak — ditulis per
 * SKU, bukan barcode; kolom barcodenya sering kosong. SKU TIDAK dijamin unik,
 * jadi yang pertama dipakai dan pemanggil diberi tahu bila ada lebih dari satu,
 * supaya bisa meneruskan peringatannya ke petugas.
 *
 * Satu implementasi dipakai bersama beberapa menu dengan sengaja: dua salinan
 * aturan "cari barcode dulu, baru SKU" akan menyimpang cepat atau lambat, dan
 * selisihnya muncul sebagai barang yang dikenali di satu layar tapi tidak di
 * layar lain.
 *
 * @return array{master:?array, ganda:bool}
 */
function cariMasterBarcodeAtauSku(string $barcode, string $sku): array
{
    if ($barcode !== '') {
        $m = cariMasterByBarcode($barcode);
        if ($m !== null) {
            return ['master' => $m, 'ganda' => false];
        }
    }
    if ($sku !== '') {
        $rows = dbAll(
            "SELECT * FROM master_barang
              WHERE deleted_at IS NULL AND sku <> '' AND sku = ?
              ORDER BY id LIMIT 2",
            [$sku]
        );
        if ($rows) {
            return ['master' => $rows[0], 'ganda' => count($rows) > 1];
        }
    }
    return ['master' => null, 'ganda' => false];
}

/**
 * Bentuk metadata paginasi yang konsisten untuk semua endpoint list.
 */
function metaPaginasi(int $total, int $page, int $perPage = PAGE_SIZE): array
{
    $totalPages = max(1, (int)ceil($total / $perPage));
    return [
        'total'       => $total,
        'page'        => min($page, $totalPages),
        'per_page'    => $perPage,
        'total_pages' => $totalPages,
    ];
}

/**
 * Ubah string pencarian menjadi pola LIKE yang aman.
 * Karakter wildcard milik pengguna di-escape agar "%" tidak mencocokkan semua.
 */
function polaLike(string $q): string
{
    $q = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $q);
    return '%' . $q . '%';
}
