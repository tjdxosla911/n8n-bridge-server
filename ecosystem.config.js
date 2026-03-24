module.exports = {
  apps: [{
    name: 'bridge-server',
    script: '/opt/bridge/server.js',
    cwd: '/opt/bridge',
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '512M',
    env: {
      NODE_ENV: 'production',
      PORT: 3100,
      ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
    },
    error_file: '/opt/bridge/logs/error.log',
    out_file: '/opt/bridge/logs/out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss',
  }],
};
