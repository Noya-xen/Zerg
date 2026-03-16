const axios = require('axios');
const nacl = require('tweetnacl');
const bs58 = require('bs58').default;
const fs = require('fs');
const path = require('path');

// ============================================================
//  ZERG APP - AUTO GACHA XP SCRIPT
//  Login menggunakan Solana Private Key & Auto Play Gumball
// ============================================================

const API_BASE = 'https://api-prod.zerg.app';
const ORIGIN = 'https://welcome.zerg.app';

// Warna console
const c = {
    r: '\x1b[0m', b: '\x1b[1m', d: '\x1b[2m',
    red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m',
    blue: '\x1b[34m', magenta: '\x1b[35m', cyan: '\x1b[36m',
    white: '\x1b[37m', bgG: '\x1b[42m', bgR: '\x1b[41m', bgC: '\x1b[46m',
};

function log(type, msg) {
    const time = new Date().toLocaleTimeString('id-ID');
    const prefix = {
        info: `${c.cyan}[INFO]${c.r}`,
        ok: `${c.green}[✓]${c.r}`,
        err: `${c.red}[✗]${c.r}`,
        warn: `${c.yellow}[!]${c.r}`,
        play: `${c.magenta}[▶]${c.r}`,
        xp: `${c.bgC}${c.b} XP ${c.r}`,
    };
    console.log(`${c.d}[${time}]${c.r} ${prefix[type] || prefix.info} ${msg}`);
}

function banner() {
    console.log(`
${c.cyan}${c.b}
  ╔══════════════════════════════════════════╗
  ║     ZERG APP - AUTO GACHA XP SCRIPT      ║
  ║          Solana Wallet Login              ║
  ╚══════════════════════════════════════════╝
${c.r}`);
}

