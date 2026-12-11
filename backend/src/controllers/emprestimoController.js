import jwt from 'jsonwebtoken';
import { Op } from 'sequelize';
import Emprestimo from '../models/Emprestimo.js';
import sequelize from '../config/database.js';
import Usuario from '../models/Usuario.js';
import Livro from '../models/Livro.js';
import Exemplar from '../models/Exemplar.js';
import Entrega from '../models/Entrega.js';
import Entregador from '../models/Entregador.js';

export async function listarEmprestimos(req, res) {
    const authorization = req.headers.authorization;
    if (!authorization) {
        return res.status(401).json({ mensagem: 'Token não informado!' });
    }

    const token = authorization.startsWith('Bearer ')
        ? authorization.slice(7)
        : authorization;
    let dadosToken;
    try {
        dadosToken = jwt.verify(token, process.env.JWT_SECRET);
        if (!Number.isInteger(dadosToken.id) || dadosToken.id <= 0) {
            return res.status(401).json({ mensagem: 'Token inválido ou expirado!' });
        }
        if (dadosToken.tipo !== 'usuario') {
            return res.status(403).json({ mensagem: 'Acesso permitido apenas para usuários.' });
        }
    } catch {
        return res.status(401).json({ mensagem: 'Token inválido ou expirado!' });
    }

    try {
        const emprestimos = await Emprestimo.findAll({
            where: { user_id: dadosToken.id },
            include: [
                { model: Livro, attributes: ['id', 'titulo', 'autor', 'img'] },
                { model: Entrega, attributes: ['status'] }
            ],
            order: [['data_emprestimo', 'DESC'], ['id', 'DESC']],
        });
        return res.status(200).json(emprestimos.map(item => {
            const dados = item.toJSON();
            const emTransito = dados.Entregas?.some(entrega => ['SAIU_DA_BIBLIOTECA', 'ENTREGUE'].includes(entrega.status));
            return { ...dados, pode_cancelar: dados.status === 'SOLICITADO' && !emTransito && Boolean(dados.exemplar_id),
                atrasado: dados.status === 'EM_ANDAMENTO' && Boolean(dados.data_prevista_devolucao) && dados.data_prevista_devolucao < dataDeHoje() };
        }));
    } catch (error) {
        console.error('Erro ao listar empréstimos:', error);
        return res.status(500).json({ mensagem: 'Não foi possível carregar seus empréstimos.' });
    }
}

export async function listarQuantidadeEmprestimos(req, res) {
    try {
        const authorization = req.headers.authorization;

        if (!authorization) {
            return res. status(401).json({
                mensagem: 'Token não informado!'
            });
        }

        const token = authorization.startsWith('Bearer ')
            ? authorization.split(' ')[1]
            : authorization;
        let dadosToken;

        try {
            dadosToken = jwt.verify(
                token,
                process.env.JWT_SECRET
            );
        }catch (error) {
            return res.status(401).json({
                mensagem: 'Token inválido ou expirado!'
            });
        }

        if (dadosToken.tipo !== 'usuario' || !Number.isInteger(dadosToken.id) || dadosToken.id <= 0) {
            return res.status(403).json({
                mensagem: 'Acesso permitido apenas para usuários!'
            });
        }

        const quantidade = await Emprestimo.count({
            where: {
                user_id: dadosToken.id,
                ...condicaoEmprestimoAtivo()
            }
        });

        return res.status(200).json({
            quantidade,
            limite: LIMITE_EMPRESTIMO_ATIVOS,
            vagas: Math.max(0, LIMITE_EMPRESTIMO_ATIVOS - quantidade)
        });
    } catch (error) {
        console.error('Erro ao listar empréstimos:', error);

        return res.status(500).json({
            mensagem: 'Erro ao obter empréstimos!'
        });
    }
}

