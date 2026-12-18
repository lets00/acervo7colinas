import { Router } from 'express';
import {
    listarQuantidadeEmprestimos,
    listarEmprestimos,
    criarEmprestimo,
    atualizarEmprestimo,
    aprovarRetirada
} from '../controllers/emprestimoController.js';
import { autenticar, permitirTipos } from '../middlewares/Autorizacao.js';
import {
    cancelarEmprestimo,
    confirmarEntrega,
    devolverEmprestimo,
    iniciarTransporte,
    listarParaGestao
} from '../controllers/transicaoEmprestimoController.js';
import {
    criarEmprestimoSchema,
    emprestimoIdParamSchema,
    transicaoBodySchema,
    validarBody,
    validarParams
} from '../validators/emprestimoValidator.js';

const router = Router();

const autenticarUsuario = [autenticar, permitirTipos('usuario')];
const autenticarEquipe = [autenticar, permitirTipos('admin', 'funcionario')];
const validarIdTransicao = [validarParams(emprestimoIdParamSchema), validarBody(transicaoBodySchema)];

router.get('/emprestimos', ...autenticarUsuario, listarQuantidadeEmprestimos);
router.get('/emprestimos/gestao', ...autenticarEquipe, listarParaGestao);
router.get('/emprestimos/lista', ...autenticarUsuario, listarEmprestimos);
router.post('/emprestimos', ...autenticarUsuario, validarBody(criarEmprestimoSchema), criarEmprestimo);
router.patch('/emprestimos', atualizarEmprestimo);
router.patch('/emprestimos/:id/cancelar', ...autenticarUsuario, ...validarIdTransicao, cancelarEmprestimo);
router.patch('/emprestimos/:id/confirmar-entrega', ...autenticarEquipe, ...validarIdTransicao, confirmarEntrega);
router.patch('/emprestimos/:id/iniciar-transporte', ...autenticarEquipe, ...validarIdTransicao, iniciarTransporte);
router.patch('/emprestimos/:id/devolver', ...autenticarEquipe, ...validarIdTransicao, devolverEmprestimo);
router.patch(
    '/emprestimos/:id/aprovar-retirada',
    ...autenticarEquipe,
    ...validarIdTransicao,
    aprovarRetirada
);

export default router;
