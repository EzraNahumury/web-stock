# Uji HTTP — menghantam aplikasi yang benar-benar berjalan

Berbeda dengan `tools/uji_html.js` dan `tools/uji_layar.js`, yang menggambar
layar di dalam DOM tiruan, suite di sini **menembak endpoint sungguhan lewat
HTTP**, memeriksa hasilnya langsung di basis data, lalu mengembalikan keadaan
basis data seperti semula.

## Kenapa ada di repo, bukan di folder sementara

Suite ini dulu ditulis dan dijalankan dari folder sementara. Pada 24 Oktober
2026 folder itu dibersihkan sistem dan **sebelas suite hilang sekaligus** —
termasuk yang menjaga pencatatan retur, pencabutan centang keterangan, dan
penghapusan catatan pertukaran. Yang hilang tidak bisa dikembalikan, dan
cakupannya baru ketahuan hilang ketika dibutuhkan.

Karena itu suite yang tersisa dipindah ke sini. Uji yang hanya hidup di folder
sementara bukan uji; ia hanya kebetulan pernah lulus.

## Menjalankan

Butuh dua hal: basis data hidup, dan satu server PHP.

```bash
php -S 127.0.0.1:8099 -t .
node tools/http/uji_tersusul.cjs
```

Seluruhnya sekaligus:

```bash
for f in tools/http/uji_*.cjs; do printf '%-28s ' "$f"; node "$f" | tail -1; done
```

**Jangan dipipa ke `head`.** Pipe yang ditutup lebih awal membunuh prosesnya
di tengah jalan, pembersihannya tidak pernah berjalan, dan jalan berikutnya
mulai dari basis data yang kotor — kegagalannya lalu terlihat seperti bug
aplikasi. Pakai `> berkas` lalu baca berkasnya, atau `| tail`.

Alamat lain lewat `UJI_BASE`. Ini yang dipakai untuk mengujinya pada collation
yang berbeda dari mesin pengembangan — bentuk galat yang dulu menjatuhkan
Dashboard di server dan tidak pernah bisa ditiru secara lokal:

```bash
WMS_DB_COLLATION=utf8mb4_unicode_ci php -S 127.0.0.1:8100 -t .
UJI_BASE=http://127.0.0.1:8100 node tools/http/uji_tersusul.cjs
```

## Isinya

| Berkas | Yang dijaga |
|---|---|
| `uji_tersusul.cjs` | Retur yang keterangannya mengembalikan barang ke stok tapi barang masuknya tidak pernah dibuat; penyusulan lewat tombol maupun lewat centang di Master |
| `uji_retur_banyak.cjs` | Satu pesanan berisi beberapa produk, termasuk pembatalan penuh saat satu produk ditolak |
| `uji_accurate3.cjs` | Penanda Accurate tiga keadaan, dan "tidak masuk" yang tidak boleh terhitung sebagai "belum" |
| `uji_deadstok.cjs` | Barang deadstok: mencatatnya tidak menggerakkan stok, hanya "dibuang" yang menggerakkan |
| `uji_minimal.cjs` | Setel ambang stok minimal, satuan maupun massal |
| `uji_opname_hp.cjs` | Nama & SKU di PDF opname, unduhan Excel, stok accurate minus, centang massal, penyesuaian massal |
| `uji_pdf_lengkap.cjs` | Tiap sel di SELURUH laporan PDF: tidak ada yang terpotong |
| `uji_revisi_nov24.cjs` | Penyaring tanggal/status daftar opname, impor Accurate lewat kode barang + pembaca CSV, kolom Di-packing oleh |
| `uji_opname_hidup.cjs` | Laporan opname hidup selama berjalan (barang masuk ikut ter-update) dan diam sesudah ditandai selesai |
| `uji_cari_beku.cjs` | Cari barang masuk/keluar lewat nama & SKU katalog, PDF ikut pencarian, dan laporan opname yang ditutup angkanya beku |
| `uji_izin_hapus.cjs` | Hak hapus per menu: tidak bocor antar menu, ikut tercabut bersama akses menunya, mati untuk peran "hanya baca", dan jejak penghapusan log yang tidak bisa dihapus operator |
| `uji_gudang.cjs` | Dua gudang dalam satu aplikasi: transaksi, stok, ambang minimal, opname, dan log tidak bocor antar gudang; baris gudang lain tidak bisa disentuh lewat tebak-id; hak gudang per akun; dan katalog yang memang tetap bersama |

## Aturan menulis suite di sini

1. **Kembalikan keadaan basis data.** Catat `MAX(id)` di awal, hapus yang di
   atasnya di akhir, dan tegaskan dengan `cek()` bahwa keadaannya benar-benar
   kembali. Suite yang meninggalkan sampah membuat suite berikutnya gagal
   karena alasan yang salah.
2. **Pasang sendiri keadaan yang diasumsikan.** Jangan mengandalkan isi tabel
   `keterangan` apa adanya — dua suite di sini sengaja mengubahnya. Suite yang
   lulus-tidaknya bergantung pada urutan jalan lebih buruk daripada tidak ada
   suite sama sekali.
3. **Beri penanda pada baris yang dibuat**, lalu saring dengan penanda itu.
   Angka ringkasan dihitung atas seluruh hasil penyaring; tanpa penanda ia ikut
   menghitung data nyata.
4. **Tanggal hari ini ditanyakan ke database (`CURDATE()`), bukan dihitung di
   Node atau PHP polos.** `new Date().toISOString()` memberi tanggal UTC, dan
   `php -r` tanpa memuat bootstrap aplikasi juga tidak memakai `Asia/Jakarta`.
   Di pagi hari waktu Indonesia keduanya masih menyebut tanggal kemarin,
   sehingga penyaring rentang tidak mengenai apa pun dan penegasannya lolos
   sebagai `0 == 0` — tanpa menguji apa pun. Yang menulis `created_at` adalah
   database, jadi database yang ditanya.
5. **Tegaskan pada barisnya, bukan pada jumlahnya**, bila tindakan yang diuji
   ikut menulis baris baru ke tabel yang sama. Penghapusan log mencatat jejak
   penghapusannya sendiri, jadi jumlahnya memang naik; yang harus dibuktikan
   adalah baris tertentu tetap hidup.
6. **Jangan menuntut nol pada tabel yang dipakai bersama suite lain.**
   Ambil hitungan awalnya, lalu tegaskan selisihnya. `uji_gudang.cjs` sempat
   menuntut "nol koreksi opname di gudang 1" dan gagal — bukan karena ada yang
   bocor, melainkan karena suite opname yang berjalan lebih dulu di baterai
   yang sama memang sah meninggalkan koreksi bertanggal hari ini di sana.
7. **Kalau sebuah kolom pensiun, ganti namanya — jangan dibiarkan.** Saat
   `stok_awal` dan `stok_minimal` pindah dari `master_barang` ke
   `gudang_barang`, kolom lamanya diubah menjadi `*_arsip` (migrasi 040).
   Kalau dibiarkan, setiap query yang luput diperbarui akan membaca angka
   gudang lama tanpa melempar galat apa pun dan menyajikannya sebagai milik
   gudang baru. Dengan namanya diubah, yang terlewat gagal seketika dengan
   `Unknown column` — termasuk di suite ini, yang ikut ketahuan memakai rumus
   lama di tujuh berkas.
8. **Periksa basis datanya, bukan hanya jawaban HTTP-nya.** Seluruh bug stok
   yang pernah lolos di proyek ini lolos karena jawabannya 200 dan terlihat
   benar.
