import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Input, OnInit, Output, inject, signal } from "@angular/core";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { NgxMaskDirective, provideNgxMask } from "ngx-mask";
import { normalizarTelefoneBr, telefoneBrValidator } from "../../telefone-br";

export interface ContatoCliente {
    nome: string;
    email: string;
    telefone: string;
    telefoneValido: boolean;
}

// Quem usa decide de onde vêm os dados (conta logada, link do pedido com token...).
export interface FonteContato {
    carregar(): Promise<ContatoCliente>;
    salvar(dados: { nome: string; email: string; telefone: string }): Promise<ContatoCliente>;
}

// "Confira seus dados" antes de pagar: o telefone é para onde a InfinityPay envia o código de confirmação -- cadastro velho,
// sem o 9 ou vazio e o código nunca chega. Mostra o que está salvo e deixa corrigir ali mesmo; `confirmadoChange` só
// emite true com telefone/e-mail válidos e fora do modo de edição.
@Component({
    selector: 'pof-confirmar-contato',
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, NgxMaskDirective],
    providers: [provideNgxMask()],
    template: `
        @if (carregando()) {
            <p class="checkout-aviso">Carregando seus dados...</p>
        } @else if (!editando() && contato()) {
            @let c = contato()!;
            <dl class="contato-resumo">
                <div><dt>Nome</dt><dd>{{ c.nome }}</dd></div>
                <div><dt>E-mail</dt><dd>{{ c.email }}</dd></div>
                <div><dt>Telefone (código de confirmação do pagamento)</dt><dd>{{ c.telefone || 'não informado' }}</dd></div>
            </dl>
            <button type="button" class="opcao" (click)="editar()">Corrigir meus dados</button>
        } @else {
            @if (aviso()) { <p class="checkout-aviso">{{ aviso() }}</p> }
            <form [formGroup]="form" class="checkout-form">
                <div class="pof-field"><label>Nome</label><input formControlName="nome"></div>
                <div class="pof-field"><label>E-mail</label><input type="email" formControlName="email"></div>
                <div class="pof-field">
                    <label>Telefone com DDD</label>
                    <input mask="(00) 00000-0000" inputmode="numeric" formControlName="telefone" placeholder="(86) 99999-0000">
                    <small>O código de confirmação do pagamento chega por SMS neste número.</small>
                </div>
            </form>
            @if (erro()) { <p class="checkout-aviso">{{ erro() }}</p> }
            <button type="button" class="opcao ativo" [disabled]="salvando() || form.invalid" (click)="salvar()">
                {{ salvando() ? 'Salvando...' : 'Salvar e continuar' }}
            </button>
        }
    `,
})
export class ConfirmarContatoComponent implements OnInit {
    @Input({ required: true }) fonte!: FonteContato;
    @Output() confirmadoChange = new EventEmitter<boolean>();

    carregando = signal(true);
    editando = signal(false);
    salvando = signal(false);
    erro = signal('');
    aviso = signal('');
    contato = signal<ContatoCliente | null>(null);

    private fb = inject(FormBuilder);

    form = this.fb.group({
        nome: ['', Validators.required],
        email: ['', [Validators.required, Validators.email]],
        telefone: ['', [Validators.required, telefoneBrValidator]],
    });

    async ngOnInit() {
        try {
            this.aplicar(await this.fonte.carregar());
        } catch {
            this.erro.set('Não foi possível carregar seus dados. Tente novamente.');
            this.editando.set(true);
            this.confirmadoChange.emit(false);
        } finally {
            this.carregando.set(false);
        }
    }

    editar(aviso = '') {
        this.editando.set(true);
        this.aviso.set(aviso);
        this.confirmadoChange.emit(false);
    }

    async salvar() {
        if (this.form.invalid) return;
        this.salvando.set(true);
        this.erro.set('');
        try {
            this.aplicar(await this.fonte.salvar(this.form.getRawValue() as { nome: string; email: string; telefone: string }));
        } catch (e: any) {
            this.erro.set(e?.error?.message?.toString?.() ?? 'Não foi possível salvar. Confira os dados.');
        } finally {
            this.salvando.set(false);
        }
    }

    private aplicar(c: ContatoCliente) {
        this.contato.set(c);
        this.form.patchValue({ nome: c.nome, email: c.email, telefone: c.telefone });
        const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email ?? '');
        const ok = c.telefoneValido && !!normalizarTelefoneBr(c.telefone) && emailOk;
        this.editando.set(!ok);
        this.aviso.set(ok ? '' : !c.telefoneValido
            ? 'Seu telefone está ausente ou fora do padrão. Sem ele o código de confirmação do pagamento não chega: informe DDD + número.'
            : 'Seu cadastro precisa de um e-mail válido para gerar o pagamento.');
        this.confirmadoChange.emit(ok);
    }
}
