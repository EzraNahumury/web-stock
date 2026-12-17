-- @lewati-jika-kolom: master_barang.stok_awal_arsip
--
-- 040_master_stok_arsip.sql — kolom stok lama di master_barang dipensiunkan.
--
-- stok_awal dan stok_minimal sudah pindah ke gudang_barang (migrasi 038).
-- Yang berbahaya sekarang bukan kolom lamanya hilang, melainkan kolom
-- lamanya TETAP ADA dan masih berisi angka AVA: query mana pun yang luput
-- diperbarui akan membaca m.stok_awal, tidak melempar galat apa pun, dan
-- diam-diam menyajikan stok awal AVA sebagai milik gudang Solo.
--
-- Karena itu namanya diubah, bukan dibiarkan. Setiap query yang terlewat
-- kini gagal seketika dengan "Unknown column 'm.stok_awal'" — keras,
-- langsung, dan tertangkap uji. Kesalahan yang berisik jauh lebih murah
-- daripada kesalahan yang betul-betul tampak benar.
--
-- Tidak dibuang sama sekali supaya angka aslinya masih bisa dicocokkan
-- bila ternyata ada yang keliru saat pemindahan.

SET NAMES utf8mb4;

-- Susulan untuk baris yang terlewat di 038: barang yang sudah di-soft
-- delete tidak ikut tersalin ke sana. Kalau suatu saat dipulihkan, stok
-- awalnya harus sudah ada, bukan nol.
INSERT IGNORE INTO gudang_barang (gudang_id, master_id, stok_awal, stok_minimal)
SELECT 1, m.id, m.stok_awal, m.stok_minimal FROM master_barang m;

ALTER TABLE master_barang
  CHANGE stok_awal    stok_awal_arsip    INT NOT NULL DEFAULT 0,
  CHANGE stok_minimal stok_minimal_arsip INT NOT NULL DEFAULT 0;
