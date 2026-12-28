import { Component, OnInit, signal } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { toSignal } from "@angular/core/rxjs-interop";
import { firstValueFrom } from "rxjs";
import { map } from "rxjs/operators";
import { LojaDataSource } from "../../../data/loja.data.source";

const OPCOES = [
    { valor: 'padrao', rotulo: 'Destaques' },
    { valor: 'nome', rotulo: 'Nome (A–Z)' },
    { valor: 'menor_preco', rotulo: 'Menor preço' },
    { valor: 'maior_preco', rotulo: 'Maior preço' },
    { valor: 'lancamento', rotulo: 'Lançamentos' },
];

// A escolha do visitante fica em `?ordem=` (sobrevive ao "voltar"); sem ela, vale o padrão da loja,
// que o backend aplica sozinho. Quem usa o componente recarrega a lista ao ver o query param mudar.
@Component({
    selector: 'loja-ordenacao',
    standalone: true,
    template: `
        <label class="ordenacao">
            Ordenar por
            <select (change)="mudar($any($event.target).value)">
                @for (opcao of opcoes; track opcao.valor) {
                <option [value]="opcao.valor" [selected]="opcao.valor === (escolhida() ?? padraoDaLoja())">{{ opcao.rotulo }}</option>
                }
            </select>
        </label>
    `,
    styles: `
        .ordenacao { display: flex; align-items: center; justify-content: flex-end; gap: 8px; margin-bottom: 16px; font-size: 14px; }
        .ordenacao select { padding: 8px 10px; border: 1px solid #ccc; border-radius: 8px; background: transparent; font: inherit; }
    `,
})
export class OrdenacaoComponent implements OnInit {
    readonly opcoes = OPCOES;
    padraoDaLoja = signal('padrao');
    escolhida;

    constructor(private route: ActivatedRoute, private router: Router, private lojaDataSource: LojaDataSource) {
        this.escolhida = toSignal(this.route.queryParamMap.pipe(map((p) => p.get('ordem'))));
    }

    async ngOnInit(): Promise<void> {
        const branding = await firstValueFrom(this.lojaDataSource.branding()).catch(() => null);
        this.padraoDaLoja.set(branding?.ordenacaoPadrao ?? 'padrao');
    }

    mudar(ordem: string): void {
        void this.router.navigate([], { relativeTo: this.route, queryParams: { ordem }, queryParamsHandling: 'merge' });
    }
}
