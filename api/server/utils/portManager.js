const net = require('net');
const { logger } = require('@librechat/data-schemas');

/**
 * Port management utility for handling port conflicts and automatic fallback
 * Ensures backend stability by gracefully handling port conflicts
 */

class PortManager {
  constructor() {
    this.defaultPort = 3080;
    this.maxPortAttempts = 10;
    this.currentPort = this.defaultPort;
  }

  /**
   * Check if a port is available
   * @param {number} port - Port to check
   * @returns {Promise<boolean>} - True if port is available
   */
  isPortAvailable(port) {
    return new Promise((resolve) => {
      const server = net.createServer();

      server.listen(port, () => {
        const { port: usedPort } = server.address();
        server.close(() => {
          resolve(true);
        });
      });

      server.on('error', () => {
        resolve(false);
      });
    });
  }

  /**
   * Find an available port starting from the default port
   * @param {number} startPort - Starting port (default: 3080)
   * @returns {Promise<number>} - Available port number
   */
  async findAvailablePort(startPort = this.defaultPort) {
    for (let i = 0; i < this.maxPortAttempts; i++) {
      const port = startPort + i;
      const isAvailable = await this.isPortAvailable(port);

      if (isAvailable) {
        logger.info(`🔌 Port ${port} is available`);
        return port;
      }

      logger.warn(`⚠️ Port ${port} is in use, trying next port...`);
    }

    throw new Error(`No available ports found in range ${startPort}-${startPort + this.maxPortAttempts - 1}`);
  }

  /**
   * Kill processes using a specific port (Windows compatible)
   * @param {number} port - Port to clear
   * @returns {Promise<boolean>} - True if successful
   */
  async clearPort(port) {
    try {
      const { exec } = require('child_process');
      const { promisify } = require('util');
      const execAsync = promisify(exec);

      // Windows command to find and kill process using the port
      const command = `netstat -ano | findstr :${port}`;
      const { stdout } = await execAsync(command);

      if (stdout.trim()) {
        const lines = stdout.split('\n');
        for (const line of lines) {
          const match = line.match(/(\d+)$/);
          if (match) {
            const pid = match[1];
            try {
              await execAsync(`taskkill //PID ${pid} //F`);
              logger.info(`🔪 Killed process ${pid} using port ${port}`);
            } catch (error) {
              logger.warn(`⚠️ Failed to kill process ${pid}: ${error.message}`);
            }
          }
        }

        // Wait a moment for processes to terminate
        await new Promise(resolve => setTimeout(resolve, 1000));
        return true;
      }

      return false;
    } catch (error) {
      logger.warn(`⚠️ Error clearing port ${port}: ${error.message}`);
      return false;
    }
  }

  /**
   * Get the best available port with fallback strategy
   * @param {number} preferredPort - Preferred port (default: 3080)
   * @returns {Promise<{port: number, fallback: boolean}>} - Port info
   */
  async getAvailablePort(preferredPort = this.defaultPort) {
    try {
      // First try to clear the preferred port
      await this.clearPort(preferredPort);

      // Check if preferred port is now available
      const isPreferredAvailable = await this.isPortAvailable(preferredPort);

      if (isPreferredAvailable) {
        this.currentPort = preferredPort;
        logger.info(`✅ Using preferred port ${preferredPort}`);
        return { port: preferredPort, fallback: false };
      }

      // Find next available port
      const fallbackPort = await this.findAvailablePort(preferredPort + 1);
      this.currentPort = fallbackPort;
      logger.info(`🔄 Using fallback port ${fallbackPort} (preferred ${preferredPort} was in use)`);
      return { port: fallbackPort, fallback: true };

    } catch (error) {
      logger.error(`❌ Failed to find available port: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get the current active port
   * @returns {number} - Current port
   */
  getCurrentPort() {
    return this.currentPort;
  }
}

// Export singleton instance
module.exports = new PortManager();