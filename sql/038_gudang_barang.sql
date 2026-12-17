-- @lewati-jika-tabel: gudang_barang
--
-- 038_gudang_barang.sql — stok awal dan ambang minimal, per gudang.
--
-- Katalog barang dipakai bersama dua gudang, tapi dua angka di dalamnya
-- jelas bukan milik bersama:
--
--   stok_awal     keadaan rak saat pencatatan dimulai. Milik AVA sepenuhnya
--                 (92.573 unit). Dibiarkan di master_barang, gudang Solo
--                 akan lahir dengan mewarisi seluruh stok AVA.
--
--   stok_minimal  ambang "perlu order". Kecepatan jual dan ukuran rak kedua
--                 gudang berbeda, jadi angkanya pun harus berbeda.
--
-- Keduanya pindah ke sini. Baris yang belum ada diperlakukan sebagai nol
-- (LEFT JOIN + COALESCE), jadi gudang baru tidak perlu diisi lebih dulu
-- satu per satu sebelum bisa dipakai.

CREATE TABLE gudang_barang (
  gudang_id    INT UNSIGNED NOT NULL,
  master_id    INT UNSIGNED NOT NULL,
  stok_awal    INT          NOT NULL DEFAULT 0,
  stok_minimal INT          NOT NULL DEFAULT 0,
  created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (gudang_id, master_id),
  KEY idx_master (master_id),
  CONSTRAINT fk_gb_gudang FOREIGN KEY (gudang_id) REFERENCES gudang(id)        ON DELETE CASCADE,
  CONSTRAINT fk_gb_master FOREIGN KEY (master_id) REFERENCES master_barang(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Seluruh angka yang ada sekarang menjadi milik gudang 1 (AVA). Gudang 2
-- tidak diberi baris sama sekali: itulah yang membuatnya mulai dari nol.
INSERT INTO gudang_barang (gudang_id, master_id, stok_awal, stok_minimal)
SELECT 1, m.id, m.stok_awal, m.stok_minimal
  FROM master_barang m
 WHERE m.deleted_at IS NULL;
