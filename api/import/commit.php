<?php
/**
 * POST api/import/commit.php — simpan hasil review PDF sebagai barang keluar.
 *
 * Seluruhnya dalam SATU transaksi SQL: bila satu baris gagal, semuanya
 * di-ROLLBACK. Prototipe menulis satu array raksasa sekaligus tanpa jaminan
 * apa pun bila penulisan terputus di tengah (audit B3).
 *
 * Validasi diulang di sini meski klien sudah memeriksanya — pemeriksaan di
 * sisi klien saja tidak pernah cukup, karena permintaan bisa dikirim langsung
 * tanpa melewati antarmuka.
 *
 * DUA CARA MENGIRIM
 * Picking list pendek dikirim sekaligus: { ..., rows[] }.
 *
 * Yang panjang dikirim sedikit-sedikit, karena di server produksi permintaan
 * berisi lebih dari sekitar sepuluh baris ditolak sebelum sampai ke PHP, dan
 * jawabannya bukan JSON sehingga alasannya tidak pernah terbaca. Barisnya
 * ditampung dulu di import_antrian:
 *
 *   { sesi, potong: true, mulai?: true, rows[] }   -> titipkan sepotong
 *   { sesi, selesai: true, ...header dsb }         -> simpan semuanya
 *
 * Tidak ada satu baris pun masuk ke barang_keluar sampai perintah terakhir
 * datang, dan penulisannya tetap satu transaksi. Pengunggahan yang terputus
 * hanya meninggalkan isi import_antrian, bukan stok yang separuh berkurang.
 *
 * Body: { header, fileName, fileHash, tanggal, abaikanDuplikat,
 *          abaikanStokKurang, rows[] }
 *     atau { sesi, potong|selesai, ... } seperti di atas.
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

$header   = is_array($in['header'] ?? null) ? $in['header'] : [];
$rows     = is_array($in['rows'] ?? null) ? $in['rows'] : [];
$fileName = ambilStr($in, 'fileName', 255);
$fileHash = ambilStr($in, 'fileHash', 64);
$tanggal  = ambilTanggal($in, 'tanggal');
/* Siapa yang mem-packing seluruh isi picking list ini. Boleh kosong: impor
 * lama tidak mengirimnya, dan menolaknya hanya akan membuat impor gagal
 * karena sebuah kolom keterangan. */
$packingOleh = ambilStr($in, 'packing_oleh', 100);
$abaikan  = !empty($in['abaikanDuplikat']);
$abaikanStok = !empty($in['abaikanStokKurang']);

/* --- Pengiriman bertahap -------------------------------------------------
 * Sesi dibuat klien dan hanya berlaku untuk akun yang membuatnya, supaya
 * potongan milik satu orang tidak mungkin ikut tersimpan oleh orang lain.
 * ------------------------------------------------------------------------ */
$sesi    = ambilStr($in, 'sesi', 32);
$potong  = !empty($in['potong']);
$selesai = !empty($in['selesai']);

if (($potong || $selesai) && !preg_match('/^[a-f0-9]{8,32}$/', $sesi)) {
    jsonError('Sesi pengiriman tidak valid.');
}

// Sisa sesi yang ditinggalkan — ditutup browser di tengah jalan, misalnya —
// dibuang sendiri. Tidak ada gunanya menyimpannya lebih lama dari sehari.
if ($potong || $selesai) {
    dbExec('DELETE FROM import_antrian WHERE created_at < (NOW() - INTERVAL 1 DAY)');
}

