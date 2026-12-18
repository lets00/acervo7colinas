import React from "react";
import "./App.css";

import { BrowserRouter, Routes, Route } from "react-router-dom";
import { createTheme, ThemeProvider, Box } from "@mui/material";

import Home from "./pages/jsx/Home.jsx";
import InformacaoLivro from "./pages/jsx/informacaoLivro.jsx";
import CadastroEntregadores from "./pages/jsx/CadastroEntregadores.jsx";
import CadastroLivros from "./pages/jsx/CadastroLivros.jsx";
import CadastroFuncionarios from "./pages/jsx/CadastroFuncionarios.jsx";
import CadastroUsuarios from "./pages/jsx/CadastroUsuarios.jsx";
import Login from "./pages/jsx/Login.jsx";
import EsqueciSenha from "./pages/jsx/EsqueciSenha.jsx";
import EnviadoEmail from "./pages/jsx/EnviadoEmail.jsx";
import GerarSenha from "./pages/jsx/GerarSenha.jsx";
import SenhaAlterada from "./pages/jsx/SenhaAlterada.jsx"
import Dashboard from "./pages/jsx/dashboard.jsx";
import MeusEmprestimos from "./pages/jsx/MeusEmprestimos.jsx";
import LivrosSalvos from "./pages/jsx/LivrosSalvos.jsx";
import NossoAcervo from "./pages/jsx/NossoAcervo.jsx";
import FuncionariosSalvos from "./pages/jsx/FuncionariosSalvos.jsx";
import UsuariosSalvos from "./pages/jsx/UsuariosSalvos.jsx";
import EntregadoresSalvos from "./pages/jsx/EntregadoresSalvos.jsx";
import EditarLivros from "./pages/jsx/EditarLivros.jsx";
import PerfilUsuario from "./pages/jsx/PerfilUsuario.jsx";
import SolicitacaoListaEmprestimo from "./pages/jsx/SolicitacaoListaEmprestimo.jsx";
import DetalhesSolicitacaoEmprestimo from "./pages/jsx/DetalhesSolicitacaoEmprestimo.jsx";
import GerenciamentoEntregas from "./pages/jsx/GerenciamentoEntregas.jsx"
import GestaoEmprestimos from "./pages/jsx/GestaoEmprestimos.jsx";

import ProtectedRoute from "./components/jsx/ProtectedRoute.jsx";
import { EmprestimoProvider } from "./context/EmprestimoContext.jsx";

const theme = createTheme();

function App() {
  return (
    <ThemeProvider theme={theme}>
      <EmprestimoProvider>
      <BrowserRouter>
        <Box className="app-layout">
          <Routes>
            {/* 🔓 Rotas Públicas */}
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/esqueci-senha" element={<EsqueciSenha />} />
            <Route path="/enviado-email" element={<EnviadoEmail />} />
            <Route path="/gerar-senha" element={<GerarSenha />} />
            <Route path="/senha-alterada" element={<SenhaAlterada />} />
            <Route path="/livro/:id" element={<InformacaoLivro />} />
            <Route path="/solicitacao-emprestimo" element={<SolicitacaoListaEmprestimo />} />
            <Route path="/solicitacao-emprestimo/detalhes" element={<DetalhesSolicitacaoEmprestimo />} />
            <Route path="/usuarios" element={<CadastroUsuarios />} />
            <Route path="/perfil" element={<PerfilUsuario />} />
            <Route path="/acervo" element={<NossoAcervo />} />
            <Route path="/entregadores" element={<CadastroEntregadores />} />



            {/* 👤 Rotas do Usuário (e superiores) */}

            <Route path="/meus-emprestimos" element={<ProtectedRoute allowedRoles={['usuario']}><MeusEmprestimos /></ProtectedRoute>} />
            <Route path="/dashboard" element={<ProtectedRoute allowedRoles={['usuario']}><Dashboard /></ProtectedRoute>} />
            <Route path="/entregas" element={<ProtectedRoute allowedRoles={['admin', 'funcionario']}><GerenciamentoEntregas /></ProtectedRoute>} />
            <Route path="/gestao-emprestimos" element={<ProtectedRoute allowedRoles={['admin', 'funcionario']}><GestaoEmprestimos /></ProtectedRoute>} />

            {/* 🔧 Rotas de Funcionário/Admin */}
            <Route path="/livros" element={<ProtectedRoute allowedRoles={['admin', 'funcionario']}><CadastroLivros /></ProtectedRoute>} />
            <Route path="/livros/editar/:id" element={<ProtectedRoute allowedRoles={['admin', 'funcionario']}><EditarLivros /></ProtectedRoute>} />
            <Route path="/livros-salvos" element={<ProtectedRoute allowedRoles={['admin', 'funcionario']}><LivrosSalvos /></ProtectedRoute>} />

            {/* 🔴 Rotas Exclusivas do Admin */}
            <Route path="/funcionarios" element={<ProtectedRoute allowedRoles={['admin']}><CadastroFuncionarios /></ProtectedRoute>} />
            <Route path="/funcionarios-salvos" element={<ProtectedRoute allowedRoles={['admin']}><FuncionariosSalvos /></ProtectedRoute>} />
            <Route path="/entragadores-salvos" element={<ProtectedRoute allowedRoles={['admin']}><EntregadoresSalvos /></ProtectedRoute>} />
            <Route path="/usuarios-salvos" element={<ProtectedRoute allowedRoles={['admin']}><UsuariosSalvos /></ProtectedRoute>} />
          </Routes>

        </Box>
      </BrowserRouter>
      </EmprestimoProvider>

    </ThemeProvider>
  );
}

export default App;
