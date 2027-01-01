import bcrypt from 'bcryptjs';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import session from 'express-session';
import sessionFileStoreFactory from 'session-file-store';
import helmet from 'helmet';
import multer from 'multer';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { constants as fsConstants, promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDirectory = path.resolve(process.env.APP_DATA_DIR ?? path.join(projectRoot, 'data'));
const storageDirectory = path.resolve(process.env.APP_STORAGE_DIR ?? path.join(projectRoot, 'storage'));
const sessionsDirectory = path.join(dataDirectory, 'sessions');
const uploadDirectory = path.join(dataDirectory, 'uploads');
const usersFile = path.join(dataDirectory, 'users.json');
const sessionSecretFile = path.join(dataDirectory, '.session-secret');
const maxUploadBytes = 50 * 1024 * 1024;
const sessionCookieName = 'clarity.sid';
const sessionDurationMs = 12 * 60 * 60 * 1000;
const userIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const app = express();
const FileStore = sessionFileStoreFactory(session);
let usersWriteQueue = Promise.resolve();
const datasetWriteQueues = new Map();

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function enqueueUsersWrite(operation) {
  const next = usersWriteQueue.then(operation);
  usersWriteQueue = next.then(() => undefined, () => undefined);
  return next;
}

function enqueueDatasetWrite(userId, operation) {
  const previous = datasetWriteQueues.get(userId) ?? Promise.resolve();
  const next = previous.then(operation);
  datasetWriteQueues.set(userId, next.then(() => undefined, () => undefined));
  return next;
}

async function atomicWriteJson(filePath, value) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    await fs.rename(temporaryPath, filePath);
  } catch (error) {
    await fs.unlink(temporaryPath).catch(() => undefined);
    throw error;
  }
}

