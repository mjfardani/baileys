# WhatsApp Gateway API (Baileys)

WhatsApp Gateway API yang ringan dan mudah digunakan, dibangun menggunakan library `@whiskeysockets/baileys`. Aplikasi ini memungkinkan Anda untuk mengirim pesan WhatsApp melalui REST API, dilengkapi dengan dashboard manajemen berbasis web yang modern.

## 🚀 Fitur Utama

- **Dashboard Admin**: Antarmuka web modern (Dark/Light mode) untuk memantau status dan scan QR.
- **REST API Fonnte Style**: Kompatibel dengan format pengiriman Fonnte, memudahkan migrasi.
- **Multi-Media Support**: Kirim Teks, Gambar, Video, Dokumen, dan Audio.
- **Riwayat Pesan**: Menyimpan log pesan keluar (status terkirim/gagal) yang dapat dilihat di dashboard.
- **Autentikasi Aman**: Login admin dan Token API untuk melindungi akses.
- **Manajemen Sesi**: Fitur hapus sesi & reset koneksi langsung dari dashboard.
- **Ringan**: Dioptimalkan untuk berjalan di lingkungan dengan resource terbatas (seperti Shared Hosting cPanel dengan konfigurasi khusus).

---

## 🛠️ Instalasi & Penggunaan Lokal

### Prasyarat
- Node.js (Versi 18 atau 20 direkomendasikan)
- NPM

### Langkah-langkah
1.  **Clone/Download** repository ini.
2.  **Install dependencies**:
    ```bash
    npm install
    ```
3.  **Konfigurasi Environment**:
    Buat file `.env` di root folder dan isi sesuai kebutuhan:
    ```env
    PORT=8000
    SESSION_NAME=wa-session
    API_TOKEN=password_api_anda        # Token untuk akses API Kirim Pesan
    ADMIN_USERNAME=admin               # Username untuk login Dashboard
    ADMIN_PASSWORD=admin123            # Password untuk login Dashboard
    ```
4.  **Jalankan Aplikasi**:
    ```bash
    npm start
    ```
5.  **Akses Dashboard**:
    Buka browser dan kunjungi `http://localhost:8000`. Login menggunakan kredensial admin yang sudah diset.

---

## 🌐 Deploy ke cPanel (Shared Hosting)

Untuk pengguna shared hosting, ikuti panduan khusus ini agar aplikasi berjalan stabil dan hemat memori.

### 1. Persiapan File
- Di komputer lokal, hapus folder `node_modules` dan `sessions`.
- Ubah versi `baileys` di `package.json` menjadi `"6.6.0"` (tanpa tanda ^) agar kompatibel dengan Node.js 18.
- Zip semua file project.

### 2. Setup Node.js App
- Login cPanel -> **Setup Node.js App**.
- **Create Application**:
    - **Node.js Version**: Pilih **18.x** (PENTING! Jangan pilih 20/22 karena isu memori).
    - **App Mode**: Production.
    - **App Root**: `wa-gateway` (contoh).
    - **Startup File**: `src/index.js`.
- Klik **Create**.

### 3. Upload & Install
- Masuk File Manager, upload & extract zip ke folder `wa-gateway`.
- Kembali ke Setup Node.js App, klik **Run NPM Install**.
- Jika gagal/error memori, masuk Terminal cPanel dan jalankan:
  ```bash
  npm install --omit=dev
  ```

### 4. Konfigurasi
- Buat file `.env` di dalam folder aplikasi secara manual (lihat contoh di atas).

### 5. Optimasi Memori (PENTING)
Agar tidak terkena limit RAM cPanel:
- Edit file `src/wa.js`.
- Pastikan opsi `syncFullHistory` diset ke `false`.
- Pastikan opsi `printQRInTerminal` diset ke `false`.

---

## 🔌 Dokumentasi API

### 1. Kirim Pesan (POST)
Endpoint: `/send`

**Headers:**
- `Content-Type: application/json`
- `Authorization: TOKEN_API_ANDA`

**Body (JSON):**
```json
{
  "target": "08123456789",
  "message": "Halo, ini pesan percobaan",
  "url": "https://example.com/gambar.jpg", // Opsional (untuk media)
  "type": "image", // text, image, video, audio, document
  "delay": 1000 // Jeda detik antar pesan (untuk broadcast)
}
```

### 2. Cek Status Perangkat (GET)
Endpoint: `/device`

**Headers:**
- `Authorization: TOKEN_API_ANDA`

---

## ⚠️ Catatan Penting
- **Folder Sessions**: Jangan pernah menghapus isi folder `sessions` secara manual kecuali Anda ingin logout paksa. Gunakan tombol "Hapus Sesi" di dashboard untuk cara yang aman.
- **Keamanan**: Selalu ganti `ADMIN_PASSWORD` dan `API_TOKEN` default dengan yang kuat.

---


## 🌐 Akses Publik (Cloudflare Tunnel)

Jika Anda menjalankan aplikasi ini di komputer lokal (localhost) namun ingin bisa diakses dari internet (public), Anda bisa menggunakan **Cloudflare Tunnel** yang sudah disertakan dalam direktori project (`cloudflared.exe`).

### Cara Menjalankan:

1. Buka Terminal atau CMD di folder project ini.
2. Jalankan perintah berikut:
   ```powershell
   .\cloudflared.exe tunnel --url http://localhost:8000
   ```
3. Tunggu hingga muncul link dengan akhiran `...trycloudflare.com`.
4. Salin link tersebut. Itu adalah URL publik aplikasi Anda yang bisa diakses dari mana saja.

> **Catatan:** Jangan lupa menambahkan tanda `.\` di depan nama file jika menjalankannya di PowerShell.

---

**Developed by emjeeefardani**
