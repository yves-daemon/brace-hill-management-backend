import { once } from 'node:events';
import assert from 'node:assert/strict';
import test from 'node:test';
import app from '../server.js';
import User from '../models/User.js';
import Session from '../models/Session.js';
import { hashPassword, newToken } from '../helpers/auth.js';

test('authentication uses revocable bearer JWTs and current roles for staff provisioning', async (t) => {
    const previous = process.env.TEACHER_DEFAULT_PASSWORD;
    const previousSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = newToken();
    t.after(() => {
        if (previousSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = previousSecret;
    });
    t.after(() => {
        if (previous === undefined) delete process.env.TEACHER_DEFAULT_PASSWORD;
        else process.env.TEACHER_DEFAULT_PASSWORD = previous;
    });
    process.env.TEACHER_DEFAULT_PASSWORD = 'TeacherPass123';
    const accounts = [
        { _id: 'admin', email: 'admin@example.test', name: 'Test Admin', role: 'admin',
            passwordHash: await hashPassword('SchoolPass123') }
    ];
    const sessions = new Map();
    t.mock.method(User, 'findOne', (criteria) => ({
        select: async () => accounts.find((account) =>
            Object.entries(criteria).every(([key, value]) => account[key] === value)
        )
    }));
    t.mock.method(User, 'findById', async (id) => accounts.find((account) => account._id === id));
    t.mock.method(User, 'findOneAndUpdate', async (criteria, update) => {
        const account = accounts.find((item) => Object.entries(criteria).every(([key, value]) =>
            key === 'isBlocked' ? item.isBlocked !== true : item[key] === value
        ));
        if (!account) return null;
        Object.assign(account, update.$set);
        if (update.$inc) account.passwordVersion = (account.passwordVersion ?? 0) + update.$inc.passwordVersion;
        return account;
    });
    t.mock.method(User, 'find', () => ({ sort: async () => accounts }));
    t.mock.method(User, 'create', async (data) => {
        const account = { _id: String(accounts.length), ...data };
        accounts.push(account);
        return account;
    });
    t.mock.method(Session, 'findOne', async ({ tokenHash, expiresAt }) => {
        const session = sessions.get(tokenHash);
        return session?.expiresAt > expiresAt.$gt ? session : undefined;
    });
    t.mock.method(Session, 'create', async (session) => sessions.set(session.tokenHash, session));
    t.mock.method(Session, 'deleteOne', async ({ tokenHash }) => sessions.delete(tokenHash));

    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise((resolve) => server.close(resolve)));
    const base = `http://127.0.0.1:${server.address().port}/api/auth`;
    const request = (path, { method = 'GET', token, body, origin } = {}) => fetch(base + path, {
        method,
        headers: {
            ...(token && { Authorization: 'Bearer ' + token }),
            ...(origin && { Origin: origin }),
            ...(method !== 'GET' && { 'Content-Type': 'application/json' })
        },
        ...(method !== 'GET' && { body: JSON.stringify(body || {}) })
    });
    const login = (email, password) => request('/login', { method: 'POST', body: { email, password } });

    assert.equal((await request('/me')).status, 401);
    assert.equal((await login('admin@example.test', 'Incorrect123')).status, 401);
    assert.equal((await request('/login', { method: 'POST', origin: 'https://other.example' })).status, 403);

    const adminLogin = await login('admin@example.test', 'SchoolPass123');
    assert.equal(adminLogin.status, 200);
    const { user, token: adminToken } = await adminLogin.json();
    assert.match(adminToken, /^[\w-]+\.[\w-]+\.[\w-]+$/);
    assert.equal(adminLogin.headers.get('set-cookie'), null);
    assert.equal(sessions.has(adminToken), false);
    const [header, payload, signature] = adminToken.split('.');
    const corrupted = (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1);
    assert.equal((await request('/me', { token: [header, payload, corrupted].join('.') })).status, 401);
    assert.equal(user.role, 'admin');
    assert.equal(user.passwordHash, undefined);

    const create = await request('/users', {
        method: 'POST', token: adminToken,
        body: { name: 'Test Teacher', email: 'teacher@example.test', role: 'teacher' }
    });
    assert.equal(create.status, 201);
    assert.equal((await create.json()).user.passwordHash, undefined);
    assert.equal((await request('/users', {
        method: 'POST', token: adminToken,
        body: { name: 'Second Admin', email: 'second@example.test', role: 'admin' }
    })).status, 400);
    const teacher = await login('teacher@example.test', 'TeacherPass123');
    const { user: teacherAccount, token: temporaryToken } = await teacher.json();
    assert.equal(teacherAccount.role, 'teacher');
    assert.equal(teacherAccount.mustChangePassword, true);
    assert.equal((await (await request('/me', { token: temporaryToken })).json()).user.mustChangePassword, true);
    const blocked = await request('/me', { method: 'PATCH', token: temporaryToken });
    assert.equal(blocked.status, 403);
    assert.equal((await blocked.json()).code, 'PASSWORD_CHANGE_REQUIRED');
    const secondTemporaryLogin = await login('teacher@example.test', 'TeacherPass123');
    const { token: otherTemporaryToken } = await secondTemporaryLogin.json();
    const change = (password) => request('/change-password', { method: 'POST', token: temporaryToken, body: { password } });
    assert.equal((await change('TeacherPass123')).status, 400);
    const changed = await change('PersonalPass321');
    assert.equal(changed.status, 200);
    const { user: updatedTeacher, token: teacherToken } = await changed.json();
    assert.equal(updatedTeacher.mustChangePassword, false);
    assert.equal((await request('/me', { token: temporaryToken })).status, 401);
    assert.equal((await request('/me', { token: otherTemporaryToken })).status, 401);
    assert.equal((await login('teacher@example.test', 'TeacherPass123')).status, 401);
    assert.equal((await login('teacher@example.test', 'PersonalPass321')).status, 200);
    assert.equal((await request('/users', { token: teacherToken })).status, 403);
    assert.equal((await request('/users', { method: 'POST', token: teacherToken })).status, 403);
    assert.equal((await request('/users', { token: adminToken })).status, 200);

    accounts.push({
        _id: 'legacy', email: 'legacy@example.test', name: 'Legacy Teacher', role: 'teacher',
        passwordHash: await hashPassword('TeacherPass123')
    });
    const legacy = await login('legacy@example.test', 'TeacherPass123');
    assert.equal((await legacy.json()).user.mustChangePassword, true);

    accounts[0].role = 'teacher';
    assert.equal((await request('/users', { token: adminToken })).status, 403);
    assert.equal((await request('/logout', { method: 'POST', token: teacherToken })).status, 204);
    assert.equal((await request('/me', { token: teacherToken })).status, 401);
});

