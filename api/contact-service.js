const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RECIPIENT = 'contacto@cebea.cl';

function requiredText(value, field, maxLength) {
  if (typeof value !== 'string') {
    throw new Error(`El campo ${field} es obligatorio.`);
  }

  const text = value.trim();
  if (!text || text.length > maxLength) {
    throw new Error(`Revisa el campo ${field}.`);
  }

  return text;
}

export function validateContact(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Los datos del formulario no son válidos.');
  }

  if (typeof payload.company === 'string' && payload.company.trim()) {
    return { spam: true };
  }

  const name = requiredText(payload.name, 'nombre', 100);
  const email = requiredText(payload.email, 'correo electrónico', 254);
  const message = requiredText(payload.message, 'mensaje', 5000);
  const phone = payload.phone === undefined ? '' : payload.phone;

  if (!EMAIL_PATTERN.test(email)) {
    throw new Error('Ingresa un correo electrónico válido.');
  }
  if (typeof phone !== 'string' || phone.trim().length > 30) {
    throw new Error('Revisa el campo teléfono.');
  }

  return {
    spam: false,
    contact: { name, email, phone: phone.trim(), message },
  };
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

export function createContactEmail(contact, from) {
  const safeName = escapeHtml(contact.name);
  const safeEmail = escapeHtml(contact.email);
  const safePhone = escapeHtml(contact.phone || 'No informado');
  const safeMessage = escapeHtml(contact.message).replace(/\r?\n/g, '<br>');
  const subjectName = contact.name.replace(/[\r\n]/g, ' ').slice(0, 100);

  return {
    from,
    to: RECIPIENT,
    replyTo: contact.email,
    subject: `Nueva consulta web de ${subjectName}`,
    text: [
      `Nombre: ${contact.name}`,
      `Correo: ${contact.email}`,
      `Teléfono: ${contact.phone || 'No informado'}`,
      '',
      'Consulta:',
      contact.message,
    ].join('\n'),
    html: `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#0a1128;font-family:Arial,Helvetica,sans-serif;color:#e2e8f0">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#0a1128">
    <tr><td align="center" style="padding:32px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#121d33;border:1px solid #2a4268;border-radius:20px">
        <tr><td style="padding:32px 32px 24px;border-bottom:1px solid #2a4268">
          <p style="margin:0 0 8px;font-size:26px;font-weight:bold;letter-spacing:2px;color:#ffffff">CEBEA</p>
          <p style="margin:0;font-size:12px;letter-spacing:2px;color:#60a5fa">TRANSPORTE Y SERVICIOS</p>
        </td></tr>
        <tr><td style="padding:32px">
          <p style="margin:0 0 12px;font-size:12px;font-weight:bold;letter-spacing:2px;color:#60a5fa">NUEVA COTIZACIÓN</p>
          <h1 style="margin:0 0 16px;font-size:28px;line-height:1.2;color:#ffffff">Una nueva carga por mover</h1>
          <p style="margin:0 0 24px;line-height:1.6;color:#b8c5d2">Recibiste una consulta desde el sitio web de CEBEA. Responde a este correo para contactar al cliente.</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#1a2f5a;border-radius:12px">
            <tr><td style="padding:20px;line-height:1.6;overflow-wrap:anywhere">
              <p style="margin:0 0 12px;color:#e2e8f0"><strong style="color:#93c5fd">Nombre:</strong> ${safeName}</p>
              <p style="margin:0 0 12px;color:#e2e8f0"><strong style="color:#93c5fd">Correo:</strong> ${safeEmail}</p>
              <p style="margin:0;color:#e2e8f0"><strong style="color:#93c5fd">Teléfono:</strong> ${safePhone}</p>
            </td></tr>
          </table>
          <p style="margin:28px 0 10px;font-size:12px;font-weight:bold;letter-spacing:2px;color:#60a5fa">DETALLE DE LA CARGA</p>
          <p style="margin:0;line-height:1.7;color:#e2e8f0;overflow-wrap:anywhere">${safeMessage}</p>
        </td></tr>
        <tr><td style="padding:20px 32px;border-top:1px solid #2a4268;font-size:12px;line-height:1.5;color:#94a3b8">CEBEA · Transporte y Servicios<br>Consulta enviada desde el formulario de contacto.</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
  };
}
