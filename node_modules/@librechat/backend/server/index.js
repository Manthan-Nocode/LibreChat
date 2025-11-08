require('dotenv').config();
const fs = require('fs');
const path = require('path');
require('module-alias')({ base: path.resolve(__dirname, '..') });
const cors = require('cors');
const axios = require('axios');
const helmet = require('helmet');
const express = require('express');
const passport = require('passport');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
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
const staticCache = require('./utils/staticCache');
const noIndex = require('./middleware/noIndex');
const routes = require('./routes');

const { PORT, HOST, ALLOW_SOCIAL_LOGIN, DISABLE_COMPRESSION, TRUST_PROXY } = process.env ?? {};

// Allow PORT=0 to be used for automatic free port assignment
const port = isNaN(Number(PORT)) ? 3080 : Number(PORT);
const host = HOST || 'localhost';
const trusted_proxy = Number(TRUST_PROXY) || 1; /* trust first proxy by default */

const app = express();

const startServer = async () => {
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

  const indexPath = path.join(app.locals.paths.dist, 'index.html');
  const indexHTML = fs.readFileSync(indexPath, 'utf8');

  app.get('/health', (_req, res) => res.status(200).send('OK'));

  /* Middleware */
  app.use(noIndex);

  // Security Headers - Helmet configuration
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          baseUri: ["'self'"],
          fontSrc: ["'self'", 'https:', 'data:'],
          formAction: ["'self'"],
          frameAncestors: ["'self'"],
          imgSrc: ["'self'", 'data:', 'https:', 'blob:'],
          objectSrc: ["'none'"],
          scriptSrc: ["'self'"],
          scriptSrcAttr: ["'none'"],
          styleSrc: ["'self'", 'https:', "'unsafe-inline'"], // unsafe-inline needed for React
          upgradeInsecureRequests: [],
          connectSrc: [
            "'self'",
            'https://api.openai.com',
            'https://api.anthropic.com',
            'wss:', // WebSocket support
            ...(process.env.ALLOWED_API_DOMAINS?.split(',').map((d) => d.trim()) || []),
          ],
        },
      },
      crossOriginEmbedderPolicy: false, // Allow embedding images from external sources
      hsts: {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true,
      },
    }),
  );

  app.use(express.json({
    limit: '3mb',
    strict: true  // Only accept arrays and objects
  }));
  app.use(express.urlencoded({
    extended: true,
    limit: '3mb',
    parameterLimit: 1000  // Prevent query string DoS attacks
  }));
  app.use(mongoSanitize());

  // CORS Configuration - Restrict to allowed origins only
  const getAllowedOrigins = () => {
    const origins = process.env.ALLOWED_ORIGINS?.split(',') || [];
    if (process.env.DOMAIN_CLIENT) {
      origins.push(process.env.DOMAIN_CLIENT);
    }
    // Always allow localhost in development
    if (process.env.NODE_ENV !== 'production') {
      origins.push('http://localhost:3090', 'http://localhost:3080');
    }
    return origins.filter(Boolean).map(origin => origin.trim());
  };

  const corsOptions = {
    origin: function (origin, callback) {
      const allowedOrigins = getAllowedOrigins();
      // Allow requests with no origin (mobile apps, Postman, curl, etc.)
      if (!origin || allowedOrigins.indexOf(origin) !== -1) {
        callback(null, true);
      } else {
        logger.warn(`CORS blocked request from origin: ${origin}`);
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    exposedHeaders: ['Content-Range', 'X-Content-Range'],
    maxAge: 86400, // 24 hours
  };

  app.use(cors(corsOptions));
  app.use(cookieParser());

  // Rate Limiting Configuration
  // General API rate limiter - RELAXED FOR DEVELOPMENT
  const apiLimiter = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minute
    max: 1000, // Limit each IP to 1000 requests per minute (very permissive for dev)
    message: 'Too many requests from this IP, please try again later.',
    standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
    legacyHeaders: false, // Disable the `X-RateLimit-*` headers
    skip: (req) => {
      // Skip rate limiting for health check
      return req.path === '/health';
    },
  });

  // Auth rate limiter - 20 attempts per 15 minutes per IP (more permissive for dev)
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20, // Limit each IP to 20 login attempts per windowMs
    message: 'Too many login attempts from this IP, please try again after 15 minutes.',
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true, // Don't count successful requests
  });

  // Apply rate limiting
  app.use('/api/', apiLimiter);
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/register', authLimiter);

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

  // Add Company tracking middleware globally for all API routes
  const { trackCompanyUsage } = require('~/middleware/universityTracking');
  const { enforceQuotaLimits } = require('~/middleware/quotaEnforcement');
  const MonitoringMiddleware = require('~/middleware/monitoring');
  // DISABLED TEMPORARILY - CAUSING STARTUP HANG
  // const auditLoggerMiddleware = require('~/middleware/auditLogger');

  // Add monitoring middleware for all API requests
  // TEMPORARILY DISABLED TO DEBUG 500 ERROR
  // app.use('/api', MonitoringMiddleware.requestMonitor());

  // CRITICAL: Enforce quota limits BEFORE tracking usage
  // This blocks over-limit requests before they're processed
  // TEMPORARILY DISABLED TO DEBUG 500 ERROR
  // app.use('/api', enforceQuotaLimits);

  // Track usage AFTER quota check (only tracks allowed requests)
  // TEMPORARILY DISABLED TO DEBUG 500 ERROR
  // app.use('/api', trackCompanyUsage);

  // Add audit logging middleware after authentication but before routes
  // DISABLED TEMPORARILY - CAUSING STARTUP HANG
  // app.use('/api', auditLoggerMiddleware);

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
  app.use('/api/ask', routes.ask);
  app.use('/api/company', routes.company);
  
  // Super Admin Routes - TEMPORARILY DISABLED TO DEBUG
  // Will enable once we fix the module loading issue
  /*
  app.use('/api/admin/companies', require('./routes/admin/companies'));
  app.use('/api/admin/users', require('./routes/admin/users'));
  app.use('/api/admin/conversations', require('./routes/admin/conversations'));
  app.use('/api/admin/analytics', require('./routes/admin/analytics'));
  app.use('/api/admin/export', require('./routes/admin/system'));
  app.use('/api/admin/health', require('./routes/admin/system'));
  */

  // Internal service-to-service routes (RAG tracking, etc.)
  app.use('/api/internal', require('./routes/internal/rag-tracking'));

  // DEBUG: Log ALL /api requests
  app.use('/api', (req, res, next) => {
    console.log(`🌐 [API REQUEST] ${req.method} ${req.originalUrl}`);
    next();
  });

  // Enterprise routes - SINGLE API surface for MNC/Enterprise clients
  console.log('✅ Mounting /api/enterprise routes with company router');
  app.use('/api/enterprise', routes.company);

  app.use(ErrorController);

  // Serve index.html for non-API routes only
  app.use((req, res, next) => {
    // Skip if this is an API route - let ErrorController handle it
    if (req.path.startsWith('/api/')) {
      return next();
    }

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

  const server = app.listen(port, host, () => {
    if (host === '0.0.0.0') {
      logger.info(
        `Server listening on all interfaces at port ${port}. Use http://localhost:${port} to access it`,
      );
    } else {
      logger.info(`Server listening at http://${host == '0.0.0.0' ? 'localhost' : host}:${port}`);
    }

    initializeMCPs(app).then(() => checkMigrations());
  });

  // Initialize University WebSocket server
  try {
    const UniversityWebSocketServer = require('./services/UniversityWebSocket');
    const wsServer = new UniversityWebSocketServer(server);
    logger.info('University WebSocket server initialized');
  } catch (error) {
    logger.warn('Failed to initialize University WebSocket server:', error.message);
  }
};

startServer();

let messageCount = 0;
process.on('uncaughtException', (err) => {
  if (!err.message.includes('fetch failed')) {
    logger.error('There was an uncaught error:', err);
    console.error('FULL ERROR DETAILS:');
    console.error(err);
  }

  if (err.message.includes('abort')) {
    logger.warn('There was an uncatchable AbortController error.');
    return;
  }

  if (err.message.includes('GoogleGenerativeAI')) {
    logger.warn(
      '\n\n`GoogleGenerativeAI` errors cannot be caught due to an upstream issue, see: https://github.com/google-gemini/generative-ai-js/issues/303',
    );
    return;
  }

  if (err.message.includes('fetch failed')) {
    if (messageCount === 0) {
      logger.warn('Meilisearch error, search will be disabled');
      messageCount++;
    }

    return;
  }

  if (err.message.includes('OpenAIError') || err.message.includes('ChatCompletionMessage')) {
    logger.error(
      '\n\nAn Uncaught `OpenAIError` error may be due to your reverse-proxy setup or stream configuration, or a bug in the `openai` node package.',
    );
    return;
  }

  process.exit(1);
});

/** Export app for easier testing purposes */
module.exports = app;
// Trigger restart