async function ensureJsonFile(filePath, initialValue) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  try {
    await fs.access(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    try {
      await fs.writeFile(filePath, `${JSON.stringify(initialValue, null, 2)}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    } catch (writeError) {
      if (writeError.code !== 'EEXIST') throw writeError;
    }
  }
}

async function readUsers() {
  let contents;
  try {
    contents = await fs.readFile(usersFile, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      await ensureJsonFile(usersFile, []);
      contents = await fs.readFile(usersFile, 'utf8');
    } else {
      throw error;
    }
  }

  let users;
  try {
    users = JSON.parse(contents);
  } catch (error) {
    throw new Error(`Could not read ${path.relative(projectRoot, usersFile)}: invalid JSON. The file was left untouched; restore a valid backup before continuing.`, { cause: error });
  }
  if (!Array.isArray(users) || users.some((user) => (
    !user
    || !userIdPattern.test(user.id)
    || typeof user.name !== 'string'
    || typeof user.email !== 'string'
    || typeof user.passwordHash !== 'string'
    || typeof user.createdAt !== 'string'
  ))) {
    throw new Error('The local user file has an invalid structure. It was left untouched; restore a valid backup before continuing.');
  }
  return users;
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt };
}

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function validatePassword(password) {
  return typeof password === 'string'
    && password.length >= 12
    && Buffer.byteLength(password, 'utf8') <= 72
    && /[a-z]/.test(password)
    && /[A-Z]/.test(password)
    && /\d/.test(password);
}

function validateEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function userDirectory(userId) {
  if (!userIdPattern.test(userId)) throw httpError(401, 'Your sign-in session is invalid. Please log in again.');
  const directory = path.resolve(storageDirectory, 'users', userId);
  const relative = path.relative(storageDirectory, directory);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw httpError(400, 'Invalid user storage path.');
  }
  return directory;
}

function datasetDirectory(userId) {
  return path.join(userDirectory(userId), 'datasets');
}

function datasetIndexPath(userId) {
  return path.join(datasetDirectory(userId), 'metadata.json');
}

async function readDatasetIndex(userId) {
  const directory = datasetDirectory(userId);
  const indexPath = datasetIndexPath(userId);
  await fs.mkdir(directory, { recursive: true });
  await ensureJsonFile(indexPath, []);
  let records;
  try {
    records = JSON.parse(await fs.readFile(indexPath, 'utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error('This account’s dataset metadata is corrupted. The file was left untouched; restore a valid backup before continuing.', { cause: error });
    }
    throw error;
  }
  if (!Array.isArray(records) || records.some((record) => (
    !record
    || !userIdPattern.test(record.id)
    || typeof record.file_name !== 'string'
    || typeof record.stored_name !== 'string'
    || !new RegExp(`^${record.id}\\.(csv|xlsx)$`, 'i').test(record.stored_name)
    || !Number.isSafeInteger(record.byte_size)
    || record.byte_size < 0
    || record.byte_size > maxUploadBytes
    || !Number.isSafeInteger(record.row_count)
    || record.row_count < 1
    || !Number.isSafeInteger(record.column_count)
    || record.column_count < 1
    || !['text/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'].includes(record.content_type)
    || typeof record.created_at !== 'string'
  ))) {
    throw new Error('This account’s dataset metadata has an invalid structure. The file was left untouched; restore a valid backup before continuing.');
  }
  return records;
}

function safeDatasetPath(userId, storedName) {
  if (!userIdPattern.test(userId) || !/^[0-9a-f-]{36}\.(csv|xlsx)$/i.test(storedName)) {
    throw httpError(400, 'Invalid dataset file path.');
  }
  const directory = path.resolve(datasetDirectory(userId));
  const filePath = path.resolve(directory, storedName);
  if (path.dirname(filePath) !== directory) throw httpError(400, 'Invalid dataset file path.');
  return filePath;
}

function createSessionToken() {
  return randomBytes(32).toString('hex');
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((error) => error ? reject(error) : resolve());
  });
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => error ? reject(error) : resolve());
  });
}

function destroySession(req) {
  return new Promise((resolve, reject) => {
    req.session.destroy((error) => error ? reject(error) : resolve());
  });
}

function csrfProtection(req, res, next) {
  const expected = req.session.csrfToken;
  const supplied = req.get('x-csrf-token');
  if (typeof expected !== 'string' || typeof supplied !== 'string') {
    return next(httpError(403, 'The request could not be verified. Refresh the page and try again.'));
  }
  const expectedBytes = Buffer.from(expected);
  const suppliedBytes = Buffer.from(supplied);
  if (expectedBytes.length !== suppliedBytes.length || !timingSafeEqual(expectedBytes, suppliedBytes)) {
    return next(httpError(403, 'The request could not be verified. Refresh the page and try again.'));
  }
  return next();
}

const requireUser = asyncRoute(async (req, res, next) => {
  const userId = req.session.userId;
  if (typeof userId !== 'string') throw httpError(401, 'Please log in to continue.');
  const users = await readUsers();
  const user = users.find((item) => item.id === userId);
  if (!user) {
    await destroySession(req);
    return res.status(401).json({ error: 'Please log in to continue.' });
  }
  req.user = user;
  return next();
});

const authenticationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Wait a little while and try again.' },
});

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, uploadDirectory),
    filename: (_req, _file, callback) => callback(null, randomUUID()),
  }),
  limits: { fileSize: maxUploadBytes, files: 1, fields: 4, fieldSize: 64 },
});

const sessionSecret = await (async () => {
  await fs.mkdir(dataDirectory, { recursive: true });
  try {
    const saved = await fs.readFile(sessionSecretFile, 'utf8');
    if (saved.trim().length < 64) throw new Error('The local session secret is invalid. Remove or restore data/.session-secret before restarting.');
    return saved.trim();
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const generated = randomBytes(48).toString('hex');
    try {
      await fs.writeFile(sessionSecretFile, `${generated}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
      return generated;
    } catch (writeError) {
      if (writeError.code !== 'EEXIST') throw writeError;
      return (await fs.readFile(sessionSecretFile, 'utf8')).trim();
    }
  }
})();

await Promise.all([
  fs.mkdir(sessionsDirectory, { recursive: true }),
  fs.mkdir(uploadDirectory, { recursive: true }),
  fs.mkdir(storageDirectory, { recursive: true }),
  ensureJsonFile(usersFile, []),
]);
await readUsers();

const FileStoreConstructor = FileStore;
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '32kb' }));
app.use(session({
  name: sessionCookieName,
  secret: sessionSecret,
  store: new FileStoreConstructor({
    path: sessionsDirectory,
    ttl: Math.floor(sessionDurationMs / 1000),
    reapInterval: 60 * 60,
    retries: 0,
  }),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: sessionDurationMs,
    path: '/',
  },
}));

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.get('/api/auth/csrf', asyncRoute(async (req, res) => {
  if (typeof req.session.csrfToken !== 'string') req.session.csrfToken = createSessionToken();
  await saveSession(req);
  res.json({ csrfToken: req.session.csrfToken });
}));

app.get('/api/auth/me', asyncRoute(async (req, res) => {
  if (typeof req.session.userId !== 'string') return res.json({ user: null });
  const users = await readUsers();
  const user = users.find((item) => item.id === req.session.userId);
  if (!user) {
    await destroySession(req);
    return res.json({ user: null });
  }
  return res.json({ user: publicUser(user) });
}));

