import sequelize from './database.js';
import Entrega from '../models/Entrega.js';

export async function executarMigracaoEmprestimos(instanciaSequelize = sequelize) {
    return instanciaSequelize.transaction(async transaction => {
        await instanciaSequelize.query(`
            ALTER TABLE emprestimos
                ADD COLUMN IF NOT EXISTS tipo_retirada VARCHAR(20) NOT NULL DEFAULT 'RETIRADA',
                ADD COLUMN IF NOT EXISTS status_retirada VARCHAR(30),
                ADD COLUMN IF NOT EXISTS exemplar_id INTEGER
        `, { transaction });

        await instanciaSequelize.query(`
            ALTER TABLE emprestimos
                ADD COLUMN IF NOT EXISTS status VARCHAR(20),
                ADD COLUMN IF NOT EXISTS data_solicitacao DATE,
                ADD COLUMN IF NOT EXISTS data_inicio DATE,
                ADD COLUMN IF NOT EXISTS data_prevista_devolucao DATE,
                ADD COLUMN IF NOT EXISTS data_devolucao DATE,
                ADD COLUMN IF NOT EXISTS data_cancelamento DATE;
        `, { transaction });

        // Cria tabela entregas caso ausente antes das consultas de reconciliação.
        await Entrega.sync({ transaction });

        // Classificação segura apenas quando há evidência suficiente no registro.
        await instanciaSequelize.query(`
            UPDATE emprestimos
               SET data_solicitacao = COALESCE(data_solicitacao, data_emprestimo)
             WHERE data_solicitacao IS NULL;

            UPDATE emprestimos
               SET status = 'DEVOLVIDO',
                   data_devolucao = COALESCE(data_devolucao, data_entrega)
             WHERE status IS NULL
               AND is_devolvido = true;

            UPDATE emprestimos
               SET status = 'CANCELADO'
             WHERE status IS NULL
               AND is_devolvido = false
               AND status_retirada = 'CANCELADO';

            UPDATE emprestimos e
               SET status = 'EM_ANDAMENTO'
             WHERE e.status IS NULL
               AND e.is_devolvido = false
               AND e.exemplar_id IS NOT NULL
               AND (
                   e.status_retirada = 'RETIRADO'
                   OR EXISTS (
                       SELECT 1 FROM entregas ent
                        WHERE ent.emprestimo_id = e.id
                          AND ent.status = 'ENTREGUE'
                   )
               );

            UPDATE emprestimos
               SET status = 'SOLICITADO'
             WHERE status IS NULL
               AND is_devolvido = false
               AND exemplar_id IS NOT NULL
               AND status_retirada IN ('AGUARDANDO_APROVACAO', 'PRONTO_PARA_RETIRADA');
        `, { transaction });

        // Inventário de inconsistências legadas para reconciliação sem invenção de vínculos.
        const [pendentesReconciliacao] = await instanciaSequelize.query(`
            SELECT id, user_id, livro_id, exemplar_id, status_retirada, data_emprestimo
              FROM emprestimos
             WHERE status IS NULL
        `, { transaction });

        const [duplicidadesExemplar] = await instanciaSequelize.query(`
            SELECT exemplar_id, COUNT(*)::int AS total
              FROM emprestimos
             WHERE status IN ('SOLICITADO', 'EM_ANDAMENTO')
               AND exemplar_id IS NOT NULL
             GROUP BY exemplar_id
            HAVING COUNT(*) > 1
        `, { transaction });

        const [duplicidadesUsuarioLivro] = await instanciaSequelize.query(`
            SELECT user_id, livro_id, COUNT(*)::int AS total
              FROM emprestimos
             WHERE status IN ('SOLICITADO', 'EM_ANDAMENTO')
             GROUP BY user_id, livro_id
            HAVING COUNT(*) > 1
        `, { transaction });

        const [divergenciasExemplar] = await instanciaSequelize.query(`
            SELECT ex.id AS exemplar_id, ex.disponivel
              FROM exemplares ex
             WHERE ex.disponivel = true
               AND EXISTS (
                   SELECT 1 FROM emprestimos emp
                    WHERE emp.exemplar_id = ex.id
                      AND emp.status IN ('SOLICITADO', 'EM_ANDAMENTO')
               )
        `, { transaction });

        if (duplicidadesExemplar.length > 0 || duplicidadesUsuarioLivro.length > 0) {
            throw new Error(
                `Reconciliação necessária antes de aplicar índices únicos: `
                + `${duplicidadesExemplar.length} exemplar(es) duplicado(s), `
                + `${duplicidadesUsuarioLivro.length} par(es) usuário/livro duplicado(s).`
            );
        }

        await instanciaSequelize.query(`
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

        return {
            pendentesReconciliacao,
            divergenciasExemplar
        };
    });
}

async function migrarEmprestimos() {
    try {
        const inventario = await executarMigracaoEmprestimos();
        console.log('Estrutura de emprestimos e entregas atualizada.');
        if (inventario.pendentesReconciliacao.length > 0) {
            console.warn(
                `Atenção: ${inventario.pendentesReconciliacao.length} empréstimo(s) legado(s) permanecem com status NULL por falta de evidência para reconciliação automática.`
            );
        }
        if (inventario.divergenciasExemplar.length > 0) {
            console.warn(
                `Atenção: ${inventario.divergenciasExemplar.length} exemplar(es) marcado(s) como disponíveis possuem empréstimo ativo vinculado.`
            );
        }
    } catch (error) {
        console.error('Falha ao atualizar a estrutura:', error.message);
        process.exitCode = 1;
    } finally {
        await sequelize.close();
    }
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('migrarEmprestimos.js')) {
    await migrarEmprestimos();
}
