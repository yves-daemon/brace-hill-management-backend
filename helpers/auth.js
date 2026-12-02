import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';

export const cookieName = 'brace_hill_session';
export const sessionDuration = 12 * 60 * 60 * 1000;
export const cookieOptions = () => ({
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/'
});

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token) => createHash('sha256').update(token).digest('hex');
export const hashPassword = (password) => bcrypt.hash(password, 12);
export const checkPassword = (password, hash) => bcrypt.compare(password, hash);
export const normalizeEmail = (value) => typeof value === 'string' ? value.trim().toLowerCase() : '';
export const validEmail = (value) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export const validPassword = (value) => typeof value === 'string' &&
    value.length >= 10 && Buffer.byteLength(value, 'utf8') <= 72 && /[A-Za-z]/.test(value) && /\d/.test(value);

export function requestToken(req) {
    const prefix = `${cookieName}=`;
    const value = req.headers.cookie?.split(';').map((part) => part.trim())
        .find((part) => part.startsWith(prefix))?.slice(prefix.length);
    return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}

export function publicUser(user) {
    return {
        id: String(user._id), name: user.name, email: user.email, role: user.role,
        phone: user.phone, bio: user.bio, mustChangePassword: Boolean(user.mustChangePassword)
    };
}