if ($potong) {
    if (!$rows) {
        jsonError('Potongan tidak berisi baris apa pun.');
    }
    // Potongan pertama menghapus sisa percobaan sebelumnya pada sesi yang
    // sama, supaya mengulang impor tidak menumpuk baris ganda.
    if (!empty($in['mulai'])) {
        dbExec('DELETE FROM import_antrian WHERE sesi = ? AND ' . sqlGudang(), [$sesi]);
    }

    $mulaiUrut = (int)dbValue(
        'SELECT COALESCE(MAX(urut), -1) + 1 FROM import_antrian
          WHERE sesi = ? AND ' . sqlGudang(),
        [$sesi]
    );
    $gudangId = gudangAktif();
    $disimpan = 0;
    dbTransaksi(static function (PDO $pdo) use ($rows, $sesi, $mulaiUrut, $gudangId, &$disimpan) {
        $st = $pdo->prepare(
            'INSERT INTO import_antrian
                (gudang_id, sesi, user_id, urut, barcode, nama, sku, qty, keterangan, no_pesanan,
                 asli_barcode, asli_sku, asli_nama)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)'
        );
        foreach ($rows as $i => $r) {
            if (!is_array($r)) {
                continue;
            }
            $asli = is_array($r['asli'] ?? null) ? $r['asli'] : [];
            $st->execute([
                $gudangId,
                $sesi,
                userId(),
                $mulaiUrut + $i,
                mb_substr(trim((string)($r['barcode'] ?? '')), 0, 50),
                mb_substr(trim((string)($r['nama'] ?? '')), 0, 255),
                mb_substr(trim((string)($r['sku'] ?? '')), 0, 50),
                (int)($r['qty'] ?? 0),
                mb_substr(trim((string)($r['keterangan'] ?? '')), 0, 50),
                mb_substr(trim((string)($r['noPesanan'] ?? '')), 0, 100),
                mb_substr(trim((string)($asli['barcode'] ?? '')), 0, 50),
                mb_substr(trim((string)($asli['sku'] ?? '')), 0, 50),
                mb_substr(trim((string)($asli['nama'] ?? '')), 0, 255),
            ]);
            $disimpan++;
        }
    });

    jsonOk([
        'potong'    => true,
        'diterima'  => $disimpan,
        'tertampung' => (int)dbValue(
            'SELECT COUNT(*) FROM import_antrian WHERE sesi = ? AND ' . sqlGudang(),
            [$sesi]
        ),
    ]);
}

if ($selesai) {
    // Hanya potongan milik akun ini. Sesi dibuat acak di browser, tapi
    // menyandarkan kepemilikan pada tebakan itu saja tidak cukup.
    $antri = dbAll(
        'SELECT barcode, nama, sku, qty, keterangan, no_pesanan,
                asli_barcode, asli_sku, asli_nama
           FROM import_antrian
          WHERE sesi = ? AND user_id <=> ? AND ' . sqlGudang() . '
          ORDER BY urut, id',
        [$sesi, userId()]
    );
    if (!$antri) {
        jsonError('Potongan impor tidak ditemukan atau sudah kedaluwarsa. Ulangi impornya.', 409);
    }
    $rows = [];
    foreach ($antri as $a) {
        $rows[] = [
            'barcode'    => $a['barcode'],
            'nama'       => $a['nama'],
            'sku'        => $a['sku'],
            'qty'        => (int)$a['qty'],
            'keterangan' => $a['keterangan'],
            'noPesanan'  => $a['no_pesanan'],
            'asli'       => [
                'barcode' => $a['asli_barcode'],
                'sku'     => $a['asli_sku'],
                'nama'    => $a['asli_nama'],
            ],
        ];
    }
}

if (!$rows) {
    jsonError('Tidak ada data untuk disimpan.');
}
if ($tanggal === null) {
    jsonError('Format tanggal tidak valid.');
}
if (count($rows) > 5000) {
    jsonError('Terlalu banyak baris dalam satu impor (maksimal 5000).');
}

$noPicking = ambilStr($header, 'noPicking', 100);

// --- Cegah impor ganda kecuali admin sudah mengonfirmasi ------------------
if (!$abaikan) {
    $dup = null;
    /* Diperiksa per gudang. Penjaga ini ada supaya satu picking list tidak
     * memotong stok dua kali — dan stok itu milik satu gudang. Berkas yang
     * sudah diimpor ke AVA belum pernah memotong apa pun di Solo, jadi
     * memblokirnya di sana berarti menolak impor yang justru benar. */
    if ($fileHash !== '') {
        $dup = dbOne(
            'SELECT id FROM import_batch WHERE file_hash = ? AND ' . sqlGudang() . ' LIMIT 1',
            [$fileHash]
        );
    }
    if ($dup === null && $noPicking !== '') {
        $dup = dbOne(
            'SELECT id FROM import_batch WHERE no_picking = ? AND no_picking <> \'\'
               AND ' . sqlGudang() . ' LIMIT 1',
            [$noPicking]
        );
    }
    if ($dup !== null) {
        jsonError(
            'Picking list ini sudah pernah diimpor. Konfirmasi ulang bila memang ingin mengimpornya lagi.',
            409,
            ['duplikat' => true, 'batch_id' => (int)$dup['id']]
        );
    }
}

