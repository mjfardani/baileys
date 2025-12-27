document.addEventListener('DOMContentLoaded', () => {
    // --- State ---
    let waStatus = 'initializing';
    const logs = JSON.parse(localStorage.getItem('wa_logs') || '[]');
    let totalSent = parseInt(localStorage.getItem('total_sent'));
    
    // Jika totalSent belum ada di localStorage, coba hitung dari log yang ada
    if (isNaN(totalSent) || totalSent === 0) {
        totalSent = logs.filter(l => l.status === 'Sukses' || l.status === 'Success').length;
        localStorage.setItem('total_sent', totalSent);
    }

    // --- DOM Elements ---
    const navItems = document.querySelectorAll('.nav-item');
    const tabContents = document.querySelectorAll('.tab-content');
    const pageTitle = document.getElementById('page-title');
    
    // Status elements
    const statusPill = document.getElementById('status-pill');
    const statusText = document.getElementById('status-text');
    const connStatusLabel = document.getElementById('conn-status');
    const qrDisplay = document.getElementById('qr-display');
    const connectionInfo = document.getElementById('connection-info');
    const totalSentDisplay = document.getElementById('total-sent');
    const btnDeleteSession = document.getElementById('btn-delete-session');
    const navLogout = document.getElementById('nav-logout');

    // Forms
    const sendForm = document.getElementById('send-form');
    const btnSend = document.getElementById('btn-send');
    const toast = document.getElementById('toast');

    // Logs
    const logsBody = document.getElementById('logs-body');
    const clearLogsBtn = document.getElementById('clear-logs');

    // --- Tab Switching ---
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const tab = item.getAttribute('data-tab');
            
            // UI Update
            navItems.forEach(ni => ni.classList.remove('active'));
            item.classList.add('active');
            
            tabContents.forEach(tc => tc.classList.remove('active'));
            document.getElementById(`tab-${tab}`).classList.add('active');
            
            pageTitle.textContent = item.querySelector('span').textContent;
        });
    });

    // --- Polling Connection Status ---
    async function checkStatus() {
        try {
            const res = await fetch('/device');
            const data = await res.json();
            
            waStatus = data.connection;
            updateStatusUI(data);
        } catch (err) {
            console.error('Gagal memeriksa status:', err);
            statusText.textContent = 'Server Offline';
            statusPill.className = 'connection-pill disconnected';
        }
    }

    function updateStatusUI(data) {
        if (data.status && data.connection === 'open') {
            // Connected
            statusText.textContent = 'Terhubung';
            statusPill.className = 'connection-pill connected';
            connStatusLabel.textContent = 'Terhubung';
            connStatusLabel.style.color = 'var(--success)';
            qrDisplay.classList.add('hidden');
            connectionInfo.classList.remove('hidden');
        } else if (data.qr) {
            // QR Available
            statusText.textContent = 'Scan QR';
            statusPill.className = 'connection-pill';
            connStatusLabel.textContent = 'Menunggu Scan QR';
            qrDisplay.classList.remove('hidden');
            connectionInfo.classList.add('hidden');
            qrDisplay.innerHTML = `<img src="${data.qr}" alt="QR Code">`;
        } else {
            // Other status (initializing, closed, etc)
            const statusMap = {
                'initializing': 'Inisialisasi',
                'closed': 'Terputus',
                'connecting': 'Menghubungkan',
                'open': 'Terhubung'
            };
            statusText.textContent = statusMap[data.connection] || data.connection;
            statusPill.className = 'connection-pill';
            connStatusLabel.textContent = statusText.textContent;
            qrDisplay.innerHTML = '<div class="loader"></div>';
        }
    }

    // --- Delete Session ---
    if (btnDeleteSession) {
        btnDeleteSession.addEventListener('click', async () => {
            if (confirm('Apakah Anda yakin ingin menghapus sesi? Ini akan memutus koneksi WhatsApp.')) {
                try {
                    const res = await fetch('/delete-session', { method: 'POST' });
                    const result = await res.json();
                    if (result.status) {
                        showToast('Sesi dihapus. Halaman akan dimuat ulang...', 'success');
                        setTimeout(() => location.reload(), 2000);
                    } else {
                        showToast('Gagal menghapus sesi: ' + result.message, 'error');
                    }
                } catch (err) {
                    showToast('Error: ' + err.message, 'error');
                }
            }
        });
    }

    // --- Send Message ---
    sendForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const payload = {
            target: document.getElementById('target').value,
            message: document.getElementById('message').value,
            url: document.getElementById('media-url').value,
            type: document.getElementById('media-type').value
        };

        setLoading(true);

        try {
            const res = await fetch('/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const result = await res.json();
            
            if (result.status) {
                showToast('Sukses: Pesan sedang diproses!', 'success');
                totalSent += result.data.length;
                totalSentDisplay.textContent = totalSent;
                localStorage.setItem('total_sent', totalSent);
                
                // Add to logs
                result.data.forEach(item => {
                    addLog(item.target, 'Sukses', JSON.stringify(item.data?.key?.id || 'OK'));
                });
            } else {
                showToast('Error: ' + result.message, 'error');
                addLog(payload.target, 'Gagal', result.message);
            }
        } catch (err) {
            showToast('Permintaan gagal', 'error');
            addLog(payload.target, 'Error', err.message);
        } finally {
            setLoading(false);
        }
    });

    function setLoading(isLoading) {
        btnSend.disabled = isLoading;
        btnSend.querySelector('span').textContent = isLoading ? 'Memproses...' : 'Kirim Sekarang';
    }

    // --- Toast Handler ---
    function showToast(msg, type) {
        toast.textContent = msg;
        toast.className = `toast ${type}`;
        toast.classList.remove('hidden');
        setTimeout(() => toast.classList.add('hidden'), 3000);
    }

    // --- Logs Handler ---
    function addLog(target, status, response) {
        const logEntry = {
            time: new Date().toLocaleTimeString(),
            target,
            status,
            response: response.substring(0, 30) + (response.length > 30 ? '...' : '')
        };
        logs.unshift(logEntry);
        if (logs.length > 50) logs.pop();
        localStorage.setItem('wa_logs', JSON.stringify(logs));
        renderLogs();
    }

    function renderLogs() {
        if (logs.length === 0) {
            logsBody.innerHTML = '<tr><td colspan="4" class="text-center">No logs available</td></tr>';
            return;
        }

        logsBody.innerHTML = logs.map(log => `
            <tr>
                <td>${log.time}</td>
                <td>${log.target}</td>
                <td><span style="color: ${log.status === 'Sukses' ? 'var(--success)' : 'var(--danger)'}">${log.status}</span></td>
                <td title="${log.response}">${log.response}</td>
            </tr>
        `).join('');
    }

    clearLogsBtn.addEventListener('click', () => {
        if (confirm('Hapus semua log?')) {
            logs.length = 0;
            localStorage.setItem('wa_logs', '[]');
            renderLogs();
        }
    });

    // --- Logout ---
    if (navLogout) {
        navLogout.addEventListener('click', (e) => {
            e.preventDefault();
            if (confirm('Apakah Anda yakin ingin keluar dari dashboard?')) {
                localStorage.removeItem('wa_token');
                window.location.href = 'login.html';
            }
        });
    }

    // --- Theme Toggle ---
    const themeToggle = document.getElementById('theme-toggle');
    const themeIcon = document.getElementById('theme-icon');
    const body = document.body;

    // Load saved theme
    const savedTheme = localStorage.getItem('theme') || 'dark-theme';
    body.className = savedTheme;
    updateThemeIcon();

    themeToggle.addEventListener('click', () => {
        if (body.classList.contains('dark-theme')) {
            body.classList.replace('dark-theme', 'light-theme');
            localStorage.setItem('theme', 'light-theme');
        } else {
            body.classList.replace('light-theme', 'dark-theme');
            localStorage.setItem('theme', 'dark-theme');
        }
        updateThemeIcon();
    });

    function updateThemeIcon() {
        const isDark = body.classList.contains('dark-theme');
        themeIcon.setAttribute('data-lucide', isDark ? 'sun' : 'moon');
        lucide.createIcons();
    }

    // --- Init ---
    totalSentDisplay.textContent = totalSent;
    renderLogs();
    checkStatus();
    setInterval(checkStatus, 5000);
});
