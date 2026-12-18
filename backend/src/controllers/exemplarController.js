import Exemplar from '../models/Exemplar.js';
import Emprestimo from '../models/Emprestimo.js';
import sequelize from '../config/database.js';
import { Op } from 'sequelize';
import { exemplarSchema, atualizarExemplarSchema } from '../validators/exemplarValidator.js';

export async function criarExemplar(req, res) {
    const resultado = exemplarSchema.safeParse(req.body);

    if (!resultado.success) {
        return res.status(400).json({
            mensagem: 'Dados inválidos!',
            erros: resultado.error.issues
        });
    }

    try {
        const exemplar = await Exemplar.create(resultado.data);

        return res.status(201).json({
            mensagem: 'Exemplar cadastrado com sucesso!',
            exemplar
        });

    } catch (error) {
        return res.status(500).json({
            mensagem: 'Erro ao cadastrar exemplar!',
            erro: error.message
        });
    }
}

export async function listarExemplares(req, res) {
    try {
        const exemplares = await Exemplar.findAll();

        return res.json(exemplares);

    } catch (error) {
        return res.status(500).json({
            mensagem: 'Erro ao listar exemplares!',
            erro: error.message
        });
    }
}

export async function atualizarExemplar(req, res) {
    const { id } = req.params;

    try {
        const resultado = atualizarExemplarSchema.safeParse(req.body);

        if (!resultado.success) {
            return res.status(400).json({
                mensagem: 'Dados inválidos!',
                erros: resultado.error.issues
            });
        }

        const exemplar = await sequelize.transaction(async transaction => {
            const item = await Exemplar.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
            if (!item) throw Object.assign(new Error('Exemplar não encontrado!'), { status: 404 });
            const reserva = await Emprestimo.findOne({ where: { exemplar_id: item.id, [Op.or]: [
                { status: { [Op.in]: ['SOLICITADO', 'EM_ANDAMENTO'] } },
                { status: null, is_devolvido: false }
            ] }, transaction });
            if (reserva && (resultado.data.disponivel === true || resultado.data.id_livro !== undefined)) {
                throw Object.assign(new Error('Exemplar comprometido não pode ser disponibilizado ou transferido.'), { status: 409 });
            }
            await item.update(resultado.data, { transaction });
            return item;
        });

        return res.json({
            mensagem: 'Exemplar atualizado com sucesso!',
            exemplar
        });

    } catch (error) {
        return res.status(error.status || 500).json({
            mensagem: 'Erro ao atualizar exemplar!',
            erro: error.message
        });
    }
}

export async function deletarExemplar(req, res) {
    const { id } = req.params;

    try {
        await sequelize.transaction(async transaction => {
            const exemplar = await Exemplar.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
            if (!exemplar) throw Object.assign(new Error('Exemplar não encontrado!'), { status: 404 });
            const emprestimo = await Emprestimo.findOne({ where: { exemplar_id: exemplar.id }, transaction });
            if (emprestimo) throw Object.assign(new Error('Exemplar vinculado a empréstimo não pode ser excluído.'), { status: 409 });
            await exemplar.destroy({ transaction });
        });

        return res.json({
            mensagem: 'Exemplar deletado com sucesso!'
        });

    } catch (error) {
        return res.status(error.status || 500).json({
            mensagem: 'Erro ao deletar exemplar!',
            erro: error.message
        });
    }
}