app.post('/api/auth/register', authenticationLimiter, csrfProtection, asyncRoute(async (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = normalizeEmail(body.email);
  const password = body.password;
  if (name.length < 2 || name.length > 80) throw httpError(400, 'Name must be between 2 and 80 characters.');
  if (!validateEmail(email)) throw httpError(400, 'Enter a valid email address.');
  if (!validatePassword(password)) throw httpError(400, 'Use at least 12 characters with uppercase, lowercase, and a number. Passwords must be no more than 72 UTF-8 bytes.');
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await enqueueUsersWrite(async () => {
    const users = await readUsers();
    if (users.some((item) => item.email === email)) throw httpError(409, 'An account with this email already exists.');
    const created = { id: randomUUID(), name, email, passwordHash, createdAt: new Date().toISOString() };
    await fs.mkdir(datasetDirectory(created.id), { recursive: true });
    await atomicWriteJson(usersFile, [...users, created]);
    return created;
  });
  await regenerateSession(req);
  req.session.userId = user.id;
  req.session.csrfToken = createSessionToken();
  await saveSession(req);
  res.status(201).json({ user: publicUser(user), csrfToken: req.session.csrfToken });
}));

app.post('/api/auth/login', authenticationLimiter, csrfProtection, asyncRoute(async (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const email = normalizeEmail(body.email);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!validateEmail(email) || !password || Buffer.byteLength(password, 'utf8') > 72) {
    throw httpError(400, 'Enter a valid email address and password.');
  }
  const users = await readUsers();
  const user = users.find((item) => item.email === email);
  const matches = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!matches) throw httpError(401, 'Invalid email or password.');
  await regenerateSession(req);
  req.session.userId = user.id;
  req.session.csrfToken = createSessionToken();
  await saveSession(req);
  res.json({ user: publicUser(user), csrfToken: req.session.csrfToken });
}));

app.post('/api/auth/logout', requireUser, csrfProtection, asyncRoute(async (req, res) => {
  await destroySession(req);
  res.clearCookie(sessionCookieName, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
  res.json({ success: true });
}));

app.put('/api/auth/profile', requireUser, csrfProtection, asyncRoute(async (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (name.length < 2 || name.length > 80) throw httpError(400, 'Name must be between 2 and 80 characters.');
  const updated = await enqueueUsersWrite(async () => {
    const users = await readUsers();
    const index = users.findIndex((item) => item.id === req.user.id);
    if (index < 0) throw httpError(401, 'Please log in to continue.');
    const nextUser = { ...users[index], name };
    users[index] = nextUser;
    await atomicWriteJson(usersFile, users);
    return nextUser;
  });
  res.json({ user: publicUser(updated) });
}));

app.put('/api/auth/password', requireUser, csrfProtection, asyncRoute(async (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = body.newPassword;
  if (!validatePassword(newPassword)) throw httpError(400, 'Use at least 12 characters with uppercase, lowercase, and a number. Passwords must be no more than 72 UTF-8 bytes.');
  if (!await bcrypt.compare(currentPassword, req.user.passwordHash)) throw httpError(403, 'The current password is incorrect.');
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await enqueueUsersWrite(async () => {
    const users = await readUsers();
    const index = users.findIndex((item) => item.id === req.user.id);
    if (index < 0) throw httpError(401, 'Please log in to continue.');
    users[index] = { ...users[index], passwordHash };
    await atomicWriteJson(usersFile, users);
  });
  res.json({ success: true });
}));

app.get('/api/datasets', requireUser, asyncRoute(async (req, res) => {
  const records = await readDatasetIndex(req.user.id);
  res.json(records.map(({ id, file_name, byte_size, row_count, column_count, content_type, created_at }) => ({
    id, file_name, byte_size, row_count, column_count, content_type, created_at,
  })));
}));

app.post('/api/datasets', requireUser, csrfProtection, (req, res, next) => {
  upload.single('file')(req, res, (error) => {
    if (error) return next(error);
    return next();
  });
}, asyncRoute(async (req, res) => {
  const temporaryFile = req.file?.path;
  if (!req.file || !temporaryFile) throw httpError(400, 'Choose a CSV or XLSX file.');
  try {
    const originalName = String(req.file.originalname ?? '').split(/[\\/]/).pop()
      .replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 180);
    const extension = path.extname(originalName).toLowerCase();
    if (!originalName || !['.csv', '.xlsx'].includes(extension)) throw httpError(400, 'Choose a CSV or XLSX file.');
    if (req.file.size > maxUploadBytes) throw httpError(413, 'File is larger than the 50 MB upload limit.');
    const fileHandle = await fs.open(temporaryFile, 'r');
    const signature = Buffer.alloc(4);
    await fileHandle.read(signature, 0, signature.length, 0);
    await fileHandle.close();
    if (extension === '.xlsx' && !(signature[0] === 0x50 && signature[1] === 0x4b && signature[2] === 0x03 && signature[3] === 0x04)) {
      throw httpError(400, 'This file does not appear to be a valid XLSX workbook.');
    }
    if (extension === '.csv') {
      for await (const chunk of createReadStream(temporaryFile)) {
        if (chunk.includes(0)) throw httpError(400, 'CSV files must be plain text.');
      }
    }
    const rowCount = Number(req.body.rowCount);
    const columnCount = Number(req.body.columnCount);
    if (!Number.isSafeInteger(rowCount) || rowCount < 1 || rowCount > 10_000_000
      || !Number.isSafeInteger(columnCount) || columnCount < 1 || columnCount > 10_000) {
      throw httpError(400, 'The uploaded file has invalid row or column information.');
    }
    const id = randomUUID();
    const storedName = `${id}${extension}`;
    const contentType = extension === '.csv'
      ? 'text/csv'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const record = {
      id,
      file_name: originalName,
      stored_name: storedName,
      byte_size: req.file.size,
      row_count: rowCount,
      column_count: columnCount,
      content_type: contentType,
      created_at: new Date().toISOString(),
    };
    const destination = safeDatasetPath(req.user.id, storedName);
    await fs.copyFile(temporaryFile, destination, fsConstants.COPYFILE_EXCL);
    try {
      await enqueueDatasetWrite(req.user.id, async () => {
        const records = await readDatasetIndex(req.user.id);
        await atomicWriteJson(datasetIndexPath(req.user.id), [record, ...records]);
      });
    } catch (error) {
      await fs.unlink(destination).catch(() => undefined);
      throw error;
    }
    res.status(201).json({
      id: record.id,
      file_name: record.file_name,
      byte_size: record.byte_size,
      row_count: record.row_count,
      column_count: record.column_count,
      content_type: record.content_type,
      created_at: record.created_at,
    });
  } finally {
    await fs.unlink(temporaryFile).catch((error) => {
      if (error.code !== 'ENOENT') console.error('Could not remove temporary upload:', error.message);
    });
  }
}));

