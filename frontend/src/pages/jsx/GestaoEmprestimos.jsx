import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    Stack,
    Tab,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    Tabs,
    Typography
} from '@mui/material';
import Header from '../../components/jsx/Header';
import Footer from '../../components/jsx/Footer';
import PageContent from '../../components/jsx/PageContent';
import api from '../../services/apis';
import { getToken } from '../../utils/auth';

function formatarData(data) {
    if (!data) return '—';
    const [ano, mes, dia] = String(data).split('T')[0].split('-');
    return `${dia}/${mes}/${ano}`;
}

export default function GestaoEmprestimos() {
    const [emprestimos, setEmprestimos] = useState([]);
    const [aba, setAba] = useState('ativos');
    const [erro, setErro] = useState('');
    const [ocupado, setOcupado] = useState(false);

    const carregar = useCallback(async () => {
        try {
            const { data } = await api.get('/emprestimos/gestao', { headers: { Authorization: `Bearer ${getToken()}` } });
            setEmprestimos(Array.isArray(data) ? data : []);
        } catch (error) {
            setErro(error.response?.data?.mensagem ?? 'Não foi possível carregar os empréstimos.');
        }
    }, []);

    useEffect(() => { carregar(); }, [carregar]);

    const executar = async (id, acao) => {
        setOcupado(true);
        setErro('');
        try {
            await api.patch(`/emprestimos/${id}/${acao}`, {}, { headers: { Authorization: `Bearer ${getToken()}` } });
            await carregar();
        } catch (error) {
            setErro(error.response?.data?.mensagem ?? 'Não foi possível atualizar o empréstimo.');
        } finally {
            setOcupado(false);
        }
    };

    const filtrados = useMemo(() => {
        if (aba === 'ativos') {
            return emprestimos.filter(item => ['SOLICITADO', 'EM_ANDAMENTO'].includes(item.status));
        }
        if (aba === 'historico') {
            return emprestimos.filter(item => ['DEVOLVIDO', 'CANCELADO'].includes(item.status));
        }
        return emprestimos;
    }, [emprestimos, aba]);

    return (
        <>
            <Header />
            <PageContent>
                <Box sx={{ py: 4 }}>
                    <Typography variant="h4" component="h1" gutterBottom>Gestão de empréstimos</Typography>
                    {erro && <Alert severity="error" sx={{ my: 2 }}>{erro}</Alert>}

                    <Tabs value={aba} onChange={(_, valor) => setAba(valor)} sx={{ mb: 2 }}>
                        <Tab value="ativos" label="Ativos" />
                        <Tab value="historico" label="Histórico" />
                        <Tab value="todos" label="Todos" />
                    </Tabs>

                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell>Livro / Exemplar</TableCell>
                                <TableCell>Usuário</TableCell>
                                <TableCell>Etapa</TableCell>
                                <TableCell>Solicitação</TableCell>
                                <TableCell>Início</TableCell>
                                <TableCell>Vencimento</TableCell>
                                <TableCell>Encerramento</TableCell>
                                <TableCell>Ações</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {filtrados.map(item => {
                                const entrega = item.Entregas?.[0];
                                const exemplarId = item.exemplar_id ?? item.Exemplar?.id;
                                const dataEncerramento = item.status === 'DEVOLVIDO'
                                    ? formatarData(item.data_devolucao)
                                    : item.status === 'CANCELADO'
                                        ? formatarData(item.data_cancelamento)
                                        : '—';

                                return (
                                    <TableRow key={item.id}>
                                        <TableCell>
                                            <Typography variant="body2" fontWeight={600}>{item.Livro?.titulo ?? 'Livro removido'}</Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                {exemplarId ? `Nº ${exemplarId}` : 'Sem exemplar'}
                                                {item.Exemplar?.secao ? ` — ${item.Exemplar.secao}` : ''}
                                            </Typography>
                                        </TableCell>
                                        <TableCell>{item.Usuario?.nomeCompleto ?? '—'}</TableCell>
                                        <TableCell>
                                            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                                                <span>
                                                    {item.status} {item.tipo_retirada === 'RETIRADA' ? item.status_retirada : entrega?.status}
                                                </span>
                                                {item.atrasado && <Chip label="Atrasado" color="error" size="small" />}
                                            </Stack>
                                        </TableCell>
                                        <TableCell>{formatarData(item.data_solicitacao ?? item.data_emprestimo)}</TableCell>
                                        <TableCell>{formatarData(item.data_inicio)}</TableCell>
                                        <TableCell>{formatarData(item.data_prevista_devolucao)}</TableCell>
                                        <TableCell>{dataEncerramento}</TableCell>
                                        <TableCell>
                                            <Stack direction="row" spacing={1}>
                                                {item.status === 'SOLICITADO' && item.status_retirada === 'AGUARDANDO_APROVACAO' && (
                                                    <Button disabled={ocupado} onClick={() => executar(item.id, 'aprovar-retirada')}>
                                                        Aprovar retirada
                                                    </Button>
                                                )}
                                                {item.status === 'SOLICITADO' && entrega?.status === 'ENTREGADOR_ACEITOU' && (
                                                    <Button disabled={ocupado} onClick={() => executar(item.id, 'iniciar-transporte')}>
                                                        Confirmar saída
                                                    </Button>
                                                )}
                                                {item.status === 'SOLICITADO' && (item.status_retirada === 'PRONTO_PARA_RETIRADA' || entrega?.status === 'SAIU_DA_BIBLIOTECA') && (
                                                    <Button disabled={ocupado} onClick={() => executar(item.id, 'confirmar-entrega')}>
                                                        Confirmar entrega
                                                    </Button>
                                                )}
                                                {item.status === 'EM_ANDAMENTO' && (
                                                    <Button disabled={ocupado} onClick={() => executar(item.id, 'devolver')}>
                                                        Confirmar devolução
                                                    </Button>
                                                )}
                                            </Stack>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                    {!filtrados.length && <Typography sx={{ mt: 2 }}>Nenhum empréstimo encontrado para este filtro.</Typography>}
                </Box>
            </PageContent>
            <Footer />
        </>
    );
}
