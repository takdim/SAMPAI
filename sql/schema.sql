-- Skema MySQL SAMPAI (MySQL 8 / MariaDB 10.6+). Dijalankan oleh: npm run db:setup
-- Waktu disimpan sebagai epoch milidetik (UTC), ditampilkan dalam WITA oleh aplikasi.
-- Kolom `seq` = nomor urut perubahan untuk sinkronisasi bertahap ke klien.

CREATE TABLE IF NOT EXISTS meta (
  k VARCHAR(32) PRIMARY KEY,
  v BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO meta (k, v) VALUES ('seq', 0);
INSERT IGNORE INTO meta (k, v) VALUES ('delivery_radius_m', 50);

CREATE TABLE IF NOT EXISTS kelurahan (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(64) NOT NULL UNIQUE,
  kecamatan VARCHAR(64) NOT NULL DEFAULT '-',
  office_lat DOUBLE NULL,
  office_lng DOUBLE NULL,
  sort_order INT NOT NULL DEFAULT 100
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  uid VARCHAR(64) PRIMARY KEY,
  email VARCHAR(190) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  role VARCHAR(32) NOT NULL,
  kelurahan VARCHAR(64) NULL,
  password_hash VARCHAR(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Tidak ada kolom NIK. Nama hanya tersamar; kunci cek status berupa hash bergaram.
CREATE TABLE IF NOT EXISTS packages (
  id VARCHAR(16) PRIMARY KEY,
  period VARCHAR(16) NOT NULL,
  item_type VARCHAR(80) NOT NULL,
  batch_id VARCHAR(40) NOT NULL,
  kecamatan VARCHAR(64) NOT NULL,
  kelurahan VARCHAR(64) NOT NULL,
  rt_rw VARCHAR(32) NOT NULL,
  recipient_masked_name VARCHAR(40) NOT NULL,
  recipient_ref_hash VARCHAR(64) NOT NULL,
  lookup_key_hash CHAR(64) NOT NULL,
  priority_home_delivery TINYINT(1) NOT NULL DEFAULT 0,
  priority_reason VARCHAR(16) NULL,
  status VARCHAR(24) NOT NULL,
  current_holder_uid VARCHAR(64) NULL,
  current_holder_name VARCHAR(120) NULL,
  current_holder_role VARCHAR(32) NULL,
  stage_entered_at BIGINT NOT NULL,
  created_at BIGINT NOT NULL,
  last_updated_at BIGINT NOT NULL,
  reschedule_count INT NOT NULL DEFAULT 0,
  next_visit TEXT NULL,
  needs_verification TINYINT(1) NOT NULL DEFAULT 0,
  has_anomaly TINYINT(1) NOT NULL DEFAULT 0,
  sanggah_aktif TINYINT(1) NOT NULL DEFAULT 0,
  delivery_proof TEXT NULL,
  manual_entry TINYINT(1) NOT NULL DEFAULT 0,
  seq BIGINT NOT NULL DEFAULT 0,
  INDEX idx_pkg_kel (kelurahan),
  INDEX idx_pkg_status (status),
  INDEX idx_pkg_lookup (lookup_key_hash),
  INDEX idx_pkg_seq (seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Jejak serah terima: hanya boleh ditambah (dijaga trigger di bawah)
-- Lokasi rumah penerima (data pribadi). Terpisah dari tabel paket agar hanya dikirim ke
-- agen pemegang paket dan Admin Dinsos; setiap pembukaan dicatat di access_logs.
CREATE TABLE IF NOT EXISTS recipient_locations (
  package_id VARCHAR(16) PRIMARY KEY,
  kelurahan VARCHAR(64) NOT NULL,
  lat DECIMAL(9,6) NOT NULL,
  lng DECIMAL(9,6) NOT NULL,
  alamat_teks VARCHAR(200) NOT NULL,
  patokan VARCHAR(200) NOT NULL,
  rt VARCHAR(3) NOT NULL,
  rw VARCHAR(3) NOT NULL,
  sumber_lokasi VARCHAR(16) NOT NULL,
  akurasi_meter INT NULL,
  lokasi_diverifikasi TINYINT(1) NOT NULL DEFAULT 0,
  diperbarui_oleh VARCHAR(120) NOT NULL,
  diperbarui_pada BIGINT NOT NULL,
  simulasi TINYINT(1) NOT NULL DEFAULT 1,
  seq BIGINT NOT NULL DEFAULT 0,
  INDEX idx_loc_kel (kelurahan),
  INDEX idx_loc_seq (seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS handover_logs (
  id VARCHAR(40) PRIMARY KEY,
  package_id VARCHAR(16) NOT NULL,
  event VARCHAR(16) NOT NULL,
  from_stage VARCHAR(16) NOT NULL,
  to_stage VARCHAR(16) NOT NULL,
  status_after VARCHAR(24) NOT NULL,
  actor_uid VARCHAR(64) NOT NULL,
  actor_name VARCHAR(120) NOT NULL,
  actor_role VARCHAR(32) NOT NULL,
  lat DOUBLE NULL,
  lng DOUBLE NULL,
  `timestamp` BIGINT NOT NULL,
  note VARCHAR(255) NULL,
  seq BIGINT NOT NULL DEFAULT 0,
  INDEX idx_log_pkg (package_id),
  INDEX idx_log_actor (actor_uid),
  INDEX idx_log_seq (seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS anomalies (
  id VARCHAR(64) PRIMARY KEY,
  type VARCHAR(24) NOT NULL,
  kelurahan VARCHAR(64) NOT NULL,
  affected_package_ids TEXT NOT NULL,
  severity VARCHAR(8) NOT NULL,
  status VARCHAR(16) NOT NULL,
  ai_summary TEXT NULL,
  ai_source VARCHAR(8) NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  history TEXT NOT NULL,
  seq BIGINT NOT NULL DEFAULT 0,
  INDEX idx_anom_seq (seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS disputes (
  id VARCHAR(16) PRIMARY KEY,
  package_id VARCHAR(16) NOT NULL,
  kelurahan VARCHAR(64) NOT NULL,
  category VARCHAR(20) NOT NULL,
  description TEXT NOT NULL,
  has_photo TINYINT(1) NOT NULL DEFAULT 0,
  status VARCHAR(12) NOT NULL,
  response_note TEXT NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  seq BIGINT NOT NULL DEFAULT 0,
  INDEX idx_disp_pkg (package_id),
  INDEX idx_disp_seq (seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dispute_messages (
  id VARCHAR(40) PRIMARY KEY,
  dispute_id VARCHAR(16) NOT NULL,
  sender VARCHAR(16) NOT NULL,
  status_after VARCHAR(12) NULL,
  note TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  INDEX idx_dmsg_disp (dispute_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Log akses data sensitif oleh Admin Dinsos: hanya boleh ditambah
CREATE TABLE IF NOT EXISTS access_logs (
  id VARCHAR(40) PRIMARY KEY,
  actor_uid VARCHAR(64) NOT NULL,
  actor_name VARCHAR(120) NOT NULL,
  actor_role VARCHAR(32) NOT NULL,
  action VARCHAR(32) NOT NULL,
  target VARCHAR(64) NOT NULL,
  `at` BIGINT NOT NULL,
  seq BIGINT NOT NULL DEFAULT 0,
  INDEX idx_akses_seq (seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Foto bukti terima & lampiran sanggah (JPEG terkompresi). Foto wajah tidak pernah disimpan.
CREATE TABLE IF NOT EXISTS photos (
  id VARCHAR(80) PRIMARY KEY,
  data_url MEDIUMTEXT NOT NULL,
  uploader_uid VARCHAR(64) NULL,
  created_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Jejak audit tahan ubah: UPDATE/DELETE pada log ditolak database
DROP TRIGGER IF EXISTS trg_handover_logs_no_update;
CREATE TRIGGER trg_handover_logs_no_update BEFORE UPDATE ON handover_logs FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'handover_logs hanya boleh ditambah';
DROP TRIGGER IF EXISTS trg_handover_logs_no_delete;
CREATE TRIGGER trg_handover_logs_no_delete BEFORE DELETE ON handover_logs FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'handover_logs hanya boleh ditambah';
DROP TRIGGER IF EXISTS trg_access_logs_no_update;
CREATE TRIGGER trg_access_logs_no_update BEFORE UPDATE ON access_logs FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'access_logs hanya boleh ditambah';
DROP TRIGGER IF EXISTS trg_access_logs_no_delete;
CREATE TRIGGER trg_access_logs_no_delete BEFORE DELETE ON access_logs FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'access_logs hanya boleh ditambah';
