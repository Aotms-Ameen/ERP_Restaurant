// Runs multiple Express server workers behind one shared port.
//
// The cluster master owns the listening socket and load-balances connections
// across WEB_CONCURRENCY workers (default 4). Exactly one worker runs the
// background schedulers in server.js (RUN_BACKGROUND_JOBS=true) so reminder
// jobs and WhatsApp campaign ticks are not executed once per worker.
const cluster = require('cluster');

const WORKER_COUNT = Math.max(1, parseInt(process.env.WEB_CONCURRENCY || '4', 10) || 4);

if (cluster.isPrimary || cluster.isMaster) {
  let jobsWorker = null;
  let shuttingDown = false;

  console.log(`[Cluster] Primary ${process.pid} starting ${WORKER_COUNT} backend workers`);

  const fork = (runBackgroundJobs) => {
    const worker = cluster.fork({
      ...process.env,
      RUN_BACKGROUND_JOBS: runBackgroundJobs ? 'true' : 'false',
    });
    if (runBackgroundJobs) jobsWorker = worker;
    return worker;
  };

  const spawnAll = () => {
    fork(true);
    for (let i = 1; i < WORKER_COUNT; i += 1) fork(false);
  };

  cluster.on('exit', (worker, code, signal) => {
    if (shuttingDown) return;
    console.warn(`[Cluster] Worker ${worker.process.pid} exited (${signal || code})`);
    const ownedJobs = worker === jobsWorker;
    if (ownedJobs) jobsWorker = null;

    setTimeout(() => {
      if (shuttingDown) return;
      if (ownedJobs || !jobsWorker) fork(true);
      else fork(false);
    }, 1000);
  });

  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Cluster] Received ${signal}, stopping workers`);

    for (const worker of Object.values(cluster.workers || {})) {
      try { worker.process.kill(signal); } catch { /* already exited */ }
    }

    const forceExit = setTimeout(() => process.exit(0), 10000);
    forceExit.unref();
    cluster.on('exit', () => {
      if (Object.keys(cluster.workers || {}).length === 0) process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  spawnAll();
} else {
  require('./server.js');
}
