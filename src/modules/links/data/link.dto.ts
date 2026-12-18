// Shape de `GET /e-commerce/:id/links/publico` (apollo-api, EcommerceLinkService.findPublico).
export interface LinkDto {
    titulo: string;
    /** http(s)://, mailto:, tel: ou caminho interno do site iniciado por "/". */
    url: string;
    /** Chave de `ICONES_LINK`; null/desconhecida cai no ícone genérico "link". */
    icone: string | null;
}
