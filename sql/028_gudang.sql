-- @lewati-jika-tabel: gudang
--
-- 028_gudang.sql — dua gudang dalam satu aplikasi.
--
-- Sampai sekarang aplikasi ini melayani satu gudang, dan tidak ada satu pun
-- kolom yang menyebutkan gudang mana. Permintaannya: gudang kedua (Ayres
-- Solo) dengan alur yang sama persis, tapi stok, transaksi, dan log
-- aktivitasnya TIDAK BOLEH tercampur dengan yang sekarang.
--
-- Dipilih satu aplikasi dengan pemilih gudang, bukan dua pemasangan
-- terpisah, karena yang diminta satu web dan satu login.
--
-- Katalog barang (master_barang) SENGAJA tidak ikut dipisah: keduanya
-- menjual barang yang sama, jadi satu katalog dipakai berdua. Yang dipisah
-- adalah angkanya — stok awal, ambang minimal, dan seluruh transaksi.

CREATE TABLE gudang (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kode       VARCHAR(20)  NOT NULL,
  nama       VARCHAR(100) NOT NULL,
  urutan     INT          NOT NULL DEFAULT 0,
  aktif      TINYINT(1)   NOT NULL DEFAULT 1,
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP    NULL DEFAULT NULL,
  UNIQUE KEY uq_kode (kode),
  KEY idx_urut (aktif, deleted_at, urutan)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- id 1 dipaku untuk gudang yang sudah berjalan. Seluruh migrasi berikutnya
-- memberi DEFAULT 1 pada kolom gudang_id, sehingga semua data yang sudah
-- ada otomatis menjadi milik gudang ini tanpa satu pun UPDATE besar.
INSERT INTO gudang (id, kode, nama, urutan) VALUES
  (1, 'AVA',  'Warehouse AVA', 10),
  (2, 'SOLO', 'Ayres Solo',    20);
