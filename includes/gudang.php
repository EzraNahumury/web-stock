<?php
/**
 * includes/gudang.php — gudang mana yang sedang dibuka, dan siapa boleh apa.
 *
 * Satu aplikasi, satu login, beberapa gudang. Stok, transaksi, dan log
 * aktivitas tiap gudang tidak boleh tercampur sama sekali.
 *
 * Seluruh query yang menyentuh data bertuan-gudang WAJIB menyaring dengan
 * gudangAktif(). Yang berbahaya di sini bukan query yang salah — query yang
 * lupa disaring tidak melempar galat apa pun, ia hanya mengembalikan baris
 * gudang lain, dan angkanya baru ketahuan salah saat stok opname berbulan
 * kemudian. Karena itu penjaganya bukan ketelitian, melainkan
 * tools/http/uji_gudang.cjs: berkas itu mengisi data di dua gudang lalu
 * memukul setiap endpoint daftar dan menuntut nol baris bocor.
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

/** Gudang yang dipakai bila sesi belum memilih apa pun. */
const GUDANG_BAWAAN = 1;

/**
 * Seluruh gudang yang aktif, urut tampilan.
 *
 * @return array<int, array<string, mixed>>
 */
function daftarGudang(): array
{
    static $cache = null;
    if ($cache !== null) {
        return $cache;
    }
    try {
        $cache = dbAll(
            'SELECT id, kode, nama FROM gudang
              WHERE aktif = 1 AND deleted_at IS NULL
              ORDER BY urutan, id'
        );
    } catch (Throwable $e) {
        // Database lama yang belum kena migrasi 028: jangan sampai seluruh
        // aplikasi mati hanya karena tabelnya belum ada.
        $cache = [['id' => GUDANG_BAWAAN, 'kode' => 'AVA', 'nama' => 'Warehouse AVA']];
    }
    if (!$cache) {
        $cache = [['id' => GUDANG_BAWAAN, 'kode' => 'AVA', 'nama' => 'Warehouse AVA']];
    }
    return $cache;
}

/** Id seluruh gudang aktif. @return int[] */
function idGudangAda(): array
{
    $out = [];
    foreach (daftarGudang() as $g) {
        $out[] = (int)$g['id'];
    }
    return $out;
}

/** Satu gudang berdasarkan id, atau null. @return array<string,mixed>|null */
function gudangInfo(int $id): ?array
{
    foreach (daftarGudang() as $g) {
        if ((int)$g['id'] === $id) {
            return $g;
        }
    }
    return null;
}

/**
 * Gudang mana saja yang boleh dibuka akun ini.
 *
 * Admin selalu seluruhnya: tanpa itu tidak ada seorang pun yang bisa membuka
 * gudang baru untuk pertama kalinya, karena daftar akses hanya bisa diisi
 * dari dalam aplikasi.
 *
 * Akun lain: isi kolom users.gudang. Kosong atau NULL berarti GUDANG_BAWAAN
 * saja — sengaja, bukan "semua". Dengan bawaan "semua", setiap akun yang
 * sudah ada mendadak bisa melihat isi gudang kedua pada deploy berikutnya
 * tanpa ada yang memutuskan itu.
 *
 * @return int[]
 */
function gudangSaya(): array
{
    static $cache = null;
    if ($cache !== null) {
        return $cache;
    }

    require_once __DIR__ . '/izin.php';
    $u    = userDb();
    $ada  = idGudangAda();

    if ($u === null) {
        $cache = [];
        return $cache;
    }
    if (($u['role'] ?? '') === 'admin') {
        $cache = $ada;
        return $cache;
    }

    $mentah = (!isset($u['gudang']) || $u['gudang'] === null || $u['gudang'] === '')
        ? null
        : json_decode((string)$u['gudang'], true);

    if (!is_array($mentah) || !$mentah) {
        $cache = in_array(GUDANG_BAWAAN, $ada, true) ? [GUDANG_BAWAAN] : [];
        return $cache;
    }

    $pilih = [];
    foreach ($mentah as $v) {
        $v = (int)$v;
        if (in_array($v, $ada, true) && !in_array($v, $pilih, true)) {
            $pilih[] = $v;
        }
    }
    // Daftar yang tersisa kosong (mis. gudangnya sudah dinonaktifkan) jatuh
    // ke bawaan, bukan ke "tidak ada": akun tanpa gudang sama sekali tidak
    // bisa membuka layar mana pun, dan itu bukan yang dimaksud admin saat
    // menonaktifkan sebuah gudang.
    $cache = $pilih ?: (in_array(GUDANG_BAWAAN, $ada, true) ? [GUDANG_BAWAAN] : []);
    return $cache;
}

/** Boleh membuka gudang ini? */
function bolehGudang(int $id): bool
{
    return in_array($id, gudangSaya(), true);
}

/**
 * Gudang yang sedang dibuka.
 *
 * Selalu divalidasi ulang terhadap gudangSaya(), bukan dipercaya begitu saja
 * dari sesi: pencabutan akses harus berlaku pada permintaan berikutnya, sama
 * seperti pencabutan menu, bukan menunggu orangnya logout.
 */
function gudangAktif(): int
{
    $boleh = gudangSaya();
    if (!$boleh) {
        return GUDANG_BAWAAN;
    }

    $sesi = isset($_SESSION['gudang_id']) ? (int)$_SESSION['gudang_id'] : 0;
    if ($sesi > 0 && in_array($sesi, $boleh, true)) {
        return $sesi;
    }

    $jatuh = in_array(GUDANG_BAWAAN, $boleh, true) ? GUDANG_BAWAAN : $boleh[0];
    $_SESSION['gudang_id'] = $jatuh;
    return $jatuh;
}

