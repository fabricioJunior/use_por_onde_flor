import { Component } from "@angular/core";
import { FilledButtonComponent } from "../../../../core/common_components/filled.button.component";
import { Router } from "@angular/router";
import { CadastroComponent } from "../../cadastro.component";


@Component({
    selector: 'fim-cadastro',
    templateUrl: './fim.component.html',
    styleUrl: './fim.component.scss',
    imports: [FilledButtonComponent],
})
export class FimComponent {
    // Vem do passo da senha via router state (some ao recarregar a página: aí o aviso fica genérico).
    private readonly estado = typeof history !== 'undefined' ? history.state : null;
    readonly email: string | null = this.estado?.email ?? null;
    readonly emailEnviado: boolean = this.estado?.emailEnviado !== false;

    constructor(private router: Router, private cadastroComponent: CadastroComponent) {

    }

    onAvancarTap() {
        const returnUrl = this.cadastroComponent.returnUrl();
        this.router.navigate(['/login'], returnUrl ? { queryParams: { returnUrl } } : undefined);
    }

}