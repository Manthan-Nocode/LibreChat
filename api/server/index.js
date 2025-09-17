require('dotenv').config();
const fs = require('fs');
const path = require('path');
require('module-alias')({ base: path.resolve(__dirname, '..') });
const cors = require('cors');
const axios = require('axios');
const express = require('express');
const passport = require('passport');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const { logger } = require('@librechat/data-schemas');
const mongoSanitize = require('express-mongo-sanitize');
const { isEnabled, ErrorController } = require('@librechat/api');
const { connectDb, indexSync } = require('~/db');
const validateImageRequest = require('./middleware/validateImageRequest');
const { jwtLogin, ldapLogin, passportLogin } = require('~/strategies');
const { checkMigrations } = require('./services/start/migration');
const initializeMCPs = require('./services/initializeMCPs');
const configureSocialLogins = require('./socialLogins');
const AppService = require('./services/AppService');
const webSocketService = require('./services/WebSocketService');
const staticCache = require('./utils/staticCache');
const noIndex = require('./middleware/noIndex');
const routes = require('./routes');
const portManager = require('./utils/portManager');
const enhancedErrorHandler = require('./middleware/enhancedErrorHandler');

const { PORT, HOST, ALLOW_SOCIAL_LOGIN, DISABLE_COMPRESSION, TRUST_PROXY } = process.env ?? {};

// Allow PORT=0 to be used for automatic free port assignment
const preferredPort = isNaN(Number(PORT)) ? 3080 : Number(PORT);
const host = HOST || 'localhost';
const trusted_proxy = Number(TRUST_PROXY) || 1; /* trust first proxy by default */

const app = express();

// Initialize WebSocket service for deep admin-user integration
let webSocketComponents = null;

