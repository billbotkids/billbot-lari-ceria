# BillBot Lari Ceria — Game Gerak Kamera 3D (Master V4.5)

Game edukasi gerak tubuh 3D berbasis web untuk anak (PAUD, TK, SD awal) yang menggunakan karakter resmi **`Base.scn` Master V4.5** (`Billy`, `Anjing`, `Si Per`, `DJ`, `Bunny`, `Rocket`) dan properti **Desa BillBot**, dengan tampilan glossy cerah ala *Astro Bot*.

Gerakan karakter dikendalikan langsung lewat **kamera HP atau laptop** (100% lokal di perangkat — video tidak pernah dikirim ke server!) menggunakan **MediaPipe Pose Landmarker**, serta dilengkapi fallback **Keyboard & Tombol Sentuh**.

## Cara Bermain

### Mode Kamera (Gerak Tubuh)
1. Buka game melalui HTTPS (GitHub Pages atau `localhost`), lalu klik **📷 Main Pakai Kamera**.
2. Posisikan HP/laptop sejajar dada dengan jarak ~1,5–2,5 meter di ruangan terang.
3. Ikuti kalibrasi **3 detik** (*"Berdiri siap di tengah kamera!"*).
4. Gerakan utama:
   - **Lari di tempat / ayun lengan:** Menambah kecepatan & energi **Turbo Lari**!
   - **Geser badan kiri / tengah / kanan:** Pindah jalur & memilih gerbang jawaban kuis.
   - **Melompat:** Melewati rintangan rendah (palang oranye-kuning).
   - **Slide:** Jongkok / menunduk di depan kamera agar Billy meluncur (*power-slide*) melewati gerbang laser magenta di atas.

### Mode Keyboard / Sentuh
- **Pindah Jalur:** `A` / `D`, Panah Kiri/Kanan, *swipe* layar, atau tombol `◀ ▶`.
- **Melompat:** `W`, `Spasi`, Panah Atas, *swipe* atas, atau tombol `LOMPAT`.
- **Slide:** `S`, Panah Bawah, *swipe* bawah, atau tahan tombol `SLIDE`.
- **Turbo:** Tahan `Shift`.
- **Jeda:** `P` atau `Esc`.

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Build produksi:

```bash
npm run build
npm run preview
```

## Deploy ke GitHub Pages (HTTPS Gratis untuk Kamera HP & Laptop)

1. Push folder proyek ini ke repository GitHub baru (branch `main`).
2. Buka **Settings → Pages** di repository GitHub Anda.
3. Pada bagian **Build and deployment → Source**, pilih **GitHub Actions**.
4. Setiap push ke `main` akan otomatis membangun dan mempublikasikan game melalui workflow `.github/workflows/deploy.yml` ke alamat `https://<username>.github.io/<nama-repo>/`.

> **Penting:** Browser HP & laptop mewajibkan **HTTPS** agar kamera (`getUserMedia`) boleh diaktifkan. GitHub Pages sudah otomatis menyediakan HTTPS!

## Kredit & Aset
- Karakter 3D: diekspor & dioptimasi dari `Desa_BillBot/Base.scn` (Master V4.5) lengkap dengan port shader GLSL (`wajah.gdshader`, `wajah_astro.gdshader`, `air.gdshader`, `permen.gdshader` Aurora).
- Properti lingkungan: `Desa_BillBot/assets` & `Berhitung/Godot/assets`.
- Font: `Fredoka` (`OFL`).