// --- Validasi & normalisasi seluruh baris SEBELUM transaksi dimulai -------
$bersih  = [];
$galat   = [];
$viaSku  = 0;
foreach ($rows as $i => $r) {
    if (!is_array($r)) {
        continue;
    }
    $baris = $i + 1;

    // Hanya baris yang dicentang admin yang disimpan. Baris tak tercentang
    // dilewati diam-diam, bukan dianggap galat: mengabaikan sebagian baris
    // memang tujuan tombol centangnya.
    if (array_key_exists('pilih', $r) && !$r['pilih']) {
        continue;
    }

    $barcode = ambilStr($r, 'barcode', 50);
    $nama    = ambilStr($r, 'nama', 255);
    $qty     = ambilInt($r, 'qty', 0);
    $ket     = pilihanValid(ambilStr($r, 'keterangan', 50), daftarKeterangan('keluar'));
    $sku     = ambilStr($r, 'sku', 50);
    $noPes   = ambilStr($r, 'noPesanan', 100);

    if ($qty <= 0) {
        $galat[] = "Baris $baris: qty harus lebih dari 0.";
        continue;
    }

    /* Barcode boleh kosong asal SKU-nya mengenali barangnya.
     *
     * Picking list Desty tidak mencetak digit barcode untuk barang yang di
     * sana belum punya barcode terdaftar — kolomnya hanya memuat gambar,
     * sehingga pembacaan PDF yang benar pun menghasilkan sel kosong. Baris
     * seperti itu tetap membawa SKU, dan SKU-nya ada di master kita. Dulu
     * satu baris semacam ini menggagalkan SELURUH impor, karena satu galat
     * membatalkan semuanya.
     *
     * Bila cocok lewat SKU, barcode master yang dipakai — barcode yang
     * tercatat dan master_id-nya tidak boleh menunjuk barang berbeda.
     */
    $master = cariMasterByBarcode($barcode);
    if ($master === null && $sku !== '') {
        $cocokSku = cariMasterBySku($sku);
        if (count($cocokSku) === 1) {
            $master  = $cocokSku[0];
            $barcode = (string)$master['barcode'];
            $viaSku++;
        } elseif ($barcode === '' && count($cocokSku) > 1) {
            $galat[] = "Baris $baris: barcode kosong dan SKU \"$sku\" dipakai "
                . "lebih dari satu barang — isi barcodenya.";
            continue;
        }
    }
    if ($barcode === '') {
        $galat[] = $sku === ''
            ? "Baris $baris: barcode dan SKU dua-duanya kosong."
            : "Baris $baris: barcode kosong dan SKU \"$sku\" tidak ada di master.";
        continue;
    }

    // Nama: hasil parse -> nama master -> penanda. Sama seperti prototipe.
    if ($nama === '') {
        $nama = $master ? $master['nama'] : '(tanpa nama)';
    }

    // Keadaan baris sebagaimana terbaca dari PDF, dikirim klien apa adanya.
    // Dipakai mendeteksi apakah admin menukar produknya sebelum menyimpan.
    $asli = is_array($r['asli'] ?? null) ? $r['asli'] : [];
    $barcodeLama = mb_substr(trim((string)($asli['barcode'] ?? '')), 0, 50);
    $skuLama     = mb_substr(trim((string)($asli['sku'] ?? '')), 0, 50);
    $namaLama    = mb_substr(trim((string)($asli['nama'] ?? '')), 0, 255);

    $tukarBarcode = $barcodeLama !== '' && $barcodeLama !== $barcode;
    $tukarSku     = $skuLama !== '' && $skuLama !== $sku;

    $bersih[] = [
        'barcode'    => $barcode,
        'nama'       => $nama,
        'sku'        => $sku,
        'qty'        => $qty,
        'keterangan' => $ket,
        'no_pesanan' => $noPes !== '' ? $noPes : ($noPicking !== '' ? $noPicking : $fileName),
        'master_id'  => $master ? (int)$master['id'] : null,
        'tukar'      => ($tukarBarcode || $tukarSku) ? [
            'barcode_lama' => $barcodeLama,
            'nama_lama'    => $namaLama,
            'sku_lama'     => $skuLama,
            'alasan'       => $tukarBarcode && $tukarSku ? 'keduanya' : ($tukarBarcode ? 'barcode' : 'sku'),
        ] : null,
    ];
}

