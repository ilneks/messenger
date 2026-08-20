const https = require('https');
const fs = require('fs');
const express = require('express');
const path = require('path');

const app = express();

// Загружаем сертификаты
const options = {
  key: fs.readFileSync('/etc/ssl/messenger/private.key'),
  cert: fs.readFileSync('/etc/ssl/messenger/certificate.crt')
};

// Раздача статических файлов
app.use(express.static(path.join(__dirname, 'build')));

// Для React Router
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    res.sendFile(path.join(__dirname, 'build', 'index.html'));
  } else {
    next();
  }
});

// Создаем HTTPS сервер
https.createServer(options, app).listen(3443, '0.0.0.0', () => {
  console.log('HTTPS Frontend server running on https://0.0.0.0:3443');
  console.log('Access from other devices: https://192.168.1.149:3443');
});