/** Pindah gudang. Mengembalikan false bila akun ini tidak boleh membukanya. */
function setGudangAktif(int $id): bool
{
    if (!bolehGudang($id)) {
        return false;
    }
    $_SESSION['gudang_id'] = $id;
    return true;
}

/**
 * Gudang aktif sebagai array siap tampil.
 *
 * @return array<string, mixed>
 */
function gudangAktifInfo(): array
{
    $id = gudangAktif();
    $g  = gudangInfo($id);
    return $g !== null
        ? ['id' => (int)$g['id'], 'kode' => (string)$g['kode'], 'nama' => (string)$g['nama']]
        : ['id' => $id, 'kode' => '?', 'nama' => 'Gudang ' . $id];
}

/**
 * Gudang asal sebuah baris data, bukan gudang yang sedang dibuka.
 *
 * Dipakai jalur penyelarasan yang menyentuh baris LINTAS gudang sekaligus —
 * misalnya ketika centang "menambah stok" pada sebuah keterangan diubah dan
 * seluruh retur berketerangan itu harus disusul. Memakai gudangAktif() di
 * sana akan menumpuk stok seluruh gudang ke gudang yang kebetulan sedang
 * dibuka admin: satu rak naik tanpa pernah menerima barang, rak lainnya
 * tidak pernah terkoreksi. Stoknya harus mendarat di tempat barisnya
 * dicatat.
 *
 * Jatuh ke gudang aktif hanya bila barisnya memang belum punya — yaitu saat
 * baris itu sedang dibuat sekarang.
 */
function gudangBaris(array $baris): int
{
    $id = isset($baris['gudang_id']) ? (int)$baris['gudang_id'] : 0;
    return $id > 0 ? $id : gudangAktif();
}

/**
 * Simpan stok awal dan ambang minimal sebuah barang di sebuah gudang.
 *
 * UPSERT, bukan UPDATE: gudang yang baru dibuat sengaja tidak punya satu
 * baris pun di gudang_barang, jadi kali pertama sebuah angka diisi di sana
 * barisnya memang belum ada. UPDATE akan sukses tanpa mengubah apa pun dan
 * tidak melaporkan apa-apa.
 */
function simpanStokGudang(int $gudangId, int $masterId, int $stokAwal, int $stokMinimal): void
{
    dbExec(
        'INSERT INTO gudang_barang (gudang_id, master_id, stok_awal, stok_minimal)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
            stok_awal    = VALUES(stok_awal),
            stok_minimal = VALUES(stok_minimal)',
        [$gudangId, $masterId, $stokAwal, $stokMinimal]
    );
}

/**
 * Ubah HANYA ambang minimal, biarkan stok awalnya apa adanya.
 *
 * Dipakai layar Stok minimal, yang tidak pernah bermaksud menyentuh stok
 * awal. Lewat simpanStokGudang() layar itu akan menimpa stok awal dengan
 * nilai yang tidak pernah dikirimnya.
 *
 * @return int jumlah baris yang benar-benar berubah
 */
function simpanAmbangGudang(int $gudangId, array $masterIds, int $ambang): int
{
    $bersih = [];
    foreach ($masterIds as $v) {
        $v = (int)$v;
        if ($v > 0 && !in_array($v, $bersih, true)) {
            $bersih[] = $v;
        }
    }
    if (!$bersih) {
        return 0;
    }

    $nilai  = [];
    $params = [];
    foreach ($bersih as $mid) {
        $nilai[]  = '(?, ?, 0, ?)';
        $params[] = $gudangId;
        $params[] = $mid;
        $params[] = $ambang;
    }

    // stok_awal = 0 hanya berlaku untuk baris yang BARU lahir di sini; yang
    // sudah ada tidak disebut dalam klausa UPDATE, jadi tidak tersentuh.
    return dbExec(
        'INSERT INTO gudang_barang (gudang_id, master_id, stok_awal, stok_minimal)
         VALUES ' . implode(', ', $nilai) . '
         ON DUPLICATE KEY UPDATE stok_minimal = VALUES(stok_minimal)',
        $params
    );
}

/**
 * Potongan SQL penyaring gudang aktif, untuk disisipkan ke daftar WHERE.
 *
 *   $where[] = sqlGudang('d');     ->  "d.gudang_id = 2"
 *
 * Nomornya ditanam langsung, bukan lewat parameter, dengan alasan yang sama
 * seperti sqlJoinAgregat(): penyaring ini masuk ke belasan query yang sudah
 * punya daftar parameternya sendiri, dan menyelipkan satu parameter baru ke
 * tengah daftar adalah cara termudah menggeser urutan parameter tanpa ada
 * yang menyadarinya. Nilainya int yang sudah dicocokkan dengan daftar
 * gudang di database, bukan teks dari permintaan, jadi aman ditanam.
 */
function sqlGudang(string $alias = ''): string
{
    $awalan = $alias === '' ? '' : $alias . '.';
    return $awalan . 'gudang_id = ' . (int)gudangAktif();
}

/**
 * Gudang yang boleh dibuka akun ini, siap tampil di pemilih.
 *
 * @return array<int, array<string, mixed>>
 */
function daftarGudangSaya(): array
{
    $boleh = gudangSaya();
    $out   = [];
    foreach (daftarGudang() as $g) {
        if (in_array((int)$g['id'], $boleh, true)) {
            $out[] = ['id' => (int)$g['id'], 'kode' => (string)$g['kode'], 'nama' => (string)$g['nama']];
        }
    }
    return $out;
}
