-- @lewati-jika-kolom: deadstok.gudang_id
--
-- 033_gudang_deadstok.sql — kolom gudang pada deadstok.
--
-- Deadstok adalah barang di rak gudang tertentu.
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

ALTER TABLE deadstok
  ADD COLUMN gudang_id INT UNSIGNED NOT NULL DEFAULT 1 AFTER id,
  ADD INDEX idx_gudang (gudang_id, deleted_at);
