import { CanMatchFn, Route, Routes, UrlSegment, Router } from '@angular/router';
import { AcoesComponent } from '../modules/acoes/acoes.component';
import { LoginComponent } from '../modules/autenticacao/login/login.component';
import { CadastroComponent } from '../modules/autenticacao/cadastro/cadastro.component';
import { EmailComponent } from '../modules/autenticacao/login/etapas/email/email.component';
import { LoginSenhaComponent } from '../modules/autenticacao/login/etapas/senha/senha.component';
import { NomeComponent } from '../modules/autenticacao/cadastro/etapas/nome/nome.component';
import { InformacoesBasicasComponent } from '../modules/autenticacao/cadastro/etapas/informacoes_basicas/informacoes.basicas.component';
import { InformacoesContatoComponent } from '../modules/autenticacao/cadastro/etapas/informacoes_contato/informacoes.contato.component';
import { SenhaComponent } from '../modules/autenticacao/cadastro/etapas/senha/senha.component';
import { FimComponent } from '../modules/autenticacao/cadastro/etapas/fim/fim.component';
import { PontosComponent } from '../modules/fidelizacao/pontos/pages/pontos/pontos.component';
import { PagamentoStatusComponent } from '../modules/pagamento/presentation/pagamento_status/pagamento.status.component';
import { ProdutosComponent } from '../modules/produtos/presentation/produtos_page/produtos.component';
import { ProdutoComponent } from '../modules/produtos/presentation/produto_page/produto.component';
import { RenderMode } from '@angular/ssr';
import { PagamentosComponent } from '../modules/pagamento/presentation/pagamentos/pagamentos.component';
import { PagamentoComponent } from '../modules/pagamento/presentation/pagamento/pagamento.component';
import { RecuperarSenhaComponent } from '../modules/autenticacao/login/recuperar_senha/recuperar.senha.component';
import { MudarSenhaComponent } from '../modules/autenticacao/login/mudar_senha/mudar.senha.component';
import { EmailPendenteComponent } from '../modules/autenticacao/login/email_pendente/email.pendente.component';
import { AutenticacaoService } from '../modules/autenticacao/services/autenticacao.service';
import { inject } from '@angular/core';
import { RegulamentoComponent } from '../modules/fidelizacao/pontos/pages/regulamento/regulamento.component';
import { ReferenciaComponent } from '../modules/referencias/pages/referencia/referencia.component';
import { LojaHomePage } from '../modules/loja/presentation/pages/loja_home/loja.home.page';
import { LojaReferenciaPage } from '../modules/loja/presentation/pages/loja_referencia/loja.referencia.page';
import { LojaCategoriaPage } from '../modules/loja/presentation/pages/loja_categoria/loja.categoria.page';
import { LojaListaPage } from '../modules/loja/presentation/pages/loja_lista/loja.lista.page';
import { CarrinhoPage } from '../modules/carrinho/presentation/pages/carrinho/carrinho.page';
import { CheckoutPage } from '../modules/checkout/presentation/pages/checkout/checkout.page';


export const autenticacaoGuard: CanMatchFn = (route: Route, segments: UrlSegment[]) => {
    const authService = inject(AutenticacaoService);
    const router = inject(Router);

    const estaAutenticado = authService.estaAutenticado();
    if (!estaAutenticado) {
        const path = '/' + segments.map(s => s.path).join('/');
        // Segments não carregam query params (ex: ?token=... do link de verificação de e-mail);
        // eles vêm da URL sendo navegada, disponível em getCurrentNavigation().
        const queryParams = router.getCurrentNavigation()?.extractedUrl.queryParams;
        const query = queryParams && Object.keys(queryParams).length
            ? '?' + new URLSearchParams(queryParams as Record<string, string>).toString()
            : '';
        router.navigate(['/login'], { queryParams: { returnUrl: path + query } });
        return false;
    }
    return true;
};

