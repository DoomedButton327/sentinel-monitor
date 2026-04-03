const Peer = require('peerjs').default;
const os = require('os');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

// Configuration
const CONFIG = {
    password: '', // Will be set via prompt
    peerId: '', // Optional custom peer ID
    remotePeerId: '', // Peer ID to connect to
    updateInterval: 2000 // System stats update interval
};

// Global state
let peer = null;
let connection = null;
let statsInterval = null;

// Console interface
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

console.log('╔═══════════════════════════════════════════════════════╗');
console.log('║           SENTINEL - LOCAL AGENT v1.0                 ║');
console.log('║     Remote System Monitoring & Control Agent          ║');
console.log('╚═══════════════════════════════════════════════════════╝\n');

// Prompt for configuration
function promptConfig() {
    return new Promise((resolve) => {
        rl.question('Enter connection password: ', (password) => {
            CONFIG.password = password;
            
            rl.question('Enter your custom Peer ID (leave empty to auto-generate): ', (peerId) => {
                CONFIG.peerId = peerId.trim();
                
                rl.question('Enter remote Peer ID to connect to (or leave empty to wait for connection): ', (remotePeerId) => {
                    CONFIG.remotePeerId = remotePeerId.trim();
                    resolve();
                });
            });
        });
    });
}

// Initialize PeerJS connection
function initializePeer() {
    const peerConfig = CONFIG.peerId ? { id: CONFIG.peerId } : {};
    
    peer = new Peer(peerConfig, {
        host: 'peerjs-server.herokuapp.com',
        secure: true,
        port: 443,
        debug: 2
    });

    peer.on('open', (id) => {
        console.log(`\n✓ Peer initialized`);
        console.log(`  Your Peer ID: ${id}`);
        console.log(`  Share this ID with the remote device to establish connection\n`);

        if (CONFIG.remotePeerId) {
            console.log(`Attempting to connect to: ${CONFIG.remotePeerId}...`);
            connectToPeer(CONFIG.remotePeerId);
        } else {
            console.log('Waiting for incoming connections...\n');
        }
    });

    peer.on('connection', (conn) => {
        console.log(`\n← Incoming connection from: ${conn.peer}`);
        handleConnection(conn);
    });

    peer.on('error', (err) => {
        console.error(`\n✗ Peer error: ${err.message}`);
    });
}

// Connect to remote peer
function connectToPeer(remotePeerId) {
    connection = peer.connect(remotePeerId);
    handleConnection(connection);
}

// Handle peer connection
function handleConnection(conn) {
    connection = conn;

    conn.on('open', () => {
        console.log(`✓ Connected to: ${conn.peer}\n`);
        
        // Send authentication
        conn.send({
            type: 'auth_challenge',
            password: hashPassword(CONFIG.password)
        });

        // Start sending system stats
        startStatsUpdates();
    });

    conn.on('data', (data) => {
        handleIncomingData(data);
    });

    conn.on('close', () => {
        console.log('\n✗ Connection closed');
        stopStatsUpdates();
        connection = null;
    });

    conn.on('error', (err) => {
        console.error(`\n✗ Connection error: ${err.message}`);
    });
}

// Handle incoming data from remote
function handleIncomingData(data) {
    if (!data || !data.type) return;

    console.log(`← Received: ${data.type}`);

    switch(data.type) {
        case 'auth_challenge':
            if (data.password === hashPassword(CONFIG.password)) {
                console.log('✓ Authentication successful');
                connection.send({ type: 'auth_success' });
            } else {
                console.log('✗ Authentication failed - disconnecting');
                connection.close();
            }
            break;

        case 'get_stats':
            sendSystemStats();
            break;

        case 'scan_bluetooth':
            scanBluetoothDevices();
            break;

        case 'scan_wifi':
            scanWifiNetworks();
            break;

        case 'toggle_microphone':
            toggleMicrophone();
            break;

        case 'stop_microphone':
            stopMicrophone();
            break;

        case 'request_files':
            requestFiles();
            break;

        case 'file_transfer':
            receiveFile(data);
            break;
    }
}

