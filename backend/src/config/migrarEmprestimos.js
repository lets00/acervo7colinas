import sequelize from './database.js';
import Entrega from '../models/Entrega.js';

async function migrarEmprestimos() {
    try {
        await sequelize.transaction(async transaction => {
            await sequelize.query(`
                ALTER TABLE emprestimos
                    ADD COLUMN IF NOT EXISTS tipo_retirada VARCHAR(20) NOT NULL DEFAULT 'RETIRADA',
                    ADD COLUMN IF NOT EXISTS status_retirada VARCHAR(30),
                    ADD COLUMN IF NOT EXISTS exemplar_id INTEGER
            `, { transaction });

            await sequelize.query(`
                ALTER TABLE emprestimos
                    ADD COLUMN IF NOT EXISTS status VARCHAR(20),
                    ADD COLUMN IF NOT EXISTS data_solicitacao DATE,
                    ADD COLUMN IF NOT EXISTS data_inicio DATE,
                    ADD COLUMN IF NOT EXISTS data_prevista_devolucao DATE,
                    ADD COLUMN IF NOT EXISTS data_devolucao DATE;
                UPDATE emprestimos SET status = 'DEVOLVIDO'
                    WHERE status IS NULL AND is_devolvido = true;
                CREATE INDEX IF NOT EXISTS emprestimos_usuario_status_idx
                    ON emprestimos (user_id, status);
                CREATE UNIQUE INDEX IF NOT EXISTS emprestimos_exemplar_comprometido_idx
                    ON emprestimos (exemplar_id)
                    WHERE status IN ('SOLICITADO', 'EM_ANDAMENTO');
                CREATE UNIQUE INDEX IF NOT EXISTS emprestimos_usuario_livro_comprometido_idx
                    ON emprestimos (user_id, livro_id)
                    WHERE status IN ('SOLICITADO', 'EM_ANDAMENTO');
                CREATE UNIQUE INDEX IF NOT EXISTS exemplares_id_livro_idx
                    ON exemplares (id, id_livro);
                DO $$ BEGIN
                    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'emprestimos_status_check' AND conrelid = 'emprestimos'::regclass) THEN
                        ALTER TABLE emprestimos ADD CONSTRAINT emprestimos_status_check
                            CHECK (status IS NULL OR status IN ('SOLICITADO', 'EM_ANDAMENTO', 'DEVOLVIDO', 'CANCELADO'));
                    END IF;
                    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'emprestimos_exemplar_ativo_check' AND conrelid = 'emprestimos'::regclass) THEN
                        ALTER TABLE emprestimos ADD CONSTRAINT emprestimos_exemplar_ativo_check
                            CHECK (status IS NULL OR status NOT IN ('SOLICITADO', 'EM_ANDAMENTO') OR exemplar_id IS NOT NULL);
                    END IF;
                    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'emprestimos_exemplar_livro_fk' AND conrelid = 'emprestimos'::regclass) THEN
                        ALTER TABLE emprestimos ADD CONSTRAINT emprestimos_exemplar_livro_fk
                            FOREIGN KEY (exemplar_id, livro_id) REFERENCES exemplares (id, id_livro);
                    END IF;
                END $$;
            `, { transaction });

            // Cria apenas a tabela ausente, sem alterar tabelas ou dados existentes.
            await Entrega.sync({ transaction });
        });
        console.log('Estrutura de emprestimos e entregas atualizada.');
    } catch (error) {
        console.error('Falha ao atualizar a estrutura:', error.message);
        process.exitCode = 1;
    } finally {
        await sequelize.close();
    }
}

await migrarEmprestimos();
