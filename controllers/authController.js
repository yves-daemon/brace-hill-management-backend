import { timingSafeEqual } from "node:crypto";
import User, { roles } from "../models/User.js";
import Session from "../models/Session.js";
import {
  checkPassword,
  cookieName,
  cookieOptions,
  hashPassword,
  hashToken,
  newToken,
  normalizeEmail,
  publicUser,
  requestToken,
  sessionDuration,
  validEmail,
  validPassword,
} from "../helpers/auth.js";

const attempts = new Map();
const windowMs = 15 * 60 * 1000;
const cleanup = setInterval(() => {
  for (const [key, attempt] of attempts)
    if (attempt.expires <= Date.now()) attempts.delete(key);
}, windowMs);
cleanup.unref();
const unavailableAccountHash = await hashPassword(newToken());

async function startSession(req, res, user) {
  const previousToken = requestToken(req);
  if (previousToken)
    await Session.deleteOne({ tokenHash: hashToken(previousToken) });
  const token = newToken();
  await Session.create({
    tokenHash: hashToken(token),
    userId: user._id,
    passwordVersion: user.passwordVersion ?? 0,
    expiresAt: new Date(Date.now() + sessionDuration),
  });
  res.cookie(cookieName, token, {
    ...cookieOptions(),
    maxAge: sessionDuration,
  });
  return res.json({ user: publicUser(user) });
}

export async function login(req, res) {
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  if (
    !validEmail(email) ||
    typeof password !== "string" ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    return res.status(401).json({ message: "Email or password is incorrect." });
  }
  const now = Date.now();
  const attempt = attempts.get(req.ip);
  if (attempt?.expires > now && attempt.count >= 20) {
    res.set("Retry-After", String(Math.ceil((attempt.expires - now) / 1000)));
    return res
      .status(429)
      .json({ message: "Too many sign-in attempts. Try again later." });
  }
  attempts.set(
    req.ip,
    attempt?.expires > now
      ? { ...attempt, count: attempt.count + 1 }
      : { count: 1, expires: now + windowMs },
  );

  let user = await User.findOne({ email }).select("+passwordHash");
  const matches = await checkPassword(
    password,
    user?.passwordHash || unavailableAccountHash,
  );
  if (!user || user.isBlocked || !matches)
    return res.status(401).json({ message: "Email or password is incorrect." });

  // Older teacher accounts were created before the temporary-password flag existed.
  if (
    user.role === "teacher" &&
    !user.mustChangePassword &&
    password === process.env.TEACHER_DEFAULT_PASSWORD
  ) {
    user = await User.findOneAndUpdate(
      {
        _id: user._id,
        passwordHash: user.passwordHash,
        role: "teacher",
        isBlocked: { $ne: true },
      },
      { $set: { mustChangePassword: true } },
      { new: true },
    );
    if (!user)
      return res.status(401).json({ message: "Sign in again to continue." });
  }
  attempts.delete(req.ip);
  return startSession(req, res, user);
}

export async function logout(req, res) {
  const token = requestToken(req);
  if (token) await Session.deleteOne({ tokenHash: hashToken(token) });
  res.clearCookie(cookieName, cookieOptions()).status(204).end();
}

export function fetchProfile(req, res) {
  return res.json({ user: publicUser(req.user) });
}

export async function changePassword(req, res) {
  const password = req.body?.password;
  if (!req.user.mustChangePassword) {
    return res
      .status(409)
      .json({ message: "This account has no pending password change." });
  }
  if (!validPassword(password)) {
    return res.status(400).json({
      message:
        "Use at least 10 characters with a letter and number, and at most 72 bytes.",
    });
  }

  const user = await User.findOne({
    _id: req.user._id,
    mustChangePassword: true,
  }).select("+passwordHash");
  if (!user)
    return res
      .status(409)
      .json({ message: "Your password was already changed. Sign in again." });
  if (
    password === process.env.TEACHER_DEFAULT_PASSWORD ||
    (await checkPassword(password, user.passwordHash))
  ) {
    return res
      .status(400)
      .json({
        message: "Choose a password different from your temporary password.",
      });
  }
  const updated = await User.findOneAndUpdate(
    {
      _id: user._id,
      passwordHash: user.passwordHash,
      mustChangePassword: true,
      isBlocked: { $ne: true },
    },
    {
      $set: {
        passwordHash: await hashPassword(password),
        mustChangePassword: false,
      },
      $inc: { passwordVersion: 1 },
    },
    { new: true },
  );
  if (!updated)
    return res
      .status(409)
      .json({ message: "Your password could not be changed. Sign in again." });
  return startSession(req, res, updated);
}

export async function updateProfile(req, res) {
  const { name, phone = "", bio = "" } = req.body || {};
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 80 ||
    typeof phone !== "string" ||
    phone.length > 40 ||
    typeof bio !== "string" ||
    bio.length > 500
  ) {
    return res
      .status(400)
      .json({ message: "Enter a valid name, phone number and bio." });
  }
  Object.assign(req.user, {
    name: name.trim(),
    phone: phone.trim(),
    bio: bio.trim(),
  });
  await req.user.save();
  return res.json({ user: publicUser(req.user) });
}

export async function fetchUsers(_req, res) {
  const users = await User.find().sort({ name: 1 });
  res.json({ users: users.map(publicUser) });
}

export async function bootstrapAdmin(req, res) {
  const token = process.env.ADMIN_BOOTSTRAP_TOKEN;
  if (!token || token.length < 32)
    return res.status(404).json({ message: "API route not found." });

  const authorization = req.get("authorization") || "";
  const matches = timingSafeEqual(
    Buffer.from(hashToken(authorization), "hex"),
    Buffer.from(hashToken(`Bearer ${token}`), "hex"),
  );
  if (!matches)
    return res.status(401).json({ message: "Invalid setup token." });
  if (await User.exists({ role: "admin" }))
    return res.status(409).json({ message: "An administrator already exists." });

  return provisionUser(req, res, true);
}

export function createUser(req, res) {
  return provisionUser(req, res);
}

async function provisionUser(req, res, bootstrap = false) {
  const { name } = req.body || {};
  const role = bootstrap ? "admin" : req.body?.role;
  const email = normalizeEmail(req.body?.email);
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 80 ||
    !validEmail(email) ||
    !roles.includes(role)
  ) {
    return res.status(400).json({
      message: "Enter a valid name, email and role.",
    });
  }
  const password =
    role === "teacher"
      ? process.env.TEACHER_DEFAULT_PASSWORD
      : req.body.password;
  if (!validPassword(password)) {
    if (role === "teacher") {
      return res.status(503).json({
        message:
          "Configure a valid teacher default password on the backend before creating teacher accounts.",
      });
    }
    return res.status(400).json({
      message:
        "Enter a password of at least 10 characters and at most 72 bytes, with a letter and a number.",
    });
  }
  try {
    const user = await User.create({
      // A shared ID lets MongoDB reject concurrent first-admin requests.
      ...(bootstrap && { _id: hashToken("brace-hill:first-admin").slice(0, 24) }),
      name: name.trim(),
      email,
      role,
      mustChangePassword: role === "teacher",
      passwordHash: await hashPassword(password),
    });
    return res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000)
      return res
        .status(409)
        .json({
          message: bootstrap
            ? "An administrator already exists or this email is in use."
            : "An account already uses this email.",
        });
    throw error;
  }
}
