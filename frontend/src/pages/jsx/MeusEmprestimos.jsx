import PageContent from "../../components/jsx/PageContent";
import { useState, useMemo, useEffect, useCallback } from "react";
import axios from "axios";
import { Link } from "react-router-dom";

// MUI — layout
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

// MUI — inputs & controles
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import OutlinedInput from "@mui/material/OutlinedInput";
import FormControl from "@mui/material/FormControl";
import Select from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";
import Tooltip from "@mui/material/Tooltip";

// MUI — tabela COMPLETA (incluindo TableFooter e TablePagination)
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableFooter from "@mui/material/TableFooter";
import TableHead from "@mui/material/TableHead";
import TablePagination from "@mui/material/TablePagination";
import TableRow from "@mui/material/TableRow";

// MUI — ícones
import AddIcon from "@mui/icons-material/Add";
import SearchIcon from "@mui/icons-material/Search";
import FilterAltIcon from "@mui/icons-material/FilterAlt";
import MenuBookIcon from "@mui/icons-material/MenuBook";
import PendingActionsIcon from "@mui/icons-material/PendingActions";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import ZoomInIcon from "@mui/icons-material/ZoomIn";
import CloseIcon from "@mui/icons-material/Close";
import AutorenewIcon from "@mui/icons-material/Autorenew";
import Footer from "../../components/jsx/Footer";
import Header from "../../components/jsx/Header";
import Girlreading from "../../assets/Girl-enjoying-reading.png";
import { getToken } from "../../utils/auth";
import { capaLivro, formatarResumoVagas } from "../../utils/solicitacao";
import "../css/MeusEmprestimos.css";


/* ─────────────────────────────────────────
   HELPERS
───────────────────────────────────────── */

function formatarData(data) {
    if (!data) return "—";
    const [ano, mes, dia] = String(data).split("T")[0].split("-");
    return `${dia}/${mes}/${ano}`;
}

function derivarStatus(emprestimo) {
    if (emprestimo.atrasado) return "Atrasado";
    return { SOLICITADO: "Solicitado", EM_ANDAMENTO: "Ativo", DEVOLVIDO: "Devolvido", CANCELADO: "Cancelado" }[emprestimo.status] ?? "Em revisão";
}

function paraLinha(emprestimo) {
    const exemplarId = emprestimo.exemplar_id ?? emprestimo.Exemplar?.id ?? null;
    return {
        id: emprestimo.id,
        codigo: `EMP-${String(emprestimo.id).slice(0, 8).toUpperCase()}`,
        livro: emprestimo.Livro?.titulo ?? "Livro removido",
        autor: emprestimo.Livro?.autor ?? "",
        capa: capaLivro(emprestimo.Livro ?? {}),
        exemplarId,
        secaoExemplar: emprestimo.Exemplar?.secao ?? null,
        tipoRetirada: emprestimo.tipo_retirada === "ENTREGA" ? "Entrega" : "Retirada",
        dataPedido: formatarData(emprestimo.data_solicitacao ?? emprestimo.data_emprestimo),
        dataInicio: formatarData(emprestimo.data_inicio),
        devolucaoPrevista: formatarData(emprestimo.data_prevista_devolucao),
        dataDevolucao: formatarData(emprestimo.data_devolucao),
        dataCancelamento: formatarData(emprestimo.data_cancelamento),
        podeCancelar: emprestimo.pode_cancelar,
        status: derivarStatus(emprestimo),
    };
}

const STATUS_OPTIONS = ["Todos", "Solicitado", "Ativo", "Atrasado", "Cancelado", "Devolvido"];


/* ─────────────────────────────────────────
   HELPERS DE UI
───────────────────────────────────────── */
function CapaEmprestimo({ src, titulo }) {
    const [falhou, setFalhou] = useState(false);
    return src && !falhou ? (
        <img className="livro-cell-thumb" src={src} alt={`Capa de ${titulo}`}
            loading="lazy" onError={() => setFalhou(true)} />
    ) : <div className="livro-cell-thumb-placeholder" aria-label="Capa indisponível" />;
}

function StatusBadge({ status }) {
    const cls = {
        Solicitado: "status-solicitado",
        Ativo:      "status-ativo",
        Atrasado:   "status-atrasado",
        Cancelado:  "status-cancelado",
        Devolvido:  "status-devolvido",
    }[status] ?? "status-devolvido";

    return (
        <span className={`status-badge ${cls}`}>
            <span className="dot" />
            {status}
        </span>
    );
}

function StatCard({ label, count, icon }) {
    return (
        <div className="stat-emprestimo-card">
            <span className="stat-emprestimo-label">{label}</span>
            <div className="stat-emprestimo-bottom">
                <span className="stat-emprestimo-count">{count}</span>
                {icon}
            </div>
        </div>
    );
}

