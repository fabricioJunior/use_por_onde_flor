import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { LocalizacaoService } from './localizacao.service';
import { mensagemFreteGratis } from './frete-gratis-mensagem';

// Aviso "Frete grátis a partir de R$ X em UF". Com `subtotal` (carrinho/checkout) vira "Faltam R$ X" /
// "Você tem frete grátis!". Sem localização pede o CEP. Nunca bloqueia a página nem mostra erro.
@Component({
    selector: 'frete-gratis-aviso',
    standalone: true,
    template: `
        @if (texto(); as t) {
        <div class="fg-aviso">
            <span>{{ t }}</span>
            <button type="button" class="fg-link" (click)="editando.set(true)">Trocar CEP</button>
        </div>
        } @else if (loc.precisaCep()) {
        <div class="fg-aviso">
            <button type="button" class="fg-link" (click)="editando.set(true)">Informe seu CEP para ver o frete grátis</button>
        </div>
        }
        @if (editando()) {
        <form class="fg-form" (submit)="$event.preventDefault(); salvar()">
            <input class="fg-input" inputmode="numeric" autocomplete="postal-code" maxlength="9" placeholder="00000-000"
                aria-label="CEP" [value]="digitado()" (input)="digitar($any($event.target).value)" />
            <button type="submit" class="fg-link" [disabled]="digitado().replace('-', '').length !== 8">OK</button>
        </form>
        }
    `,
    styles: [`
        .fg-aviso { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: center;
            padding: 8px 12px; background: #eef1e9; color: #3f4a33; font: var(--text-body-sm); }
        .fg-link { background: none; border: 0; padding: 0; color: inherit; text-decoration: underline; cursor: pointer; font: inherit; }
        .fg-form { display: flex; gap: 8px; justify-content: center; padding: 6px 12px; }
        .fg-input { width: 110px; padding: 4px 8px; border: 1px solid #b9c1ad; border-radius: 4px; font: inherit; }
    `],
})
export class FreteGratisAvisoComponent implements OnInit {
    loc = inject(LocalizacaoService);
    subtotal = input<number | undefined>(undefined);
    editando = signal(false);
    digitado = signal('');
    texto = computed(() => mensagemFreteGratis(this.loc.anuncio(), this.subtotal()));

    ngOnInit(): void {
        void this.loc.iniciar();
    }

    digitar(v: string): void {
        const d = v.replace(/\D/g, '').slice(0, 8);
        this.digitado.set(d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d);
    }

    async salvar(): Promise<void> {
        await this.loc.definirCep(this.digitado());
        this.editando.set(false);
    }
}
