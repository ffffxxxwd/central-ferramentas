# Formulário do cliente

Para o cliente que não consegue mandar o contrato. Ele preenche o mínimo e os dados
chegam prontos para virar ficha.

São 8 campos obrigatórios: nome, CPF, WhatsApp, e-mail, empreendimento, data da
assinatura, valor pago e forma de pagamento. A chave PIX aparece só para quem
não pagou no cartão. Comprovantes e observações são opcionais. O resto (RG,
endereço, estado civil, bloco, cota) a gente pega depois, no contrato.

Pasta **independente**: não usa nada do resto do site e o resto do site não usa
nada daqui. Dá para publicar sozinha.

## O que tem

| Arquivo | O que é |
|---|---|
| `index.html` | Escolha da empresa (caso você não saiba qual mandar) |
| `gav.html` | Formulário GAV |
| `wam.html` | Formulário WAM |
| `laghetto.html` | Formulário Laghetto |
| `obrigado.html` | Tela de confirmação depois de enviar |
| `css/estilo.css` | Estilo. A cor muda pela classe do `<body>` |
| `js/form.js` | Máscaras, validação e os blocos que aparecem conforme a resposta |
| `netlify.toml` | Publica só esta pasta, sem indexar no Google |

Normalmente você manda o link direto da empresa certa:
`https://seusite.netlify.app/wam`

## Publicar no Netlify

**Jeito rápido (sem git):** abre <https://app.netlify.com/drop> e arrasta a pasta
`formulario-cliente` inteira para a página. Pronto, já está no ar.

**Pelo repositório:** em *Site settings → Build & deploy → Build settings*, põe
`formulario-cliente` em **Base directory** e deixa o resto em branco. É isso que
faz o Netlify ler o `netlify.toml` daqui e publicar só esta pasta.

## Receber as respostas

Os formulários usam o **Netlify Forms** — não tem servidor nem banco, o Netlify
guarda os envios sozinho.

1. No painel do site, aba **Forms**. Os três aparecem depois do primeiro envio:
   `gav-cancelamento`, `wam-cancelamento`, `laghetto-cancelamento`
2. Para receber por e-mail: **Forms → Settings → Form notifications → Add
   notification → Email notification**
3. Os comprovantes que o cliente anexar ficam como link em cada envio

O plano grátis dá 100 envios por mês e 10 MB de anexo por envio.

## Mexer nos campos

Os três formulários são iguais de propósito — só mudam cor, nome da empresa e a
lista de empreendimentos. Se for mudar campo, mude nos três para os envios
continuarem comparáveis.

Pense duas vezes antes de acrescentar campo: cada um a mais é mais gente
desistindo no meio.

- **Campo obrigatório:** `data-obrig` no `input`/`select`
- **Grupo obrigatório** (caixinhas): `data-obrig-grupo="mensagem de erro"` no `.campo`
- **Máscara:** `data-mascara="cpf|telefone|cep|dinheiro"`
- **Trecho que só aparece conforme a resposta:**
  `data-mostra-se="Nome do campo:valor1|valor2"` num elemento `.condicional`

Os `name=` dos campos são o cabeçalho da planilha que o Netlify exporta — se
renomear um, os envios antigos ficam com o nome velho.
