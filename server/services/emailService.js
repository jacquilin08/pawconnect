'use strict';

const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const config = require('../config');

const outbox = [];
let transport = null;

// Create Gmail SMTP transport

function getTransport() {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: '192.178.211.108',
      port: 465,
      secure: true,

      auth: {
        user: config.email.user,
        pass: config.email.pass
      },

      tls: {
        servername: 'smtp.gmail.com'
      },

      connectionTimeout: 30000,
      greetingTimeout: 30000,
      socketTimeout: 60000
    });
  }

  return transport;
}

// Verify Gmail SMTP connection
async function testEmailConnection() {
  try {
    await getTransport().verify();

    console.log(
      '[email] Gmail SMTP connection verified successfully'
    );

    return true;
  } catch (err) {
    console.error('[email] SMTP verification failed');
    console.error('Code:', err.code);
    console.error('Command:', err.command);
    console.error('Response:', err.response);
    console.error('Message:', err.message);

    return false;
  }
}

// Send email
async function sendMail({ to, subject, text }) {
  if (config.isTest) {
    outbox.push({ to, subject, text });

    return {
      delivered: false,
      mode: 'memory'
    };
  }

  if (
    config.email.service &&
    config.email.user &&
    config.email.pass
  ) {
    try {
      const result = await getTransport().sendMail({
        from: config.email.from,
        to,
        subject,
        text
      });

      console.log(`[email] Invitation email accepted for ${to}`);

      return {
        delivered: true,
        mode: 'smtp',
        messageId: result.messageId
      };

    } catch (err) {
      console.error('[email] SMTP SEND ERROR');
      console.error('Code:', err.code);
      console.error('Command:', err.command);
      console.error('Response:', err.response);
      console.error('Message:', err.message);
      console.error('Stack:', err.stack);

      throw err;
    }
  }

  if (config.isProd) {
    throw new Error('Gmail SMTP is not configured.');
  }

  // Development fallback: save email locally
  const dir = path.join(__dirname, '..', '..', '.dev-mail');

  fs.mkdirSync(dir, { recursive: true });

  const file = path.join(
    dir,
    `${Date.now()}-${subject.replace(/\W+/g, '-').toLowerCase()}.txt`
  );

  fs.writeFileSync(
    file,
    `To: ${to}\nSubject: ${subject}\n\n${text}\n`
  );

  console.log(
    `[dev-mail] Email NOT sent. Saved to ${path.relative(process.cwd(), file)}`
  );

  return {
    delivered: false,
    mode: 'file'
  };
}

// Password reset email
const sendPasswordReset = (to, name, token) => {
  return sendMail({
    to,
    subject: 'Reset your password',
    text: `Hello ${name},

Use this link to choose a new password. It expires in ${config.resetMinutes} minutes and works once:

${config.passwordResetUrl}?token=${encodeURIComponent(token)}

If you did not ask for this, you can ignore this email.`
  });
};

// Staff invitation email
const sendInvitation = (to, shelterName, inviterName, token) => {
  return sendMail({
    to,
    subject: `You are invited to join ${shelterName}`,
    text: `Hello,

${inviterName} invited you to join ${shelterName} on PawConnect.

Create your account here. The link expires in ${config.inviteDays} days and works once:

${config.frontendUrl}/register-staff.html?token=${encodeURIComponent(token)}
`
  });
};

module.exports = {
  sendMail,
  sendPasswordReset,
  sendInvitation,
  outbox,
  testEmailConnection
};
