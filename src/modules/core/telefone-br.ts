// Mesma regra do apollo-api (commons/telefone-br.ts): é o número para onde a InfinityPay manda o código de confirmação.
const DDDS = new Set('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(' '));

/** Devolve DDD + número (10 fixo / 11 celular com o 9) ou null se não for um telefone do Brasil utilizável. */
export function normalizarTelefoneBr(bruto?: string | null): string | null {
    let d = (bruto ?? '').replace(/\D/g, '').replace(/^0+/, '');
    if (!d) return null;
    if (d.length >= 12) {
        if (!d.startsWith('55')) return null;
        d = d.slice(2);
    }
    if (d.length === 10 && /^[6-9]/.test(d.slice(2))) d = d.slice(0, 2) + '9' + d.slice(2);
    if (d.length !== 10 && d.length !== 11) return null;
    if (!DDDS.has(d.slice(0, 2))) return null;
    if (d.length === 11 ? d[2] !== '9' : !/^[2-5]/.test(d[2])) return null;
    return d;
}

export function telefoneBrValidator(control: { value: string }) {
    if (!control.value) return null;
    return normalizarTelefoneBr(control.value) ? null : { telefoneInvalido: true };
}