if ($galat) {
    jsonError('Ada baris yang belum lengkap.', 422, ['detail' => $galat]);
}
if (!$bersih) {
    jsonError('Tidak ada baris yang dicentang untuk disimpan.');
}

// --- Cek kecukupan stok (audit D3) ---------------------------------------
// Digabung per master_id dulu, karena satu picking list bisa memuat barang
// yang sama di beberapa baris pesanan berbeda.
$peringatan = [];
if (!IZINKAN_STOK_MINUS) {
    $perItem = [];
    foreach ($bersih as $b) {
        if ($b['master_id'] !== null) {
            $perItem[$b['master_id']] = ($perItem[$b['master_id']] ?? 0) + $b['qty'];
        }
    }
    $kurang = [];
    foreach ($perItem as $mid => $totalQty) {
        $tersedia = stokAkhirItem((int)$mid);
        if ($totalQty > $tersedia) {
            $m = dbOne('SELECT nama, barcode FROM master_barang WHERE id = ?', [$mid]);
            $kurang[] = ($m['nama'] ?? $mid) . ' (' . ($m['barcode'] ?? '') . '): '
                . 'tersedia ' . $tersedia . ', diminta ' . $totalQty;
        }
    }
    /* Stok kurang: ditanyakan, bukan ditolak mati.
     *
     * Picking list adalah catatan barang yang SUDAH diambil dan dikirim.
     * Menolaknya karena stok tercatat kurang membuat sistem makin jauh dari
     * kenyataan gudang, dan satu barang bersaldo nol cukup untuk
     * menggagalkan seluruh berkas — itulah sebabnya sebagian picking list
     * "terbaca tapi gagal input".
     *
     * Jadi jawabannya 409 berisi daftar barangnya. Petugas memutuskan:
     * batal, atau simpan dan biarkan stoknya minus sebagai tanda bahwa
     * barang itu perlu ditelusuri lewat stok opname. Pola konfirmasinya
     * sama dengan impor ganda di atas.
     */
    if ($kurang && !$abaikanStok) {
        jsonError('Stok tidak mencukupi untuk sebagian barang.', 409, [
            'stok_kurang' => true,
            'detail'      => $kurang,
        ]);
    }
    if ($kurang) {
        $peringatan[] = count($kurang) . ' barang dicatat keluar melebihi stok '
            . 'tercatat, jadi stoknya kini minus. Telusuri lewat stok opname.';
    }
}

$tanpaMaster = 0;
foreach ($bersih as $b) {
    if ($b['master_id'] === null) {
        $tanpaMaster++;
    }
}
if ($viaSku > 0) {
    $peringatan[] = $viaSku . ' baris tidak mencantumkan barcode di PDF dan '
        . 'dicocokkan lewat SKU.';
}
if ($tanpaMaster > 0) {
    $peringatan[] = $tanpaMaster . ' baris barcodenya belum terdaftar di master barang. '
        . 'Transaksinya tercatat, tapi belum mempengaruhi perhitungan stok.';
}

/* Mode periksa: jalankan seluruh pemeriksaan, jangan tulis apa pun.
 *
 * Dipakai antarmuka ketika penyimpanan gagal dengan jawaban yang tidak bisa
 * diurai. Dengan ini permintaan yang sama persis bisa dikirim ulang — utuh,
 * lalu separuh, lalu seperempat — untuk mengetahui apakah yang menghalangi
 * itu isinya, ukurannya, atau bukan keduanya, tanpa risiko menyimpan impor
 * separuh jadi. Berguna juga sebagai "cek dulu" biasa. */
if (!empty($in['periksa'])) {
    jsonOk([
        'periksa'    => true,
        'baris'      => count($bersih),
        'unit'       => array_sum(array_column($bersih, 'qty')),
        'via_sku'    => $viaSku,
        'peringatan' => $peringatan,
    ]);
}

// --- Simpan dalam satu transaksi -----------------------------------------
$tanggalCetak = null;
$tc = ambilStr($header, 'tanggalCetak', 20);
if ($tc !== '') {
    // PDF memakai dd/mm/yyyy atau dd-mm-yyyy.
    foreach (['d/m/Y', 'd-m-Y', 'Y-m-d'] as $fmt) {
        $d = DateTime::createFromFormat($fmt, $tc);
        if ($d !== false) {
            $tanggalCetak = $d->format('Y-m-d');
            break;
        }
    }
}

