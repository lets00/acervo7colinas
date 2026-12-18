export const LIMITE_EMPRESTIMOS_ATIVOS = 3;

// Prazo padrão de 14 dias corridos a partir da confirmação de entrega/retirada.
export const PRAZO_EMPRESTIMO_DIAS = Number(process.env.PRAZO_EMPRESTIMO_DIAS || 14);

export const STATUS_ATIVOS = ['SOLICITADO', 'EM_ANDAMENTO'];
export const STATUS_ENCERRADOS = ['DEVOLVIDO', 'CANCELADO'];
export const TODOS_STATUS = [...STATUS_ATIVOS, ...STATUS_ENCERRADOS];

export function dataDeHoje() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

export function adicionarDias(dataIso, dias) {
    const [ano, mes, dia] = String(dataIso).split('-').map(Number);
    const data = new Date(Date.UTC(ano, mes - 1, dia));
    data.setUTCDate(data.getUTCDate() + dias);
    return data.toISOString().slice(0, 10);
}
