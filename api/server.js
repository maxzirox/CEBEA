import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import nodemailer from 'nodemailer';
import { createContactEmail, validateContact } from './contact-service.js';

const BODY_LIMIT = 10 * 1024;
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const rateLimits = new Map();
const siteRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/robots.txt', ['robots.txt', 'text/plain; charset=utf-8']],
  ['/sitemap.xml', ['sitemap.xml', 'application/xml; charset=utf-8']],
  ['/assets/css/styles.css', ['assets/css/styles.css', 'text/css; charset=utf-8']],
  ['/assets/js/app.js', ['assets/js/app.js', 'text/javascript; charset=utf-8']],
  ['/assets/images/header-truck.webp', ['assets/images/header-truck.webp', 'image/webp']],
  ['/assets/images/favicon.png', ['assets/images/favicon.png', 'image/png']],
  ['/assets/images/logo-cebea.png', ['assets/images/logo-cebea.png', 'image/png']],
]);

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(response, status, payload) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(payload));
}

async function readJson(request) {
  const contentType = request.headers['content-type'] || '';
  if (!contentType.toLowerCase().startsWith('application/json')) {
    throw new RequestError(415, 'El formato de la solicitud no es válido.');
  }

  const contentLength = Number(request.headers['content-length']);
  if (Number.isFinite(contentLength) && contentLength > BODY_LIMIT) {
    throw new RequestError(413, 'El mensaje supera el tamaño permitido.');
  }

  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of request) {
    totalBytes += chunk.length;
    if (totalBytes > BODY_LIMIT) {
      throw new RequestError(413, 'El mensaje supera el tamaño permitido.');
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new RequestError(400, 'Los datos del formulario no son válidos.');
  }
}

function allowSubmission(ipAddress) {
  const now = Date.now();
  let entry = rateLimits.get(ipAddress);

  if (!entry || entry.expiresAt <= now) {
    if (rateLimits.size >= 10000) {
      for (const [key, value] of rateLimits) {
        if (value.expiresAt <= now) rateLimits.delete(key);
      }
      if (rateLimits.size >= 10000) return false;
    }
    entry = { count: 0, expiresAt: now + RATE_WINDOW_MS };
    rateLimits.set(ipAddress, entry);
  }

  if (entry.count >= RATE_LIMIT) return false;
  entry.count += 1;
  return true;
}

async function handleRequest(request, response, transporter, fromAddress) {
  const url = new URL(request.url || '/', 'http://localhost');

  if (request.method === 'GET' && url.pathname === '/health') {
    sendJson(response, 200, { status: 'ok' });
    return;
  }

  const publicFile = publicFiles.get(url.pathname);
  if (publicFile && (request.method === 'GET' || request.method === 'HEAD')) {
    const [filePath, contentType] = publicFile;
    const content = await readFile(resolve(siteRoot, filePath));
    response.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': content.length,
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : content);
    return;
  }

  if (url.pathname !== '/api/contact') {
    sendJson(response, 404, { message: 'No se encontró el recurso solicitado.' });
    return;
  }
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    sendJson(response, 405, { message: 'Método no permitido.' });
    return;
  }

  const ipAddress = request.headers['x-real-ip'] || request.socket.remoteAddress || 'unknown';
  if (!allowSubmission(ipAddress)) {
    sendJson(response, 429, { message: 'Has enviado varias consultas. Inténtalo nuevamente más tarde.' });
    return;
  }

  let submission;
  try {
    submission = validateContact(await readJson(request));
  } catch (error) {
    if (error instanceof RequestError) {
      sendJson(response, error.status, { message: error.message });
      return;
    }
    sendJson(response, 400, {
      message: error instanceof Error ? error.message : 'Los datos del formulario no son válidos.',
    });
    return;
  }

  if (submission.spam) {
    sendJson(response, 200, { message: 'Tu consulta fue enviada correctamente.' });
    return;
  }

  try {
    await transporter.sendMail(createContactEmail(submission.contact, fromAddress));
    sendJson(response, 200, { message: 'Tu consulta fue enviada correctamente.' });
  } catch (error) {
    console.error('No se pudo enviar la consulta de contacto:', error);
    sendJson(response, 502, { message: 'No se pudo enviar tu consulta. Inténtalo nuevamente más tarde.' });
  }
}

export function createContactServer(transporter, fromAddress) {
  return createServer((request, response) => {
    void handleRequest(request, response, transporter, fromAddress).catch((error) => {
      console.error('Error inesperado en la API de contacto:', error);
      if (!response.headersSent) {
        sendJson(response, 500, { message: 'Ocurrió un error. Inténtalo nuevamente más tarde.' });
      }
    });
  });
}

function loadSmtpConfig(environment) {
  const host = environment.SMTP_HOST?.trim();
  const user = environment.SMTP_USER?.trim();
  const password = environment.SMTP_PASSWORD;
  if (!host || !user || !password) {
    throw new Error('Configura SMTP_HOST, SMTP_USER y SMTP_PASSWORD.');
  }

  const port = Number(environment.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SMTP_PORT debe ser un puerto válido.');
  }

  const secureValue = environment.SMTP_SECURE?.toLowerCase();
  if (secureValue && secureValue !== 'true' && secureValue !== 'false') {
    throw new Error('SMTP_SECURE debe ser true o false.');
  }

  const serverPort = Number(environment.PORT || 3000);
  if (!Number.isInteger(serverPort) || serverPort < 1 || serverPort > 65535) {
    throw new Error('PORT debe ser un puerto válido.');
  }

  const from = environment.MAIL_FROM?.trim() || user;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) {
    throw new Error('MAIL_FROM debe ser una dirección de correo válida.');
  }

  return {
    host,
    port,
    secure: secureValue ? secureValue === 'true' : port === 465,
    user,
    password,
    from,
    serverPort,
  };
}

async function start() {
  const config = loadSmtpConfig(process.env);
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: !config.secure,
    auth: { user: config.user, pass: config.password },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });

  await transporter.verify();
  const server = createContactServer(transporter, config.from);

  server.listen(config.serverPort, '0.0.0.0', () => {
    console.log(`Sitio y API de contacto disponibles en http://localhost:${config.serverPort}.`);
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  start().catch((error) => {
    console.error('No se pudo iniciar la API de contacto:', error.message);
    process.exitCode = 1;
  });
}
