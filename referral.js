const axios = require('axios');
const nacl = require('tweetnacl');
const bs58 = require('bs58').default;
const fs = require('fs');
const path = require('path');
const { Keypair } = require('@solana/web3.js');
const readline = require('readline');

// ============================================================
//  ZERG APP - AUTO REFERRAL SCRIPT
//  Generate Wallets or Use pxref.txt -> Register with Ref Code
// ============================================================

const API_BASE = 'https://api-prod.zerg.app';
const ORIGIN = 'https://welcome.zerg.app';

const c = {
    r: '\x1b[0m', b: '\x1b[1m', d: '\x1b[2m',
    red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m',
    blue: '\x1b[34m', magenta: '\x1b[35m', cyan: '\x1b[36m',
    white: '\x1b[37m', bgG: '\x1b[42m', bgR: '\x1b[41m', bgC: '\x1b[46m',
};

function log(type, msg) {
    const prefix = {
        info: `${c.cyan}[INFO]${c.r}`,
        ok: `${c.green}[✓]${c.r}`,
        err: `${c.red}[✗]${c.r}`,
        ref: `${c.magenta}[REF]${c.r}`,
        user: `${c.blue}[USER]${c.r}`,
    };
    console.log(`${prefix[type] || prefix.info} ${msg}`);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ============================================================
//  CREATIVE NICKNAME GENERATOR
// ============================================================

function generateNickname() {
    const adj = ['Cyber', 'Neon', 'Zerg', 'Droid', 'Pixel', 'Crypto', 'Turbo', 'Meta', 'Volt', 'Giga', 'Nano', 'Star', 'Iron', 'Sonic', 'Hyper', 'Nova', 'Mecha', 'Titan'];
    const noun = ['Crawler', 'Phantom', 'Wraith', 'Hydra', 'Hunter', 'Blade', 'Master', 'Node', 'Pulse', 'Spark', 'Ranger', 'Knight', 'Slayer', 'Rogue', 'Ghost', 'Alien', 'Beast'];
    const suffix = ['X', '77', '99', 'Zero', 'One', 'V', 'Prime', 'Soul', 'Vortex', 'Echo', 'Draco', 'Shadow', 'Omega', 'Alpha', 'Beta'];

    const choice = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const patterns = [
        () => `${choice(adj)}${choice(noun)}`,
        () => `${choice(adj)}${choice(noun)}${Math.floor(Math.random() * 999)}`,
        () => `${choice(noun)}${choice(suffix)}`,
        () => `${choice(adj)}_${choice(suffix)}${Math.floor(Math.random() * 100)}`,
        () => `${choice(noun)}${Math.floor(100 + Math.random() * 900)}${choice(suffix)}`,
    ];

    return choice(patterns)();
}

// ============================================================
//  API CLIENT
// ============================================================

function createSession() {
    let cookies = {};
    const client = axios.create({
        baseURL: API_BASE,
        headers: {
            'Origin': ORIGIN,
            'Referer': `${ORIGIN}/`,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
        withCredentials: true,
    });

    client.interceptors.response.use(res => {
        const sc = res.headers['set-cookie'];
        if (sc) sc.forEach(ck => {
            const [nv] = ck.split(';');
            const eq = nv.indexOf('=');
            if (eq > 0) cookies[nv.slice(0, eq).trim()] = nv.slice(eq + 1).trim();
        });
        return res;
    });

    client.interceptors.request.use(cfg => {
        const ckStr = Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ');
        if (ckStr) cfg.headers['Cookie'] = ckStr;
        return cfg;
    });

    return client;
}

// ============================================================
//  AUTH & REFERRAL
// ============================================================

async function processReferral(privateKey, refCode) {
    try {
        let secretKey;
        if (typeof privateKey === 'string') {
            secretKey = bs58.decode(privateKey);
        } else {
            secretKey = privateKey;
        }

        const kp = nacl.sign.keyPair.fromSecretKey(secretKey);
        const addr = bs58.encode(kp.publicKey);
        const client = createSession();

        log('info', `Processing: ${c.cyan}${addr.slice(0, 8)}...${c.r}`);

        // 1. Get Nonce
        const nonceRes = await client.post('/api/v1/auth/nonce', { walletAddress: addr });
        const { nonce, message } = nonceRes.data.data;

        // 2. Sign
        const msgBytes = new TextEncoder().encode(message);
        const sig = nacl.sign.detached(msgBytes, kp.secretKey);
        const signature = bs58.encode(sig);

        // 3. Verify (+ Referral Code)
        log('ref', `Applying ref code: ${c.yellow}${refCode}${c.r}`);
        const verifyRes = await client.post('/api/v1/auth/verify', {
            walletAddress: addr,
            signature: signature,
            message: message,
            nonce: nonce,
            publicKey: addr,
            referralCode: refCode
        });

        if (!verifyRes.data.success) {
            log('err', `Gagal Verify: ${JSON.stringify(verifyRes.data)}`);
            return null;
        }

        // 4. Set Creative Nickname
        const nickname = generateNickname();
        log('user', `Setting nickname: ${c.green}${nickname}${c.r}`);

        await client.put('/api/v1/users/nickname', { nickname: nickname }, {
            headers: { 'X-Idempotency-Key': `idemp-${Date.now()}-${Math.random().toString(36).substring(7)}` }
        });

        // 5. Success Info
        log('ok', `Referral Sukses! Nickname: ${nickname}`);

        // Save to file
        const resultLine = `Wallet: ${addr} | PK: ${bs58.encode(kp.secretKey)} | Nickname: ${nickname} | Time: ${new Date().toLocaleString()}\n`;
        fs.appendFileSync(path.join(__dirname, 'referral_results.txt'), resultLine);

        return { addr, nickname };
    } catch (e) {
        log('err', `Error: ${e.response?.data?.error?.message || e.message}`);
        return null;
    }
}

// ============================================================
//  CLI / MENU
// ============================================================

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const ask = (q) => new Promise(r => rl.question(q, r));

function printCredit() {
    const cc = c.cyan;
    console.log(cc + '  *==========================================*');
    console.log(cc + '    > Built by: Noya-xen (Github)');
    console.log(cc + '    > Follow me on X : @xinomixo');
    console.log(cc + '  *==========================================*' + c.r + '\n');
}

async function main() {
    console.log(`
${c.magenta}${c.b}
  ╔══════════════════════════════════════════╗
  ║       ZERG APP - AUTO REFERRAL SET       ║
  ║         Generate & Boost Your XP         ║
  ╚══════════════════════════════════════════╝
${c.r}`);

    printCredit();

    console.log(`${c.yellow}MENU:${c.r}`);
    console.log(`1. Generate Wallet baru untuk Referral`);
    console.log(`2. Gunakan Private Key dari pxref.txt`);
    console.log('');

    const choice = await ask(`${c.b}Pilih menu (1/2): ${c.r}`);
    const refCode = await ask(`${c.b}Masukkan Kode Referral Anda: ${c.r}`);

    if (!refCode) {
        log('err', 'Kode referral wajib diisi!');
        process.exit(1);
    }

    let wallets = [];

    if (choice === '1') {
        const count = await ask(`${c.b}Berapa banyak wallet yang mau dibuat?: ${c.r}`);
        const num = parseInt(count);
        if (isNaN(num) || num <= 0) {
            log('err', 'Jumlah harus angka valid!');
            process.exit(1);
        }

        for (let i = 0; i < num; i++) {
            const kp = Keypair.generate();
            wallets.push(bs58.encode(kp.secretKey));
        }
        log('info', `${num} wallet baru telah dibuat.`);
    } else if (choice === '2') {
        const pxFile = path.join(__dirname, 'pxref.txt');
        if (!fs.existsSync(pxFile)) {
            fs.writeFileSync(pxFile, '# Masukkan private key referral di sini, satu per baris\n');
            log('err', 'pxref.txt tidak ditemukan. File telah dibuat, silakan isi dulu.');
            process.exit(1);
        }

        wallets = fs.readFileSync(pxFile, 'utf-8')
            .split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));

        if (wallets.length === 0) {
            log('err', 'pxref.txt masih kosong!');
            process.exit(1);
        }
        log('info', `${wallets.length} wallet dimuat dari pxref.txt`);
    } else {
        log('err', 'Menu tidak valid!');
        process.exit(1);
    }

    console.log(`\n${c.b}--- MENJALANKAN PROSES ---${c.r}\n`);

    for (let i = 0; i < wallets.length; i++) {
        log('info', `Akun #${i + 1}/${wallets.length}`);
        await processReferral(wallets[i], refCode);

        if (i < wallets.length - 1) {
            const d = 3000 + Math.random() * 2000;
            await sleep(d);
        }
    }

    console.log(`\n${c.green}${c.b}SEMUA PROSES SELESAI!${c.r}`);
    console.log(`Data referral berhasil disimpan di ${c.cyan}referral_results.txt${c.r}`);
    rl.close();
}

main().catch(err => {
    log('err', `Fatal: ${err.message}`);
    process.exit(1);
});
