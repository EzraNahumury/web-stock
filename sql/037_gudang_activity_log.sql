-- @lewati-jika-kolom: activity_log.gudang_id
--
-- 037_gudang_activity_log.sql — kolom gudang pada activity_log.
--
-- Log aktivitas dipisah per gudang atas permintaan: orang gudang Solo tidak perlu melihat jejak gudang AVA, dan sebaliknya.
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

ALTER TABLE activity_log
  ADD COLUMN gudang_id INT UNSIGNED NOT NULL DEFAULT 1 AFTER id,
  ADD INDEX idx_gudang (gudang_id, deleted_at, created_at);
