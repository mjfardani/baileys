require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const WhatsAppInstance = require('./wa');
const QRCode = require('qrcode');
const fs = require('fs');
const path = require('path');

const app = express();
const port = process.env.PORT || 8000;
const apiToken = process.env.API_TOKEN || 'your_token_here';
const adminUsername = process.env.ADMIN_USERNAME || 'admin';
const adminPassword = process.env.ADMIN_PASSWORD || 'admin';

app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Initialize WA Instance
const wa = new WhatsAppInstance(process.env.SESSION_NAME || 'default-session');
wa.init();

app.use(express.static(path.join(__dirname, '../public')));

// Ensure data directory exists
const dataDir = path.join(__dirname, '../data');
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir);
}
const historyFile = path.join(dataDir, 'history.json');

// Helper to append log
const logHistory = (data) => {
    let history = [];
    if (fs.existsSync(historyFile)) {
        try {
            history = JSON.parse(fs.readFileSync(historyFile));
        } catch (e) {
            history = [];
        }
    }
    // Limit to last 100 entries
    history.unshift(data);
    if (history.length > 100) history.pop();
    
    fs.writeFileSync(historyFile, JSON.stringify(history, null, 2));
};

// Middleware for Token Auth (Fonnte style)
const authMiddleware = (req, res, next) => {
    let token = (req.body ? req.body.token : null) || req.query.token || req.headers.authorization;
    const expectedToken = apiToken.toString().trim().replace(/['"]/g, '');

    if (token) {
        token = token.toString();
        if (token.toLowerCase().startsWith('bearer ')) {
            token = token.slice(7).trim();
        }
        token = token.trim().replace(/['"]/g, '');
    }

    if (token === expectedToken) {
        next();
    } else {
        res.status(401).json({ status: false, message: 'Invalid token' });
    }
};

// --- Endpoints ---

// GET /history
app.get('/history', (req, res) => {
    if (fs.existsSync(historyFile)) {
        try {
            const history = JSON.parse(fs.readFileSync(historyFile));
            res.json({ status: true, data: history });
        } catch (e) {
            res.json({ status: true, data: [] });
        }
    } else {
        res.json({ status: true, data: [] });
    }
});

// POST /delete-history
app.post('/delete-history', (req, res) => {
    if (fs.existsSync(historyFile)) {
        fs.unlinkSync(historyFile);
    }
    res.json({ status: true, message: 'History deleted' });
});

// POST /login
app.post('/login', (req, res) => {
    const { username, password } = req.body;
    console.log(`Login attempt: user=${username}, pass=${password}`); 
    
    if (username === adminUsername && password === adminPassword) {
        res.json({ 
            status: true, 
            message: 'Login successful',
            token: apiToken 
        });
    } else {
        res.status(401).json({ status: false, message: 'Invalid credentials' });
    }
});

// POST /send
app.post('/send', async (req, res) => {
    let { target, to, message, url, type = 'text', caption, delay: delayTime = 1000 } = req.body;

    // Use 'to' as alias for 'target'
    if (!target && to) target = to;

    if (!target) {
        return res.status(400).json({ status: false, message: 'Target is required' });
    }

    // Split targets by comma
    const targetEntries = target.split(',').map(t => t.trim());
    const results = [];

    try {
        for (const entry of targetEntries) {
            // Fonnte Style: 08123|Name|Var1|Var2
            const parts = entry.split('|');
            const jid = parts[0];
            const name = parts[1] || '';
            const var1 = parts[2] || '';
            const var2 = parts[3] || '';

            // Handle Delay (If small number, assume it's seconds)
            let waitTime = parseInt(delayTime);
            if (waitTime < 60) waitTime = waitTime * 1000;

            // Replace placeholders in message or caption
            let finalMessage = (message || '').replace(/{name}/g, name)
                .replace(/{var1}/g, var1)
                .replace(/{var2}/g, var2);
            
            let finalCaption = (caption || '').replace(/{name}/g, name)
                .replace(/{var1}/g, var1)
                .replace(/{var2}/g, var2);

            let result;
            let sentContent = finalMessage;
            
            if (url) {
                let mediaType = type;
                if (mediaType === 'text') mediaType = 'image'; // default to image if url present but type is text
                result = await wa.sendMedia(jid, url, finalCaption || finalMessage, mediaType);
                sentContent = `[${mediaType.toUpperCase()}] ${finalCaption || finalMessage || url}`;
            } else {
                result = await wa.sendMessage(jid, finalMessage);
            }
            results.push({ target: jid, status: true, data: result });
            
            // Log to history
            logHistory({
                timestamp: new Date().toISOString(),
                target: jid,
                message: sentContent,
                status: 'Success',
                response: result?.key?.id || 'OK'
            });
            
            if (targetEntries.length > 1) {
                await new Promise(resolve => setTimeout(resolve, waitTime));
            }
        }

        res.json({
            status: true,
            message: 'Process completed',
            data: results
        });
    } catch (error) {
        console.error('Send Error:', error);
        
        // Log error
        logHistory({
            timestamp: new Date().toISOString(),
            target: targetEntries.join(', '),
            message: message || caption || 'Media',
            status: 'Failed',
            response: error.message
        });

        res.status(500).json({ status: false, message: error.message });
    }
});

// GET /device (Connection Status & QR Code) - Protected
app.get('/device', async (req, res) => {
    if (wa.status === 'open') {
        return res.json({ status: true, connection: 'open' });
    }

    if (wa.qr) {
        const qrDataUrl = await QRCode.toDataURL(wa.qr);
        return res.json({
            status: false,
            connection: wa.status,
            message: 'scan qr code',
            qr: qrDataUrl
        });
    }

    res.json({ status: false, connection: wa.status, message: 'Initializing or disconnected' });
});

// POST /delete-session - Protected
app.post('/delete-session', async (req, res) => {
    try {
        await wa.deleteSession();
        res.json({ status: true, message: 'Session deleted and restarting...' });
    } catch (error) {
        res.status(500).json({ status: false, message: error.message });
    }
});

app.listen(port, () => {
    console.log(`WA Gateway running on http://localhost:${port}`);
});
