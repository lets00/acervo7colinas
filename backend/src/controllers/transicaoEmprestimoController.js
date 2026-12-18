import { validate as validarUuid } from 'uuid';
import sequelize from '../config/database.js';
import { PRAZO_EMPRESTIMO_DIAS, adicionarDias, dataDeHoje } from '../config/emprestimo.js';
import Usuario from '../models/Usuario.js';
import Emprestimo from '../models/Emprestimo.js';
import Exemplar from '../models/Exemplar.js';
import Entrega from '../models/Entrega.js';
import Livro from '../models/Livro.js';

function erro(status, mensagem) {
    return Object.assign(new Error(mensagem), { status });
}

export async function listarParaGestao(req, res) {
    try {
        const hoje = dataDeHoje();
        const emprestimos = await Emprestimo.findAll({
            include: [
                { model: Livro, attributes: ['id', 'titulo', 'autor'] },
                { model: Usuario, attributes: ['id', 'nomeCompleto'] },
                { model: Exemplar, attributes: ['id', 'secao', 'disponivel'] },
                { model: Entrega, attributes: ['id', 'status'] }
            ],
            order: [['data_emprestimo', 'DESC'], ['id', 'DESC']]
        });

        return res.json(emprestimos.map(item => {
            const dados = item.toJSON();
            return {
                ...dados,
                atrasado: dados.status === 'EM_ANDAMENTO'
                    && Boolean(dados.data_prevista_devolucao)
                    && dados.data_prevista_devolucao < hoje
            };
        }));
    } catch (error) {
        console.error('Erro ao listar empréstimos para gestão:', error);
        return res.status(500).json({ mensagem: 'Não foi possível carregar os empréstimos.' });
    }
}

export async function cancelarEmprestimo(req, res) {
    if (!req.auth || req.auth.tipo !== 'usuario' || !Number.isInteger(req.auth.id)) {
        return res.status(403).json({ mensagem: 'Acesso permitido apenas ao usuário.' });
    }
    return transicionar(req, res, 'CANCELADO', req.auth.id);
}

export function confirmarEntrega(req, res) {
    return transicionar(req, res, 'EM_ANDAMENTO');
}

export function devolverEmprestimo(req, res) {
    return transicionar(req, res, 'DEVOLVIDO');
}

export function iniciarTransporte(req, res) {
    return transicionar(req, res, 'EM_TRANSITO');
}

async function transicionar(req, res, destino, usuarioId) {
    if (!validarUuid(req.params.id)) return res.status(400).json({ mensagem: 'Identificador de empréstimo inválido.' });
    try {
        const referencia = await Emprestimo.findByPk(req.params.id, { attributes: ['user_id'] });
        if (!referencia || (usuarioId && referencia.user_id !== usuarioId)) throw erro(404, 'Empréstimo não encontrado.');
        const resultado = await sequelize.transaction(async transaction => {
            await Usuario.findByPk(referencia.user_id, { transaction, lock: transaction.LOCK.UPDATE });
            const emprestimo = await Emprestimo.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
            if (!emprestimo) throw erro(404, 'Empréstimo não encontrado.');
            const esperado = destino === 'DEVOLVIDO' ? 'EM_ANDAMENTO' : 'SOLICITADO';
            if (emprestimo.status !== esperado) throw erro(409, 'A operação não é permitida no estado atual do empréstimo.');
            if (!emprestimo.exemplar_id) throw erro(409, 'O exemplar deste empréstimo precisa ser reconciliado pela biblioteca.');
            const exemplar = await Exemplar.findByPk(emprestimo.exemplar_id, { transaction, lock: transaction.LOCK.UPDATE });
            if (!exemplar || exemplar.id_livro !== emprestimo.livro_id || exemplar.disponivel) {
                throw erro(409, 'A reserva do exemplar precisa ser reconciliada pela biblioteca.');
            }
            const entregas = await Entrega.findAll({ where: { emprestimo_id: emprestimo.id }, transaction, lock: transaction.LOCK.UPDATE });
            if (destino === 'EM_TRANSITO') {
                if (emprestimo.tipo_retirada !== 'ENTREGA' || entregas.length !== 1 || entregas[0].status !== 'ENTREGADOR_ACEITOU') {
                    throw erro(409, 'A entrega deve ter um entregador confirmado para iniciar o transporte.');
                }
                await entregas[0].update({ status: 'SAIU_DA_BIBLIOTECA' }, { transaction });
                return emprestimo;
            }
            if (destino === 'CANCELADO' && entregas.some(e => ['SAIU_DA_BIBLIOTECA', 'ENTREGUE'].includes(e.status))) {
                throw erro(409, 'Não é possível cancelar uma entrega em trânsito ou concluída.');
            }
            if (destino === 'EM_ANDAMENTO' && emprestimo.tipo_retirada === 'RETIRADA' && emprestimo.status_retirada !== 'PRONTO_PARA_RETIRADA') {
                throw erro(409, 'A retirada deve ser aprovada antes da confirmação física.');
            }
            if (destino === 'EM_ANDAMENTO' && emprestimo.tipo_retirada === 'ENTREGA' && !entregas.some(e => e.status === 'SAIU_DA_BIBLIOTECA')) {
                throw erro(409, 'A entrega deve estar em trânsito antes da confirmação física.');
            }
            const hoje = dataDeHoje();
            const dados = { status: destino };
            if (destino === 'EM_ANDAMENTO') {
                dados.data_inicio = hoje;
                dados.data_prevista_devolucao = adicionarDias(hoje, PRAZO_EMPRESTIMO_DIAS);
                if (emprestimo.tipo_retirada === 'RETIRADA') dados.status_retirada = 'RETIRADO';
                for (const entrega of entregas) await entrega.update({ status: 'ENTREGUE' }, { transaction });
            } else {
                await exemplar.update({ disponivel: true }, { transaction });
                if (destino === 'DEVOLVIDO') {
                    dados.is_devolvido = true;
                    dados.data_devolucao = hoje;
                    dados.data_entrega = hoje;
                } else {
                    dados.data_cancelamento = hoje;
                    if (emprestimo.tipo_retirada === 'RETIRADA') dados.status_retirada = 'CANCELADO';
                    for (const entrega of entregas) await entrega.update({ status: 'CANCELADO' }, { transaction });
                }
            }
            await emprestimo.update(dados, { transaction });
            return emprestimo;
        });
        return res.json({ mensagem: 'Empréstimo atualizado.', emprestimo: resultado });
    } catch (error) {
        if (!error.status) console.error('Erro na transição do empréstimo:', error);
        return res.status(error.status || 500).json({ mensagem: error.status ? error.message : 'Erro ao atualizar empréstimo.' });
    }
}
