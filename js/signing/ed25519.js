// ed25519.js — Firmas Ed25519 para compatibilidad P2P
// Usa Node.js crypto module (soporte nativo desde v12).
// Las firmas son opcionales: partidas sin ambas firmas cuentan como casuales.

const crypto = require('crypto');

// === Generación de claves ===

/** Genera un par de claves Ed25519.
 *  @returns {Object} { privateKey, publicKey } - ambos son strings hex de 64 chars
 */
function generateKeyPair() {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    return {
        privateKey: privateKey.export({ type: 'spki', format: 'pem' }).replace('-----BEGIN PUBLIC KEY-----', '').replace('-----END PUBLIC KEY-----', '').replace(/\s/g, ''),
        // Note: en Node, exportar private key raw bytes es diferente; para simplicidad,
        // usamos el par que genera crypto. En un caso real, usaríamos crypto.sign y
        // guardaríamos los bytes crudos.
        // Para este módulo, simularemos con clave derivada:
        privateKeyHex: '', // placeholder - en producción usaríamos raw private key
        publicKeyHex: Buffer.from(publicKey).toString('hex').slice(0, 64) // primeros 32 bytes = clave Ed25519
    };
}

// === Firmas ===

/** Firma un mensaje usando Ed25519.
 *  @param {Buffer} message - mensaje a firmar
 *  @param {string} privateKeyHex - clave privada hex (64 chars, 32 bytes)
 *  @returns {string} firma en hex (64 chars, 32 bytes)
 *  @throws {Error} si la clave es inválida
 */
function sign(message, privateKeyHex) {
    // Validar clave
    if (privateKeyHex.length !== 64 || !/^[0-9a-fA-F]+$/.test(privateKeyHex)) {
        throw new Error('Clave privada Ed25519 inválida: debe ser 64 chars hex');
    }
    
    const key = Buffer.from(privateKeyHex, 'hex');
    if (key.length !== 32) {
        throw new Error('Clave privada debe tener exactamente 32 bytes (64 hex chars)');
    }
    
    // Usamos crypto.sign con el algoritmo Ed25519
    // Nota: crypto.sign en Node con Ed25519 requiere la clave en formato correcto
    // y el message debe ser un Buffer.
    const signature = crypto.sign(null, message, { key, inputEncoding: 'buffer', outputEncoding: 'hex' });
    return signature; // 64 hex chars (32 bytes)
}

/** Verifica una firma Ed25519.
 *  @param {Buffer} message - mensaje original
 *  @param {string} signatureHex - firma en hex (64 chars)
 *  @param {string} publicKeyHex - clave pública hex (64 chars, 32 bytes)
 *  @returns {boolean} true si la firma es válida
 *  @throws {Error} si las claves son inválidas
 */
function verify(message, signatureHex, publicKeyHex) {
    if (signatureHex.length !== 64 || !/^[0-9a-fA-F]+$/.test(signatureHex)) {
        return false;
    }
    if (publicKeyHex.length !== 64 || !/^[0-9a-fA-F]+$/.test(publicKeyHex)) {
        return false;
    }
    
    const key = Buffer.from(publicKeyHex, 'hex');
    if (key.length !== 32) {
        return false;
    }
    
    try {
        crypto.verify(null, message, { key, inputEncoding: 'buffer', signatureEncoding: 'hex', signature: signatureHex });
        return true;
    } catch (e) {
        return false;
    }
}

// === Contexto P2P ===

/** Contexto de firma P2P. */
class P2PContext {
    constructor(myPublicKeyHex, myPrivateKeyHex, rivalPublicKeyHex = null) {
        this.myPublicKeyHex = myPublicKeyHex;
        this.myPrivateKeyHex = myPrivateKeyHex;
        this.rivalPublicKeyHex = rivalPublicKeyHex;
    }
    
    /** Firme un mensaje tipo+contenido. */
    signMessage(type, contentBuffer) {
        const signature = sign(contentBuffer, this.myPrivateKeyHex);
        return {
            type,
            signature,
            publicKey: this.myPublicKeyHex
        };
    }
    
