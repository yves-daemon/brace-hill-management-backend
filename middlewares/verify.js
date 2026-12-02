import Session from '../models/Session.js';
import User from '../models/User.js';
import { hashToken, requestToken, sessionSubject } from '../helpers/auth.js';

async function authenticate(req, res, next, allowPending = false) {
    const token = requestToken(req);
    const subject = token && sessionSubject(token);
    if (!subject) return res.status(401).json({ message: 'Sign in to continue.' });

    const session = await Session.findOne({ tokenHash: hashToken(token), expiresAt: { $gt: new Date() } });
    const user = session && String(session.userId) === subject && await User.findById(session.userId);
    if (!user || user.isBlocked || (session.passwordVersion ?? 0) !== (user.passwordVersion ?? 0)) {
        return res.status(401).json({ message: 'Sign in to continue.' });
    }
    if (user.mustChangePassword && !allowPending) {
        return res.status(403).json({
            code: 'PASSWORD_CHANGE_REQUIRED',
            message: 'Change your temporary password to continue.'
        });
    }

    req.user = user;
    next();
}

export default function requireAuth(req, res, next) {
    return authenticate(req, res, next);
}

export function allowPendingAuth(req, res, next) {
    return authenticate(req, res, next, true);
}

export function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user) return res.status(401).json({ message: 'Sign in to continue.' });
        if (!roles.includes(req.user.role)) return res.status(403).json({ message: 'This action requires a different role.' });
        next();
    };
}