const startServer = async () => {
  // Initialize enhanced error handler
  enhancedErrorHandler.initialize();

  if (typeof Bun !== 'undefined') {
    axios.defaults.headers.common['Accept-Encoding'] = 'gzip';
  }
  await connectDb();

  logger.info('Connected to MongoDB');
  indexSync().catch((err) => {
    logger.error('[indexSync] Background sync failed:', err);
  });

  app.disable('x-powered-by');
  app.set('trust proxy', trusted_proxy);

  await AppService(app);

  // Initialize WebSocket service with real-time sync
  try {
    webSocketComponents = await webSocketService.initialize(app);
    logger.info('ðŸ”„ WebSocket service with deep admin-user integration initialized');
    
    // Add activity tracking middleware to all routes
    const activityTrackingMiddleware = webSocketComponents.activityTracker.trackActivity();
    app.use('/api', activityTrackingMiddleware);
    
    // Make WebSocket components available to routes
    app.locals.webSocket = webSocketComponents;
    
  } catch (error) {
    logger.error('âŒ Failed to initialize WebSocket service:', error);
    // Continue without WebSocket if it fails
  }

  const indexPath = path.join(app.locals.paths.dist, 'index.html');
  const indexHTML = fs.readFileSync(indexPath, 'utf8');

  app.get('/health', (_req, res) => res.status(200).send('OK'));

  /* Middleware */
  app.use(noIndex);
  app.use(express.json({ limit: '3mb' }));
  app.use(express.urlencoded({ extended: true, limit: '3mb' }));
  app.use(mongoSanitize());
  app.use(cors());
  app.use(cookieParser());

  if (!isEnabled(DISABLE_COMPRESSION)) {
    app.use(compression());
  } else {
    console.warn('Response compression has been disabled via DISABLE_COMPRESSION.');
  }

  // Serve static assets with aggressive caching
  app.use(staticCache(app.locals.paths.dist));
  app.use(staticCache(app.locals.paths.fonts));
  app.use(staticCache(app.locals.paths.assets));

  if (!ALLOW_SOCIAL_LOGIN) {
    console.warn('Social logins are disabled. Set ALLOW_SOCIAL_LOGIN=true to enable them.');
  }

  /* OAUTH */
  app.use(passport.initialize());
  passport.use(jwtLogin());
  passport.use(passportLogin());

  /* LDAP Auth */
  if (process.env.LDAP_URL && process.env.LDAP_USER_SEARCH_BASE) {
    passport.use(ldapLogin);
  }

  if (isEnabled(ALLOW_SOCIAL_LOGIN)) {
    await configureSocialLogins(app);
  }

  app.use('/oauth', routes.oauth);
  /* API Endpoints */
  app.use('/api/auth', routes.auth);
  app.use('/api/actions', routes.actions);
  app.use('/api/keys', routes.keys);
  app.use('/api/user', routes.user);
  app.use('/api/search', routes.search);
  app.use('/api/edit', routes.edit);
  app.use('/api/messages', routes.messages);
  app.use('/api/convos', routes.convos);
  app.use('/api/presets', routes.presets);
  app.use('/api/prompts', routes.prompts);
  app.use('/api/categories', routes.categories);
  app.use('/api/tokenizer', routes.tokenizer);
  app.use('/api/endpoints', routes.endpoints);
  app.use('/api/balance', routes.balance);
  app.use('/api/models', routes.models);
  app.use('/api/plugins', routes.plugins);
  app.use('/api/config', routes.config);
  app.use('/api/assistants', routes.assistants);
  app.use('/api/files', await routes.files.initialize());
  app.use('/images/', validateImageRequest, routes.staticRoute);
  app.use('/api/share', routes.share);
  app.use('/api/roles', routes.roles);
  app.use('/api/agents', routes.agents);
  app.use('/api/banner', routes.banner);
  app.use('/api/memories', routes.memories);
  app.use('/api/permissions', routes.accessPermissions);

  app.use('/api/tags', routes.tags);
  app.use('/api/mcp', routes.mcp);
  app.use('/api/university', routes.university);

  // Health check endpoints for monitoring
  app.use('/api/health', require('../routes/health'));

  app.use(ErrorController);

  app.use((req, res) => {
    res.set({
      'Cache-Control': process.env.INDEX_CACHE_CONTROL || 'no-cache, no-store, must-revalidate',
      Pragma: process.env.INDEX_PRAGMA || 'no-cache',
      Expires: process.env.INDEX_EXPIRES || '0',
    });

    const lang = req.cookies.lang || req.headers['accept-language']?.split(',')[0] || 'en-US';
    const saneLang = lang.replace(/"/g, '&quot;');
    const updatedIndexHtml = indexHTML.replace(/lang="en-US"/g, `lang="${saneLang}"`);
    res.type('html');
    res.send(updatedIndexHtml);
  });

  // Get available port with fallback strategy
  try {
    const portInfo = await portManager.getAvailablePort(preferredPort);
    const actualPort = portInfo.port;

    // Start server with WebSocket support or fallback to regular Express
    if (webSocketComponents && webSocketComponents.httpServer) {
      webSocketComponents.httpServer.listen(actualPort, host, () => {
        if (host === '0.0.0.0') {
          logger.info(
            `Server with WebSocket support listening on all interfaces at port ${actualPort}. Use http://localhost:${actualPort} to access it`,
          );
        } else {
          logger.info(`Server with WebSocket support listening at http://${host == '0.0.0.0' ? 'localhost' : host}:${actualPort}`);
        }

        if (portInfo.fallback) {
          logger.warn(`🔄 Using fallback port ${actualPort} (preferred ${preferredPort} was in use)`);
        }

        initializeMCPs(app).then(() => checkMigrations());
      });
    } else {
      // Fallback to regular Express server if WebSocket initialization failed
      app.listen(actualPort, host, () => {
        if (host === '0.0.0.0') {
          logger.info(
            `Server listening on all interfaces at port ${actualPort}. Use http://localhost:${actualPort} to access it`,
          );
        } else {
          logger.info(`Server listening at http://${host == '0.0.0.0' ? 'localhost' : host}:${actualPort}`);
        }

        if (portInfo.fallback) {
          logger.warn(`🔄 Using fallback port ${actualPort} (preferred ${preferredPort} was in use)`);
        }

        initializeMCPs(app).then(() => checkMigrations());
      });
    }
  } catch (error) {
    logger.error('❌ Failed to start server:', error);
    logger.error('🔄 Attempting to start with default port...');

    // Fallback to simple port usage
    const fallbackPort = preferredPort;
    if (webSocketComponents && webSocketComponents.httpServer) {
      webSocketComponents.httpServer.listen(fallbackPort, host, () => {
        logger.info(`🔧 Server started on fallback port ${fallbackPort}`);
        initializeMCPs(app).then(() => checkMigrations());
      });
    } else {
      app.listen(fallbackPort, host, () => {
        logger.info(`🔧 Server started on fallback port ${fallbackPort}`);
        initializeMCPs(app).then(() => checkMigrations());
      });
    }
  }
};

startServer();

// Note: Global error handling is now managed by enhancedErrorHandler

/** Export app for easier testing purposes */
module.exports = app;