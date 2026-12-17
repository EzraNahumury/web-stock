-- @lewati-jika-kolom: barang_masuk.gudang_id
--
-- 029_gudang_barang_masuk.sql — kolom gudang pada barang_masuk.
--
-- Agregat stok masuk disaring per gudang, jadi indeksnya mengulang idx_agregat dengan gudang_id di depan.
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

ALTER TABLE barang_masuk
  ADD COLUMN gudang_id INT UNSIGNED NOT NULL DEFAULT 1 AFTER id,
  ADD INDEX idx_gudang (gudang_id, master_id, deleted_at, jumlah);