// Get system statistics
async function getSystemStats() {
    const cpus = os.cpus();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;

    // CPU usage calculation
    let totalIdle = 0;
    let totalTick = 0;
    cpus.forEach(cpu => {
        for (let type in cpu.times) {
            totalTick += cpu.times[type];
        }
        totalIdle += cpu.times.idle;
    });
    const idle = totalIdle / cpus.length;
    const total = totalTick / cpus.length;
    const cpuUsage = 100 - ~~(100 * idle / total);

    // Uptime
    const uptime = os.uptime();
    const hours = Math.floor(uptime / 3600);
    const minutes = Math.floor((uptime % 3600) / 60);
    const uptimeStr = `${hours}h ${minutes}m`;

    // Disk usage (platform-specific)
    let diskStats = { used: 0, total: 0 };
    try {
        if (process.platform === 'win32') {
            await new Promise((resolve) => {
                exec('wmic logicaldisk get size,freespace,caption', (err, stdout) => {
                    if (!err) {
                        const lines = stdout.split('\n').slice(1);
                        let totalSize = 0;
                        let totalFree = 0;
                        lines.forEach(line => {
                            const parts = line.trim().split(/\s+/);
                            if (parts.length >= 3) {
                                totalFree += parseInt(parts[1]) || 0;
                                totalSize += parseInt(parts[2]) || 0;
                            }
                        });
                        diskStats.total = (totalSize / 1024 / 1024 / 1024).toFixed(1);
                        diskStats.used = ((totalSize - totalFree) / 1024 / 1024 / 1024).toFixed(1);
                    }
                    resolve();
                });
            });
        } else {
            await new Promise((resolve) => {
                exec('df -k /', (err, stdout) => {
                    if (!err) {
                        const lines = stdout.split('\n')[1];
                        const parts = lines.trim().split(/\s+/);
                        diskStats.total = (parseInt(parts[1]) / 1024 / 1024).toFixed(1);
                        diskStats.used = (parseInt(parts[2]) / 1024 / 1024).toFixed(1);
                    }
                    resolve();
                });
            });
        }
    } catch (e) {
        console.error('Error getting disk stats:', e.message);
    }

    return {
        cpu: cpuUsage,
        ram: {
            used: (usedMem / 1024 / 1024 / 1024).toFixed(1),
            total: (totalMem / 1024 / 1024 / 1024).toFixed(1)
        },
        disk: diskStats,
        network: {
            down: '0 KB/s',
            up: '0 KB/s'
        },
        uptime: uptimeStr,
        platform: os.platform(),
        hostname: os.hostname()
    };
}

// Send system stats to remote
async function sendSystemStats() {
    if (!connection) return;

    const stats = await getSystemStats();
    connection.send({
        type: 'system_stats',
        ...stats
    });
}

// Start periodic stats updates
function startStatsUpdates() {
    if (statsInterval) return;
    
    statsInterval = setInterval(async () => {
        await sendSystemStats();
    }, CONFIG.updateInterval);

    console.log('✓ Started system stats monitoring');
}

// Stop stats updates
function stopStatsUpdates() {
    if (statsInterval) {
        clearInterval(statsInterval);
        statsInterval = null;
        console.log('✓ Stopped system stats monitoring');
    }
}

// Scan for Bluetooth devices
async function scanBluetoothDevices() {
    console.log('→ Scanning Bluetooth devices...');

    let devices = [];

    try {
        if (process.platform === 'win32') {
            // Windows - using PowerShell
            await new Promise((resolve) => {
                exec('powershell "Get-PnpDevice -Class Bluetooth | Select-Object FriendlyName, Status | ConvertTo-Json"', 
                    { maxBuffer: 1024 * 1024 },
                    (err, stdout) => {
                        if (!err && stdout) {
                            try {
                                const data = JSON.parse(stdout);
                                const deviceArray = Array.isArray(data) ? data : [data];
                                devices = deviceArray.map(d => ({
                                    name: d.FriendlyName || 'Unknown',
                                    address: 'N/A',
                                    rssi: 'N/A'
                                }));
                            } catch (e) {}
                        }
                        resolve();
                    }
                );
            });
        } else if (process.platform === 'linux') {
            // Linux - using bluetoothctl
            await new Promise((resolve) => {
                exec('bluetoothctl devices', (err, stdout) => {
                    if (!err && stdout) {
                        const lines = stdout.split('\n');
                        devices = lines
                            .filter(line => line.includes('Device'))
                            .map(line => {
                                const parts = line.split(' ');
                                return {
                                    name: parts.slice(2).join(' '),
                                    address: parts[1],
                                    rssi: 'N/A'
                                };
                            });
                    }
                    resolve();
                });
            });
        } else if (process.platform === 'darwin') {
            // macOS - using system_profiler
            await new Promise((resolve) => {
                exec('system_profiler SPBluetoothDataType -json', (err, stdout) => {
                    if (!err && stdout) {
                        try {
                            const data = JSON.parse(stdout);
                            // Parse Bluetooth devices from macOS output
                            devices = [{ name: 'Bluetooth scanning requires additional setup on macOS', address: 'N/A', rssi: 'N/A' }];
                        } catch (e) {}
                    }
                    resolve();
                });
            });
        }
    } catch (e) {
        console.error('Error scanning Bluetooth:', e.message);
    }

    console.log(`  Found ${devices.length} device(s)`);

    if (connection) {
        connection.send({
            type: 'bluetooth_devices',
            devices: devices
        });

        // Send notification
        if (devices.length > 0) {
            connection.send({
                type: 'notification',
                message: `${devices.length} Bluetooth device(s) detected`
            });
        }
    }
}

