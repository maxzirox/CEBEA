import test from 'node:test';
import assert from 'node:assert/strict';
import { createContactServer } from './server.js';
import { createContactEmail, validateContact } from './contact-service.js';

test('validates required contact fields and trims their values', () => {
  const result = validateContact({
    name: '  Ana Pérez  ',
    email: ' ana@example.cl ',
    phone: ' +56 9 1234 5678 ',
    message: ' Necesito transportar carga. ',
  });

  assert.deepEqual(result, {
    spam: false,
    contact: {
      name: 'Ana Pérez',
      email: 'ana@example.cl',
      phone: '+56 9 1234 5678',
      message: 'Necesito transportar carga.',
    },
  });
});

test('rejects invalid addresses and oversized values', () => {
  assert.throws(() => validateContact({
    name: 'Ana',
    email: 'no-es-correo',
    message: 'Consulta',
  }), /correo electrónico válido/);

  assert.throws(() => validateContact({
    name: 'a'.repeat(101),
    email: 'ana@example.cl',
    message: 'Consulta',
  }), /nombre/);
});

test('builds a safe email addressed to CEBEA with the sender as reply-to', () => {
  const result = createContactEmail({
    name: '<script>alert(1)</script>',
    email: 'ana@example.cl',
    phone: '<img src=x>',
    message: 'Primera línea\nSegunda línea <b>urgente</b>',
  }, 'web@cebea.cl');

  assert.equal(result.to, 'contacto@cebea.cl');
  assert.equal(result.replyTo, 'ana@example.cl');
  assert.match(result.subject, /Nueva consulta web de/);
  assert.match(result.html, /CEBEA/);
  assert.match(result.html, /NUEVA COTIZACIÓN/);
  assert.match(result.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(result.html, /&lt;img src=x&gt;/);
  assert.match(result.html, /&lt;b&gt;urgente&lt;\/b&gt;/);
  assert.match(result.html, /Primera línea<br>Segunda línea/);
  assert.match(result.text, /Segunda línea <b>urgente<\/b>/);
});

test('marks honeypot submissions without treating them as customer messages', () => {
  assert.deepEqual(validateContact({ company: 'spam' }), { spam: true });
});

test('serves the page and public assets without exposing private files', async (context) => {
  const server = createContactServer({}, 'web@cebea.cl');
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  const address = `http://127.0.0.1:${server.address().port}`;

  for (const [path, contentType, content] of [
    ['/', 'text/html', 'CEBEA | Transporte'],
    ['/assets/css/styles.css', 'text/css', '.contacto-form'],
    ['/assets/js/app.js', 'text/javascript', '/api/contact'],
  ]) {
    const response = await fetch(`${address}${path}`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), new RegExp(`^${contentType}`));
    assert.ok((await response.text()).includes(content));
  }

  const head = await fetch(`${address}/`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.equal((await fetch(`${address}/.env`)).status, 404);
  assert.equal((await fetch(`${address}/api/server.js`)).status, 404);
});

test('contact endpoint sends a validated message through the mail transport', async (context) => {
  let sentMessage;
  const server = createContactServer({
    async sendMail(message) {
      sentMessage = message;
    },
  }, 'web@cebea.cl');
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const address = `http://127.0.0.1:${server.address().port}`;
  const response = await fetch(`${address}/api/contact`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Ana Pérez',
      email: 'ana@example.cl',
      message: 'Necesito cotizar un transporte.',
    }),
  });

  assert.equal(response.status, 200);
  assert.equal((await response.json()).message, 'Tu consulta fue enviada correctamente.');
  assert.equal(sentMessage.to, 'contacto@cebea.cl');
  assert.equal(sentMessage.replyTo, 'ana@example.cl');
});

test('contact endpoint rejects malformed submissions without sending email', async (context) => {
  let emailSent = false;
  const server = createContactServer({
    async sendMail() {
      emailSent = true;
    },
  }, 'web@cebea.cl');
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/contact`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Ana', email: 'correo-inválido', message: 'Consulta' }),
  });

  assert.equal(response.status, 400);
  assert.equal(emailSent, false);
});
