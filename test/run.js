'use strict';
process.env.NODE_ENV = 'development';
// Load in one process so the suite also works where child processes are restricted.
require('./filter.test');
require('./integration.test');
require('./upstream.test');
require('./entrypoint.test');
