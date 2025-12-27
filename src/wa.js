const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion,
    makeInMemoryStore,
    delay
} = require('@whiskeysockets/baileys');
const pino = require('pino');
const { Boom } = require('@hapi/boom');
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode-terminal');

const logger = pino({ level: 'silent' });
class WhatsAppInstance {
    constructor(sessionName) {
        this.sessionName = sessionName;
        this.sock = null;
        this.qr = null;
        this.status = 'initializing';
        this.authState = null;
    }

    async init() {
        const sessionPath = path.join(__dirname, '../sessions', this.sessionName);
        if (!fs.existsSync(sessionPath)) {
            fs.mkdirSync(sessionPath, { recursive: true });
        }

        const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
        this.authState = { state, saveCreds };

        const { version, isLatest } = await fetchLatestBaileysVersion();
        
        this.sock = makeWASocket({
            version,
            logger,
            printQRInTerminal: true,
            auth: state,
            browser: ['WA-Gateway', 'Chrome', '1.0.0'],
            generateHighQualityLinkPreview: true
        });

        this.sock.ev.on('connection.update', (update) => {
            const { connection, lastDisconnect, qr } = update;
            
            if (qr) {
                this.qr = qr;
                this.status = 'qr';
                console.log('QR Code generated.');
            }

            if (connection === 'close') {
                const statusCode = (lastDisconnect.error instanceof Boom) ? lastDisconnect.error.output.statusCode : 0;
                this.status = 'closed';
                console.log('Connection closed with status:', statusCode);

                if (statusCode !== DisconnectReason.loggedOut) {
                    console.log('Reconnecting...');
                    this.init();
                } else {
                    console.log('Logged out. Please clear session and scan again.');
                }
            } else if (connection === 'open') {
                this.status = 'open';
                this.qr = null;
                console.log('WhatsApp Connected!');
            }
        });

        this.sock.ev.on('creds.update', saveCreds);
    }

    async sendMessage(target, message, options = {}) {
        if (this.status !== 'open') throw new Error('WhatsApp not connected');
        
        // Format number: remove +, replace 0 with 62
        let jid = target.replace(/[^0-9]/g, '');
        if (jid.startsWith('0')) jid = '62' + jid.slice(1);
        if (!jid.endsWith('@s.whatsapp.net')) jid += '@s.whatsapp.net';

        const result = await this.sock.sendMessage(jid, { text: message }, options);
        return result;
    }

    async sendMedia(target, url, caption = '', type = 'image') {
        if (this.status !== 'open') throw new Error('WhatsApp not connected');

        let jid = target.replace(/[^0-9]/g, '');
        if (jid.startsWith('0')) jid = '62' + jid.slice(1);
        if (!jid.endsWith('@s.whatsapp.net')) jid += '@s.whatsapp.net';

        let mediaObj = {};
        if (type === 'image') mediaObj = { image: { url }, caption };
        else if (type === 'video') mediaObj = { video: { url }, caption };
        else if (type === 'document') mediaObj = { document: { url }, caption, fileName: 'document' };
        else if (type === 'audio') mediaObj = { audio: { url }, mimetype: 'audio/mp4' };

        const result = await this.sock.sendMessage(jid, mediaObj);
        return result;
    }
    async deleteSession() {
        if (this.sock) {
            this.sock.end(undefined);
            this.sock = null;
        }

        const sessionPath = path.join(__dirname, '../sessions', this.sessionName);
        if (fs.existsSync(sessionPath)) {
            fs.rmSync(sessionPath, { recursive: true, force: true });
        }
        
        this.status = 'initializing';
        this.qr = null;
        
        console.log('Session deleted. Re-initializing...');
        this.init();
    }
}

module.exports = WhatsAppInstance;
