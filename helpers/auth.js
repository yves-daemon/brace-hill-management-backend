import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

export const sessionDuration = 12 * 60 * 60 * 1000;

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token) => createHash('sha256').update(token).digest('hex');
export const hashPassword = (password) => bcrypt.hash(password, 12);
export const checkPassword = (password, hash) => bcrypt.compare(password, hash);
export const normalizeEmail = (value) => typeof value === 'string' ? value.trim().toLowerCase() : '';
export const validEmail = (value) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export const validPassword = (value) => typeof value === 'string' &&
    value.length >= 10 && Buffer.byteLength(value, 'utf8') <= 72 && /[A-Za-z]/.test(value) && /\d/.test(value);

export function requestToken(req) {
    return /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/i.exec(req.headers.authorization || '')?.[1] || null;
}

export function sessionSecret() {
    const secret = process.env.JWT_SECRET;
    if (!secret || Buffer.byteLength(secret) < 32) {
        throw new Error('Configure JWT_SECRET with at least 32 bytes.');
    }
    return secret;
}

export function signSession(userId, expiresAt) {
    return jwt.sign({ exp: Math.floor(expiresAt.getTime() / 1000) }, sessionSecret(), {
        algorithm: 'HS256',
        issuer: 'brace-hill-api',
        subject: String(userId),
        jwtid: newToken()
    });
}

export function sessionSubject(token) {
    const secret = sessionSecret();
    try {
        return jwt.verify(token, secret, {
            algorithms: ['HS256'],
            issuer: 'brace-hill-api'
        }).sub;
    } catch {
        return null;
    }
}

export function publicUser(user) {
    return {
        id: String(user._id), name: user.name, email: user.email, role: user.role,
        phone: user.phone, bio: user.bio, mustChangePassword: Boolean(user.mustChangePassword)
    };
}

