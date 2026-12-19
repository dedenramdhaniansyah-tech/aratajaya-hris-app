---
name: aratajaya-hris-master
description: Master engineering and governance skill for Arata Hris (aratajaya-hris-app) at PT Arata Jaya Mandiri ( Corp ) covering centralized 1-CFO multi-entity controls, zero-cost static hosting, email-optional mobile selfie attendance, Excel import validation, append-only audit logs, and 2/4-per-A4 payslip snapshot printing.
---

# ARATAJAYA HRIS Master Skill
Project: Arata Hris (`aratajaya-hris-app`)
Entity Anchor: PT Arata Jaya Mandiri ( Corp )
Primary Role Context: GM (nama & foto GM, jabatan `GM`, bukan `GM/DIreksi`)
Budget Policy: 100% gratis (zero-cost hosting, tanpa paket berbayar)

## 1. Governance & Multi-Entity Rules
- Entitas utama wajib tertulis konsisten: `PT Arata Jaya Mandiri ( Corp )`.
- Keuangan bersifat terpusat: **1 CFO** mengawasi seluruh entitas PT (bukan CFO terpisah per PT).
- Filter lintas PT dan unit bisnis harus tersedia pada tampilan eksekutif CFO, antrean persetujuan, dan rekap.
- Audit log bersifat *append-only* (tidak boleh ditimpa atau dihapus sembarangan).

## 2. Identity, Email Policy & Mobile Selfie Attendance
- Alamat email **tidak wajib** untuk seluruh karyawan; prioritas untuk GM, CFO terpusat, HRD/Admin, serta kepala divisi/SPV/ASM.
- Karyawan operasional/lapangan dapat login di HP memakai **NIK/ID + PIN/sandi** dan kode entitas PT.
- Hak akses akun karyawan HP dibatasi ke absen selfie (dan riwayat milik sendiri); blokir akses ke menu CFO, approval payroll, dan audit log.
- Payload absen selfie wajib menyimpan: `employee_id`, `entity_code`, timestamp server/WIB, foto terkompresi, dan status lokasi/izin kamera.
- Wajib dukung *logout* / proteksi sesi bila HP dipakai bergantian.

## 3. Data Import (Excel) & Payroll Snapshot
- Template Excel HRD memisahkan kolom wajib (`nik`, `entity_code`, `nama`, `jabatan`, `status_aktif`) dari `email` (opsional / `email_status`).
- Perhitungan gaji harus menghasilkan *snapshot* tersimpan sebelum cetak/ekspor agar revisi master data tidak mengubah riwayat slip lama.
- Cetak/PDF multi-slip mendukung tata letak **2-per-A4** dan **4-per-A4** dari data *snapshot*.

## 4. Engineering Standards (1–7 Integration)
- **Frontend:** Responsif mobile (kamera depan, *viewport* aman), kontras jelas, *print CSS* rapi untuk A4.
- **Backend:** Validasi input ketat, idempotensi *submit* absen, pemisahan *query* per entitas.
- **Database:** Kunci unik kombinasi `entity_code` + `nik`, indeks tanggal absen & periode gaji.
- **Payroll:** Pisahkan kalkulasi, *snapshot*, dan *approval state* (`draft` -> `pending_cfo` -> `approved` -> `locked`).
- **RBAC & Security:** Cek *role* di sisi *server*/*guard*, cegah akses lintas entitas yang tidak berwenang, kompresi media.
- **QA Automation:** Uji *role* GM/CFO/HRD/SPV/ASM/Karyawan, import Excel dengan email kosong, *offline/low-signal* selfie, dan *print preview* 2/4-per-A4.
- **Debugging:** Selalu pisahkan *error* izin kamera/HTTPS, *mismatch* `entity_code`, *build/deploy* statis, dan *stale snapshot*.

## 5. Non-Negotiable Guardrails
- Jangan menyarankan infrastruktur berbayar sebagai syarat utama.
- Jangan mengubah keputusan 1 CFO terpusat menjadi multi-CFO per PT tanpa instruksi eksplisit.
- Saat merevisi profil GM, pastikan nama, foto, jabatan (`GM`), dan nama entitas ikut terverifikasi.
