-- @lewati-jika-kolom: users.gudang
--
-- 039_users_gudang.sql — gudang mana saja yang boleh dibuka sebuah akun.
--
-- Bentuknya mengikuti kolom `akses` dan `hapus` yang sudah ada: daftar JSON,
-- NULL berarti "bawaan". Bawaannya sengaja HANYA gudang 1.
--
-- Kalau bawaannya "semua gudang", setiap akun yang sudah ada mendadak bisa
-- melihat isi gudang Solo pada deploy berikutnya, tanpa ada yang memutuskan
-- itu. Dengan bawaan gudang 1, tidak ada satu pun akun yang berubah
-- perilakunya karena migrasi ini — persis seperti sebelumnya — dan akses ke
-- gudang kedua adalah keputusan yang harus diambil admin satu per satu.
--
-- Admin dikecualikan di kode (lihat includes/gudang.php): perannya memang
-- melihat seluruhnya, dan tanpa itu tidak ada seorang pun yang bisa membuka
-- gudang 2 untuk pertama kalinya.

SET NAMES utf8mb4;

ALTER TABLE users
  ADD COLUMN gudang TEXT NULL AFTER hapus;