export async function criarEmprestimo(req, res) {
    const { livro_id, livros_ids, endereco_entrega, tipo_retirada = 'RETIRADA' } = req.body;
    const authorization = req.headers.authorization;
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : req.body.token;
    const idsRecebidos = livros_ids === undefined ? [livro_id] : livros_ids;

    if (!token) {
        return res.status(401).json({
            mensagem: 'Token não informado!'
        });
    }

    if (!['ENTREGA', 'RETIRADA'].includes(tipo_retirada)) {
        return res.status(400).json({
            mensagem: 'Tipo de retirada inválido! Escolha ENTREGA ou RETIRADA.'
        });
    }

    if (!Array.isArray(idsRecebidos) || idsRecebidos.length === 0 ||
        idsRecebidos.some(id => !Number.isInteger(id) || id <= 0)) {
        return res.status(400).json({ mensagem: 'Informe uma lista de IDs de livros válidos!' });
    }
    const idsLivros = [...new Set(idsRecebidos)].sort((a, b) => a - b);

    let dadosToken;

    try {
        dadosToken = jwt.verify(
            token,
            process.env.JWT_SECRET
        );
    } catch (error) {
        return res.status(401).json({
            mensagem: 'Token inválido ou expirado!'
        });
    }

    if (dadosToken.tipo !== 'usuario' || !Number.isInteger(dadosToken.id) || dadosToken.id <= 0) {
        return res.status(403).json({
            mensagem: 'Acesso permitido apenas para usuários!'
        });
    }

    try {
        const emprestimos = await sequelize.transaction(async (transaction) => {
            //bloqueia o usuário durante a solciitação
            const usuario = await Usuario.findByPk(dadosToken.id, {
                transaction,
                lock: transaction.LOCK.UPDATE
            });

            if (!usuario) {
                const erro = new Error('Usuário não encontrado!');
                erro.status = 404;
                throw erro;
            }

            const enderecoCadastrado = [
                usuario.rua,
                usuario.numero,
                usuario.complemento,
                usuario.bairro,
                usuario.cidade,
                usuario.cep
            ].filter(Boolean).join(', ');

            const enderecoEscolhido = endereco_entrega === undefined
                ? enderecoCadastrado
                : endereco_entrega;

            if (
                tipo_retirada === 'ENTREGA' &&
                (
                    typeof enderecoEscolhido !== 'string' ||
                    !enderecoEscolhido.trim() ||
                    enderecoEscolhido.length > 500
                )
            ) {
                const erro = new Error('informe um endereço de entrega válido!');
                erro.status = 400;
                throw erro;
            }

            const quantidadeAtivos = await Emprestimo.count({
                where: { user_id: dadosToken.id, ...condicaoEmprestimoAtivo() },
                transaction
            });
            const vagas = Math.max(0, LIMITE_EMPRESTIMO_ATIVOS - quantidadeAtivos);
            if (idsLivros.length > vagas) {
                const erro = new Error(`Limite de 3 livros: você tem ${quantidadeAtivos} em andamento e ${vagas} vaga(s) disponível(is).`);
                erro.status = 409;
                erro.codigo = 'LIMITE_EMPRESTIMOS';
                erro.quantidade = quantidadeAtivos;
                erro.vagas = vagas;
                throw erro;
            }

            const criados = [];
            const convites = [];
            for (const livro_id of idsLivros) {
                const emprestimoExistente = await Emprestimo.findOne({
                    where: {
                        user_id: dadosToken.id,
                        livro_id,
                        ...condicaoEmprestimoAtivo()
                    },
                    transaction
                });

                if (emprestimoExistente) {
                    const erro = new Error(
                        'Você já possui um empréstimo ativo deste livro!'
                    );
                    erro.status = 409;
                    erro.codigo = 'LIVRO_JA_COMPROMETIDO';
                    throw erro;
                }

                const livro = await Livro.findByPk(livro_id, {
                    transaction
                });

                if (!livro) {
                    const erro = new Error('Livro não encontrado!');
                    erro.status = 404;
                    throw erro;
                }

                const exemplar = await Exemplar.findOne({
                    where: {
                        id_livro: livro_id,
                        disponivel: true
                    },
                    transaction,
                    lock: transaction.LOCK.UPDATE
                });

                if (!exemplar) {
                    const erro = new Error(
                        'Não há exemplares disponíveis deste livro!'
                    );
                    erro.status = 409;
                    erro.codigo = 'EXEMPLAR_INDISPONIVEL';
                    throw erro;
                }

                const novoEmprestimo = await Emprestimo.create({
                    user_id: dadosToken.id,
                    livro_id,
                    status: 'SOLICITADO',
                    data_solicitacao: dataDeHoje(),
                    exemplar_id: exemplar.id,
                    tipo_retirada,
                    status_retirada: tipo_retirada === 'RETIRADA'
                        ? 'AGUARDANDO_APROVACAO'
                        : null,
                    data_emprestimo: dataDeHoje(),
                    data_entrega: null,
                    is_devolvido: false
                }, { transaction });

                await exemplar.update(
                    { disponivel: false },
                    { transaction }
                );

                if (tipo_retirada === 'ENTREGA') {

                    const novaEntrega = await Entrega.create({
                        emprestimo_id: novoEmprestimo.id,
                        entregador_id: null,
                        status: 'SOLICITADO',
                        endereco_entrega: enderecoEscolhido.trim()
                    }, { transaction });

                    await novaEntrega.update(
                        { status: 'BUSCANDO_ENTREGADOR'},
                        { transaction }
                    );

                    const entregadores = await Entregador.findAll({
                        transaction
                    });

                    const entregadorSorteado = entregadores.length > 0
                        ? entregadores[Math.floor(Math.random() * entregadores.length)]
                        : null;

                    if (entregadorSorteado) {
                        await novaEntrega.update(
                            {
                                entregador_id: entregadorSorteado.id,
                                status: 'AGUARDANDO_ACEITE'
                            },
                            { transaction }
                        );

                        const tokenConvite = jwt.sign(
                            {
                                entrega_id: novaEntrega.id,
                                entregador_id: entregadorSorteado.id
                            },
                            process.env.JWT_SECRET,
                            { expiresIn: '5m' }
                        );

                        const apiPublica = (process.env.API_PUBLIC_URL || 'http://localhost:3000').replace(/\/+$/, '');
                        const urlConvite = `${apiPublica}/entregas/convites/${tokenConvite}/aceitar`;

                        convites.push({ id: novaEntrega.id, url: urlConvite });
                    } else {
                        await novaEntrega.update(
                            { status: 'SEM_ENTREGADOR' },
                            { transaction }
                        );
                    }
                }

                criados.push(await Emprestimo.findByPk(novoEmprestimo.id, {
                    include: [{ model: Livro, attributes: ['id', 'titulo', 'autor', 'img'] }],
                    transaction
                }));
            }
            return { criados, convites };
        });

        for (const convite of emprestimos.convites) {
            console.log(`Convite para entrega #${convite.id}: ${convite.url}`);
        }

        return res.status(201).json({
            mensagem: 'Empréstimo(s) criado(s) com sucesso!',
            emprestimos: emprestimos.criados,
            ...(livros_ids === undefined ? { emprestimo: emprestimos.criados[0] } : {})
        });
    } catch (error) {
        console.error('Erro ao criar empréstimo:', error);

        return res.status(error.status || 500).json({
            mensagem: error.status
                ? error.message
                : 'Erro ao criar empréstimo!',
            ...(error.codigo ? { codigo: error.codigo } : {}),
            ...(error.codigo === 'LIMITE_EMPRESTIMOS' ? { quantidade: error.quantidade, vagas: error.vagas } : {})
        });
    }
}

