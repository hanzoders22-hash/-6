module.exports = {
  apps: [{ name: 'ec2-cicd-node-lab', script: 'dist/server.js', cwd: __dirname,
    instances: 1, exec_mode: 'fork', env: { NODE_ENV: 'production', PORT: 3000 },
    max_restarts: 10, restart_delay: 2000 }]
};