app.get('/api/datasets/:id/file', requireUser, asyncRoute(async (req, res) => {
  if (!userIdPattern.test(req.params.id)) throw httpError(400, 'Invalid dataset identifier.');
  const records = await readDatasetIndex(req.user.id);
  const record = records.find((item) => item.id === req.params.id);
  if (!record) throw httpError(404, 'Dataset could not be found or is not accessible to this account.');
  const filePath = safeDatasetPath(req.user.id, record.stored_name);
  res.type(record.content_type);
  res.download(filePath, record.file_name, (error) => {
    if (error && !res.headersSent) res.status(error.statusCode === 404 ? 404 : 500).json({ error: 'The stored dataset file could not be read.' });
  });
}));

app.delete('/api/datasets/:id', requireUser, csrfProtection, asyncRoute(async (req, res) => {
  if (!userIdPattern.test(req.params.id)) throw httpError(400, 'Invalid dataset identifier.');
  await enqueueDatasetWrite(req.user.id, async () => {
    const records = await readDatasetIndex(req.user.id);
    const record = records.find((item) => item.id === req.params.id);
    if (!record) throw httpError(404, 'Dataset could not be found or is not accessible to this account.');
    const indexPath = datasetIndexPath(req.user.id);
    const filePath = safeDatasetPath(req.user.id, record.stored_name);
    const updatedRecords = records.filter((item) => item.id !== record.id);
    await atomicWriteJson(indexPath, updatedRecords);
    try {
      await fs.unlink(filePath);
    } catch (error) {
      if (error.code !== 'ENOENT') {
        await atomicWriteJson(indexPath, records);
        throw error;
      }
    }
  });
  res.json({ success: true });
}));

const builtFrontend = path.join(projectRoot, 'dist');
app.use(express.static(builtFrontend));
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
  return res.sendFile(path.join(builtFrontend, 'index.html'), (error) => error && next(error));
});

app.use((error, _req, res, _next) => {
  if (res.headersSent) return;
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'File is larger than the 50 MB upload limit.' });
  }
  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) console.error(error);
  return res.status(status).json({
    error: status >= 500 ? 'A local server error occurred. Check the server output for details.' : error.message,
  });
});

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '127.0.0.1';
app.listen(port, host, () => {
  console.log(`Local analytics API listening at http://${host}:${port}`);
  console.log(`User accounts: ${usersFile}`);
  console.log(`Private datasets: ${storageDirectory}`);
});
