<?php
/**
 * includes/transaksi.php — logika bersama barang masuk & barang keluar.
 *
 * Keduanya hampir identik; bedanya hanya kolom no_pesanan/batch_id milik
 * barang keluar dan arah pengaruhnya terhadap stok. Menaruhnya di satu
 * tempat mencegah aturan validasi menyimpang antar keduanya.
 */

declare(strict_types=1);

require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/response.php';

/** @return array{tabel:string,ket:array,keluar:bool} */
function konfigTransaksi(string $jenis): array
{
    if ($jenis === 'masuk') {
        return ['tabel' => 'barang_masuk', 'ket' => daftarKeterangan('masuk'), 'keluar' => false];
    }
    if ($jenis === 'keluar') {
        return ['tabel' => 'barang_keluar', 'ket' => daftarKeterangan('keluar'), 'keluar' => true];
    }
    jsonError('Jenis transaksi tidak dikenal.', 400);
}

/**
 * Penyaring daftar barang masuk / barang keluar.
 *
 * DIPAKAI BERSAMA layar dan ekspor PDF. Dua salinan aturan pencarian yang sama
 * akan menyimpang cepat atau lambat, dan selisihnya muncul sebagai "yang
 * terlihat di layar berbeda dengan yang tercetak di PDF" — tepat pada laporan
 * yang dipakai mencocokkan barang.
 *
 * @param  array $src  $_GET milik pemanggil
 * @param  bool  $keluar  barang keluar punya kolom no_pesanan
 * @return array{where:string, join:string, params:array, q:string, dari:string,
 *               sampai:string, keterangan:string}
 */
function filterTransaksi(array $src, bool $keluar): array
{
    $q          = ambilStr($src, 'q', 100);
    $dari       = trim((string)($src['dari'] ?? ''));
    $sampai     = trim((string)($src['sampai'] ?? ''));
    $keterangan = ambilStr($src, 'keterangan', 50);

    /* Penyaring gudang di dasar daftar ini. Satu tempat, dan daftar,
     * penghitung total, serta penjumlah unit memakai $where yang sama —
     * jadi ketiganya tidak mungkin bercerita tentang gudang yang berbeda. */
    $where  = ['t.deleted_at IS NULL', sqlGudang('t')];
    $params = [];

    if ($q !== '') {
        $pola = polaLike($q);

        /* DICARI JUGA LEWAT MASTER.
         *
         * Baris transaksi menyimpan nama APA ADANYA dari picking list PDF —
         * panjang, kadang dengan embel-embel varian — sedangkan orang gudang
         * mencari dengan nama pendek dan SKU yang ada di katalog. Tanpa
         * menjangkau master, mencari "KAOS KAKI AQUILA" tidak menemukan baris
         * yang namanya tertulis panjang, dan SKU tidak bisa dicari sama sekali
         * karena tabel transaksi memang tidak punya kolomnya. */
        $kolom = ['t.nama', 't.barcode', 'm.nama', 'm.sku'];
        if ($keluar) {
            $kolom[] = 't.no_pesanan';
            // Mencari "siapa yang packing paket ini" lewat kotak pencarian.
            $kolom[] = 't.packing_oleh';
        }
        $potong = [];
        foreach ($kolom as $k) {
            $potong[] = $k . ' LIKE ?';
            $params[] = $pola;
        }
        $where[] = '(' . implode(' OR ', $potong) . ')';
    }
    if ($dari !== '' && ambilTanggal(['d' => $dari], 'd') !== null) {
        $where[] = 't.tanggal >= ?';
        $params[] = $dari;
    }
    if ($sampai !== '' && ambilTanggal(['d' => $sampai], 'd') !== null) {
        $where[] = 't.tanggal <= ?';
        $params[] = $sampai;
    }

    /* Penyaring keterangan.
     *
     * Dicocokkan apa adanya, bukan dibatasi daftar pilihan yang berlaku
     * sekarang: catatan lama bisa memakai keterangan yang sejak itu dihapus
     * dari Master, dan justru baris seperti itulah yang paling perlu dicari. */
    if ($keterangan !== '') {
        $where[] = 't.keterangan = ?';
        $params[] = $keterangan;
    }

    /* Penyaring "di-packing oleh". Dicocokkan apa adanya supaya bisa dipakai
     * memeriksa pekerjaan satu orang pada satu hari. */
    $packing = $keluar ? ambilStr($src, 'packing', 100) : '';
    if ($packing !== '') {
        $where[] = 't.packing_oleh = ?';
        $params[] = $packing;
    }

    return [
        'where' => 'WHERE ' . implode(' AND ', $where),
        /* Selalu di-join, bukan hanya saat mencari: COUNT, SUM, dan daftarnya
         * harus memakai bentuk SQL yang sama persis, kalau tidak angkanya bisa
         * berbeda dari barisnya. master_id menunjuk kunci utama, jadi join ini
         * tidak pernah menggandakan baris. */
        'join'       => ' LEFT JOIN master_barang m ON m.id = t.master_id',
        'params'     => $params,
        'q'          => $q,
        'dari'       => $dari,
        'sampai'     => $sampai,
        'keterangan' => $keterangan,
        'packing'    => $packing,
    ];
}

