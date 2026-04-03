# 🔐 SENTINEL Security Architecture

## Overview

SENTINEL uses **peer-to-peer (P2P) encrypted connections** via WebRTC, ensuring your data travels directly between your devices without passing through intermediary servers.

---

## 🛡️ Security Layers

### **1. WebRTC Encryption (DTLS-SRTP)**

**What it is:**
- Industry-standard protocol used by Zoom, Google Meet, Discord
- Mandatory encryption for all WebRTC data channels
- Uses AES-128 or AES-256 for data encryption
- Uses SHA-256 for integrity verification

**How it works:**
```
Device A                          Device B
   |                                 |
   |------ DTLS Handshake ---------->|
   |<------ Public Keys -------------|
   |                                 |
   |=== Encrypted Data Channel ======|
   |  (All traffic encrypted)        |
```

**Protection against:**
✅ Man-in-the-middle attacks
✅ Eavesdropping
✅ Data tampering
✅ Replay attacks

### **2. Password Authentication**

**Implementation:**
- User sets a shared password on both devices
- Password is hashed using a simple hash function
- Hash is compared during connection establishment
- Connection terminates if hashes don't match

**Current Hash Function:**
```javascript
function hashPassword(pass) {
    let hash = 0;
    for (let i = 0; i < pass.length; i++) {
        hash = ((hash << 5) - hash) + pass.charCodeAt(i);
        hash = hash & hash;
    }
    return hash.toString(36);
}
```

**⚠️ Note for Production:**
For production use, replace with **crypto.subtle.digest**:
```javascript
async function hashPassword(password) {
    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}
```

### **3. Peer ID Privacy**

**What is a Peer ID?**
- Unique identifier for each device on the PeerJS network
- Required to establish direct connections
- Acts like a temporary "address" for P2P

**Privacy considerations:**
- Peer IDs are **not** permanent (regenerated each session)
- Only devices with your Peer ID can initiate connections
- Custom Peer IDs allow reconnection with known devices
- Peer IDs don't expose your IP address directly

**Best practices:**
- Don't share Peer IDs publicly
- Use random auto-generated IDs for maximum privacy
- Custom IDs should be unique and non-guessable

### **4. Signaling Server**

**What it does:**
- Facilitates initial peer discovery
- Exchanges connection metadata (ICE candidates, SDP)
- **Does NOT** see your actual data

**Data flow:**
```
Step 1: Signaling (via PeerJS server)
Device A --> [Signaling Server] <-- Device B
         Exchange: Peer IDs, ICE candidates

Step 2: Direct P2P Connection
Device A <==========encrypted=========> Device B
         All data travels directly
```

**Server sees:**
- Peer IDs
- Connection timestamps
- Network metadata (for NAT traversal)

**Server does NOT see:**
- Your password
- File contents
- System stats
- Audio/video data
- Any decrypted information

---

## 🔍 Threat Model

### **Protected Against:**

#### **Passive Eavesdropping** ✅
- **Threat**: Someone monitoring network traffic
- **Protection**: WebRTC encryption (AES-256)
- **Result**: They see encrypted gibberish

#### **Active Man-in-the-Middle** ✅
- **Threat**: Attacker intercepts and modifies data
- **Protection**: DTLS handshake verification
- **Result**: Connection fails if tampered

#### **Unauthorized Access** ✅
- **Threat**: Stranger tries to connect
- **Protection**: Password authentication
- **Result**: Connection rejected without password

#### **Replay Attacks** ✅
- **Threat**: Attacker resends old data
- **Protection**: WebRTC nonce/sequence numbers
- **Result**: Old packets are ignored

### **Potential Vulnerabilities:**

#### **Weak Password** ⚠️
- **Risk**: Easy-to-guess passwords can be brute-forced
- **Mitigation**: Use 12+ character passwords with mixed case, numbers, symbols
- **Example**: `S3nt!nel@2026#Sec` (strong) vs `password123` (weak)

#### **Compromised Device** ⚠️
- **Risk**: If PC or phone is compromised, attacker has full access
- **Mitigation**: 
  - Keep OS/browsers updated
  - Use antivirus software
  - Don't install untrusted software
  - Monitor the activity log

#### **PeerJS Server Compromise** ⚠️
- **Risk**: Signaling server could be compromised
- **Mitigation**: 
  - Use your own PeerJS server (self-hosted)
  - Data remains encrypted even if server is compromised
  - Server can't decrypt your traffic

#### **Physical Access** ⚠️
- **Risk**: Someone with physical access to PC can read data
- **Mitigation**:
  - Lock your computer when away
  - Close agent when not in use
  - Use full-disk encryption (BitLocker, FileVault)

---

## 🔒 Privacy Features

### **No Cloud Storage**
- Files transfer directly (no intermediate upload)
- System stats sent in real-time (not logged)
- Audio streams directly (no recording by default)

### **Minimal Metadata**
- No user accounts or profiles
- No persistent storage on servers
- Connection logs only in local terminal

### **Opt-in Features**
- Bluetooth scan: Manual trigger only
- WiFi scan: Manual trigger only
- Microphone: Requires browser permission + manual activation
- File transfer: User-initiated only

---

## 🛠️ Security Hardening

### **For Maximum Security:**

