# Car Racing · Tinjauan 13 Desember 2026

Versi proyek 1.0.0, Node 22.22.2, Three.js r128. Status rilis masih terbuka.

## Garasi dan adegan

Sembilan ID model tetap aktif. Pilih varian di bawah thumbnail untuk mencoba aksesori buatan game. Patroli tersedia pada kedua coupé dan Phoenix, ambulans pada van, pemadam pada LCT, penyelamat pada kedua pikap, touring pada cruiser dan ekspedisi pada ATV. Trailer kargo tersedia pada LCT dan kedua pikap. Aksesori ini menggunakan kendaraan dasar yang sama. Massa, penggerak, ukuran dan respons suspensi dalam specs.js merupakan parameter simulasi. Tahun yang tidak diketahui disimpan sebagai null. Warna pabrik dan skin bawaan menjadi pilihan awal.

Geometri roda ATV dan van dipisah per sisi. Hub berbelok dan ban berputar sesuai jarak tempuh. Kaliper BMW tetap pada bodi. Sambungan trailer mengikuti arah truk dan perubahan elevasi dengan batas sudut. Tabrakan antarkendaraan memperhitungkan tambahan panjang, sedangkan benturan dengan rintangan masih memakai kendaraan penarik. Variasi kemudi, kompresi dan rem belum dikalibrasi dengan pengukuran kendaraan asli.

Sumber audio berupa osilator dan derau yang dibuat sound.js di bawah lisensi MIT proyek. Mixer yang sama mengalir ke speaker dan MediaRecorder. Sirene mengikuti aksesori layanan. Suara permukaan dan suasana masih sintetis.

|Arena|Perubahan atau pemeriksaan|
|---|---|
|Red Rock Canyon|Lapisan batu, keausan marka dan debu|
|Alpine Rush|Profil tiga lompatan, pohon dan kabut jarak jauh|
|Frost Pass|Jalur roda, partikel salju dan traksi rendah|
|Neon District|Gerbang dan pencahayaan sian serta magenta|
|Paradise Coast|Palem, material air dan ombak|
|Mega Jump|Lima ramp, penanda jarak dan kamera udara|
|Sahara Riders|Lima cruiser, baris kebun, pipa dan debu|
|Rainbow Lagoon|Empat ATV, jembatan, pelampung, hiu dan percikan benturan|
|Dice Highway|Tumpukan dadu, bola, titik engsel dan fase ayunan bersama|
|Pirate Festival|Empat van, kapal, layar bergerak, dermaga, kincir dan balon|

Empat video di Referensi ditinjau dari empat frame per berkas. Urutannya menurut nama berkas adalah Sahara, Lagoon, Dice dan Pirate. Perbandingan visual langsung dengan rekaman game masih tertunda. Alpine Circuit, Harbour District, Pacific Cliffs dan Proving Grounds mempertahankan ID 1, 3, 4 dan 5.

## Aset

[Inventaris](../asset-library/README.md) memuat antrean 474 kueri dan [audit](../asset-library/audit.json) memuat hasil pembacaan 45 GLB. Jumlah kueri bukan jumlah model unik. Tiga dari 29 kandidat tersisa memiliki bagian tanpa UV pertama. Lima menyertakan rig dan lima memiliki animasi. Pemeriksaan bentuk menggunakan proyeksi segitiga statis, tanpa animasi, pencahayaan PBR atau validasi seluruh tekstur.