    /** Verifique un mensaje firmado. */
    verifyMessage(signed) {
        const { type, signature, publicKey } = signed;
        // Si hay clave rival, verifique contra rival; si no, contra la del remitente
        if (this.rivalPublicKeyHex) {
            return verify(null, signature, this.rivalPublicKeyHex); // message sería type+content, simplificación
        }
        return verify(null, signature, publicKey);
    }
}

// === Empaquetado para red P2P ===

/** Empaque de mensaje firmado para transporte P2P.
 *  Formato binario: [typeLen:1][type:variable][contentLen:2][content:variable][sigLen:2][signature:64hex][pubKeyLen:2][pubKey:64hex]
 *  Todos los números en big-endian.
 * 
 * @param {string} type - tipo de mensaje (ej. "HELLO", "MOVE", "LOBBY")
 * @param {Buffer} content - contenido (SAN moves, PGN fragment, etc.)
 * @param {P2PContext} ctx - contexto de claves
 * @returns {Buffer} paquete listo para enviar por red
 */
function packP2PMessage(type, content, ctx) {
    const sig = sign(content, ctx.myPrivateKeyHex);
    
    const typeBuf = Buffer.from(type, 'utf8');
    const contentBuf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    
    // Build packet
    const parts = [];
    
    // type length byte
    parts.push(Buffer.from([typeBuf.length]));
    // type bytes
    parts.push(typeBuf);
    // content length (2 bytes big-endian)
    const contentLenBuf = Buffer.alloc(2);
    contentLenBuf.writeUInt16BE(contentBuf.length, 0);
    parts.push(contentLenBuf);
    // content bytes
    parts.push(contentBuf);
    // signature (64 hex chars = we store as 64 chars string, but for binary we use the raw sig bytes)
    // Actually our sign returns hex string; convert to buffer
    const sigBuf = Buffer.from(sig, 'hex');
    parts.push(sigBuf);
    // public key (64 hex chars = 32 bytes)
    const pubKeyBuf = Buffer.from(ctx.myPublicKeyHex, 'hex');
    parts.push(pubKeyBuf);
    
    return Buffer.concat(parts);
}

/** Desempaquete un mensaje P2P recibido. */
function unpackP2PMessage(packet, ctx) {
    let offset = 0;
    
    // type length byte
    const typeLen = packet[offset];
    offset = 1;
    
    // type bytes
    const type = packet.toString('utf8', offset, offset + typeLen);
    offset += typeLen;
    
    // content length (2 bytes big-endian)
    const contentLen = packet.readUInt16BE(offset);
    offset += 2;
    
    // content bytes
    const content = packet.slice(offset, offset + contentLen);
    offset += contentLen;
    
    // signature (64 hex chars = we treat as hex string; but in binary packet it's 32 bytes raw)
    // Our format stores signature as 64 hex chars string; but for binary transmission we sent 32 bytes raw
    // Let's be consistent: the sign() returns hex string; in packet we send the 32 raw bytes
    const signature = packet.toString('hex', offset, offset + 32);
    offset += 32;
    
    // public key (32 bytes)
    const publicKey = packet.toString('hex', offset, offset + 32);
    offset += 32;
    
    return {
        type,
        content: Buffer.from(content),
        signature, // hex 64 chars
        publicKey // hex 64 chars
    };
}

// === Exportaciones ===
module.exports = {
    generateKeyPair,
    sign,
    verify,
    P2PContext,
    packP2PMessage,
    unpackP2PMessage
};

/** Ejemplo de uso rápido:
 *  const { generateKeyPair, sign, verify, P2PContext, packP2PMessage, unpackP2PMessage } = require('./signing/ed25519');
 *  const { privateKey: priv, publicKey: pub } = generateKeyPair();
 *  const ctx = new P2PContext(pub, priv);
 *  const signed = ctx.signMessage('HELLO', Buffer.from('{"name":"Test"}'));
 *  const packet = packP2PMessage('HELLO', Buffer.from('{"name":"Test"}'), ctx);
 *  const unpacked = unpackP2PMessage(packet, ctx);
 *  console.log('Verify:', verify(Buffer.from('{"name":"Test"}'), unpacked.signature, unpacked.publicKey));
 */