#### **1. Use Your Own PeerJS Server**
```bash
# Install PeerJS server
npm install -g peer

# Run on your VPS/server
peerjs --port 443 --key peerjs --path /myapp

# Update config in both files
host: 'your-server.com'
```

#### **2. Enable HTTPS**
If self-hosting the interface (not GitHub Pages):
```bash
# Use Let's Encrypt for free SSL
certbot certonly --standalone -d your-domain.com
```

#### **3. Implement Strong Password Hashing**
Replace the simple hash with SHA-256:
```javascript
// In both index.html and sentinel-agent.js
async function hashPassword(password) {
    const encoder = new TextEncoder();
    const data = encoder.encode(password + 'SENTINEL_SALT_2026');
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}
```

#### **4. Add Connection Expiry**
Auto-disconnect after inactivity:
```javascript
let lastActivity = Date.now();
const MAX_IDLE_TIME = 30 * 60 * 1000; // 30 minutes

setInterval(() => {
    if (Date.now() - lastActivity > MAX_IDLE_TIME) {
        connection.close();
        log('Connection closed due to inactivity');
    }
}, 60000); // Check every minute
```

#### **5. Two-Factor Authentication (Advanced)**
Add TOTP verification:
```bash
npm install speakeasy qrcode
```

---

## 📊 Security Audit Checklist

Before deploying in sensitive environments:

### **Code Review**
- [ ] Review all JavaScript code for vulnerabilities
- [ ] Check for XSS attack vectors
- [ ] Validate all user inputs
- [ ] Ensure no sensitive data in logs

### **Network Security**
- [ ] Confirm WebRTC encryption is active
- [ ] Test connection over public WiFi
- [ ] Verify no data leaks in browser dev tools
- [ ] Check firewall rules allow WebRTC

### **Access Control**
- [ ] Strong password policy enforced
- [ ] Peer IDs not publicly exposed
- [ ] Activity logging enabled
- [ ] Unauthorized connection attempts logged

### **Data Protection**
- [ ] Files saved to secure location
- [ ] No plaintext credentials stored
- [ ] Temporary files cleaned up
- [ ] Memory cleared after file transfers

---

## 🚨 Incident Response

### **If You Suspect Unauthorized Access:**

1. **Immediate Actions:**
   - Close the agent (Ctrl+C in terminal)
   - Disconnect from network
   - Change your password

2. **Investigation:**
   - Review activity logs for suspicious entries
   - Check Downloads/Sentinel for unexpected files
   - Review system logs for anomalies

3. **Recovery:**
   - Generate new Peer ID (don't reuse old one)
   - Update password on all devices
   - Scan for malware
   - Monitor for 24-48 hours

### **Reporting:**
If you discover a security vulnerability:
1. Do NOT publish it publicly
2. Email details to: [your-email]
3. Allow 90 days for patching
4. Responsible disclosure appreciated

---

## 🔬 Technical Deep Dive

### **WebRTC Connection Establishment**

```
1. Signaling Phase (PeerJS Server)
   ├─ Device A: peer.connect(deviceB_ID)
   ├─ Server: Routes connection request
   └─ Device B: Receives connection event

2. ICE Candidate Exchange
   ├─ Both devices gather ICE candidates
   ├─ Exchange via signaling server
   └─ Find optimal connection path

3. DTLS Handshake
   ├─ Exchange certificates
   ├─ Verify fingerprints
   ├─ Generate session keys
   └─ Establish encrypted channel

4. Data Transfer
   ├─ All data sent through encrypted channel
   ├─ AES-256-GCM for confidentiality
   ├─ HMAC-SHA-256 for integrity
   └─ Sequence numbers prevent replay
```

### **Encryption Algorithms Used**

| Layer | Algorithm | Key Size | Purpose |
|-------|-----------|----------|---------|
| DTLS | AES-GCM | 256-bit | Data encryption |
| DTLS | SHA-256 | 256-bit | Hash/integrity |
| SRTP | AES-GCM | 128-bit | Media encryption |
| Auth | Custom | N/A | Password verification |

---

## 📚 Additional Resources

### **Learn More About:**

- **WebRTC Security**: https://webrtc-security.github.io/
- **DTLS Protocol**: https://datatracker.ietf.org/doc/html/rfc6347
- **PeerJS Docs**: https://peerjs.com/docs.html
- **OWASP Top 10**: https://owasp.org/www-project-top-ten/

### **Security Tools:**

- **Wireshark**: Analyze network traffic (you'll see encryption in action)
- **Browser DevTools**: Inspect WebRTC connections
- **iptables/ufw**: Configure firewall rules
- **fail2ban**: Prevent brute-force attempts (if self-hosting)

---

## 🎓 Security Best Practices Summary

1. **Strong Passwords**: 12+ chars, mixed case, numbers, symbols
2. **Keep Updated**: Update Node.js, browsers, dependencies regularly
3. **Monitor Logs**: Watch for suspicious connection attempts
4. **Limited Exposure**: Don't share Peer IDs publicly
5. **Secure Network**: Use trusted WiFi, avoid public hotspots
6. **Physical Security**: Lock devices, close agent when not in use
7. **Self-Host**: Run your own PeerJS server for full control
8. **Code Audit**: Review code changes before deployment

---

**Remember**: Security is a process, not a product. Stay vigilant! 🛡️

---

**Last Updated**: April 2026  
**Version**: 1.0  
**Author**: DoomedButton327