[Yellow-Black Road Barrier](https://sketchfab.com/3d-models/yellow-black-road-barrier-94cf468d966d46f2aeae5264caa107b2) karya [Kemal Çolak](https://sketchfab.com/colakart) memiliki label CC Attribution dan keterangan izin untuk proyek game independen. Salinan GLB identik dengan sumber, transformasi dan skala 0,82 diterapkan saat dimuat. Kredit tersedia di antarmuka. Drum menjadi cadangan.

Model bermerek, kendaraan yang asalnya belum terkonfirmasi, rig hewan, manusia, aksesori lain dan set interior masih memerlukan pemeriksaan atau pengadaan. Status review menandai kandidat yang masih harus diperiksa sebelum distribusi.

Batch `node tools/collect-assets.mjs --priority` menambah 38 GLB dari antrean 70 kueri prioritas. Beberapa kueri mengalami timeout. Proses berhenti saat Sketchfab mengembalikan HTTP 429. Pemeriksaan awal menandai 9 dari 38 unduhan untuk diganti. Inventaris kini memuat 83 GLB dengan 1 terintegrasi, 58 menunggu validasi dan 24 perlu pengganti. Di antrean prioritas terdapat 29 kandidat untuk divalidasi, 11 perlu pengganti dan 30 belum tersedia. `node tools/asset-report.mjs` memeriksa checksum dan struktur GLB, serta mencatat jumlah segitiga sumber dan ekstensi wajib.

|Arena|Kandidat yang tersedia|Pemeriksaan atau pengadaan berikutnya|
|---|---|---|
|Sahara Riders|Orchard, sprinkler dan chopper|Periksa gaya kebun dan bentuk motor. Cari pengganti bukit pasir voxel.|
|Rainbow Lagoon|Quad, jembatan pelangi, bola pantai dan dua hiu|Periksa ukuran jembatan dan animasi Bite serta Swim. Telusuri izin model turunan sebelum digunakan.|
|Dice Highway|Bola bowling dan bola sepak animasi|Periksa konversi material bola sepak. Dadu, bandul berduri dan bola baja masih diperlukan.|
|Pirate Festival|Kincir, jangkar, dermaga dan peti|Periksa pivot bilah kincir. Kapal bajak laut, layar modular dan balon udara masih diperlukan.|

Kredit dan catatan pemeriksaan kandidat tersedia per UID di [inventaris](../asset-library/README.md). Batch ini masih menunggu pemeriksaan visual dan izin sebelum integrasi ke game.

Rainbow Lagoon Realistis memuat Beach Ball karya duck123acb. Model memakai tekstur warna dan roughness 1024 × 1024 serta 10.240 segitiga per bola. Geometri dipusatkan dan dinormalisasi ke radius satu sebelum diskalakan mengikuti collider setiap bola. Simulasi posisi, putaran setelah benturan dan reset tetap menggerakkan properti yang sama. Pembatas visibilitas arena berlaku juga pada model impor. Bola prosedural tersedia sebagai cadangan. [Sumber Sketchfab](https://sketchfab.com/3d-models/beach-ball-e1f927268dd6421f941b248ab757fcb5) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

Kandidat jembatan pelangi berstatus perlu pengganti. Pratinjau menunjukkan diorama blok dan kreator menyertakan tag Mineways serta Minecraft. Rainbow Lagoon tetap memakai jembatan prosedural. [Pratinjau Sketchfab](https://sketchfab.com/3d-models/rainbow-bridge-0e81c46cf4254b9796eeaae73430748d)

Pirate Festival Realistis memuat empat salinan jangkar Telric pada lambung kapal dan empat salinan dermaga Jungle Jim. Jangkar diskalakan setinggi 2,35 m. Dermaga diskalakan sepanjang 19 m dengan permukaan papan pada elevasi dermaga prosedural. Geometri dan tekstur dibagi antarinstans, dan keduanya mengikuti batas visibilitas properti arena. Kedua model dimuat secara terpisah. Jika dermaga gagal dimuat, arena memakai dermaga prosedural. [Anchor](https://sketchfab.com/3d-models/anchor-7549ebc69f78460192cb321f401b3036) · [Simple Wooden Pier or Dock](https://sketchfab.com/3d-models/simple-wooden-pier-or-dock-5bf117cb734a46559d10971c3098165c) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

Enam kincir Pirate Festival Realistis memakai model Windmill karya yanix. Model diskalakan ke tinggi sekitar 27 m pada pose sumber. Klip Take 01 berdurasi sekitar 5,21 detik dan menggerakkan kepala serta rotor pada pivot sumber. Fase klip mengikuti waktu balapan, dengan offset per kincir. Kincir prosedural menjadi cadangan jika pemuatan gagal. [Windmill](https://sketchfab.com/3d-models/windmill-747c168a3adc47528e8cd6483f0dabba) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

Great White Shark pilihan pengguna mengganti tampilan prosedural di semua lintasan Realistis dengan rintangan hiu. Setiap hiu memakai skeleton 29 sendi terpisah, klip Swim dan pose rahang Bite. Posisi, arah dan jangkauan tabrakan mengikuti simulasi. Material memakai tekstur warna dan roughness bawaan. Gaya Klasik dan cadangan ketika GLB gagal dimuat memakai model prosedural. Unggahan ditandai CC BY 4.0 dengan kredit Sealife Fan 3. Asal model sebelum unggahan belum terverifikasi. Kandidat Great White Shark / Megalodon tetap dalam peninjauan karena lisensi satu sumber belum ditemukan dan sumber lain mengembalikan HTTP 404. [Great White Shark](https://sketchfab.com/models/bf81b64f0121443da38112f706b7356f) · [Great White Shark / Megalodon](https://sketchfab.com/models/c858cc7bb1d748a98169dc903ea2a431)

Dari daftar tautan tambahan, Sci-Fi Vehicle 001 dan 022 karya Unity Fan youtube channel sudah dipasang sebagai pajangan di luar batas jalan Neon District Realistis. Kedua GLB sumber identik dengan salinan yang dimuat game. Ukuran dan posisi disesuaikan saat runtime, dan mesh logo 001 disembunyikan. Kreator menyatakan CC0 di deskripsi masing-masing model meskipun API memberi label Free Standard. Inventaris menjadi 85 GLB dengan tiga aset terintegrasi. Pemeriksaan WebGL dan rekaman malam masih terbuka. [Sci-Fi Vehicle 001](https://sketchfab.com/3d-models/free-sci-fi-vehicle-001-public-domain-cc0-2903fb9c39db49d8965e98ae21d5eef5) · [Sci-Fi Vehicle 022](https://sketchfab.com/3d-models/free-sci-fi-vehicle-022-public-domain-cc0-eba7965b617d4b97a79dbb0a673934c4)

## Pengujian

- `node --test test/car-racing.test.js` menjalankan 28 tes termasuk semua 126 kombinasi Realistis per mode, 10 rute klasik otomatis, belokan roda, trailer, kamera, variasi atmosfer serta suntingan objek bawaan per item, kerusakan kendaraan lanjutan (roda miring, kaca retak, serpihan kontras), dan verifikasi batas geometri, anggaran segitiga LOD (lawan LOD1 ≤ 21.504 segitiga, LOD2 mesh bersama ≤ 7.409 segitiga) serta ukuran tekstur (≤ 1024×1024 untuk kendaraan/permukaan, 4096×2048 untuk langit). Tes kamera memakai renderer tiruan dan tekstur kosong.
- `node tools/car-racing-smoke.mjs` memeriksa inisialisasi, perpindahan dua arah keempat arena, pencarian, trailer, favorit dan pemanggilan thumbnail menggunakan DOM tiruan.
- Halaman dan berkas game di port 3000 sesuai berkas lokal. Proses yang sudah menggunakan port tersebut dipertahankan.
- Varian LOD lawan memakai pengelompokan simpul pada jarak 19 dan 65 meter. Model utama dipertahankan (BMW LOD0 117.253 dan Sahara Cruiser LOD0 89.080 segitiga). Lawan pada LOD1 berada di ≤ 21.504 segitiga (di bawah batas 30.000), LOD2 mesh bersama berada di 2.200–7.409 segitiga, dan seluruh tekstur kendaraan/lintasan berukuran ≤ 1024×1024 px. GPU melepas geometri dan tekstur saat arena dibongkar. Data sumber tetap dicache di CPU.

## Rintangan dan editor lintasan

Red Rock Canyon, Pacific Cliffs, Sahara Riders, Dice Highway dan Mega Jump menampilkan variasi meteor, dinosaurus, babi hutan, palu berduri dan bom arena di gaya Realistis. Model tambahan dibuat prosedural. Fase bahaya yang sama menentukan tampilan dan tabrakan. Bunyi benturan dan ledakan sintetis masuk ke mixer rekaman. Kerusakan menambah kemiringan bodi dan mengubah bentuk lambung yang mendukung deformasi.

Untuk membuat lintasan, pilih lintasan dasar lalu buka **Editor lintasan kustom**. Pilih jenis objek, masukkan jarak dari start dan offset (atau aktifkan **Klik pratinjau 3D untuk atur posisi** untuk menyentuh titik di kanvas 3D), lalu tekan **Tambah objek**. Pilih objek pada daftar draf untuk memperbarui atau menghapusnya. Objek bawaan lintasan dasar juga dapat dipindah atau dihapus satu per satu melalui daftar **Objek bawaan lintasan**, sementara lokasi, pencahayaan (pagi, siang, senja, malam) dan cuaca (cerah, hujan, salju, berkabut) dapat disesuaikan per lintasan. Tekan **Simpan sebagai baru** untuk memakai draf. **Simpan perubahan**, **Hapus lintasan kustom**, dan **Ekspor JSON** berlaku pada lintasan kustom yang dipilih. Ekspor berisi versi, ID rute dasar, pengaturan atmosfer, suntingan objek bawaan dan daftar penempatan, sehingga file dapat diimpor sebagai salinan di perangkat lain.

Untuk penyimpanan online lintas perangkat, `mapStorageKeyForUser(accountId)` sudah memisahkan kunci penyimpanan per akun di client. Rancangan sinkronisasi server menggunakan skema `{ userId, mapId, version, updatedAt, payload }` dengan autentikasi sesi/token pada endpoint `GET/PUT/DELETE /api/car-racing/maps/:mapId` yang memvalidasi `req.user.id === record.userId` di sisi server agar data antar pengguna terisolasi penuh dan tetap kompatibel dengan format ekspor JSON lokal.

Audit terbaru mencocokkan seluruh 92 berkas GLB sumber dengan katalog (termasuk 7 tambahan prioritas: `track/buoy`, `track/dice`, `track/lantern`, `vehicles/enduro`, `vehicles/camper-van`, `track/splash`, `vehicles/hot-air-balloon`). Ada 28 aset terintegrasi, 33 kandidat dalam peninjauan dan 31 perlu pengganti. Dua puluh aset tambahan tersedia sebagai dekorasi di editor, termasuk quad, buggy, motor parkir, tanaman, jembatan, kolam, peti, furnitur dan blok kota. Dekorasi memakai material sumber, dapat dinaikkan atau diturunkan, dan tidak menambah collider kendaraan. Pemakaian berulang berbagi geometri dan tekstur. Entri dengan nama kendaraan merupakan pajangan. Versi yang dapat dikendarai tetap memerlukan poros, posisi pengendara dan verifikasi fisika. [Inventaris dan kredit per aset](../asset-library/README.md)

## Gerbang perangkat yang belum lulus

Di browser WebGL, bandingkan kedua orientasi pada pembukaan, tengah, benturan dan finis. Tinjau detail ban, posisi tangan, kaki, bayangan, shader cat dan kliping. Catat perangkat, FPS, waktu muat dan jumlah geometri serta tekstur setelah sepuluh pergantian arena. Panel Performa menampilkan jumlah resource renderer, bukan byte VRAM.

Untuk pengujian pilih mode otomatis, centang Uji rekam 60 detik (1080p) di Performa lalu Rekam. Mode ini mengulang lintasan saat finis. Jalankan `node tools/check-race-recording.mjs "hasil.webm"` dengan ffprobe terpasang. Pemeriksa mengukur timestamp hasil dekode. Ambang diagnostik awal adalah durasi 60 ± 1 detik, FPS ≥ 29,95, celah frame ≤ 67 ms dan selisih awal serta akhir audio ≤ 100 ms. Periksa sinkronisasi benturan dengan mendengar hasilnya. Pemeriksa diuji dengan video sintetis 1.800 frame, 1920×1080 dan audio hening. Belum ada hasil FPS, sinkronisasi atau rekaman asli yang dapat dilaporkan.
