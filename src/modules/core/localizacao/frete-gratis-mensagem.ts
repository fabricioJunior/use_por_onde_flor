export interface AnuncioFreteGratis {
    ativo: boolean;
    modo: 'valor_fixo' | 'percentual_frete' | null;
    valorMinimo: number | null;
    freteReferencia: number | null;
    percentual: number | null;
    regiao: { cep: string | null; uf: string | null; cidade: string | null };
    motivo: string | null;
}

const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Texto do aviso; `subtotal` só no carrinho/checkout. null = não mostrar nada. */
export function mensagemFreteGratis(a: AnuncioFreteGratis | null, subtotal?: number): string | null {
    if (!a?.ativo || a.valorMinimo == null || a.valorMinimo <= 0) {
        return null;
    }
    if (subtotal != null && subtotal > 0) {
        return subtotal >= a.valorMinimo
            ? 'Você tem frete grátis!'
            : `Faltam ${moeda(a.valorMinimo - subtotal)} para frete grátis`;
    }
    const { cidade, uf } = a.regiao;
    const onde = cidade && uf ? ` em ${cidade}/${uf}` : uf ? ` em ${uf}` : '';
    return `Frete grátis para compras a partir de ${moeda(a.valorMinimo)}${onde}`;
}