const selectSx = {
    height: 40,
    fontSize: 14,
    borderRadius: "8px",
    bgcolor: "#fff",
    minWidth: 130,
};

const actionBtnSx = {
    borderColor: "#37228B",
    color: "#37228B",
    borderRadius: "6px",
    textTransform: "none",
    fontSize: 12,
    px: 1.5,
    "&:hover": { borderColor: "#2a1870", bgcolor: "rgba(55,34,139,0.05)" },
};

/* ─────────────────────────────────────────
   COMPONENTE PRINCIPAL
───────────────────────────────────────── */
export default function MeusEmprestimos() {
    const [statusFiltro, setStatusFiltro] = useState("Todos");
    const [busca, setBusca]               = useState("");

    const [emprestimos, setEmprestimos]   = useState([]);
    const [resumoVagas, setResumoVagas]   = useState(null);
    const [detalheSelecionado, setDetalheSelecionado] = useState(null);
    const [carregando, setCarregando]     = useState(true);
    const [erro, setErro]                 = useState("");
    const [sucesso, setSucesso]           = useState("");

    // TablePagination usa page baseado em 0
    const [page, setPage]               = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(5);

    const carregarEmprestimos = useCallback(async () => {
        const token = getToken();

        if (!token) {
            setErro("Faça login para ver seus empréstimos.");
            setCarregando(false);
            return;
        }

        try {
            setErro("");
            setCarregando(true);
            const headers = { Authorization: `Bearer ${token}` };
            const [listaRes, vagasRes] = await Promise.all([
                axios.get(`http://localhost:3000/usuario/emprestimos/lista`, { headers }),
                axios.get(`http://localhost:3000/usuario/emprestimos`, { headers }),
            ]);
            if (!Array.isArray(listaRes.data)) throw new Error("Resposta de empréstimos inválida.");
            setEmprestimos(listaRes.data.map(paraLinha));
            setResumoVagas(vagasRes.data ?? null);
        } catch (error) {
            setErro(error.response?.data?.mensagem ?? "Não foi possível carregar seus empréstimos.");
        } finally {
            setCarregando(false);
        }
    }, []);

    useEffect(() => {
        carregarEmprestimos();
    }, [carregarEmprestimos]);

    const cancelar = async (id) => {
        try {
            setSucesso("");
            await axios.patch(`http://localhost:3000/usuario/emprestimos/${id}/cancelar`, {}, {
                headers: { Authorization: `Bearer ${getToken()}` },
            });
            setSucesso("Solicitação cancelada com sucesso.");
            await carregarEmprestimos();
        } catch (error) {
            setErro(error.response?.data?.mensagem ?? "Não foi possível cancelar a solicitação.");
        }
    };

    /* contagens para os cards */
    const counts = useMemo(() => ({
        Ativos:      emprestimos.filter(e => e.status === "Ativo").length,
        Solicitados: emprestimos.filter(e => e.status === "Solicitado").length,
        Atrasados:   emprestimos.filter(e => e.status === "Atrasado").length,
        Devolvidos:  emprestimos.filter(e => e.status === "Devolvido").length,
        Cancelados:  emprestimos.filter(e => e.status === "Cancelado").length,
    }), [emprestimos]);

    /* filtragem */
    const filtrados = useMemo(() => {
        return emprestimos.filter(e => {
            const matchStatus = statusFiltro === "Todos" || e.status === statusFiltro;
            const matchBusca  = e.livro.toLowerCase().includes(busca.toLowerCase());
            return matchStatus && matchBusca;
        });
    }, [emprestimos, statusFiltro, busca]);

    /* linhas da página atual */
    const paginados = filtrados.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

    const handleChangePage = (_, newPage) => setPage(newPage);

    const handleChangeRowsPerPage = (e) => {
        setRowsPerPage(parseInt(e.target.value, 10));
        setPage(0);
    };

    const handleFiltrar = () => setPage(0);

    return (
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", minHeight: "100vh", bgcolor: "#fff", mt: 0 }}>
            <Header />

            <PageContent>
                <div className="emprestimos-page">

                    {/* ── Topo ── */}
                    <div className="emprestimos-topbar">
                        <h1 className="emprestimos-titulo">Meus Empréstimos</h1>
                        <Button
                            variant="contained"
                            startIcon={<AddIcon />}
                            component={Link}
                            to="/solicitacao-emprestimo"
                            sx={{ bgcolor: "#37228B", borderRadius: "8px", fontWeight: 600, fontSize: 14, px: 3, py: 1, textTransform: "none", "&:hover": { bgcolor: "#2a1870" } }}
                        >
                            Novo Pedido
                        </Button>
                    </div>

                    <Divider sx={{ borderColor: "#F5A623", borderBottomWidth: 2, mb: 3 }} />

                    {resumoVagas && (
                        <Alert severity={resumoVagas.vagas === 0 ? "warning" : "info"} sx={{ mb: 2 }}>
                            {formatarResumoVagas(resumoVagas.quantidade, resumoVagas.limite)}
                        </Alert>
                    )}

                    {sucesso && (
                        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSucesso("")}>
                            {sucesso}
                        </Alert>
                    )}

                    {/* ── Cards de estatísticas ── */}

                    <div className="emprestimos-stats-wrapper">
                        <div className="emprestimos-stats">
                            <StatCard label="Ativos" count={counts.Ativos} icon={<MenuBookIcon sx={{ color: "#37228B", fontSize: 28 }} />} />
                            <StatCard label="Solicitados" count={counts.Solicitados} icon={<PendingActionsIcon sx={{ color: "#37228B", fontSize: 28 }} />} />
                            <StatCard label="Atrasados" count={counts.Atrasados} icon={<WarningAmberIcon sx={{ color: "#c62828", fontSize: 28 }} />} />
                            <StatCard label="Devolvidos" count={counts.Devolvidos} icon={<CheckCircleIcon sx={{ color: "#37228B", fontSize: 28 }} />} />
                            <StatCard label="Cancelados" count={counts.Cancelados} icon={<CancelIcon sx={{ color: "#555", fontSize: 28 }} />} />
                        </div>

                        {/* IMAGEM */}
                        <img src={Girlreading} alt="Ilustração leitura" className="emprestimos-img" />
                    </div>

                    <Divider sx={{ borderColor: "#F5A623", borderBottomWidth: 2, mb: 3 }} />

                    {/* ── Barra de filtros ── */}
                    <div className="emprestimos-filters">
                        <FormControl size="small">
                            <Select value={statusFiltro} onChange={e => { setStatusFiltro(e.target.value); setPage(0); }} sx={selectSx}>
                                {STATUS_OPTIONS.map(s => (
                                    <MenuItem key={s} value={s}>{s === "Todos" ? "Status" : s}</MenuItem>
                                ))}
                            </Select>
                        </FormControl>

                        <div className="filter-search-wrapper">
                            <OutlinedInput
                                value={busca}
                                onChange={e => { setBusca(e.target.value); setPage(0); }}
                                placeholder="Buscar por livro..."
                                size="small"
                                fullWidth
                                endAdornment={<InputAdornment position="end"><SearchIcon sx={{ color: "#555" }} /></InputAdornment>}
                                sx={{ borderRadius: "8px", bgcolor: "#fff", fontSize: 14, height: 40 }}
                            />
                        </div>

                        <Button
                            variant="contained"
                            startIcon={<FilterAltIcon />}
                            onClick={handleFiltrar}
                            sx={{ bgcolor: "#37228B", borderRadius: "8px", fontWeight: 600, fontSize: 14, px: 3, height: 40, textTransform: "none", flexShrink: 0, "&:hover": { bgcolor: "#2a1870" } }}
                        >
                            Filtrar
                        </Button>
                    </div>

                    {/* ── Tabela ── */}
                    <div className="emprestimos-table-wrapper">
                        <TableContainer>
                            <Table aria-label="tabela de empréstimos">

                                {/* CABEÇALHO */}
                                <TableHead>
                                    <TableRow>
                                        <TableCell>Código</TableCell>
                                        <TableCell>Livro / Exemplar</TableCell>
                                        <TableCell>Pedido</TableCell>
                                        <TableCell>Início</TableCell>
                                        <TableCell>Devolução Prevista</TableCell>
                                        <TableCell>Status</TableCell>
                                        <TableCell />
                                    </TableRow>
                                </TableHead>

                                {/* CORPO */}
                                <TableBody>
                                    {carregando ? (
                                        <TableRow>
                                            <TableCell colSpan={7} align="center" sx={{ py: 4, color: "#888" }}>
                                                Carregando empréstimos...
                                            </TableCell>
                                        </TableRow>
                                    ) : erro ? (
                                        <TableRow>
                                            <TableCell colSpan={7} align="center" sx={{ py: 4, color: "#c62828" }}>
                                                {erro}
                                            </TableCell>
                                        </TableRow>
                                    ) : paginados.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={7} align="center" sx={{ py: 4, color: "#888" }}>
                                                Nenhum empréstimo encontrado.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        paginados.map((row) => (
                                            <TableRow key={row.id}>
                                                <TableCell><em>{row.codigo}</em></TableCell>

                                                <TableCell>
                                                    <div className="livro-cell">
                                                        <CapaEmprestimo key={row.capa ?? "sem-capa"} src={row.capa} titulo={row.livro} />
                                                        <div className="livro-cell-info">
                                                            <span className="livro-cell-nome">{row.livro}</span>
                                                            <span className="livro-cell-autor">
                                                                {row.autor}
                                                                {row.exemplarId ? ` • Exemplar #${row.exemplarId}` : ""}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </TableCell>

                                                <TableCell><em>{row.dataPedido}</em></TableCell>
                                                <TableCell><em>{row.dataInicio}</em></TableCell>
                                                <TableCell><em>{row.devolucaoPrevista}</em></TableCell>

                                                <TableCell>
                                                    <StatusBadge status={row.status} />
                                                </TableCell>

                                                <TableCell>
                                                    <div className="acoes-cell">
                                                        {row.podeCancelar && (
                                                            <Button
                                                                variant="outlined"
                                                                size="small"
                                                                startIcon={<CloseIcon />}
                                                                onClick={() => cancelar(row.id)}
                                                                sx={actionBtnSx}
                                                            >
                                                                Cancelar
                                                            </Button>
                                                        )}
                                                        {row.status === "Atrasado" && (
                                                            <Tooltip title="Renovação disponível após definição das regras pela biblioteca">
                                                                <span>
                                                                    <Button
                                                                        variant="outlined"
                                                                        size="small"
                                                                        startIcon={<AutorenewIcon />}
                                                                        disabled
                                                                        sx={actionBtnSx}
                                                                    >
                                                                        Renovar
                                                                    </Button>
                                                                </span>
                                                            </Tooltip>
                                                        )}
                                                        <Button
                                                            variant="outlined"
                                                            size="small"
                                                            startIcon={<ZoomInIcon />}
                                                            onClick={() => setDetalheSelecionado(row)}
                                                            sx={actionBtnSx}
                                                        >
                                                            Detalhes
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>

                                {/* RODAPÉ — TableFooter com TablePagination dentro */}
                                <TableFooter>
                                    <TableRow>
                                        <TablePagination
                                            rowsPerPageOptions={[5, 10, 25]}
                                            colSpan={7}
                                            count={filtrados.length}
                                            rowsPerPage={rowsPerPage}
                                            page={page}
                                            onPageChange={handleChangePage}
                                            onRowsPerPageChange={handleChangeRowsPerPage}
                                            labelRowsPerPage="Linhas por página:"
                                            labelDisplayedRows={({ from, to, count }) =>
                                                `${from}–${to} de ${count !== -1 ? count : `mais de ${to}`}`
                                            }
                                        />
                                    </TableRow>
                                </TableFooter>

                            </Table>
                        </TableContainer>
                    </div>

                </div>
            </PageContent>

            <Dialog
                open={Boolean(detalheSelecionado)}
                onClose={() => setDetalheSelecionado(null)}
                maxWidth="xs"
                fullWidth
            >
                <DialogTitle>Detalhes do empréstimo</DialogTitle>
                <DialogContent dividers>
                    {detalheSelecionado && (
                        <Stack spacing={1.2}>
                            <Typography variant="body2"><strong>Código:</strong> {detalheSelecionado.codigo}</Typography>
                            <Typography variant="body2"><strong>Livro:</strong> {detalheSelecionado.livro}</Typography>
                            {detalheSelecionado.autor && (
                                <Typography variant="body2"><strong>Autor:</strong> {detalheSelecionado.autor}</Typography>
                            )}
                            <Typography variant="body2">
                                <strong>Exemplar:</strong>{" "}
                                {detalheSelecionado.exemplarId ? `#${detalheSelecionado.exemplarId}` : "Não vinculado"}
                                {detalheSelecionado.secaoExemplar ? ` (${detalheSelecionado.secaoExemplar})` : ""}
                            </Typography>
                            <Typography variant="body2"><strong>Modalidade:</strong> {detalheSelecionado.tipoRetirada}</Typography>
                            <Typography variant="body2"><strong>Status:</strong> {detalheSelecionado.status}</Typography>
                            <Typography variant="body2"><strong>Data da solicitação:</strong> {detalheSelecionado.dataPedido}</Typography>
                            <Typography variant="body2"><strong>Data de início:</strong> {detalheSelecionado.dataInicio}</Typography>
                            <Typography variant="body2"><strong>Previsão de devolução:</strong> {detalheSelecionado.devolucaoPrevista}</Typography>
                            <Typography variant="body2"><strong>Data de devolução:</strong> {detalheSelecionado.dataDevolucao}</Typography>
                            <Typography variant="body2"><strong>Data de cancelamento:</strong> {detalheSelecionado.dataCancelamento}</Typography>
                        </Stack>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setDetalheSelecionado(null)}>Fechar</Button>
                </DialogActions>
            </Dialog>

            <Footer />
        </Box>
    );
}
