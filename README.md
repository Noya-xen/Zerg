# 🎰 Zerg App - Auto Gacha XP Script

Script otomatis untuk bermain gacha XP di [Zerg App](https://welcome.zerg.app/) menggunakan wallet Solana.

## 📋 Fitur
- ✅ Login otomatis menggunakan Private Key Solana
- ✅ Auto play gacha XP
- ✅ Multi-akun support (banyak private key)
- ✅ Menampilkan rarity dan XP yang didapat
- ✅ Delay otomatis untuk menghindari rate limit

## 🛠 Instalasi

```bash
# Pastikan Node.js sudah terinstall
node -v

# Install dependencies
npm install
```

## 📝 Konfigurasi

1. Buka file `pk.txt`
2. Masukkan Private Key Solana anda (format base58)
3. Satu private key per baris
4. Baris yang dimulai dengan `#` akan diabaikan (komentar)

**Contoh pk.txt:**
```
# Akun Utama
5Jd7xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxyz

# Akun Kedua
4Ab8xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxwq
```

## 🚀 Cara Menjalankan

```bash
node index.js
```

## 🚀 Script Referral (New!)

Script baru untuk boost XP akun utama anda dengan membuat akun referral otomatis.

```bash
node referral.js
```

### 📋 Fitur Referral:
1. **Menu 1: Auto Generate Wallet** - Membuat wallet Solana baru dan mereferral akun utama anda.
2. **Menu 2: Pakai List Sendiri** - Menggunakan private key dari file `pxref.txt`.
3. **Creative Nikname** - Membuat username keren & random secara otomatis.
4. **Referral Results** - Menyimpan data wallet referral yang sukses ke `referral_results.txt`.

---

## ⚠️ Peringatan
- **JANGAN** bagikan private key anda kepada siapapun
- Gunakan script ini dengan risiko anda sendiri
- Pastikan anda memahami terms of service dari Zerg App

## 📁 Struktur File
```
Zerg/
├── index.js       # Script utama
├── pk.txt         # File private key
├── package.json   # Dependencies
└── README.md      # Panduan ini
```
