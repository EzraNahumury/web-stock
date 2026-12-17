-- @lewati-jika-kolom: pertukaran_barang.gudang_id
--
-- 032_gudang_pertukaran_barang.sql — kolom gudang pada pertukaran_barang.
--
-- Pertukaran memindahkan stok antar barang di dalam satu gudang.
--
-- DEFAULT 1 bukan sekadar kenyamanan: tanpa itu, seluruh baris yang sudah
-- ada akan bernilai NULL dan hilang dari setiap penyaringan gudang. Dengan
-- DEFAULT 1 semuanya langsung menjadi milik gudang yang sudah berjalan,
-- tanpa UPDATE besar yang bisa gagal di tengah jalan.
--
-- NOT NULL juga disengaja. Baris tanpa gudang adalah baris yang tidak bisa
-- dilihat siapa pun dan tidak masuk hitungan stok mana pun — lebih baik
-- ditolak saat menyimpan daripada menghilang diam-diam.

SET NAMES utf8mb4;

ALTER TABLE pertukaran_barang
  ADD COLUMN gudang_id INT UNSIGNED NOT NULL DEFAULT 1 AFTER id,
  ADD INDEX idx_gudang (gudang_id, deleted_at);
