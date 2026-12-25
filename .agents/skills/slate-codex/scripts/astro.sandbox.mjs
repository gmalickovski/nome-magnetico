import config from '../../../../astro.config.mjs';

// Uma disputa depois da sondagem deve falhar em vez de trocar a porta do portal.
config.vite.server.strictPort = true;
config.vite.server.fs = { strict: true, allow: [process.cwd()] };
export default config;
