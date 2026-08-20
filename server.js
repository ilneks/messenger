const express = require('express');
const path = require('path');
const app = express();

// Раздача статических файлов из build
app.use(express.static(path.join(__dirname, 'build')));

// Для React Router - все маршруты ведут на index.html
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    res.sendFile(path.join(__dirname, 'build', 'index.html'));
  } else {
    next();
  }
});

// Слушаем на всех интерфейсах
app.listen(3000, '0.0.0.0', () => {
  console.log('Frontend server running on http://0.0.0.0:3000');
  console.log('Access from other devices: http://192.168.1.149:3000');
});