function printCredit() {
    const cc = c.cyan;
    console.log(cc + '  *==========================================*');
    console.log(cc + '    > Built by: Noya-xen (Github)');
    console.log(cc + '    > Follow me on X : @xinomixo');
    console.log(cc + '  *==========================================*' + c.r + '\n');
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function loadPrivateKeys() {
    const pkFile = path.join(__dirname, 'pk.txt');
    if (!fs.existsSync(pkFile)) {
        log('err', 'File pk.txt tidak ditemukan! Buat file pk.txt dan masukkan private key Solana.');
        process.exit(1);
    }
    const keys = fs.readFileSync(pkFile, 'utf-8')
        .split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
    if (!keys.length) {
        log('err', 'Tidak ada private key di pk.txt! Masukkan minimal 1 private key.');
        process.exit(1);
    }
    return keys;
}

function getKeypair(pk58) {
    try {
        const sk = bs58.decode(pk58);
        return nacl.sign.keyPair.fromSecretKey(sk);
    } catch (e) {
        log('err', `Private key tidak valid: ${e.message}`);
        return null;
    }
}

function getAddr(kp) { return bs58.encode(kp.publicKey); }
function shortAddr(a) { return `${a.slice(0, 4)}...${a.slice(-4)}`; }

function createSession() {
    let cookies = {};
    let authToken = null;

    const client = axios.create({
        baseURL: API_BASE,
        timeout: 30000,
        headers: {
            'Origin': ORIGIN,
            'Referer': `${ORIGIN}/`,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'Content-Type': 'application/json',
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
        // Capture auth token from response
        if (res.data?.token) authToken = res.data.token;
        if (res.data?.accessToken) authToken = res.data.accessToken;
        if (res.data?.data?.token) authToken = res.data.data.token;
        if (res.data?.data?.accessToken) authToken = res.data.data.accessToken;
        return res;
    });

    client.interceptors.request.use(cfg => {
        const ckStr = Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ');
        if (ckStr) cfg.headers['Cookie'] = ckStr;
        if (authToken) {
            cfg.headers['Authorization'] = `Bearer ${authToken}`;
        }
        return cfg;
    });

    return {
        client,
        setToken: (t) => { authToken = t; },
        getToken: () => authToken,
        getCookies: () => cookies,
    };
}

// ============================================================
//  AUTH
// ============================================================

function signMsg(kp, message) {
    const msgBytes = new TextEncoder().encode(message);
    const sig = nacl.sign.detached(msgBytes, kp.secretKey);
    return { signature: bs58.encode(sig), publicKey: bs58.encode(kp.publicKey) };
}

async function tryEndpoint(client, method, url, data) {
    try {
        const res = method === 'GET'
            ? await client.get(url)
            : await client.post(url, data);
        return res;
    } catch (e) {
        return null;
    }
}

async function authenticate(session, kp, addr) {
    log('info', `Login: ${c.cyan}${shortAddr(addr)}${c.r}`);

    // Step 1: Get nonce
    let nonceRes;
    try {
        nonceRes = await session.client.post('/api/v1/auth/nonce', { walletAddress: addr });
    } catch (e) {
        log('err', `Gagal mendapatkan nonce: ${e.response?.status || e.message}`);
        return null;
    }

    const { nonce, message } = nonceRes.data.data;
    log('info', `Nonce: ${c.d}${nonce.substring(0, 20)}...${c.r}`);

    // Step 2: Sign message
    log('info', `Signing: "${message.substring(0, 50)}..."`);
    const signed = signMsg(kp, message);

    // Step 3: Verify signature
    try {
        const verifyRes = await session.client.post('/api/v1/auth/verify', {
            walletAddress: addr,
            signature: signed.signature,
            message: message,
            nonce: nonce,
            publicKey: addr,
        });

        if (verifyRes.data?.success) {
            const data = verifyRes.data.data;
            log('ok', `Login berhasil! ${data.isSignUp ? '(Akun baru)' : '(Akun existing)'}`);
            return verifyRes.data;
        } else {
            log('err', `Verify gagal: ${JSON.stringify(verifyRes.data)}`);
            return null;
        }
    } catch (e) {
        log('err', `Verify gagal: ${e.response?.status} - ${JSON.stringify(e.response?.data || e.message)}`);
        return null;
    }
}

// ============================================================
//  GAME FUNCTIONS
// ============================================================

async function getStatus(client) {
    const res = await tryEndpoint(client, 'GET', '/api/v1/gumball/status');
    return res?.data;
}

async function playGumball(client) {
    const res = await tryEndpoint(client, 'POST', '/api/v1/gumball/play', {});
    return res?.data;
}

async function getXp(client) {
    const res = await tryEndpoint(client, 'GET', '/api/v1/xp');
    return res?.data;
}

async function getMe(client) {
    const res = await tryEndpoint(client, 'GET', '/api/v1/users/me');
    return res?.data;
}

// ============================================================
//  MAIN
// ============================================================

async function processAccount(pk, idx) {
    const sep = `${c.b}${'═'.repeat(50)}${c.r}`;
    console.log(sep);
    log('info', `${c.b}Akun #${idx + 1}${c.r}`);

    const kp = getKeypair(pk);
    if (!kp) return;

    const addr = getAddr(kp);
    log('info', `Wallet: ${c.cyan}${addr}${c.r}`);

    const session = createSession();

    // Login
    const authResult = await authenticate(session, kp, addr);
    if (!authResult) {
        log('err', 'Skip akun ini');
        return;
    }

    // Check profile
    const me = await getMe(session.client);
    if (me) {
        const u = me.data || me;
        log('info', `Nickname: ${c.yellow}${u.nickname || u.name || '-'}${c.r}`);
        if (u.dailyStreakCount || u.daily_streak)
            log('info', `Streak: ${c.cyan}${u.dailyStreakCount || u.daily_streak}${c.r}`);
    }

    // Get XP info
    const xpInfo = await getXp(session.client);
    if (xpInfo) {
        const x = xpInfo.data || xpInfo;
        log('xp', `XP: ${c.yellow}${x.totalXpEarned || x.total_xp || x.xp || '?'}${c.r} | Rank: ${c.cyan}#${x.rank || '?'}${c.r}`);
    }

    // Cek status gumball
    const status = await getStatus(session.client);
    if (!status) {
        log('err', 'Gagal mendapatkan status gumball');
        return;
    }

    const sd = status.data || status;
    const plays = sd.playsRemaining ?? sd.plays_remaining ?? sd.remainingPlays ?? 0;
    const limit = sd.baseLimit ?? sd.base_limit ?? sd.dailyLimit ?? 10;

    log('info', `Plays: ${c.yellow}${plays}${c.r} / ${limit}`);

    if (plays <= 0) {
        log('warn', 'Tidak ada sisa play hari ini!');
        return;
    }

    // Auto play
    let totalXp = 0, count = 0;
    const rarityCol = {
        COMMON: c.white, UNCOMMON: c.green, RARE: c.cyan, EPIC: c.magenta, LEGENDARY: c.yellow,
    };

    for (let i = 0; i < plays; i++) {
        log('play', `Play ${i + 1}/${plays}...`);

        const result = await playGumball(session.client);
        if (result) {
            const rd = result.data || result;
            const rarity = rd.rarity || rd.type || 'UNKNOWN';
            const xp = rd.xpAmount || rd.xp_amount || rd.xp || 0;
            totalXp += xp;
            count++;

            const rc = rarityCol[rarity] || c.white;
            log('xp', `${rc}${rarity}${c.r} | +${c.yellow}${xp}${c.r} XP | Sesi: ${c.green}+${totalXp}${c.r}`);
        } else {
            log('err', 'Play gagal');
        }

        if (i < plays - 1) {
            const delay = 2000 + Math.random() * 3000;
            await sleep(delay);
        }
    }

    // Summary
    console.log(`\n${c.bgG}${c.b} SUMMARY ${c.r}`);
    log('ok', `Total Play: ${c.yellow}${count}${c.r} | XP: ${c.yellow}+${totalXp}${c.r}`);

    // Final XP check
    const finalXp = await getXp(session.client);
    if (finalXp) {
        const fx = finalXp.data || finalXp;
        log('xp', `Total XP: ${c.yellow}${fx.totalXpEarned || fx.total_xp || fx.xp || '?'}${c.r} | Rank: ${c.cyan}#${fx.rank || '?'}${c.r}`);
    }
}

async function main() {
    banner();
    printCredit();

    while (true) {
        const pks = loadPrivateKeys();
        log('info', `${c.yellow}${pks.length}${c.r} akun ditemukan`);
        console.log('');

        for (let i = 0; i < pks.length; i++) {
            await processAccount(pks[i], i);
            if (i < pks.length - 1) {
                log('info', 'Menunggu 3 detik...');
                await sleep(3000);
            }
        }

        console.log(`\n${c.b}${'═'.repeat(50)}${c.r}`);
        log('ok', `${c.b}Semua akun selesai untuk putaran ini!${c.r}`);

        const nextRunTime = new Date(Date.now() + 24 * 60 * 60 * 1000);
        log('info', `Script akan berjalan kembali pada: ${c.cyan}${nextRunTime.toLocaleString('id-ID')}${c.r}`);

        // Countdown 24 jam
        for (let i = 24 * 60 * 60; i > 0; i--) {
            const h = Math.floor(i / 3600);
            const m = Math.floor((i % 3600) / 60);
            const s = i % 60;
            process.stdout.write(`\r${c.d}[WAIT] Menunggu: ${c.yellow}${h}j ${m}m ${s}d${c.r} untuk putaran berikutnya... `);
            await sleep(1000);
        }
        console.log('\n');
    }
}

process.on('unhandledRejection', e => log('err', `Unhandled: ${e.message}`));
main().catch(e => { log('err', `Fatal: ${e.message}`); process.exit(1); });