export const routes: Routes = [

    { path: 'acoes', component: AcoesComponent, },
    {
        path: 'login', component: LoginComponent, children: [

            {
                path: '', component: EmailComponent,
            },

            {
                path: 'stepSenha', component: LoginSenhaComponent,
            },
            {
                path: 'recuperarSenha', component: RecuperarSenhaComponent,
            }
        ]
    },
    {
        path: 'mudarSenha', component: MudarSenhaComponent,
    },
    {
        // Destino pós-login quando a conta ainda não confirmou o e-mail de cadastro.
        path: 'email-pendente', component: EmailPendenteComponent,
        canMatch: [autenticacaoGuard]
    },
    {
        path: 'home', component: PontosComponent,
        canMatch: [autenticacaoGuard]

    },
    {
        path: 'regulamento', component: RegulamentoComponent,
    },
    {
        path: 'cadastro', component: CadastroComponent,
        children: [
            {
                path: '', component: NomeComponent,

            },
            {
                path: 'infoBasicas', component: InformacoesBasicasComponent,
            },
            {
                path: 'infoContato', component: InformacoesContatoComponent,
            },
            {
                path: 'senha', component: SenhaComponent,
            },
            {
                path: 'fim', component: FimComponent,
            },

        ]
    },
    { path: '', redirectTo: 'loja', pathMatch: 'full' },

    {
        // Público -- é o retorno do gateway de pagamento avulso E do checkout novo (guest ou
        // logado), então não pode exigir sessão.
        path: 'pagamento', component: PagamentoStatusComponent,
    },
    {
        path: 'loja', component: LojaHomePage,
    },
    {
        path: 'loja/referencia/:id', component: LojaReferenciaPage,
    },
    {
        path: 'loja/categoria/:id', component: LojaCategoriaPage,
    },
    {
        // "Ver tudo" das vitrines e destino dos itens do menu (lista do catálogo da vitrine).
        path: 'loja/lista/:id', component: LojaListaPage,
    },
    {
        // Página de links da loja (bio do Instagram) -- público; botões vêm do admin.
        path: 'links',
        loadComponent: () => import('../modules/links/presentation/pages/links/links.page').then(m => m.LinksPage),
    },
    {
        path: 'carrinho', component: CarrinhoPage,
    },
    {
        path: 'checkout', component: CheckoutPage,
    },
    {
        path: 'produtos', component: ProdutosComponent,

    },
    {
        path: 'produto/:referencia', component: ProdutoComponent,

    },
    {
        path: 'referencias/:referencia', component: ReferenciaComponent,
    },
    {
        path: 'referencia/:referencia', component: ReferenciaComponent,
    },
    {
        path: 'pagamentoAvulso', component: PagamentoStatusComponent,
    },
    {
        path: 'pagamentos', component: PagamentosComponent,
        canMatch: [autenticacaoGuard]
    },
    {
        path: 'pagamento/:orderNsu', component: PagamentoComponent,
        canMatch: [autenticacaoGuard]
    },
    {
        // ANTES de 'pedidos' (lista) propositalmente -- autenticacaoGuard (canMatch) da lista
        // recebe TODOS os segmentos restantes da URL, não só os dela. Pra '/pedidos/25', se 'pedidos'
        // fosse tentada primeiro, o guard já dispararia router.navigate(['/login']) como efeito
        // colateral antes do Angular sequer tentar esta rota (mais específica, sem canMatch,
        // acessível sem login via link com token -- ver PedidoDetalhePage, que decide internamente
        // entre busca autenticada e pública via ?token=).
        path: 'pedidos/:id',
        loadComponent: () => import('../modules/pedidos/presentation/pages/pedido_detalhe/pedido.detalhe.page').then(m => m.PedidoDetalhePage),
    },
    {
        // Lazy: só carrega o bundle de pedidos quando o cliente acessa, mantém o initial bundle
        // dentro do budget do build.
        path: 'pedidos',
        loadComponent: () => import('../modules/pedidos/presentation/pages/pedidos/pedidos.page').then(m => m.PedidosPage),
        canMatch: [autenticacaoGuard]
    },
    {
        // Link do e-mail de verificação de cadastro (urlVerificacaoEmail na Configuração SMTP)
        // aponta pra cá com ?token=. Endpoint exige sessão -- se não estiver logado, o guard
        // manda pro login e traz de volta com o token preservado (ver comentário no guard acima).
        path: 'verificar-email',
        loadComponent: () => import('../modules/autenticacao/verificar_email/verificar.email.component').then(m => m.VerificarEmailComponent),
        canMatch: [autenticacaoGuard]
    },
    {
        // Curadoria de produtos que um funcionário monta e compartilha por link (WhatsApp etc) --
        // público, sem login, hash opaco em vez de ID sequencial (defesa contra enumeração).
        path: 'lista/:hash',
        loadComponent: () => import('../modules/lista-personalizada/presentation/pages/lista_personalizada/lista.personalizada.page').then(m => m.ListaPersonalizadaPage),
    },


];

