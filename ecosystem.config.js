module.exports = {
    apps: [
        {
            name: 'searchengine-backend',
            script: './backend/server.js',
            cwd: './',
            instances: 1,
            exec_mode: 'fork',
            node_args: '--max-old-space-size=512',
            env: {
                NODE_ENV: 'development',
                PORT: 5000
            },
            env_production: {
                NODE_ENV: 'production',
                PORT: 5000
            },
            // Restart policy
            restart_delay: 3000,
            max_restarts: 10,
            min_uptime: '10s',
            // Log management
            out_file: './logs/backend-out.log',
            error_file: './logs/backend-error.log',
            log_date_format: 'YYYY-MM-DD HH:mm:ss',
            merge_logs: true,
            // Graceful shutdown
            kill_timeout: 5000,
            wait_ready: true,
            listen_timeout: 15000
        }
    ]
};
