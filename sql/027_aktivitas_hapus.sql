-- ============================================================================
-- 027_aktivitas_hapus.sql
--
-- Baris log aktivitas bisa disingkirkan dari layar.
--
-- SOFT DELETE, SAMA SEPERTI TABEL LAIN
-- Barisnya tidak benar-benar dibuang; deleted_at diisi dan seluruh query
-- menyaringnya. Alasannya lebih kuat di sini daripada di tabel mana pun:
-- yang dihapus adalah catatan siapa melakukan apa, jadi salah hapus tidak
-- meninggalkan apa-apa untuk ditelusuri. Dengan soft delete, barisnya masih
-- ada di database dan bisa dikembalikan lewat SQL bila ternyata keliru.
--
-- INDEKSNYA
-- Daftar aktivitas selalu diurutkan created_at menurun dan kini disaring
-- deleted_at IS NULL, jadi keduanya dipasang sebagai satu indeks.
--
-- Jalankan SETELAH 026_izin_hapus.sql.
-- ============================================================================

SET NAMES utf8mb4;

-- @lewati-jika-kolom: activity_log.deleted_at

ALTER TABLE activity_log
  ADD COLUMN deleted_at DATETIME NULL,
  ADD INDEX idx_hapus (deleted_at, created_at);
