-- ============================================================================
-- 026_izin_hapus.sql
--
-- Hak menghapus catatan, per akun dan per menu.
--
-- SEBABNYA
-- Sampai sekarang bolehHapus() terkunci pada peran admin, di seluruh menu
-- sekaligus. Satu-satunya cara memberi seorang petugas hak menghapus adalah
-- mengangkatnya jadi admin — yang sekalian memberinya menu Pengguna, dan
-- dengan itu kemampuan mengangkat siapa pun jadi admin. Terlalu besar untuk
-- kebutuhan sekecil "boleh membatalkan catatan yang salah".
--
-- BENTUKNYA SAMA DENGAN `akses`
-- Daftar id menu dalam JSON. Sengaja dipisah dari `akses`, bukan ditandai di
-- dalamnya: melihat dan menghapus adalah dua keputusan berbeda, dan sebagian
-- besar akun yang boleh membuka sebuah menu tidak boleh menghapus isinya.
--
-- BAWAANNYA NOL, BUKAN SEMUA
-- Kolom NULL berarti tidak boleh menghapus apa pun. Seluruh akun yang sudah
-- ada karena itu berperilaku persis seperti sebelum migrasi ini: admin tetap
-- bisa menghapus di mana saja karena perannya, yang lain tidak bisa di mana
-- pun sampai admin mencentangnya satu per satu. Pembaruan tidak boleh
-- mendadak memberi akun lama hak yang dulu tidak dimilikinya.
--
-- Jalankan SETELAH 025_packing_oleh.sql.
-- ============================================================================

SET NAMES utf8mb4;

-- @lewati-jika-kolom: users.hapus

ALTER TABLE users
  ADD COLUMN hapus TEXT NULL AFTER akses;
