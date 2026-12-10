import { buildApp } from './app.js';
import { config } from './config.js';
import { migrate } from './db/pool.js';
import { startWorker } from './services/worker.js';
import { embed } from './services/embeddings.js';


await migrate();
startWorker();
embed(['warmup']).then(() => console.log('embedding model ready')).catch((e) => console.error('embedding model failed', e));
buildApp().listen(config.port, () => console.log(`api on :${config.port}`));