$gudangImpor = gudangAktif();
$hasil = dbTransaksi(static function (PDO $pdo) use (
    $noPicking, $fileName, $fileHash, $tanggalCetak, $header, $bersih, $tanggal,
    $packingOleh, $gudangImpor
) {
    $stBatch = $pdo->prepare(
        'INSERT INTO import_batch
            (gudang_id, no_picking, nama_file, file_hash, tanggal_cetak, dicetak_oleh,
             jumlah_pesanan, jumlah_produk, jumlah_baris, user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stBatch->execute([
        $gudangImpor,
        $noPicking,
        $fileName,
        $fileHash,
        $tanggalCetak,
        mb_substr((string)($header['dicetakOleh'] ?? ''), 0, 100),
        (int)($header['jumlahPesanan'] ?? 0),
        (int)($header['jumlahProduk'] ?? 0),
        count($bersih),
        userId(),
    ]);
    $batchId = (int)$pdo->lastInsertId();

    $stRow = $pdo->prepare(
        'INSERT INTO barang_keluar
            (gudang_id, tanggal, master_id, barcode, nama, jumlah, keterangan, no_pesanan,
             packing_oleh, batch_id, user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    // Pertukaran produk dicatat di transaksi yang sama dengan barang
    // keluarnya: kalau salah satunya gagal, keduanya batal, sehingga tidak
    // pernah ada stok terpotong tanpa jejak pertukarannya.
    $stTukar = $pdo->prepare(
        'INSERT INTO pertukaran_barang
            (gudang_id, tanggal, barcode_lama, nama_lama, sku_lama,
             master_id_baru, barcode_baru, nama_baru, sku_baru,
             jumlah, no_pesanan, alasan, batch_id, keluar_id, user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );

    foreach ($bersih as $b) {
        $stRow->execute([
            $gudangImpor,
            $tanggal,
            $b['master_id'],
            $b['barcode'],
            $b['nama'],
            $b['qty'],
            $b['keterangan'],
            $b['no_pesanan'],
            /* Satu nama untuk seluruh isi satu picking list: yang dikerjakan
             * sekali jalan biasanya dikerjakan satu orang, dan meminta nama per
             * baris pada impor berisi ratusan baris hanya akan dikosongkan. */
            $packingOleh,
            $batchId,
            userId(),
        ]);
        $keluarId = (int)$pdo->lastInsertId();

        if ($b['tukar'] !== null) {
            $stTukar->execute([
                $gudangImpor,
                $tanggal,
                $b['tukar']['barcode_lama'],
                $b['tukar']['nama_lama'],
                $b['tukar']['sku_lama'],
                $b['master_id'],
                $b['barcode'],
                $b['nama'],
                $b['sku'],
                $b['qty'],
                mb_substr($b['no_pesanan'], 0, 255),
                $b['tukar']['alasan'],
                $batchId,
                $keluarId,
                userId(),
            ]);
        }
    }

    return $batchId;
});

// Antrian dibuang setelah tersimpan, bukan sebelumnya: kalau penyimpanan
// gagal, potongannya masih ada dan impornya bisa diulang tanpa mengunggah
// seluruh picking list sekali lagi.
if ($selesai) {
    dbExec(
        'DELETE FROM import_antrian WHERE sesi = ? AND user_id <=> ? AND ' . sqlGudang(),
        [$sesi, userId()]
    );
}

catatAktivitas('import', 'batch', $hasil, [
    'no_picking' => $noPicking,
    'nama_file'  => $fileName,
    'baris'      => count($bersih),
]);

$jmlTukar = 0;
foreach ($bersih as $b) {
    if ($b['tukar'] !== null) {
        $jmlTukar++;
    }
}
if ($jmlTukar > 0) {
    $peringatan[] = $jmlTukar . ' baris produknya ditukar. Tercatat di menu Pertukaran barang.';
}

jsonOk([
    'batch_id'     => $hasil,
    'tersimpan'    => count($bersih),
    'pertukaran'   => $jmlTukar,
    'tanpa_master' => $tanpaMaster,
    'peringatan'   => $peringatan,
    'pesan'        => count($bersih) . ' barang keluar berhasil disimpan.',
]);