// Scan WiFi networks
async function scanWifiNetworks() {
    console.log('→ Scanning WiFi networks...');

    let networks = [];

    try {
        if (process.platform === 'win32') {
            // Windows
            await new Promise((resolve) => {
                exec('netsh wlan show networks mode=bssid', (err, stdout) => {
                    if (!err && stdout) {
                        const lines = stdout.split('\n');
                        let currentNetwork = {};
                        
                        lines.forEach(line => {
                            if (line.includes('SSID')) {
                                if (currentNetwork.ssid) networks.push(currentNetwork);
                                currentNetwork = { ssid: line.split(':')[1]?.trim() };
                            } else if (line.includes('Signal')) {
                                currentNetwork.signal = line.split(':')[1]?.trim();
                            } else if (line.includes('Authentication')) {
                                currentNetwork.security = line.split(':')[1]?.trim();
                            } else if (line.includes('Channel')) {
                                currentNetwork.channel = line.split(':')[1]?.trim();
                            }
                        });
                        if (currentNetwork.ssid) networks.push(currentNetwork);
                    }
                    resolve();
                });
            });
        } else if (process.platform === 'linux') {
            // Linux
            await new Promise((resolve) => {
                exec('nmcli -f SSID,SIGNAL,SECURITY,CHAN dev wifi list', (err, stdout) => {
                    if (!err && stdout) {
                        const lines = stdout.split('\n').slice(1);
                        networks = lines
                            .filter(line => line.trim())
                            .map(line => {
                                const parts = line.trim().split(/\s+/);
                                return {
                                    ssid: parts[0],
                                    signal: parts[1] + '%',
                                    security: parts[2] || 'Open',
                                    channel: parts[3] || 'N/A'
                                };
                            });
                    }
                    resolve();
                });
            });
        } else if (process.platform === 'darwin') {
            // macOS
            await new Promise((resolve) => {
                exec('/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport -s', 
                    (err, stdout) => {
                        if (!err && stdout) {
                            const lines = stdout.split('\n').slice(1);
                            networks = lines
                                .filter(line => line.trim())
                                .map(line => {
                                    const parts = line.trim().split(/\s+/);
                                    return {
                                        ssid: parts[0],
                                        signal: parts[2] + ' dBm',
                                        security: parts[6] || 'Open',
                                        channel: parts[3] || 'N/A'
                                    };
                                });
                        }
                        resolve();
                    }
                );
            });
        }
    } catch (e) {
        console.error('Error scanning WiFi:', e.message);
    }

    console.log(`  Found ${networks.length} network(s)`);

    if (connection) {
        connection.send({
            type: 'wifi_networks',
            networks: networks
        });
    }
}

// Microphone control (placeholder - requires audio libraries)
function toggleMicrophone() {
    console.log('→ Microphone toggle requested');
    console.log('  Note: Audio streaming requires additional setup with audio libraries');
    console.log('  Install: npm install node-record-lpcm16 or similar');
    
    if (connection) {
        connection.send({
            type: 'notification',
            message: 'Microphone feature requires audio library setup'
        });
    }
}

function stopMicrophone() {
    console.log('→ Microphone stop requested');
}

// File operations
function requestFiles() {
    console.log('→ File request from remote');
    // Open file dialog would require additional libraries
}

function receiveFile(data) {
    console.log(`→ Receiving file: ${data.name} (${(data.size / 1024).toFixed(2)} KB)`);
    
    const downloadsPath = path.join(os.homedir(), 'Downloads', 'Sentinel');
    
    if (!fs.existsSync(downloadsPath)) {
        fs.mkdirSync(downloadsPath, { recursive: true });
    }

    const filePath = path.join(downloadsPath, data.name);
    fs.writeFileSync(filePath, Buffer.from(data.data));
    
    console.log(`  ✓ Saved to: ${filePath}`);
    
    if (connection) {
        connection.send({
            type: 'notification',
            message: `File received: ${data.name}`
        });
    }
}

// Simple password hash
function hashPassword(pass) {
    let hash = 0;
    for (let i = 0; i < pass.length; i++) {
        hash = ((hash << 5) - hash) + pass.charCodeAt(i);
        hash = hash & hash;
    }
    return hash.toString(36);
}

// Initialize agent
async function initialize() {
    await promptConfig();
    console.log('\n✓ Configuration complete\n');
    console.log('Initializing peer connection...');
    initializePeer();
}

// Handle process termination
process.on('SIGINT', () => {
    console.log('\n\nShutting down agent...');
    stopStatsUpdates();
    if (peer) peer.destroy();
    rl.close();
    process.exit(0);
});

// Start the agent
initialize();
