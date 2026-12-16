'use strict';
const config = require('./config');
const { connectDb, mongoose } = require('./config/db');
const createApp = require('./app');

(async () => {
  try {
    await connectDb(config.mongoUri);
    const server = createApp().listen(config.port, () => console.log(`PawConnect running at http://localhost:${config.port}`));
    const shutdown = () => server.close(() => mongoose.disconnect().then(() => process.exit(0)));
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('Startup failed:', err.message);
    process.exit(1);
  }
})();
