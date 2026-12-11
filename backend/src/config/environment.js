import dotenv from 'dotenv';

// Carrega a configuração do backend independentemente da pasta de execução.
dotenv.config({ path: new URL('../../.env', import.meta.url), quiet: true });