/**
 * Daftar transaksi berpaginasi.
 *
 * Memperbaiki audit F1: prototipe memotong di 200 baris tanpa paginasi dan
 * tanpa keterangan, sehingga riwayat lama tampak hilang.
 */
function daftarTransaksi(string $jenis): void
{
    $cfg   = konfigTransaksi($jenis);
    $tabel = $cfg['tabel'];
    $page  = ambilHalaman();

    $f          = filterTransaksi($_GET, (bool)$cfg['keluar']);
    $sqlWhere   = $f['where'];
    $sqlJoin    = $f['join'];
    $params     = $f['params'];
    $q          = $f['q'];
    $dari       = $f['dari'];
    $sampai     = $f['sampai'];
    $keterangan = $f['keterangan'];
    $packing    = $f['packing'];

    $total  = (int)dbValue("SELECT COUNT(*) FROM $tabel t $sqlJoin $sqlWhere", $params);
    $meta   = metaPaginasi($total, $page);
    $offset = ($meta['page'] - 1) * PAGE_SIZE;

    $kolomExtra = $cfg['keluar'] ? ', t.no_pesanan, t.batch_id, t.packing_oleh' : '';

    $rows = dbAll(
        "SELECT t.id, t.tanggal, t.barcode, t.nama, t.jumlah, t.keterangan,
                t.master_id, t.created_at, u.nama_lengkap AS oleh,
                m.sku AS sku, m.nama AS nama_master $kolomExtra
           FROM $tabel t
           $sqlJoin
           LEFT JOIN users u ON u.id = t.user_id
         $sqlWhere
         ORDER BY t.tanggal DESC, t.id DESC
         LIMIT " . PAGE_SIZE . " OFFSET $offset",
        $params
    );

    foreach ($rows as &$r) {
        $r['id']        = (int)$r['id'];
        $r['jumlah']    = (int)$r['jumlah'];
        $r['master_id'] = $r['master_id'] === null ? null : (int)$r['master_id'];
        if (isset($r['batch_id'])) {
            $r['batch_id'] = $r['batch_id'] === null ? null : (int)$r['batch_id'];
        }
    }
    unset($r);

    $totalJumlah = (int)dbValue(
        "SELECT COALESCE(SUM(t.jumlah),0) FROM $tabel t $sqlJoin $sqlWhere",
        $params
    );

    /* Pilihan untuk dropdown penyaring: gabungan daftar yang berlaku sekarang
     * dan keterangan yang benar-benar ada di data. Yang sudah dihapus dari
     * Master tetap bisa dipilih — kalau tidak, barisnya tidak akan pernah bisa
     * ditemukan lewat penyaring. */
    $terpakai = array_column(
        dbAll("SELECT DISTINCT keterangan FROM $tabel
                WHERE deleted_at IS NULL AND keterangan <> ''
                  AND " . sqlGudang() . "
                ORDER BY keterangan"),
        'keterangan'
    );
    $pilihanKet = array_values(array_unique(array_merge($cfg['ket'], $terpakai)));
    sort($pilihanKet, SORT_NATURAL | SORT_FLAG_CASE);

    /* Nama pem-packing yang benar-benar ada di data. Bukan daftar pengguna:
     * yang mem-packing sering bukan pemegang akun, dan nama yang tidak pernah
     * dipakai hanya memperpanjang dropdownnya. */
    $pilihanPacking = [];
    if ($cfg['keluar']) {
        $pilihanPacking = array_column(
            dbAll("SELECT DISTINCT packing_oleh FROM $tabel
                    WHERE deleted_at IS NULL AND packing_oleh <> ''
                      AND " . sqlGudang() . "
                    ORDER BY packing_oleh"),
            'packing_oleh'
        );
    }

    jsonOk([
        'rows'            => $rows,
        'total_jumlah'    => $totalJumlah,
        'ket_options'     => $cfg['ket'],
        'ket_filter'      => $pilihanKet,
        'keterangan'      => $keterangan,
        'packing_options' => $pilihanPacking,
        'packing'         => $packing,
    ] + $meta);
}

/**
 * Catat satu transaksi.
 *
 * Barang yang belum ada di master tetap boleh dicatat (master_id NULL) —
 * mempertahankan perilaku prototipe supaya operasional gudang tidak terhenti
 * karena master belum lengkap. Responsnya menyertakan peringatan.
 */
function buatTransaksi(string $jenis): void
{
    $cfg   = konfigTransaksi($jenis);
    $tabel = $cfg['tabel'];

    $in = jsonInput();
    wajibCsrf($in);

    $barcode = ambilStr($in, 'barcode', 50);
    $nama    = ambilStr($in, 'nama', 255);
    $jumlah  = ambilInt($in, 'jumlah', 0);
    $tanggal = ambilTanggal($in, 'tanggal');
    $ket     = pilihanValid(ambilStr($in, 'keterangan', 50), $cfg['ket']);

    if ($barcode === '' || $nama === '' || $jumlah <= 0) {
        jsonError('Lengkapi barcode, nama, dan jumlah (minimal 1) dulu.');
    }
    if ($tanggal === null) {
        jsonError('Format tanggal tidak valid.');
    }

    $master     = cariMasterByBarcode($barcode);
    $masterId   = $master ? (int)$master['id'] : null;
    $peringatan = [];

    if ($master === null) {
        $peringatan[] = 'Barcode "' . $barcode . '" belum terdaftar di master barang. '
            . 'Transaksi tetap dicatat, tapi tidak akan mempengaruhi perhitungan stok sampai barangnya didaftarkan.';
    }

    // Validasi stok negatif (audit D3) — hanya bila barangnya dikenal.
    if ($cfg['keluar'] && $masterId !== null) {
        $tersedia = stokAkhirItem($masterId);
        if ($jumlah > $tersedia) {
            if (!IZINKAN_STOK_MINUS) {
                jsonError(
                    'Stok tidak cukup. Tersedia ' . $tersedia . ', diminta ' . $jumlah . '.',
                    422,
                    ['stok_tersedia' => $tersedia]
                );
            }
            $peringatan[] = 'Stok jadi minus: tersedia ' . $tersedia . ', dikeluarkan ' . $jumlah . '.';
        }
    }

    /* --- Pertukaran barang pada pencatatan manual -------------------------
     *
     * Impor picking list sudah mencatat pertukaran sejak dulu: kalau petugas
     * mengganti produk sebuah baris sebelum menyimpan, baris penggantinya
     * tercatat di menu Pertukaran barang. Pencatatan manual belum punya itu,
     * padahal kejadiannya sama — yang dipesan satu barang, yang dikirim barang
     * lain karena yang asli kosong.
     *
     * Yang dicatat di sini: barang yang DIMINTA (lama) dan barang yang
     * BENAR-BENAR KELUAR (baru, yaitu isian utama form). Stok hanya berkurang
     * untuk yang benar-benar keluar; baris pertukaran murni catatan, sama
     * seperti pada impor.
     */
    $tukar       = is_array($in['tukar'] ?? null) ? $in['tukar'] : [];
    $tukarBarcode = $cfg['keluar'] ? ambilStr($tukar, 'barcode', 50) : '';
    $tukarNama    = $cfg['keluar'] ? ambilStr($tukar, 'nama', 255) : '';
    $tukarSku     = $cfg['keluar'] ? ambilStr($tukar, 'sku', 50) : '';

    if ($tukarBarcode !== '' && $tukarBarcode === $barcode) {
        jsonError('Barang pengganti sama dengan barang yang diminta. '
            . 'Kosongkan bagian pertukaran bila memang tidak ada penggantian.');
    }
    if ($tukarBarcode === '' && ($tukarNama !== '' || $tukarSku !== '')) {
        jsonError('Isi barcode barang yang diminta, atau kosongkan seluruh bagian pertukaran.');
    }

    $noPesanan = $cfg['keluar'] ? ambilStr($in, 'no_pesanan', 100) : '';
    /* Siapa yang mem-packing. Teks bebas, bukan relasi ke users: yang
     * mem-packing sering bukan pemegang akun — anak magang, pekerja harian —
     * dan relasi akan membuat nama-nama itu tidak pernah bisa diisi. Lihat
     * sql/025_packing_oleh.sql. */
    $packing   = $cfg['keluar'] ? ambilStr($in, 'packing_oleh', 100) : '';
    $adaTukar  = $cfg['keluar'] && $tukarBarcode !== '';

    // Transaksi dan catatan pertukarannya ditulis bersama: yang satu tanpa
    // yang lain menyesatkan — stok berkurang tanpa keterangan penggantinya,
    // atau sebaliknya.
    $skuBaru = (string)($master['sku'] ?? '');
    $gudangId = gudangAktif();
    $id = dbTransaksi(static function (PDO $pdo) use (
        $cfg, $tabel, $tanggal, $masterId, $barcode, $nama, $jumlah, $ket,
        $noPesanan, $packing, $adaTukar, $tukarBarcode, $tukarNama, $tukarSku,
        $skuBaru, $gudangId
    ) {
        if ($cfg['keluar']) {
            $st = $pdo->prepare(
                "INSERT INTO $tabel (gudang_id, tanggal, master_id, barcode, nama, jumlah, keterangan,
                                     no_pesanan, packing_oleh, user_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
            );
            $st->execute([$gudangId, $tanggal, $masterId, $barcode, $nama, $jumlah, $ket, $noPesanan, $packing, userId()]);
        } else {
            $st = $pdo->prepare(
                "INSERT INTO $tabel (gudang_id, tanggal, master_id, barcode, nama, jumlah, keterangan, user_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
            );
            $st->execute([$gudangId, $tanggal, $masterId, $barcode, $nama, $jumlah, $ket, userId()]);
        }
        $idBaru = (int)$pdo->lastInsertId();

        if ($adaTukar) {
            // Nama barang yang diminta diambil dari master bila dikenal,
            // supaya catatannya tidak bergantung pada ketikan.
            $lama = cariMasterByBarcode($tukarBarcode);
            $pdo->prepare(
                'INSERT INTO pertukaran_barang
                    (gudang_id, tanggal, barcode_lama, nama_lama, sku_lama,
                     master_id_baru, barcode_baru, nama_baru, sku_baru,
                     jumlah, no_pesanan, alasan, keluar_id, user_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                $gudangId,
                $tanggal,
                $tukarBarcode,
                $tukarNama !== '' ? $tukarNama : ($lama['nama'] ?? ''),
                $tukarSku !== ''  ? $tukarSku  : ($lama['sku']  ?? ''),
                $masterId,
                $barcode,
                $nama,
                $skuBaru,
                $jumlah,
                $noPesanan,
                'manual',
                $idBaru,
                userId(),
            ]);
        }

        return $idBaru;
    });

    catatAktivitas('create', $jenis, $id, array_filter([
        'barcode' => $barcode,
        'nama'    => $nama,
        'jumlah'  => $jumlah,
        'tukar_dari' => $adaTukar ? $tukarBarcode : null,
    ], static function ($v) { return $v !== null; }));

    if ($adaTukar) {
        $peringatan[] = 'Pertukaran dicatat: diminta "' . $tukarBarcode
            . '", dikirim "' . $barcode . '". Lihat menu Pertukaran barang.';
    }

    jsonOk([
        'id'         => $id,
        'peringatan' => $peringatan,
        'pesan'      => $cfg['keluar'] ? 'Barang keluar dicatat.' : 'Barang masuk dicatat.',
    ]);
}

/**
 * Hapus transaksi (soft delete, audit F2).
 */
function hapusTransaksi(string $jenis): void
{
    $cfg   = konfigTransaksi($jenis);
    $tabel = $cfg['tabel'];

    $in = jsonInput();
    wajibCsrf($in);

    $id = ambilInt($in, 'id', 0);
    if ($id <= 0) {
        jsonError('ID transaksi tidak valid.');
    }

    /* Penyaring gudang di sini bukan kenyamanan, melainkan penjagaan: id
     * dikirim dari permintaan, dan tanpa syarat ini sebuah akun bisa
     * menghapus baris gudang yang tidak boleh dibukanya hanya dengan menebak
     * nomornya. Dijawab "tidak ditemukan", bukan "tidak boleh", supaya tidak
     * sekalian memberi tahu bahwa nomor itu ada di gudang sebelah. */
    $t = dbOne(
        "SELECT * FROM $tabel WHERE id = ? AND deleted_at IS NULL AND " . sqlGudang(),
        [$id]
    );
    if ($t === null) {
        jsonError('Transaksi tidak ditemukan.', 404);
    }

    /* Catatan pertukarannya ikut terhapus.
     *
     * Baris pertukaran lahir dari baris barang keluar ini: barang yang
     * dipesan diganti barang yang benar-benar dikirim. Kalau transaksinya
     * dihapus sementara catatan pertukarannya tinggal, menu Pertukaran barang
     * menyebutkan perpindahan stok yang sudah tidak ada lagi.
     *
     * Keduanya dalam satu transaksi: tidak boleh ada keadaan di mana yang
     * satu terhapus dan yang lain tidak. */
    $tukarIkut = 0;
    dbTransaksi(static function (PDO $pdo) use ($tabel, $id, $cfg, &$tukarIkut) {
        $pdo->prepare("UPDATE $tabel SET deleted_at = NOW() WHERE id = ?")->execute([$id]);

        if ($cfg['keluar']) {
            $st = $pdo->prepare(
                'UPDATE pertukaran_barang SET deleted_at = NOW()
                  WHERE keluar_id = ? AND deleted_at IS NULL'
            );
            $st->execute([$id]);
            $tukarIkut = $st->rowCount();
        }
    });

    catatAktivitas('delete', $jenis, $id, [
        'barcode' => $t['barcode'],
        'nama'    => $t['nama'],
        'jumlah'  => (int)$t['jumlah'],
        'tanggal' => $t['tanggal'],
    ]);

    jsonOk([
        'pesan' => $tukarIkut > 0
            ? 'Catatan dihapus, beserta ' . $tukarIkut . ' catatan pertukarannya.'
            : 'Catatan dihapus.',
        'pertukaran_ikut' => $tukarIkut,
    ]);
}