const LIMITE_EMPRESTIMO_ATIVOS = 3;

function condicaoEmprestimoAtivo() {
    return {
        [Op.or]: [
            { status: { [Op.in]: ['SOLICITADO', 'EM_ANDAMENTO'] } },
            { status: null, is_devolvido: false, [Op.or]: [{ status_retirada: null }, { status_retirada: { [Op.ne]: 'CANCELADO' } }] }
        ]
    };
}

function dataDeHoje() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

export async function atualizarEmprestimo(req, res) {
    return res.status(410).json({ mensagem: 'Use as operações de confirmação, devolução ou cancelamento do empréstimo.' });

}

export async function aprovarRetirada(req, res) {
    try {
        const { id } = req.params;

        const emprestimo = await Emprestimo.findByPk(id);

        if (!emprestimo) {
            return res.status(404).json({
                mensagem: 'Empréstimo não encontrado!'
            });
        }

        const [alterados] = await Emprestimo.update({ status_retirada: 'PRONTO_PARA_RETIRADA' }, {
            where: { id, status: 'SOLICITADO', tipo_retirada: 'RETIRADA', status_retirada: 'AGUARDANDO_APROVACAO' }
        });
        if (!alterados) return res.status(409).json({ mensagem: 'Este empréstimo não está aguardando aprovação!' });
        await emprestimo.reload();

        return res.status(200).json({
            mensagem: 'Retirada aprovada! Livro pronto para retirada.',
            emprestimo
        });
    } catch (error) {
        console.error('Erro ao aprovar retirada: ', error);

        return res.status(500).json({
            mensagem: 'Erro ao aprovar retirada!'
        });
    }
}
