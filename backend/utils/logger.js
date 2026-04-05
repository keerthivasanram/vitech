const logs = [];

module.exports = {
  logActivity: (action, message, type = 'info') => {
    logs.unshift({
      id: Date.now().toString() + '-' + Math.random().toString(36).substr(2, 5),
      action,
      message,
      type, // 'info', 'success', 'warning', 'error'
      timestamp: new Date().toISOString()
    });
    // Maintain a maximum of 100 logs in memory
    if (logs.length > 100) logs.pop();
  },
  getLogs: (limit = 50) => {
    return logs.slice(0, limit);
  }
};
