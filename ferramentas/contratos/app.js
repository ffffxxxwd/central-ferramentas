/* ============================================================
   Contratos — fichas dos clientes
   Lê window.CLIENTES (clientes.js) e mostra em cards.
   Edições feitas aqui ficam no navegador (localStorage) e podem
   ser exportadas de volta para o clientes.js.
   ============================================================ */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var STORE = "contratos-v1";

  /* ---------- Ícones (SVG inline, sem emoji) ----------
     Herdam currentColor, então acompanham a cor do botão em qualquer estado. */
  var SVG = {
    pdf: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 13h6M9 17h4"/>',
    novaGuia: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    seta: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'
  };
  function ico(nome) {
    return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SVG[nome] + "</svg>";
  }

  /* ---------- Utilidades ---------- */
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function txt(v) { return (v == null ? "" : String(v)).trim(); }

  // aceita número (1200.5) ou texto ("1.200,50" / "R$ 1.200,50")
  function num(v) {
    if (v === null || v === undefined || v === "") return null;
    if (typeof v === "number") return isFinite(v) ? v : null;
    var s = String(v).replace(/[^\d,.-]/g, "");
    if (s === "") return null;
    if (s.indexOf(",") > -1) s = s.replace(/\./g, "").replace(",", ".");
    var n = parseFloat(s);
    return isFinite(n) ? n : null;
  }
  function moeda(v) {
    var n = num(v);
    if (n === null) return "";
    return n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function rs(v) { var m = moeda(v); return m ? "R$ " + m : ""; }

  function dataBR(v) {
    var s = txt(v);
    if (!s) return "";
    var iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) return iso[3] + "/" + iso[2] + "/" + iso[1];
    return s;
  }
  function hojeISO() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function dataObj(v) {
    var s = txt(v);
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
    return null;
  }
  function fmtData(d) {
    return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear();
  }

  /* ---------- Prazo de 7 dias (arrependimento) ----------
     Conta a partir da data de assinatura: o 7º dia é o último.
     Dentro do prazo o cancelamento é bem mais simples; depois dele
     entram as regras de retenção do contrato. */
  function prazo7(c) {
    var ass = dataObj(c.dataAssinatura);
    if (!ass) return null;
    var limite = new Date(ass.getFullYear(), ass.getMonth(), ass.getDate() + 7);
    var h = new Date();
    var hoje = new Date(h.getFullYear(), h.getMonth(), h.getDate());
    var dias = Math.round((limite - hoje) / 86400000);
    return {
      limite: limite,
      dias: dias,                                    // >0 restantes, 0 vence hoje, <0 vencido
      aberto: dias >= 0,
      desde: Math.round((hoje - ass) / 86400000)     // dias desde a assinatura
    };
  }
  function prazoCurto(p) {
    if (!p) return "";
    if (p.dias > 1) return "Prazo de 7 dias: faltam " + p.dias + " dias";
    if (p.dias === 1) return "Prazo de 7 dias: falta 1 dia";
    if (p.dias === 0) return "Prazo de 7 dias: vence hoje";
    if (p.dias === -1) return "Prazo de 7 dias: venceu ontem";
    return "Prazo de 7 dias: venceu há " + (-p.dias) + " dias";
  }
  function semAcento(s) {
    return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  }

  /* ---------- Valor por extenso (mesma lógica do Termo de Distrato) ---------- */
  var UNI = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove",
    "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
  var DEZ = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
  var CEM = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
  var ESC_S = ["", "mil", "milhão", "bilhão"];
  var ESC_P = ["", "mil", "milhões", "bilhões"];

  function tresDigitos(n) {
    if (n === 100) return "cem";
    var s = "", c = Math.floor(n / 100), r = n % 100;
    if (c > 0) s += CEM[c];
    if (r > 0) {
      if (s) s += " e ";
      if (r < 20) s += UNI[r];
      else { s += DEZ[Math.floor(r / 10)]; if (r % 10 > 0) s += " e " + UNI[r % 10]; }
    }
    return s;
  }
  function inteiroPorExtenso(n) {
    n = Math.floor(n);
    if (n === 0) return "zero";
    var grupos = [], t = n;
    while (t > 0) { grupos.push(t % 1000); t = Math.floor(t / 1000); }
    var partes = [], menor = 0;
    for (var i = grupos.length - 1; i >= 0; i--) {
      var g = grupos[i];
      if (g === 0) continue;
      var s;
      if (i === 1) s = (g === 1) ? "mil" : tresDigitos(g) + " mil";
      else if (i >= 2) s = tresDigitos(g) + " " + (g === 1 ? ESC_S[i] : ESC_P[i]);
      else s = tresDigitos(g);
      partes.push(s); menor = g;
    }
    if (partes.length === 1) return partes[0];
    var ultimo = partes[partes.length - 1];
    var inicio = partes.slice(0, -1).join(" ");
    var usaE = (menor < 100) || (menor % 100 === 0);
    return inicio + (usaE ? " e " : " ") + ultimo;
  }
  function valorPorExtenso(valor) {
    var reais = Math.floor(valor), cent = Math.round((valor - reais) * 100), s = "";
    if (reais > 0) s += inteiroPorExtenso(reais) + (reais === 1 ? " real" : " reais");
    if (cent > 0) { if (s) s += " e "; s += inteiroPorExtenso(cent) + (cent === 1 ? " centavo" : " centavos"); }
    return s || "zero real";
  }

  /* ---------- Persistência (edições locais + servidor) ---------- */
  var STORE_VAZIO = { edits: {}, novos: [], arquivados: {}, pagos: {}, assinados: {}, enviados: {}, confirmados: {}, reembolsos: [] };
  var _servidorOk = false;

  function parseStore(d) {
    if (!d) return Object.assign({}, STORE_VAZIO);
    return {
      edits: d.edits || {}, novos: d.novos || [], arquivados: d.arquivados || {},
      pagos: d.pagos || {}, assinados: d.assinados || {}, enviados: d.enviados || {},
      confirmados: d.confirmados || {}, reembolsos: d.reembolsos || []
    };
  }

  function lerStore() {
    try {
      var raw = localStorage.getItem(STORE);
      if (!raw) return Object.assign({}, STORE_VAZIO);
      return parseStore(JSON.parse(raw));
    } catch (e) { return Object.assign({}, STORE_VAZIO); }
  }

  function gravarStore(d) {
    try { localStorage.setItem(STORE, JSON.stringify(d)); } catch (e) {}
    if (_servidorOk) {
      try {
        fetch("/api/store", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(d)
        }).catch(function () {});
      } catch (e) {}
    }
  }

  var store = lerStore();

  function aplicarDadosServidor(serverData, comEscrita) {
    if (serverData && Object.keys(serverData).length > 0) {
      var merged = parseStore(serverData);
      var localStore = lerStore();
      Object.keys(localStore.arquivados).forEach(function (k) { merged.arquivados[k] = true; });
      Object.keys(localStore.pagos).forEach(function (k) { merged.pagos[k] = true; });
      Object.keys(localStore.assinados).forEach(function (k) { merged.assinados[k] = true; });
      Object.keys(localStore.enviados).forEach(function (k) { merged.enviados[k] = true; });
      Object.keys(localStore.confirmados).forEach(function (k) { merged.confirmados[k] = true; });
      Object.keys(localStore.edits).forEach(function (k) {
        if (!merged.edits[k]) merged.edits[k] = localStore.edits[k];
      });
      store = merged;
      if (comEscrita) gravarStore(store);
      else try { localStorage.setItem(STORE, JSON.stringify(store)); } catch (e) {}
      renderTudo();
    } else if (comEscrita) {
      gravarStore(store);
    }
  }

  (function sincronizarServidor() {
    fetch("/api/store").then(function (r) {
      if (!r.ok) throw new Error();
      return r.json();
    }).then(function (serverData) {
      _servidorOk = true;
      aplicarDadosServidor(serverData, true);
    }).catch(function () {
      _servidorOk = false;
      fetch("store.json?t=" + Date.now()).then(function (r) {
        if (!r.ok) throw new Error();
        return r.json();
      }).then(function (data) {
        aplicarDadosServidor(data, false);
      }).catch(function () {});
    });
  })();

  /* ---------- Empresas atendidas ----------
     Tudo que muda de uma empresa para outra mora aqui: o rótulo exibido,
     a classe de cor no card, quem assume o pagamento no distrato, a pasta
     e a chave da ferramenta de distrato, a pasta do comprovante e o
     WhatsApp do atendimento. Para acrescentar outra empresa, basta mais
     uma entrada — o resto do app lê daqui. GAV é o padrão. */
  var EMPRESAS = {
    GAV: {
      rotulo: "GAV", classe: "",
      pagadora: "GAV Resorts Gestão de Negócios e Participação LTDA",
      logo: "images/logo-gav.png",
      pasta: "termo-distrato", chave: "termo-distrato-v8",
      comprovante: "comprovante-reembolso", whatsapp: "5562976025529"
    },
    WAM: {
      rotulo: "WAM", classe: "wam",
      pagadora: "Wam Hoteis e Resorts S/A",
      logo: "images/logo-wam.png",
      pasta: "termo-distrato-wam", chave: "termo-distrato-wam-v7",
      comprovante: "reembolso-wam", whatsapp: ""
    },
    LAGHETTO: {
      rotulo: "Laghetto", classe: "laghetto",
      pagadora: "Laghetto Hotéis LTDA",
      logo: "images/logo-laghetto.png",
      pasta: "termo-distrato-laghetto", chave: "termo-distrato-laghetto-v1",
      comprovante: "comprovante-reembolso-laghetto", whatsapp: ""
    },
    TAP: {
      rotulo: "TAP", classe: "tap",
      pagadora: "TAP Air Portugal",
      logo: "images/logo-tap.svg",
      pasta: "", chave: "",
      comprovante: "comprovante-reembolso-tap", whatsapp: ""
    },
    AZUL: {
      rotulo: "Azul", classe: "azul",
      pagadora: "Azul Linhas Aereas Brasileiras S.A.",
      logo: "images/logo-azul.svg",
      pasta: "", chave: "",
      comprovante: "comprovante-reembolso-azul", whatsapp: ""
    }
  };
  // aceita a ficha inteira ou só o nome da empresa; desconhecido cai em GAV
  function empresaDe(x) {
    var k = String((x && x.empresa) || x || "").trim().toUpperCase();
    return EMPRESAS[k] || EMPRESAS.GAV;
  }
  /* Selo da empresa: o logo dela mais o nome. Se o arquivo faltar, o
     <img> se esconde sozinho e sobra so o texto, como era antes. */
  function seloEmpresa(x) {
    var e = empresaDe(x);
    var img = e.logo
      ? '<img class="tag__logo" src="' + esc(e.logo) + '" alt="" onerror="this.style.display=\'none\'">'
      : "";
    return img + "<span>" + esc(e.rotulo) + "</span>";
  }

  // " wam" / " laghetto" / "" — o sufixo de classe usado nos cards e tags
  function classeEmpresa(x) {
    var c = empresaDe(x).classe;
    return c ? " " + c : "";
  }

  function normalizar(c) {
    var o = {};
    ["id", "nome", "cpf", "rg", "nacionalidade", "estadoCivil", "empreendimento", "bloco",
     "apartamento", "andar", "cota", "fracao", "localizacao", "empresa", "razaoSocial", "cnpj",
     "formaPagamentoEntrada", "formaReembolso", "dataAssinatura", "telefone", "email", "endereco",
     "pix", "clausulaExtra", "assinaturaEmpresa", "referenciaValor", "observacoes", "notaEnvio", "profissao",
     "modeloDistrato", "emailAbertura", "emailAssunto"].forEach(function (k) {
      o[k] = txt(c[k]);
    });
    ["valorPago", "valorTotal", "corretagem", "sinal", "valorReembolso"].forEach(function (k) { o[k] = c[k]; });
    // dados extras do modelo Laghetto Golden: passam inteiros, sem normalizar campo a campo
    if (c.golden) o.golden = Object.assign({}, c.golden);
    var cj = c.conjuge || {};
    o.conjuge = { nome: txt(cj.nome), cpf: txt(cj.cpf), rg: txt(cj.rg), email: txt(cj.email) };
    o.arquivos = (c.arquivos || []).map(function (a) {
      return { titulo: txt(a.titulo) || "Documento", arquivo: txt(a.arquivo) };
    }).filter(function (a) { return a.arquivo; });
    o.parcelas = (c.parcelas || []).map(function (p) {
      return { tipo: txt(p.tipo), qtd: p.qtd, valor: p.valor, forma: txt(p.forma), vencimento: txt(p.vencimento) };
    });
    o.entradas = (c.entradas || []).map(function (e) {
      return { descricao: txt(e.descricao), valor: e.valor };
    });
    o.empresa = empresaDe(o).rotulo;
    return o;
  }

  // lista final = clientes.js + edições locais + clientes criados aqui
  function listaCompleta() {
    var base = (window.CLIENTES || []).map(function (c) {
      var e = store.edits[c.id];
      return normalizar(e ? Object.assign({}, c, e) : c);
    });
    var novos = (store.novos || []).map(normalizar);
    return base.concat(novos);
  }
  function ehNovo(id) {
    return (store.novos || []).some(function (c) { return c.id === id; });
  }
  function ehEditado(id) {
    return !!store.edits[id];
  }
  function ehArquivado(id) {
    if (store.arquivados[id]) return true;
    return (window.CLIENTES || []).some(function (c) { return c.id === id && c.arquivado; });
  }
  // contratos já analisados saem da lista principal, mas continuam guardados
  function arquivar(id, arquiva) {
    if (arquiva) store.arquivados[id] = true;
    else delete store.arquivados[id];
    gravarStore(store);
  }

  function ehPago(id) { return !!store.pagos[id]; }
  function marcarPago(id, pago) {
    if (pago) store.pagos[id] = true;
    else delete store.pagos[id];
    gravarStore(store);
  }

  function ehAssinado(id) { return !!store.assinados[id]; }
  function marcarAssinado(id, v) {
    if (v) store.assinados[id] = true;
    else delete store.assinados[id];
    gravarStore(store);
  }

  function ehEnviado(id) { return !!store.enviados[id]; }
  function marcarEnviado(id, v) {
    if (v) store.enviados[id] = true;
    else delete store.enviados[id];
    gravarStore(store);
  }

  function ehConfirmado(id) { return !!store.confirmados[id]; }
  function marcarConfirmado(id, v) {
    if (v) store.confirmados[id] = true;
    else delete store.confirmados[id];
    gravarStore(store);
  }

  /* ---------- Reembolsos ----------
     Registro do que já foi devolvido. Fica salvo no navegador e só sai
     quando você clica em Excluir. */
  function reembolsos() {
    return (store.reembolsos || []).slice().sort(function (a, b) {
      return String(b.data || "").localeCompare(String(a.data || ""));
    });
  }
  // um reembolso pode cobrir mais de uma cota: aparece na ficha de todas
  function reembolsosDe(clienteId) {
    return reembolsos().filter(function (r) {
      return r.clienteId === clienteId || (r.clienteIds || []).indexOf(clienteId) > -1;
    });
  }
  function salvarReembolso(r) {
    store.reembolsos = store.reembolsos || [];
    var i = -1;
    store.reembolsos.forEach(function (x, k) { if (x.id === r.id) i = k; });
    if (i >= 0) store.reembolsos[i] = r; else store.reembolsos.push(r);
    gravarStore(store);
  }
  function excluirReembolso(id) {
    store.reembolsos = (store.reembolsos || []).filter(function (r) { return r.id !== id; });
    gravarStore(store);
  }
  function novoIdReembolso() {
    return "reemb-" + new Date().getTime() + "-" + Math.floor(Math.random() * 1000);
  }
  function acharCliente(id) {
    var l = listaCompleta();
    for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i];
    return null;
  }

  /* ---------- Detecção de duplicatas ----------
     Duas fichas são consideradas o MESMO contrato quando têm:
     - mesmo CPF do titular
     - mesmo empreendimento
     - mesmo bloco + unidade + cota
     Ficha 140 (Lidia N/003/11) e uma nova 152 (mesmo N/003/11) — mesmo doc.
     ------------------------------------------------------------- */
  function chaveDuplicata(c) {
    var partes = [
      String(c.cpf || "").replace(/\D/g, ""),
      semAcento(c.empreendimento || ""),
      semAcento(c.bloco || ""),
      semAcento(c.unidade || c.apartamento || ""),
      semAcento(c.cota || "")
    ];
    // se algum campo essencial estiver vazio, não conta como duplicata
    if (!partes[0] || !partes[1] || !partes[3]) return "";
    return partes.join("|");
  }
  function acharDuplicatas() {
    var mapa = {}, l = listaCompleta();
    for (var i = 0; i < l.length; i++) {
      var k = chaveDuplicata(l[i]);
      if (!k) continue;
      (mapa[k] = mapa[k] || []).push(l[i]);
    }
    var grupos = [];
    for (var chave in mapa) if (mapa[chave].length > 1) grupos.push(mapa[chave]);
    return grupos;
  }

  /* ---------- Estado da tela ---------- */
  var filtroEmpresa = "";
  var filtroStatus = "ativos";   // "ativos" | "arquivados" | "todos"
  var filtroData = "";           // "" = todos os dias | "AAAA-MM-DD"
  var termo = "";

  // dia da ficha = data de assinatura do contrato, normalizada em AAAA-MM-DD
  function diaDaFicha(c) {
    var d = dataObj(c.dataAssinatura);
    if (!d) return "";
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
      "-" + String(d.getDate()).padStart(2, "0");
  }

  // lista da aba atual (sem busca nem filtro de empresa) — base dos totais do topo
  function listaPorStatus() {
    return listaCompleta().filter(function (c) {
      if (filtroStatus === "ativos") return !ehArquivado(c.id);
      if (filtroStatus === "arquivados") return ehArquivado(c.id);
      return true;
    });
  }

  function filtrados() {
    var t = semAcento(termo);
    return listaPorStatus().filter(function (c) {
      if (filtroEmpresa && c.empresa !== filtroEmpresa) return false;
      if (filtroData && diaDaFicha(c) !== filtroData) return false;
      if (!t) return true;
      var alvo = semAcento([c.nome, c.empreendimento, c.cpf, c.razaoSocial, c.apartamento, c.cota].join(" "));
      return alvo.indexOf(t) > -1;
    });
  }

  /* Preenche o seletor de dia com as datas que realmente existem na aba
     atual, da mais recente pra mais antiga, com a contagem de cada uma.
     Se o dia escolhido sumir da lista (troca de aba/empresa), volta pra
     "Todos os dias" em vez de deixar a tela vazia sem explicação. */
  function renderFiltroData() {
    var sel = $("filtroData");
    if (!sel) return;
    var contagem = {};
    listaPorStatus().forEach(function (c) {
      if (filtroEmpresa && c.empresa !== filtroEmpresa) return;
      var dia = diaDaFicha(c);
      if (dia) contagem[dia] = (contagem[dia] || 0) + 1;
    });
    var dias = Object.keys(contagem).sort().reverse();
    if (filtroData && dias.indexOf(filtroData) === -1) filtroData = "";

    var total = dias.reduce(function (s, d) { return s + contagem[d]; }, 0);
    sel.innerHTML =
      '<option value="">Todos os dias (' + total + ")</option>" +
      dias.map(function (d) {
        return '<option value="' + esc(d) + '">' + esc(dataBR(d)) + " (" + contagem[d] + ")</option>";
      }).join("");
    sel.value = filtroData;
  }

  /* ---------- Banner de duplicatas ----------
     Mostra logo no topo, acima do resumo, quando há fichas apontando
     pro mesmo contrato (mesmo CPF + empreendimento + bloco/unidade/cota).
     Ficou útil depois do caso Lidia (ficha 140 e 152 apontando pro mesmo
     Bloco N / 003 / Cota 11). */
  function renderAvisoDuplicatas() {
    var grupos = acharDuplicatas();
    var host = $("avisoDup");
    if (!host) return;
    if (!grupos.length) { host.hidden = true; host.innerHTML = ""; return; }
    var itens = grupos.map(function (g) {
      var titulo = (g[0].nome || "—") + " · " +
                   (g[0].empreendimento || "") + " · " +
                   [g[0].bloco, g[0].unidade || g[0].apartamento, g[0].cota].filter(Boolean).join("/");
      var ids = g.map(function (c) {
        return '<button type="button" class="dup-id" data-acao="ver-ficha" data-id="' + esc(c.id) + '">' +
               "ficha " + esc(c.id) + "</button>";
      }).join(" ");
      return '<li><strong>' + esc(titulo) + '</strong> — ' + ids + '</li>';
    }).join("");
    host.hidden = false;
    host.innerHTML =
      '<div class="aviso-duplicatas">' +
        '<div class="aviso-duplicatas__topo">' +
          '<span class="aviso-duplicatas__tag">Atenção</span> ' +
          '<strong>' + grupos.length + ' contrato' + (grupos.length > 1 ? "s" : "") + ' com ficha duplicada</strong>' +
          ' — mesmo CPF, mesmo empreendimento e mesma unidade/cota.' +
        '</div>' +
        '<ul class="aviso-duplicatas__lista">' + itens + '</ul>' +
      '</div>';
  }

  /* ---------- Resumo ---------- */
  function renderResumo() {
    if (filtroStatus === "reembolsos") {
      var rs_ = reembolsos();
      var totalR = rs_.reduce(function (s, r) { return s + (num(r.valor) || 0); }, 0);
      var porEmpR = {};
      rs_.forEach(function (r) { var e = empresaDe(r).rotulo; porEmpR[e] = (porEmpR[e] || 0) + 1; });
      $("resumo").innerHTML =
        stat("Reembolsos", rs_.length) +
        Object.keys(EMPRESAS).map(function (k) {
          var rot = EMPRESAS[k].rotulo;
          return porEmpR[rot] ? stat(rot, porEmpR[rot]) : "";
        }).join("") +
        '<div class="stat destaque"><span>Total reembolsado</span><b>' + esc(rs(totalR) || "R$ 0,00") + "</b></div>";
      return;
    }

    var l = listaPorStatus();
    var porEmp = {}, soma = 0, noPrazo = 0;
    l.forEach(function (c) {
      var e = empresaDe(c).rotulo; porEmp[e] = (porEmp[e] || 0) + 1;
      soma += num(c.valorPago) || 0;
      var p = prazo7(c);
      if (p && p.aberto) noPrazo++;
    });
    $("resumo").innerHTML =
      stat("Contratos", l.length) +
      stat("Pessoas", agruparPorPessoa(l).length) +
      Object.keys(EMPRESAS).map(function (k) {
        var rot = EMPRESAS[k].rotulo;
        return porEmp[rot] ? stat(rot, porEmp[rot]) : "";
      }).join("") +
      '<div class="stat' + (noPrazo ? " urgente" : "") + '"><span>Dentro dos 7 dias</span><b>' + noPrazo + "</b></div>" +
      '<div class="stat destaque"><span>Total pago (reembolso)</span><b>' + esc(rs(soma) || "R$ 0,00") + "</b></div>";
  }
  function stat(rot, val) {
    return '<div class="stat"><span>' + esc(rot) + "</span><b>" + esc(val) + "</b></div>";
  }

  /* ---------- Grid ----------
     Quem tem mais de um contrato aparece com as caixas juntas,
     dentro de uma faixa com o nome da pessoa. */
  function chavePessoa(c) {
    var cpf = txt(c.cpf).replace(/\D/g, "");
    return cpf || semAcento(c.nome);
  }

  function agruparPorPessoa(l) {
    var grupos = [], indice = {};
    l.forEach(function (c) {
      var k = chavePessoa(c);
      if (!indice[k]) { indice[k] = { itens: [] }; grupos.push(indice[k]); }
      indice[k].itens.push(c);
    });
    return grupos;
  }

  // o PDF do contrato da ficha: o anexo chamado "Contrato", ou o primeiro que houver
  function ehPendente(c) { return /-PENDENTE$/i.test(String(c.id)); }

  function contratoDe(c) {
    var lista = c.arquivos || [];
    for (var i = 0; i < lista.length; i++) {
      if (/contrato/i.test(lista[i].titulo)) return lista[i].arquivo;
    }
    return lista.length ? lista[0].arquivo : "";
  }

  /* Chips da unidade — é o que identifica o contrato de relance.
     Só o que varia de contrato pra contrato vira chip. A fração é 1/52 em
     praticamente todos, então fica na linha da localização: não ajuda a
     distinguir nada e só empurrava os chips pra uma segunda linha. */
  function chipsUnidade(c) {
    var itens = [
      ["Bloco", txt(c.bloco).replace(/^(bloco|torre)\s+/i, "")],
      ["Unidade", txt(c.apartamento).replace(/^(apto|apartamento|unidade|uh)\s*\.?\s*/i, "")],
      ["Andar", txt(c.andar)],
      ["Cota", txt(c.cota).replace(/^cota\s+/i, "")]
    ].filter(function (p) { return p[1]; });
    if (!itens.length) return "";
    return '<div class="ficha__unidade">' + itens.map(function (p) {
      return '<span class="uni"><i>' + esc(p[0]) + "</i><b>" + esc(p[1]) + "</b></span>";
    }).join("") + "</div>";
  }
  function localEFracao(c) {
    var p = [txt(c.localizacao), txt(c.fracao) ? "Fração " + txt(c.fracao) : ""].filter(Boolean);
    return p.length ? '<div class="ficha__local">' + esc(p.join(" · ")) + "</div>" : "";
  }
  // uma linha só, pra distinguir contratos da mesma pessoa dentro de um grupo
  function unidadeCurtaCompleta(c) {
    var p = [
      txt(c.bloco) ? "Bloco " + txt(c.bloco).replace(/^(bloco|torre)\s+/i, "") : "",
      unidadeCurta(c),
      txt(c.cota) ? "Cota " + txt(c.cota).replace(/^cota\s+/i, "") : ""
    ].filter(Boolean);
    return p.join(" · ") || "(sem unidade)";
  }

  function cardFicha(c, dentroDeGrupo) {
    var marca = ehPendente(c.id) ? "aguardando contrato" : (ehNovo(c.id) ? "adicionado aqui" : (ehEditado(c.id) ? "editado" : ""));
    var p = prazo7(c);
    var arq = ehArquivado(c.id);
    var pago = ehPago(c.id);
    var assinado = ehAssinado(c.id);
    var enviado = ehEnviado(c.id);
    var confirmado = ehConfirmado(c.id);
    var forma = formaReembolso(c);
    var ehEstorno = /estorno/i.test(forma);
    var vPago = rs(c.valorPago);
    var pagoEm = instrumentosPagamento(c);

    /* Carimbo só no PAGO: é o único estado que encerra o caso, então o card
       pode parar de ser lido e virar aviso. Enviado e assinado são meio do
       caminho — ainda preciso ler os dados, logo não esmaecem nada: ganham
       destaque pela cor do cabeçalho e pelo selo. */
    var carimbo = pago ? { classe: "pago", texto: "Pago" } : null;
    return (
      '<div role="button" tabindex="0" class="ficha' + classeEmpresa(c) + (arq ? " arquivada" : "") + (pago ? " pago" : "") + (carimbo ? " carimbada" : "") +
        (enviado && !pago ? " enviada" : "") + (assinado && !pago && !enviado ? " assinada" : "") +
        (ehPendente(c.id) ? " pendente" : "") + '" data-id="' + esc(c.id) + '">' +
        (carimbo
          ? '<div class="ficha__carimbo ' + carimbo.classe + '"><b>' + esc(carimbo.texto) + "</b></div>"
          : "") +
        '<div class="ficha__topo">' +
          '<span class="tag empresa' + classeEmpresa(c) + '">' + seloEmpresa(c) + "</span>" +
          '<span class="tag id" title="Código da ficha">#' + esc(c.id) + "</span>" +
          '<span class="tag forma ' + (ehEstorno ? "estorno" : "pix") + '">' + esc(forma) + "</span>" +
          // os estados (pago/assinado/enviado/confirmado) NÃO viram selo aqui:
          // já aparecem nas pastilhas do rodapé, e repetir só enchia o
          // cabeçalho e empurrava o card pra três linhas
          (ehPendente(c.id) ? '<span class="tag pend">sem contrato</span>' : "") +
          // Um selo só, do estágio mais avançado, escrito por extenso: dizer
          // "assinado" não esclarece o que foi assinado, nem "pago" quem pagou.
          (pago ? '<span class="tag pago-tag">cliente pagou</span>'
            : enviado ? '<span class="tag enviado-tag">email enviado</span>'
            : assinado ? '<span class="tag assinado-tag">distrato assinado</span>' : "") +
          // "editado"/"adicionado aqui" vira selo: como linha solta, aparecia
          // só em algumas fichas e deixava esses cards mais altos
          (marca ? '<span class="tag marca">' + esc(marca) + "</span>" : "") +
          (/policial/i.test(c.profissao) ? '<span class="tag policial">policial</span>' : "") +
          // data e botão andam juntos, encostados à direita: soltos, o botão
          // caía sozinho pra uma segunda linha e engordava o cabeçalho
          '<div class="ficha__topo-dir">' +
            '<span class="ficha__data" title="Data da assinatura">' + esc(dataBR(c.dataAssinatura) || "sem data") + "</span>" +
            '<button type="button" class="ficha__acao" data-arquivar="' + esc(c.id) + '" data-arq="' + (arq ? "1" : "0") + '">' +
              (arq ? "Reabrir" : "Arquivar") +
            "</button>" +
          "</div>" +
        "</div>" +
        /* Bloco de identificação. Muda só o TÍTULO conforme o contexto:
             - card solto  -> nome e CPF da pessoa
             - dentro de um grupo -> a unidade, porque o nome já está no
               cabeçalho da faixa e o que diferencia os cards é o imóvel
           Telefone, e-mail e endereço aparecem nos DOIS casos: antes eles
           só existiam no card solto, e os 180 cards agrupados ficavam sem
           contato nenhum. */
        '<div class="ficha__corpo">' +
          (dentroDeGrupo
            ? '<div class="ficha__nome">' + esc(unidadeCurtaCompleta(c)) + "</div>" +
              '<div class="ficha__sub">' + esc(c.empreendimento || "—") + "</div>"
            : '<div class="ficha__nome">' + esc(c.nome || "(sem nome)") + "</div>" +
              (c.cpf ? '<div class="ficha__cpf">CPF ' + esc(c.cpf) + "</div>" : "")) +
          (c.telefone || c.email
            ? '<div class="ficha__tel" title="' + esc([c.telefone, c.email].filter(Boolean).join(" · ")) + '">' +
                esc([c.telefone, c.email].filter(Boolean).join(" · ")) + "</div>"
            : "") +
          (c.endereco ? '<div class="ficha__end" title="' + esc(c.endereco) + '">' + esc(c.endereco) + "</div>" : "") +
        "</div>" +
        '<div class="prazo-tag ' + (p ? (p.aberto ? "aberto" : "vencido") : "sem-data") + '">' +
          esc(p ? prazoCurto(p) : "Sem data de assinatura") + "</div>" +
        // só o que o cliente pagou até agora — é sobre isso que o reembolso é
        // calculado. O valor cheio do contrato fica no painel de detalhe.
        '<div class="ficha__valor' + (vPago ? "" : " sem") + '"' +
          (c.formaPagamentoEntrada ? ' title="' + esc(c.formaPagamentoEntrada) + '"' : "") + ">" +
          "<span>Valor pago" +
            // a FORMA de pagamento é o que faltava no print: sem ela o card
            // dizia quanto, mas não como — e "como" é o que decide se a
            // devolução é estorno ou transferência
            (pagoEm ? "<small>" + esc(pagoEm) + "</small>" : "") +
          "</span>" +
          "<b>" + esc(vPago || "—") + "</b>" +
        "</div>" +
        '<div class="ficha__botoes">' +
          (contratoDe(c)
            ? '<button type="button" class="ficha__btn" data-acao="ver-contrato" data-id="' + esc(c.id) + '">Contrato</button>'
            : '<button type="button" class="ficha__btn" disabled title="Nenhum PDF anexado nesta ficha">Contrato</button>') +
          '<button type="button" class="ficha__btn destaque" data-acao="distrato" data-id="' + esc(c.id) + '">Distrato</button>' +
          '<button type="button" class="ficha__btn so-ico" data-acao="distrato" data-nova="1" data-id="' + esc(c.id) + '" title="Abrir o distrato em outra guia" aria-label="Abrir o distrato em outra guia">' + ico("novaGuia") + "</button>" +
          '<button type="button" class="ficha__btn reembolso" data-acao="novo-reembolso" data-id="' + esc(c.id) + '">Reembolso</button>' +
          '<button type="button" class="ficha__btn" data-acao="email" data-id="' + esc(c.id) + '">Mensagem</button>' +
          '<button type="button" class="ficha__btn" data-acao="print-card" data-id="' + esc(c.id) + '" title="Gera uma imagem do card para mandar por WhatsApp">Print</button>' +
        "</div>" +
        pastilhasEstado(c, { confirmado: confirmado, pago: pago, assinado: assinado, enviado: enviado }) +
      "</div>"
    );
  }

  /* Versão das pastilhas para a faixa do grupo: marca ou desmarca o estado em
     TODOS os contratos da pessoa de uma vez. Acesa só quando todos já estão
     marcados; clicar com algum faltando marca o restante. */
  function pastilhasGrupo(itens, ids) {
    var todos = function (fn) { return itens.every(fn); };
    var defs = [
      { rot: "Valor OK", cls: "conf", attr: "data-confirmado-grupo", par: "data-conf", on: todos(function (c) { return ehConfirmado(c.id); }) },
      { rot: "Assinado", cls: "asg", attr: "data-assinado-grupo", par: "data-asg", on: todos(function (c) { return ehAssinado(c.id); }) },
      { rot: "Enviado", cls: "env", attr: "data-enviado-grupo", par: "data-env", on: todos(function (c) { return ehEnviado(c.id); }) },
      { rot: "Pago", cls: "pg", attr: "data-pago-grupo", par: "data-pg", on: todos(function (c) { return ehPago(c.id); }) }
    ];
    return '<div class="grupo__estados"><span class="grupo__estados-rot">Marcar nos ' + itens.length + "</span>" +
      defs.map(function (d) {
        return '<button type="button" class="pastilha ' + d.cls + (d.on ? " on" : "") + '" ' +
          d.attr + '="' + esc(ids) + '" ' + d.par + '="' + (d.on ? "1" : "0") + '" ' +
          'aria-pressed="' + (d.on ? "true" : "false") + '" ' +
          'title="' + (d.on ? "Desmarcar" : "Marcar") + " " + esc(d.rot) + " em todos os " + itens.length + ' contratos">' +
          (d.on ? '<span class="pastilha__ok" aria-hidden="true">\u2713</span>' : "") + esc(d.rot) +
          "</button>";
      }).join("") + "</div>";
  }

  /* Pastilhas de estado — substituem os quatro botões "Marcar X / Desmarcar X".
     Cada uma mostra E muda o estado: apagada = não aconteceu, acesa (cor sólida
     + ✓) = aconteceu. O rótulo é sempre o mesmo, só o preenchimento muda, então
     dá pra bater o olho e ler a situação sem precisar interpretar o verbo.
     Os data-attributes são os mesmos de antes, então os cliques já tratados
     continuam funcionando sem mexer nos listeners. */
  function pastilhasEstado(c, e) {
    var itens = [
      { rot: "Valor OK", lig: e.confirmado, attr: "data-confirmado", par: "data-conf", cls: "conf" },
      { rot: "Assinado", lig: e.assinado, attr: "data-assinado", par: "data-asg", cls: "asg" },
      { rot: "Enviado", lig: e.enviado, attr: "data-enviado", par: "data-env", cls: "env" },
      { rot: "Pago", lig: e.pago, attr: "data-pago", par: "data-pg", cls: "pg" }
    ];
    return '<div class="ficha__estados">' + itens.map(function (i) {
      return '<button type="button" class="pastilha ' + i.cls + (i.lig ? " on" : "") + '" ' +
        i.attr + '="' + esc(c.id) + '" ' + i.par + '="' + (i.lig ? "1" : "0") + '" ' +
        'aria-pressed="' + (i.lig ? "true" : "false") + '" ' +
        'title="' + (i.lig ? "Desmarcar" : "Marcar") + " " + esc(i.rot) + '">' +
        (i.lig ? '<span class="pastilha__ok" aria-hidden="true">✓</span>' : "") + esc(i.rot) +
        "</button>";
    }).join("") + "</div>";
  }

  function renderGrid() {
    var selData = $("filtroData");
    if (selData) selData.parentElement.hidden = (filtroStatus === "reembolsos");
    if (filtroStatus === "reembolsos") { renderReembolsos(); return; }

    renderFiltroData();
    var l = filtrados();
    var grupos = agruparPorPessoa(l);
    var pessoas = grupos.length;
    $("contagem").textContent =
      l.length + (l.length === 1 ? " contrato" : " contratos") +
      (pessoas !== l.length ? " · " + pessoas + (pessoas === 1 ? " pessoa" : " pessoas") : "");

    // contador de arquivados fica no próprio chip
    var nArq = listaCompleta().filter(function (c) { return ehArquivado(c.id); }).length;
    var chipArq = $("chipsStatus").querySelector('[data-status="arquivados"]');
    if (chipArq) chipArq.textContent = nArq ? "Arquivados (" + nArq + ")" : "Arquivados";

    // atalho para desfazer arquivamento em massa
    var btnTodos = $("btnReabrirTodos");
    if (btnTodos) {
      btnTodos.hidden = !(nArq && filtroStatus === "arquivados");
      btnTodos.textContent = "Reabrir todos (" + nArq + ")";
    }

    if (!l.length) {
      $("grid").innerHTML = '<div class="vazio">' +
        (filtroData
          ? "Nenhum contrato em <b>" + esc(dataBR(filtroData)) + "</b> com os filtros atuais."
          : filtroStatus === "arquivados"
            ? "Nenhum contrato arquivado ainda. Abra uma ficha e clique em <b>Arquivar</b> quando terminar a análise."
            : "Nenhum contrato encontrado.") + "</div>";
      return;
    }

    $("grid").innerHTML = grupos.map(function (g) {
      if (g.itens.length === 1) return cardFicha(g.itens[0], false);

      var p = g.itens[0];
      var total = g.itens.reduce(function (s, c) { return s + (num(c.valorPago) || 0); }, 0);
      var ids = g.itens.map(function (c) { return c.id; }).join("|");
      // grupo todo arquivado -> o botão passa a oferecer "Reabrir"
      var todosArq = g.itens.every(function (c) { return ehArquivado(c.id); });
      var todosAsg = g.itens.every(function (c) { return ehAssinado(c.id); });
      var resumo = [
        g.itens.length + " contratos",
        p.cpf ? "CPF " + p.cpf : "",
        "total pago " + rs(total)
      ].filter(Boolean).join(" · ");

      return (
        '<section class="grupo">' +
          '<header class="grupo__topo">' +
            "<div><b>" + esc(p.nome || "(sem nome)") + "</b><small>" + esc(resumo) + "</small></div>" +
            '<div class="grupo__acoes">' +
              '<button type="button" class="btn" data-acao="email-grupo" data-ids="' + esc(ids) + '">' +
                "Gerar mensagem dos " + g.itens.length +
              "</button>" +
              '<button type="button" class="btn" data-acao="reembolso-grupo" data-ids="' + esc(ids) + '">' +
                "Reembolso único dos " + g.itens.length +
              "</button>" +
              '<button type="button" class="btn" data-acao="distrato-grupo" data-ids="' + esc(ids) + '">' +
                "Distrato dos " + g.itens.length +
              "</button>" +
              // arquiva (ou reabre) os contratos da pessoa de uma vez — um por
              // um dava trabalho em quem tem 5, 6 contratos
              '<button type="button" class="btn" data-print-grupo="' + esc(ids) + '" title="Gera uma imagem com os ' + g.itens.length + ' cards juntos">' +
                "Print dos " + g.itens.length +
              "</button>" +
              '<button type="button" class="btn" data-arquivar-grupo="' + esc(ids) + '" data-arq="' + (todosArq ? "1" : "0") + '">' +
                (todosArq ? "Reabrir os " + g.itens.length : "Arquivar os " + g.itens.length) +
              "</button>" +
            "</div>" +
            // os 4 estados do rodape do card, aqui valendo para o grupo todo.
            // Mesmas pastilhas, em vez de 4 botoes largos a mais no cabecalho.
            pastilhasGrupo(g.itens, ids) +
          "</header>" +
          '<div class="grupo__itens">' +
            g.itens.map(function (c) { return cardFicha(c, true); }).join("") +
          "</div>" +
        "</section>"
      );
    }).join("");
  }
  function unidadeCurta(c) {
    if (!c.apartamento) return "";
    return /^\d+$/.test(c.apartamento) ? "Apto " + c.apartamento : c.apartamento;
  }

  function renderReembolsos() {
    if ($("btnReabrirTodos")) $("btnReabrirTodos").hidden = true;
    var t = semAcento(termo);
    var l = reembolsos().filter(function (r) {
      if (filtroEmpresa && r.empresa !== filtroEmpresa) return false;
      if (!t) return true;
      return semAcento([r.cliente, r.imovel, r.obs].join(" ")).indexOf(t) > -1;
    });

    $("contagem").textContent = l.length + (l.length === 1 ? " reembolso" : " reembolsos");

    if (!l.length) {
      $("grid").innerHTML = '<div class="vazio">Nenhum reembolso registrado ainda. ' +
        "Abra a ficha de um cliente e clique em <b>Criar reembolso</b>.</div>";
      return;
    }

    $("grid").innerHTML = l.map(function (r) {
      return (
        '<div class="ficha' + classeEmpresa(r) + '">' +
          '<div class="ficha__topo">' +
            '<span class="tag empresa' + classeEmpresa(r) + '">' + seloEmpresa(r.empresa || "GAV") + "</span>" +
            '<span class="tag forma ' + (/estorno/i.test(r.forma || "") ? "estorno" : "pix") + '">' + esc(r.forma || "Reembolso") + "</span>" +
            '<span class="ficha__data">' + esc(dataBR(r.data)) + "</span>" +
            '<button type="button" class="ficha__acao" data-acao="abrir-comprovante" data-reemb="' + esc(r.id) + '" data-empresa="' + esc(r.empresa || "GAV") + '">Comprovante</button>' +
            '<button type="button" class="ficha__acao perigo" data-excluir-reemb="' + esc(r.id) + '">Excluir</button>' +
          "</div>" +
          '<div class="ficha__corpo">' +
            '<div class="ficha__nome">' + esc(r.cliente || "—") + "</div>" +
            '<div class="ficha__sub">' + esc(r.imovel || "—") + "</div>" +
            (r.pix ? '<div class="ficha__cpf">PIX ' + esc(r.pix) + "</div>" : "") +
            (r.obs ? '<div class="ficha__tel">' + esc(r.obs) + "</div>" : "") +
          "</div>" +
          '<div class="ficha__valor"><span>Valor reembolsado</span><b>' + esc(rs(r.valor) || "—") + "</b></div>" +
        "</div>"
      );
    }).join("");
  }

  /* ---------- Modal ---------- */
  function abrirModal(titulo, empresa, corpoHTML, rodapeHTML) {
    emailSel = null;   // sair do modo e-mail ao trocar o conteúdo do painel
    $("mdNome").textContent = titulo;
    var tag = $("mdEmpresa");
    tag.innerHTML = empresa ? seloEmpresa(empresa) : "";
    tag.className = "tag" + classeEmpresa(empresa);
    tag.style.display = empresa ? "" : "none";
    $("mdCorpo").innerHTML = corpoHTML;
    $("mdRodape").innerHTML = rodapeHTML;
    $("modal").hidden = false;
    $("mdCorpo").scrollTop = 0;
  }
  function fecharModal() { $("modal").hidden = true; }

  function linha(rot, val) {
    var v = txt(val);
    return "<div><dt>" + esc(rot) + "</dt><dd" + (v ? "" : ' class="vazia"') + ">" + esc(v || "não consta") + "</dd></div>";
  }
  // documentos e números: fonte monoespaçada, bem mais fácil de conferir contra o PDF
  function linhaDoc(rot, val) {
    var v = txt(val);
    return "<div><dt>" + esc(rot) + "</dt><dd class=\"" + (v ? "mono" : "vazia") + "\">" + esc(v || "não consta") + "</dd></div>";
  }
  // conta quantos campos do bloco ficaram em branco, pra aparecer no título
  function faltando(vals) {
    var n = vals.filter(function (v) { return !txt(v); }).length;
    return n ? "<em>" + n + (n === 1 ? " campo em branco" : " campos em branco") + "</em>" : "";
  }

  function verCliente(id) {
    var c = acharCliente(id);
    if (!c) return;

    var html = "";

    // faixa de identificação: qual contrato é este, de relance
    html += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">' +
      '<span class="tag id">#' + esc(c.id) + "</span>" +
      '<span class="tag forma ' + (/estorno/i.test(formaReembolso(c)) ? "estorno" : "pix") + '">' + esc(formaReembolso(c)) + "</span>" +
      (c.dataAssinatura ? '<span class="tag arq">assinado ' + esc(dataBR(c.dataAssinatura)) + "</span>" : "") +
      "</div>";

    html += '<div class="ficha__imovel caixa" style="margin:0 0 14px">' +
      '<div class="ficha__emp">' + esc(c.empreendimento || "Empreendimento não informado") + "</div>" +
      localEFracao(c) +
      chipsUnidade(c) +
      "</div>";

    html += '<div class="pago"><span>Valor efetivamente pago<small>É sobre este valor que o reembolso é calculado.</small></span>' +
      "<b>" + esc(rs(c.valorPago) || "—") + "</b></div>";

    var p7 = prazo7(c);
    if (p7) {
      html += '<div class="prazo ' + (p7.aberto ? "aberto" : "vencido") + '">' +
        "<b>" + esc(prazoCurto(p7)) + "</b>" +
        "<span>Assinado em " + esc(dataBR(c.dataAssinatura)) + " (há " + p7.desde + (p7.desde === 1 ? " dia" : " dias") + ") · " +
        "7º dia: " + esc(fmtData(p7.limite)) + "</span>" +
        "</div>";
    }

    html += '<div class="bloco"><h3><span>Identificação</span>' +
      faltando([c.nome, c.cpf, c.rg, c.estadoCivil, c.profissao]) + "</h3><dl class=\"dl\">" +
      linha("Nome", c.nome) + linhaDoc("CPF", c.cpf) + linhaDoc("RG / órgão", c.rg) +
      linha("Nacionalidade", c.nacionalidade) + linha("Estado civil", c.estadoCivil) +
      linha("Profissão", c.profissao) + linha("Endereço", c.endereco) +
      "</dl></div>";

    if (c.conjuge.nome || c.conjuge.cpf || c.conjuge.rg) {
      html += '<div class="bloco"><h3>Cônjuge</h3><dl class="dl">' +
        linha("Nome", c.conjuge.nome) + linha("CPF", c.conjuge.cpf) + linha("RG / órgão", c.conjuge.rg) +
        (c.conjuge.email ? linha("E-mail", c.conjuge.email) : "") +
        "</dl></div>";
    }

    html += '<div class="bloco"><h3><span>Imóvel</span>' +
      faltando([c.empreendimento, c.bloco, c.apartamento, c.cota, c.fracao, c.localizacao]) + "</h3><dl class=\"dl\">" +
      linha("Empreendimento", c.empreendimento) + linha("Bloco / torre", c.bloco) +
      linha("Apartamento / unidade", c.apartamento) + linha("Andar", andarRotulado(c)) + linha("Cota", c.cota) +
      linha("Fração", c.fracao) + linha("Localização (cidade/UF)", c.localizacao) +
      "</dl></div>";

    html += '<div class="bloco"><h3><span>Empresa vendedora</span>' +
      faltando([c.razaoSocial, c.cnpj]) + "</h3><dl class=\"dl\">" +
      linha("Grupo", c.empresa) + linha("Razão social", c.razaoSocial) + linhaDoc("CNPJ", c.cnpj) +
      "</dl></div>";

    html += '<div class="bloco"><h3><span>Financeiro</span>' +
      faltando([c.valorPago, c.valorTotal, c.formaPagamentoEntrada, c.dataAssinatura]) + "</h3><dl class=\"dl\">" +
      linha("Valor pago", rs(c.valorPago)) + linha("Valor total do contrato", rs(c.valorTotal)) +
      linha("Comissão de corretagem", rs(c.corretagem)) + linha("Sinal", rs(c.sinal)) +
      linha("Forma de pagamento da entrada", c.formaPagamentoEntrada) +
      linha("Forma do reembolso", formaReembolso(c)) +
      linha("Data da assinatura", dataBR(c.dataAssinatura)) +
      linha("Protocolo", protocoloDe(c)) +
      linha("Telefone / WhatsApp", c.telefone) +
      linha("E-mail", c.email) +
      // a chave PIX não vem do contrato — quem preenche é o cliente na hora de assinar o distrato
      (c.pix ? linha("Chave PIX", c.pix) : "") +
      "</dl></div>";

    if (c.parcelas.length) {
      html += '<div class="bloco"><h3>Parcelas</h3><table class="parcelas"><thead><tr>' +
        "<th>Tipo</th><th>Qtd</th><th>Valor</th><th>Forma</th><th>1º venc.</th><th>Total</th>" +
        "</tr></thead><tbody>";
      c.parcelas.forEach(function (p) {
        var q = num(p.qtd) || 0, v = num(p.valor);
        var total = (v !== null && q) ? rs(q * v) : "";
        html += "<tr><td>" + esc(p.tipo || "—") + "</td>" +
          '<td class="num">' + esc(q || "") + "</td>" +
          '<td class="num">' + esc(rs(p.valor)) + "</td>" +
          "<td>" + esc(p.forma || "") + "</td>" +
          "<td>" + esc(dataBR(p.vencimento)) + "</td>" +
          '<td class="num">' + esc(total) + "</td></tr>";
      });
      html += "</tbody></table></div>";
    }

    if (c.arquivos.length) {
      html += '<div class="bloco"><h3>Documentos</h3><div class="anexos">' +
        c.arquivos.map(function (a) {
          return '<a class="anexo" href="' + esc(a.arquivo) + '" target="_blank" rel="noopener">' +
            '<span class="anexo__icone">PDF</span>' +
            '<span class="anexo__nome">' + esc(a.titulo) + "</span>" +
            '<span class="anexo__seta">' + ico("novaGuia") + '</span></a>';
        }).join("") +
        "</div></div>";
    }

    html += '<div class="bloco"><h3>Cláusulas que vão no distrato</h3>' +
      clausulasDoDistrato(c).map(function (t) { return '<div class="clausula">' + esc(t) + "</div>"; }).join("") +
      "</div>";

    var meus = reembolsosDe(c.id);
    if (meus.length) {
      html += '<div class="bloco"><h3>Reembolsos registrados</h3><table class="parcelas"><thead><tr>' +
        "<th>Data</th><th>Forma</th><th>Valor</th><th>Observação</th><th></th>" +
        "</tr></thead><tbody>";
      meus.forEach(function (r) {
        html += "<tr><td>" + esc(dataBR(r.data)) + "</td>" +
          "<td>" + esc(r.forma || "") + "</td>" +
          '<td class="num">' + esc(rs(r.valor)) + "</td>" +
          "<td>" + esc([r.pix ? "PIX " + r.pix : "", r.obs].filter(Boolean).join(" · ")) + "</td>" +
          '<td class="num"><button type="button" class="btn btn-perigo" data-excluir-reemb="' + esc(r.id) + '">Excluir</button></td></tr>';
      });
      html += "</tbody></table></div>";
    }

    if (c.observacoes) {
      html += '<div class="bloco"><h3>Observações</h3><div class="obs">' + esc(c.observacoes) + "</div></div>";
    }

    var rodape =
      '<button type="button" class="btn" data-fechar>Fechar</button>' +
      (ehNovo(c.id) ? '<button type="button" class="btn btn-perigo" data-acao="excluir" data-id="' + esc(c.id) + '">Excluir</button>' : "") +
      (ehEditado(c.id) ? '<button type="button" class="btn" data-acao="restaurar" data-id="' + esc(c.id) + '">Desfazer edições</button>' : "") +
      '<button type="button" class="btn" data-acao="editar" data-id="' + esc(c.id) + '">Editar</button>' +
      (ehArquivado(c.id)
        ? '<button type="button" class="btn" data-acao="desarquivar" data-id="' + esc(c.id) + '">Reabrir</button>'
        : '<button type="button" class="btn" data-acao="arquivar" data-id="' + esc(c.id) + '">Arquivar</button>') +
      '<button type="button" class="btn" data-acao="email" data-id="' + esc(c.id) + '">Gerar mensagem</button>' +
      '<button type="button" class="btn" data-acao="novo-reembolso" data-id="' + esc(c.id) + '">Criar reembolso</button>' +
      '<button type="button" class="btn ' + (empresaDe(c).classe ? "btn-" + empresaDe(c).classe : "btn-primary") + '" data-acao="distrato" data-id="' + esc(c.id) + '">Gerar distrato ' + esc(c.empresa) + "</button>" +
      '<button type="button" class="btn" data-acao="distrato" data-nova="1" data-id="' + esc(c.id) + '" title="Abre o distrato em outra guia, sem sair daqui">Nova guia' + ico("novaGuia") + '</button>';

    abrirModal(c.nome || "(sem nome)", c.empresa, html, rodape);
  }

  /* ---------- Edição ---------- */
  var CAMPOS_TEXTO = [
    ["nome", "Nome", "full"], ["cpf", "CPF"], ["rg", "RG / órgão (ex.: 7625314 SDS PE)"],
    ["nacionalidade", "Nacionalidade"], ["estadoCivil", "Estado civil"],
    ["conjuge.nome", "Cônjuge — nome", "full"], ["conjuge.cpf", "Cônjuge — CPF"], ["conjuge.rg", "Cônjuge — RG"], ["conjuge.email", "Cônjuge — e-mail"],
    ["empreendimento", "Empreendimento", "full"], ["bloco", "Bloco / torre"], ["apartamento", "Apartamento / unidade"], ["andar", "Andar"],
    ["cota", "Cota"], ["fracao", "Fração"], ["localizacao", "Localização (estado)"],
    ["razaoSocial", "Razão social", "full"], ["cnpj", "CNPJ"],
    ["valorPago", "VALOR PAGO (R$)"], ["valorTotal", "Valor total do contrato (R$)"],
    ["corretagem", "Corretagem (R$)"], ["sinal", "Sinal (R$)"],
    ["formaPagamentoEntrada", "Forma de pagamento da entrada"],
    ["formaReembolso", "Forma do reembolso (Reembolso / Estorno Cartão / Cheque)"], ["dataAssinatura", "Data da assinatura (AAAA-MM-DD)"],
    ["telefone", "Telefone / WhatsApp"], ["email", "E-mail"],
    ["endereco", "Endereço do cliente (rua, nº, bairro, cidade/UF, CEP)", "full"],
    ["valorReembolso", "Valor a devolver no distrato (só se for diferente do valor pago)", "full"],
    ["pix", "Chave PIX para reembolso", "full"], ["clausulaExtra", "Cláusula extra — entra no distrato logo abaixo do valor", "full"],
    ["assinaturaEmpresa", "Assinatura da empresa no distrato — escreva a razão social de quem assina (vazio = só o cliente assina)", "full"],
    ["referenciaValor", "A que o valor se refere no distrato (vazio = \"referente ao sinal de proposta\")", "full"],
    ["emailAssunto", "Assunto do e-mail (vazio = assunto padrão)", "full"],
    ["emailAbertura", "Abertura do e-mail — a frase depois do \"Prezado(a)\" (vazio = texto padrão de distrato para assinatura)", "full"]
  ];

  function pegar(o, caminho) {
    var p = caminho.split(".");
    return p.length === 1 ? o[caminho] : (o[p[0]] || {})[p[1]];
  }
  function pôr(o, caminho, v) {
    var p = caminho.split(".");
    if (p.length === 1) o[caminho] = v;
    else { o[p[0]] = o[p[0]] || {}; o[p[0]][p[1]] = v; }
  }

  /* ---------- Preencher formulário automaticamente a partir do PDF ---------- */
  /* Gera uma imagem PNG do card para mandar por WhatsApp.
     Copia para a area de transferencia quando o navegador deixa (ai e so
     colar na conversa); quando nao deixa, baixa o arquivo. Os botoes e o
     "Arquivar" saem da foto: quem recebe nao vai clicar neles, e sem eles
     a imagem fica so com os dados e o estado, que e o que interessa. */
  function printCard(id) {
    var card = document.querySelector('.ficha[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
    if (!card) { alert("Não achei o card na tela. Tire o filtro e tente de novo."); return; }
    if (!window.html2canvas) { alert("A biblioteca de imagem não carregou. Recarregue a página."); return; }

    var c = acharCliente(id);
    var nome = semAcento((c && c.nome) || String(id)).replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");
    card.classList.add("printando");

    html2canvas(card, { backgroundColor: "#ffffff", scale: 2, logging: false }).then(function (canvas) {
      card.classList.remove("printando");
      canvas.toBlob(function (blob) {
        if (!blob) return;
        var baixar = function () {
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = "card-" + nome + ".png";
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        };
        // copiar direto pra area de transferencia exige contexto seguro
        // (https ou localhost); fora disso cai no download
        if (navigator.clipboard && window.ClipboardItem && window.isSecureContext) {
          navigator.clipboard.write([new ClipboardItem({ "image/png": blob })])
            .then(function () { avisoRapido("Card copiado — é só colar no WhatsApp"); })
            .catch(baixar);
        } else {
          baixar();
        }
      }, "image/png");
    }).catch(function () {
      card.classList.remove("printando");
      alert("Não consegui gerar a imagem do card.");
    });
  }

  /* Mesma ideia do print de um card, mas pegando a faixa inteira da pessoa:
     sai o nome, o CPF, o total pago e os N cards numa imagem só. */
  function printGrupo(el, ids) {
    var grupo = el.closest(".grupo");
    if (!grupo) { alert("Não achei o grupo na tela."); return; }
    if (!window.html2canvas) { alert("A biblioteca de imagem não carregou. Recarregue a página."); return; }

    var primeiro = acharCliente(ids.split("|")[0]);
    var nome = semAcento((primeiro && primeiro.nome) || "grupo").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");
    var qtd = grupo.querySelectorAll(".ficha").length;
    grupo.classList.add("printando");

    html2canvas(grupo, { backgroundColor: "#ffffff", scale: 2, logging: false }).then(function (canvas) {
      grupo.classList.remove("printando");
      canvas.toBlob(function (blob) {
        if (!blob) return;
        var baixar = function () {
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = "cards-" + nome + "-" + qtd + ".png";
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        };
        if (navigator.clipboard && window.ClipboardItem && window.isSecureContext) {
          navigator.clipboard.write([new ClipboardItem({ "image/png": blob })])
            .then(function () { avisoRapido("Os " + qtd + " cards foram copiados — é só colar no WhatsApp"); })
            .catch(baixar);
        } else {
          baixar();
        }
      }, "image/png");
    }).catch(function () {
      grupo.classList.remove("printando");
      alert("Não consegui gerar a imagem dos cards.");
    });
  }

  /* avisinho que some sozinho, pra não usar alert() num fluxo rápido */
  function avisoRapido(txt) {
    var d = document.createElement("div");
    d.className = "aviso-rapido";
    d.textContent = txt;
    document.body.appendChild(d);
    setTimeout(function () { d.classList.add("saindo"); }, 1800);
    setTimeout(function () { d.remove(); }, 2300);
  }

  /* Mostra, campo a campo, o que a leitura conseguiu tirar do PDF e o que
     ficou faltando — é o que evita salvar ficha com buraco sem perceber. */
  function mostrarRelatorioLeitura(d) {
    var box = $("lerContratoRelatorio");
    if (!box) return;
    var linhas = [];
    linhas.push('<div><span class="achou">Leu ' + (d.achou || []).length + "</span> · " +
      ((d.faltou || []).length
        ? '<span class="falta">faltou ' + d.faltou.length + ": " + esc(d.faltou.join(", ")) + "</span>"
        : '<span class="achou">nada faltando</span>') + "</div>");
    if (d.dataAssinatura) {
      linhas.push("<div>Data de assinatura <b>" + esc(dataBR(d.dataAssinatura)) + "</b> — " +
        esc(d.origemDataAssinatura || "origem não identificada") + "</div>");
    }
    if (d.valorPagoSugerido) {
      linhas.push("<div>Valor pago sugerido <b>" + esc(rs(d.valorPagoSugerido)) + "</b>" +
        (d.temBoletoNaoQuitado ? ' — <span class="falta">tem boleto fora da conta, confira o que foi quitado</span>' : "") +
        "</div>");
    }
    if (d.formaReembolso) linhas.push("<div>Forma de devolução <b>" + esc(d.formaReembolso) + "</b></div>");
    if (d.conjugeNome) linhas.push("<div>Cônjuge encontrado: <b>" + esc(d.conjugeNome) + "</b> (vai nas observações, não assina)</div>");
    box.innerHTML = linhas.join("");
    box.hidden = false;
  }

  function preencherComPDF(file) {
    var st = $("lerContratoStatus");
    var form = $("formEdit");
    if (!form) return;
    if (!window.LerContrato) {
      alert("Leitor de contrato não carregou. Recarregue a página.");
      return;
    }
    if (st) { st.textContent = "Lendo PDF..."; st.className = "ler-pdf__status carregando"; }

    window.LerContrato.lerPDF(file).then(function (texto) {
      if (window.LerContrato.pareceEscaneado(texto)) {
        if (st) { st.textContent = "PDF sem texto (escaneado). Preencha à mão."; st.className = "ler-pdf__status erro"; }
        return;
      }
      var d = window.LerContrato.extrair(texto);

      // Mapa campo do PDF -> name do input do formulário
      var mapa = {
        nome: "nome",
        cpf: "cpf",
        rg: "rg",
        nacionalidade: "nacionalidade",
        estadoCivil: "estadoCivil",
        profissao: "profissao",
        empreendimento: "empreendimento",
        bloco: "bloco",
        unidade: "apartamento",
        andar: "andar",
        cota: "cota",
        fracao: "fracao",
        // "cidade" vem como "Barra de São Miguel/AL"; "local" vem só "ALAGOAS".
        // A ficha usa cidade/UF, então a cidade é que manda.
        cidade: "localizacao",
        razaoSocial: "razaoSocial",
        cnpj: "cnpj",
        precoCota: null, // o preço da cota sozinho não é o valor pago
        precoIntermediacao: "corretagem",
        precoTotal: "valorTotal",
        // sugestão calculada pelas regras (cartão cheio, PIX/TED o que passou,
        // boleto fora); continua sendo conferida a olho antes de salvar
        valorPagoSugerido: "valorPago",
        formaPagamentoEntrada: "formaPagamentoEntrada",
        formaReembolso: "formaReembolso",
        dataAssinatura: "dataAssinatura",
        telefone: "telefone",
        email: "email",
        endereco: "endereco",
        conjugeNome: "conjuge.nome",
        conjugeCpf: "conjuge.cpf",
        conjugeRg: "conjuge.rg"
      };

      var preenchidos = [], sobrescritos = [];
      Object.keys(mapa).forEach(function (chavePdf) {
        var nomeCampo = mapa[chavePdf];
        if (!nomeCampo) return;
        var valor = d[chavePdf];
        if (valor === undefined || valor === null || valor === "") return;
        var input = form.querySelector('[name="' + nomeCampo + '"]');
        if (!input) return;

        // formata número como moeda se for campo de valor
        if (["valorTotal", "corretagem", "valorPago", "sinal"].indexOf(nomeCampo) > -1 && typeof valor === "number") {
          valor = moeda(valor);
        }

        if (input.value.trim()) sobrescritos.push(nomeCampo);
        else preenchidos.push(nomeCampo);
        input.value = valor;
      });

      // Empresa
      if (d.empresa) {
        var selEmp = form.querySelector('[name="empresa"]');
        if (selEmp) selEmp.value = d.empresa;
      }

      // Sugere id automático se o campo estiver vazio: ex "acson-areya-blc-1-649-30"
      var inpId = form.querySelector('[name="id"]');
      if (inpId && !inpId.value.trim() && d.nome) {
        var slug = semAcento(d.nome).toLowerCase().replace(/[^\w\s]/g, "").split(/\s+/).slice(0, 2).join("-");
        var unid = [d.bloco, d.unidade, d.cota].filter(Boolean).join("-").toLowerCase();
        inpId.value = slug + (unid ? "-" + unid : "");
      }

      // observações montadas no mesmo padrão das fichas escritas à mão
      var inpObs = form.querySelector('[name="observacoes"]');
      if (inpObs && !inpObs.value.trim()) {
        inpObs.value = observacoesDaExtracao(d, normalizar({
          dataAssinatura: d.dataAssinatura, empresa: d.empresa
        }));
      }

      if (st) {
        var msg = preenchidos.length + " campos preenchidos";
        if (sobrescritos.length) msg += " · " + sobrescritos.length + " sobrescritos";
        if (!d.nome && !d.cpf) msg = "Nada extraído — verifique se o PDF tem texto";
        st.textContent = msg;
        st.className = "ler-pdf__status " + ((!d.nome && !d.cpf) ? "erro" : "ok");
      }
      mostrarRelatorioLeitura(d);
    }).catch(function (err) {
      if (st) { st.textContent = "Erro: " + (err.message || err); st.className = "ler-pdf__status erro"; }
    });
  }

  /* ---------- Processar VÁRIOS PDFs de uma vez ----------
     Lê cada um, cria 1 ficha por contrato (mesma pessoa, unidades diferentes),
     salva tudo em store.novos e fecha o modal. */
  function processarVariosPDFs(files) {
    var st = $("lerContratoStatus");
    if (!window.LerContrato) return alert("Leitor de contrato não carregou.");

    var resultados = [];
    var promessa = Promise.resolve();
    files.forEach(function (file, idx) {
      promessa = promessa.then(function () {
        if (st) { st.textContent = "Lendo " + (idx + 1) + " de " + files.length + "..."; st.className = "ler-pdf__status carregando"; }
        return window.LerContrato.lerPDF(file).then(function (texto) {
          if (window.LerContrato.pareceEscaneado(texto)) {
            resultados.push({ file: file.name, ok: false, motivo: "PDF sem texto (escaneado)" });
            return;
          }
          var d = window.LerContrato.extrair(texto);
          if (!d.nome && !d.cpf) {
            resultados.push({ file: file.name, ok: false, motivo: "Nada extraído" });
            return;
          }
          resultados.push({ file: file.name, ok: true, dados: d });
        }).catch(function (err) {
          resultados.push({ file: file.name, ok: false, motivo: err.message || String(err) });
        });
      });
    });

    promessa.then(function () {
      // cria as fichas — uma por PDF que teve extração ok
      var criados = [];
      resultados.forEach(function (r) {
        if (!r.ok) return;
        var d = r.dados;
        var slug = semAcento(d.nome || "").toLowerCase().replace(/[^\w\s]/g, "").split(/\s+/).slice(0, 2).join("-");
        var unid = [d.bloco, d.unidade, d.cota].filter(Boolean).join("-").toLowerCase();
        var id = (slug + (unid ? "-" + unid : "")) || ("cliente-" + Date.now() + "-" + criados.length);

        // se já existir esse id, adiciona sufixo
        var idUnico = id, n = 2;
        while (acharCliente(idUnico)) idUnico = id + "-" + (n++);

        var novo = fichaAPartirDeExtracao(d, idUnico);
        store.novos.push(novo);
        criados.push({ id: idUnico, nome: d.nome, unidade: [d.bloco, d.unidade, d.cota].filter(Boolean).join("/") });
      });
      gravarStore(store);
      renderTudo();
      fecharModal();

      // relatório final
      var falhas = resultados.filter(function (r) { return !r.ok; });
      var msg = criados.length + " ficha" + (criados.length !== 1 ? "s" : "") + " criada" + (criados.length !== 1 ? "s" : "") + ":\n\n" +
                criados.map(function (c) { return "· " + c.id + " (" + c.unidade + ")"; }).join("\n") +
                (falhas.length ? "\n\nFalhas (" + falhas.length + "):\n" +
                                 falhas.map(function (r) { return "· " + r.file + ": " + r.motivo; }).join("\n") : "");
      alert(msg);
    });
  }

  /* Observações no mesmo formato das fichas escritas à mão:
     "Empreendimento — Cidade/UF. Bloco X, Apt Y, Andar Z, Cota W. Proposta NNN.
      DENTRO do prazo de arrependimento (contrato 13/09/2025, vence 20/09/2025).
      Cônjuge: Fulana (CPF ...). ATENÇÃO: ..."                                */
  function observacoesDaExtracao(d, f) {
    var partes = [];

    var cabeca = [d.empreendimento, d.cidade].filter(Boolean).join(" — ");
    if (cabeca) partes.push(cabeca + ".");

    var unidade = [
      d.bloco ? "Bloco " + d.bloco : "",
      d.unidade ? "Apt " + d.unidade : "",
      d.andar ? "Andar " + d.andar : "",
      d.cota ? "Cota " + d.cota : ""
    ].filter(Boolean).join(", ");
    if (unidade) partes.push(unidade + ".");

    if (d.proposta) partes.push("Proposta " + d.proposta + ".");

    var p = prazo7(f);
    if (p) {
      partes.push(
        (p.aberto ? "DENTRO" : "FORA") + " do prazo de arrependimento (contrato " +
        dataBR(f.dataAssinatura) + ", " + (p.aberto ? "vence " : "venceu ") + fmtData(p.limite) + ")."
      );
      if (d.origemDataAssinatura === "corpo do contrato") {
        partes.push("ATENÇÃO: data tirada do corpo do contrato, não do certificado de assinatura — conferir.");
      }
    }

    // o cônjuge não entra como signatário da ficha, mas fica registrado aqui
    if (d.conjugeNome) {
      partes.push("Cônjuge: " + d.conjugeNome + (d.conjugeCpf ? " (CPF " + d.conjugeCpf + ")" : "") + ".");
    }

    if (d.temBoletoNaoQuitado) {
      partes.push("ATENÇÃO: há boleto na forma de pagamento — só entra no valor pago o que estiver quitado. Conferir comprovantes.");
    }
    if (d.faltou && d.faltou.length) {
      partes.push("Não saiu do PDF: " + d.faltou.join(", ") + ".");
    }

    return partes.join(" ");
  }

  /* Converte a saída do extrator numa ficha pronta pra store.novos.
     Sai no mesmo formato das fichas do clientes.js: valores como "R$ 1.234,56",
     fração 1/52, cônjuge vazio (só o titular assina) e observações montadas. */
  function fichaAPartirDeExtracao(d, id) {
    var f = {
      id: id,
      empresa: d.empresa || "GAV",
      nome: d.nome || "",
      cpf: d.cpf || "",
      rg: d.rg || "",
      nacionalidade: d.nacionalidade || "brasileiro(a)",
      estadoCivil: d.estadoCivil || "",
      profissao: d.profissao || "",
      empreendimento: d.empreendimento || "",
      bloco: d.bloco || "",
      apartamento: d.unidade || "",
      andar: d.andar || "",
      cota: d.cota || "",
      fracao: d.fracao || "1/52",
      localizacao: d.cidade || "",
      razaoSocial: d.razaoSocial || "",
      cnpj: d.cnpj || "",
      valorTotal: rs(d.precoTotal || d.precoCota) || "",
      corretagem: rs(d.precoIntermediacao) || "",
      valorPago: rs(d.valorPagoSugerido) || "",
      formaPagamentoEntrada: d.formaPagamentoEntrada || "",
      formaReembolso: d.formaReembolso || "",
      dataAssinatura: d.dataAssinatura || "",
      telefone: d.telefone || "",
      email: d.email || "",
      endereco: d.endereco || "",
      // só o titular do contrato assina o distrato — cônjuge vai nas observações
      conjuge: {},
      pix: "",
      valorReembolso: "",
      clausulaExtra: "",
      assinaturaEmpresa: "",
      referenciaValor: "",
      parcelas: d.parcelas || [],
      observacoes: ""
    };
    f.observacoes = observacoesDaExtracao(d, f);
    return normalizar(f);
  }

  function editarCliente(id, criando) {
    var c = criando
      ? normalizar({ id: "", empresa: "GAV", nacionalidade: "brasileiro(a)", fracao: "1/52", parcelas: [] })
      : acharCliente(id);
    if (!c) return;

    var html = '<form id="formEdit" autocomplete="off">';

    // Botão "Ler contrato (PDF)" só no fluxo de criação — pré-preenche todos os campos
    if (criando) {
      html += '<div class="bloco bloco-ler-pdf">' +
        '<div class="ler-pdf__topo">' +
          '<strong>Preenchimento automático</strong>' +
          '<span class="aviso">Selecione um PDF pra pré-preencher esta ficha, ou vários PDFs de uma vez pra criar N fichas (uma por contrato).</span>' +
        '</div>' +
        '<div class="ler-pdf__acoes">' +
          '<label class="btn btn-primary" for="fileLerContrato">' + ico("pdf") + ' Ler contrato(s) (PDF)</label>' +
          '<input type="file" id="fileLerContrato" accept="application/pdf,.pdf" multiple hidden />' +
          '<span id="lerContratoStatus" class="ler-pdf__status"></span>' +
        '</div>' +
        '<div id="lerContratoRelatorio" class="ler-pdf__relatorio" hidden></div>' +
      '</div>';
    }

    html += '<div class="bloco"><div class="form-grid">';
    html += '<label class="campo"><span>Identificador (id)</span><input type="text" name="id" value="' + esc(c.id) + '"' + (criando ? "" : " readonly") + ' /></label>';
    html += '<label class="campo"><span>Empresa</span><select name="empresa">' +
      '<option value="GAV"' + (c.empresa === "GAV" ? " selected" : "") + ">GAV</option>" +
      Object.keys(EMPRESAS).filter(function (k) { return k !== "GAV"; }).map(function (k) {
        var rot = EMPRESAS[k].rotulo;
        return '<option value="' + esc(rot) + '"' + (c.empresa === rot ? " selected" : "") + ">" + esc(rot) + "</option>";
      }).join("") +
      "</select></label>";
    CAMPOS_TEXTO.forEach(function (f) {
      var v = pegar(c, f[0]);
      if (["valorPago", "valorTotal", "corretagem", "sinal"].indexOf(f[0]) > -1) v = moeda(v);
      html += '<label class="campo' + (f[2] === "full" ? " full" : "") + '"><span>' + esc(f[1]) + "</span>" +
        '<input type="text" name="' + f[0] + '" value="' + esc(v == null ? "" : v) + '" /></label>';
    });
    html += '<label class="campo full"><span>Observações</span><textarea name="observacoes">' + esc(c.observacoes) + "</textarea></label>";
    html += "</div></div>";

    html += '<div class="bloco"><h3>Parcelas</h3><div id="parcelasBox"></div>' +
      '<button type="button" class="btn" id="btnAddParcela">+ Parcela</button></div>';
    html += "</form>";

    var rodape =
      '<button type="button" class="btn" data-fechar>Cancelar</button>' +
      '<button type="button" class="btn btn-primary" data-acao="salvar" data-criando="' + (criando ? "1" : "") + '">Salvar</button>';

    abrirModal(criando ? "Novo cliente" : "Editando: " + (c.nome || c.id), "", html, rodape);

    var box = $("parcelasBox");
    (c.parcelas.length ? c.parcelas : []).forEach(addParcela);
    $("btnAddParcela").addEventListener("click", function () { addParcela({}); });

    // Preenchimento automático a partir do PDF do contrato (1 ou vários)
    if (criando) {
      var input = $("fileLerContrato");
      if (input) input.addEventListener("change", function (e) {
        var files = Array.prototype.slice.call(e.target.files || []);
        e.target.value = "";
        if (!files.length) return;
        if (files.length === 1) preencherComPDF(files[0]);
        else processarVariosPDFs(files);
      });
    }

    function addParcela(p) {
      var div = document.createElement("div");
      div.className = "linha-parcela";
      div.innerHTML =
        '<select data-p="tipo">' +
          ["Entrada", "Sinal", "Saldo", "Corretagem", "Outro"].map(function (t) {
            return '<option' + ((p.tipo || "Entrada") === t ? " selected" : "") + ">" + t + "</option>";
          }).join("") +
        "</select>" +
        '<input data-p="qtd" placeholder="qtd" value="' + esc(p.qtd == null ? "" : p.qtd) + '" />' +
        '<input data-p="valor" placeholder="valor" value="' + esc(moeda(p.valor)) + '" />' +
        '<input data-p="forma" placeholder="forma" value="' + esc(p.forma || "") + '" />' +
        '<input data-p="vencimento" placeholder="1º venc." value="' + esc(p.vencimento || "") + '" />' +
        '<button type="button" class="btn btn-perigo" data-remover>×</button>';
      div.querySelector("[data-remover]").addEventListener("click", function () { div.remove(); });
      box.appendChild(div);
    }
  }

  function salvarEdicao(criando) {
    var form = $("formEdit");
    var dados = {};
    Array.prototype.forEach.call(form.querySelectorAll("[name]"), function (el) {
      var v = el.value.trim();
      if (["valorPago", "valorTotal", "corretagem", "sinal"].indexOf(el.name) > -1) {
        var n = num(v);
        pôr(dados, el.name, n === null ? "" : n);
      } else {
        pôr(dados, el.name, v);
      }
    });
    dados.parcelas = Array.prototype.map.call($("parcelasBox").children, function (div) {
      var p = {};
      Array.prototype.forEach.call(div.querySelectorAll("[data-p]"), function (el) {
        var k = el.getAttribute("data-p"), v = el.value.trim();
        p[k] = (k === "qtd" || k === "valor") ? (num(v) === null ? "" : num(v)) : v;
      });
      return p;
    }).filter(function (p) { return p.tipo || p.valor; });

    if (!dados.id) { alert("Informe um identificador (id) para o cliente."); return; }

    if (criando) {
      if (acharCliente(dados.id)) { alert("Já existe um cliente com o id \"" + dados.id + "\"."); return; }
      // Aviso de duplicata: mesmo CPF + empreendimento + bloco/unidade/cota
      var chaveNovo = chaveDuplicata(normalizar(dados));
      if (chaveNovo) {
        var l = listaCompleta(), existente = null;
        for (var i = 0; i < l.length; i++) {
          if (chaveDuplicata(l[i]) === chaveNovo) { existente = l[i]; break; }
        }
        if (existente) {
          var msg = "ATENÇÃO: já existe uma ficha para este mesmo contrato:\n\n" +
                    "  · ficha " + existente.id + " — " + (existente.nome || "—") + "\n" +
                    "  · " + (existente.empreendimento || "") + " · " +
                    [existente.bloco, existente.unidade || existente.apartamento, existente.cota].filter(Boolean).join("/") + "\n\n" +
                    "Deseja salvar mesmo assim? (Isso vai criar uma duplicata.)";
          if (!confirm(msg)) return;
        }
      }
      store.novos.push(dados);
    } else if (ehNovo(dados.id)) {
      store.novos = store.novos.map(function (c) { return c.id === dados.id ? dados : c; });
    } else {
      store.edits[dados.id] = dados;
    }
    gravarStore(store);
    renderTudo();
    verCliente(dados.id);
  }

  /* ---------- Gerador do corpo do e-mail ----------
     Monta o texto que acompanha o(s) termo(s) de distrato enviados
     para assinatura. Serve para 1 distrato ou vários no mesmo e-mail. */

  var TEXTO_FORMA = {
    "Estorno Cartão": "estorno no cartão utilizado na compra",
    "Estorno PIX": "estorno via PIX na chave informada no termo",
    "Estorno TED": "devolução por transferência bancária (TED) na conta informada no termo",
    "Reembolso": "reembolso na chave PIX informada no termo",
    "Reembolso + Estorno": "reembolso via TED/PIX + cancelamento do parcelamento no cartão",
    "Cheque": "cheque"
  };

  function nomeProprio(s) {
    return String(s || "").toLowerCase()
      .replace(/(^|\s)([a-zà-ú])/g, function (m, a, b) { return a + b.toUpperCase(); })
      .replace(/\s(Da|De|Do|Das|Dos|E)\s/g, function (m) { return m.toLowerCase(); });
  }
  function porExtensoDe(v) {
    var n = num(v);
    return n === null ? "" : " (" + valorPorExtenso(n) + ")";
  }

  // quem assina o distrato: o titular e, quando existir, o cônjuge anuente
  function signatarios(cs) {
    var out = [];
    cs.forEach(function (c) {
      [{ nome: c.nome, email: c.email },
       { nome: c.conjuge.nome, email: c.conjuge.email }].forEach(function (p) {
        if (!p.nome) return;
        var ja = out.some(function (x) { return semAcento(x.nome) === semAcento(p.nome); });
        if (!ja) out.push(p);
      });
    });
    return out;
  }
  function juntarNomes(arr) {
    if (arr.length <= 1) return arr[0] || "";
    return arr.slice(0, -1).join(", ") + " e " + arr[arr.length - 1];
  }

  // Notas de envio personalizadas (campo notaEnvio de cada ficha)
  function notasEnvio(cs) {
    var notas = [];
    cs.forEach(function (c) {
      if (c.notaEnvio && notas.indexOf(c.notaEnvio) < 0) notas.push(c.notaEnvio);
    });
    return notas.length ? "*Importante:* " + notas.join(" ") + "\n\n" : "";
  }

  /* Quando alguma ficha do conjunto traz valorReembolso, o valor a devolver é do
     conjunto inteiro e não de cada cota — parte do que foi pago fica retida. Aí as
     linhas saem sem valor e só o total aparece, pra não prometer o valor errado. */
  function reembolsoDoConjunto(cs) {
    for (var i = 0; i < cs.length; i++) {
      var v = num(cs[i].valorReembolso);
      if (v) return v;
    }
    return 0;
  }

  function montarEmail(cs) {
    var um = cs.length === 1;
    var mesmaPessoa = cs.every(function (c) { return c.cpf && c.cpf === cs[0].cpf; });
    var precisaPix = cs.some(function (c) { var f = formaReembolso(c); return f === "Reembolso" || f === "Reembolso + Estorno" || f === "Estorno PIX"; });

    // o e-mail vai para todos que assinam — inclusive o cônjuge, quando houver
    var quemAssina = signatarios(cs);
    var destinos = [];
    quemAssina.forEach(function (p) {
      if (p.email && destinos.indexOf(p.email) < 0) destinos.push(p.email);
    });

    // no e-mail é sempre "Prezado(a)" — não tenta adivinhar gênero
    var saudacao = quemAssina.length === 1
      ? "Prezado(a) " + nomeProprio(quemAssina[0].nome) + ","
      : "Prezados(as) " + juntarNomes(quemAssina.map(function (p) { return nomeProprio(p.nome); })) + ",";

    var ovrEmail = reembolsoDoConjunto(cs);

    var itens = cs.map(function (c) {
      var cab = [];
      if (!um && !mesmaPessoa) cab.push(nomeProprio(c.nome));
      cab.push(c.empreendimento || "—");
      var imovel = [unidadeDistrato(c), cotaDistrato(c)].filter(Boolean).join(", ");
      if (imovel) cab.push(imovel);
      return "- " + cab.join(" — ") + (ovrEmail ? "" :
        "\n  Valor a devolver: " + (rs(c.valorPago) || "—") + porExtensoDe(c.valorPago) +
        " — " + (TEXTO_FORMA[formaReembolso(c)] || TEXTO_FORMA["Reembolso"]));
    }).join("\n");

    // Quando a ficha traz uma abertura própria, o e-mail não é o de sempre:
    // serve pra caso como um segundo termo, em que o cancelamento já foi feito.
    var abertura = cs[0].emailAbertura || "";

    // Se o modelo já imprime a chave PIX no documento, não faz sentido pedir
    // pro cliente preencher — só o modelo Golden faz isso hoje.
    var pixJaNoDoc = cs.every(function (c) {
      return String(c.modeloDistrato || "").toLowerCase() === "golden" && txt(c.pix);
    });
    // No Estorno TED o documento traz um quadro de dados bancários no lugar
    // da linha do PIX — é isso que o cliente precisa preencher.
    var precisaBanco = cs.some(function (c) { return formaReembolso(c) === "Estorno TED"; });

    // Agora sempre é 1 Termo consolidado, mesmo com N contratos.
    var passos = ["1. Confira os dados do termo;"];
    if (precisaPix && !pixJaNoDoc) {
      passos.push((passos.length + 1) + ". Preencha a chave PIX para o reembolso no campo indicado no documento;");
    }
    if (precisaBanco) {
      passos.push((passos.length + 1) + ". Preencha os dados bancários para a transferência — banco, agência, conta, titular e CPF — no quadro indicado no documento;");
    }
    passos.push((passos.length + 1) + ". Assine o termo e devolva respondendo a este e-mail.");

    var total = ovrEmail || cs.reduce(function (s, c) { return s + (num(c.valorPago) || 0); }, 0);

    var corpo =
      saudacao + "\n\n" +
      (abertura || ("Segue em anexo " + termoTexto(1, true) +
        (um ? " referente ao contrato" : " referente aos contratos") + " de multipropriedade abaixo, para assinatura:")) +
      "\n\n" + itens + "\n\n" +
      (um && !ovrEmail ? "" : "Total a devolver: " + rs(total) + porExtensoDe(total) +
        (ovrEmail ? " — " + (TEXTO_FORMA[formaReembolso(cs[0])] || TEXTO_FORMA["Reembolso"]) : "") + "\n\n") +
      (abertura ? "Para seguirmos com o pagamento, pedimos que:\n\n"
                : "Para darmos andamento ao cancelamento e à devolução dos valores, pedimos que:\n\n") +
      passos.join("\n") + "\n\n" +
      notasEnvio(cs) +
      "Assim que recebermos o termo assinado, seguimos com o processo.\n\n" +
      "Qualquer dúvida, é só responder este e-mail.\n\n" +
      "Atenciosamente,";

    var quem = (um || mesmaPessoa)
      ? nomeProprio(cs[0].nome)
      : cs.map(function (c) { return nomeProprio(c.nome); }).join(" e ");

    var assunto = cs[0].emailAssunto || (termoTexto(1) + " para assinatura — " + quem +
      (um ? " — " + (cs[0].empreendimento || "") : ""));

    return { assunto: assunto, corpo: corpo, destinos: destinos };
  }

  /* ---------- Mensagem de WhatsApp ----------
     Mais curta e informal que o e-mail. Usa *asterisco* para negrito,
     que é como o WhatsApp formata. */
  function primeiroNome(s) {
    return nomeProprio(txt(s).split(/\s+/)[0] || "");
  }
  function telDigitos(c) {
    var d = txt(c.telefone).replace(/\D/g, "");
    if (!d) return "";
    if (d.length === 10 || d.length === 11) return "55" + d;
    if (d.length === 12 || d.length === 13) return d;
    return d;
  }

  function montarWhats(cs) {
    var um = cs.length === 1;
    var mesmaPessoa = cs.every(function (c) { return c.cpf && c.cpf === cs[0].cpf; });
    var precisaPix = cs.some(function (c) { var f = formaReembolso(c); return f === "Reembolso" || f === "Reembolso + Estorno" || f === "Estorno PIX"; });

    var quem = (um || mesmaPessoa)
      ? primeiroNome(cs[0].nome)
      : cs.map(function (c) { return primeiroNome(c.nome); }).join(" e ");

    var ovrWhats = reembolsoDoConjunto(cs);

    var itens = cs.map(function (c) {
      var imovel = [unidadeDistrato(c), cotaDistrato(c)].filter(Boolean).join(", ");
      var quemItem = (!um && !mesmaPessoa) ? nomeProprio(c.nome) + " — " : "";
      return "*" + (c.empreendimento || "—") + "* — " + quemItem + imovel + (ovrWhats ? "" :
        "\nValor a devolver: *" + (rs(c.valorPago) || "—") + "* — " + (TEXTO_FORMA[formaReembolso(c)] || TEXTO_FORMA["Reembolso"]));
    }).join("\n\n");

    var passos = ["1. Conferir os dados do termo;"];
    if (precisaPix) passos.push((passos.length + 1) + ". Preencher a chave PIX no campo indicado;");
    if (cs.some(function (c) { return formaReembolso(c) === "Estorno TED"; })) {
      passos.push((passos.length + 1) + ". Preencher os dados bancários pra TED — banco, agência, conta e titular — no quadro indicado;");
    }
    passos.push((passos.length + 1) + ". Assinar e me devolver o documento.");

    var total = ovrWhats || cs.reduce(function (s, c) { return s + (num(c.valorPago) || 0); }, 0);

    var texto =
      "Olá, " + quem + "! Tudo bem?\n\n" +
      "Estou te enviando o *" + termoTexto(1) + "*" +
      (um ? " do seu contrato" : " dos seus contratos") + " de multipropriedade para assinatura:\n\n" +
      itens + "\n\n" +
      (um && !ovrWhats ? "" : "*Total a devolver: " + rs(total) + "*" +
        (ovrWhats ? " — " + (TEXTO_FORMA[formaReembolso(cs[0])] || TEXTO_FORMA["Reembolso"]) : "") + "\n\n") +
      "Para dar andamento, é só:\n" +
      passos.join("\n") + "\n\n" +
      notasEnvio(cs) +
      "Qualquer dúvida, me chama por aqui.";

    var tel = telDigitos(cs[0]);
    return { texto: texto, tel: tel, telFmt: txt(cs[0].telefone) };
  }

  /* ---------- Aviso no WhatsApp de que o termo foi por e-mail ----------
     Mensagem curta, só pra avisar que o documento já está na caixa dele. */
  function montarAviso(cs) {
    var um = cs.length === 1;
    var mesmaPessoa = cs.every(function (c) { return c.cpf && c.cpf === cs[0].cpf; });

    var quem = (um || mesmaPessoa)
      ? primeiroNome(cs[0].nome)
      : cs.map(function (c) { return primeiroNome(c.nome); }).join(" e ");

    var mail = txt(cs[0].email);
    var mesmoMail = cs.every(function (c) { return txt(c.email) === mail; });

    var texto =
      "Olá, " + quem + "! Tudo bem?\n\n" +
      "Acabei de te enviar por e-mail o *" + termoTexto(1) + "*" +
      " para assinatura" + (mail && mesmoMail ? ", no endereço " + mail : "") + ".\n\n" +
      "Dá uma olhada na caixa de entrada — se não achar, confere o spam/lixo eletrônico.\n\n" +
      "É só conferir os dados, assinar e me devolver: pode responder o próprio e-mail ou " +
      "mandar por aqui mesmo, como preferir. Qualquer dúvida, me chama.";

    return { texto: texto, tel: telDigitos(cs[0]), telFmt: txt(cs[0].telefone) };
  }

  /* ---------- Falta contrato (pedir o anexo que esqueceram) ---------- */
  function montarFaltaContrato(cs) {
    var um = cs.length === 1;
    var mesmaPessoa = cs.every(function (c) { return c.cpf && c.cpf === cs[0].cpf; });

    var quemAssina = signatarios(cs);
    var destinos = [];
    quemAssina.forEach(function (p) {
      if (p.email && destinos.indexOf(p.email) < 0) destinos.push(p.email);
    });

    var saudacao = quemAssina.length === 1
      ? "Prezado(a) " + nomeProprio(quemAssina[0].nome) + ","
      : "Prezados(as) " + juntarNomes(quemAssina.map(function (p) { return nomeProprio(p.nome); })) + ",";

    var corpo =
      saudacao + "\n\n" +
      "Recebemos sua solicitação de distrato, porém não identificamos o contrato em anexo no e-mail.\n\n" +
      "Para que possamos dar andamento ao processo, pedimos que envie em resposta a este e-mail:\n\n" +
      "1. O contrato de compra e venda (PDF assinado);\n" +
      "2. Comprovantes de pagamento, se houver.\n\n" +
      "Assim que recebermos a documentação, daremos sequência ao seu pedido.\n\n" +
      "Qualquer dúvida, é só responder este e-mail.\n\n" +
      "Atenciosamente,";

    var quem = (um || mesmaPessoa)
      ? nomeProprio(cs[0].nome)
      : cs.map(function (c) { return nomeProprio(c.nome); }).join(" e ");

    var assunto = "Re: Solicitação de distrato — " + quem + " — falta contrato em anexo";

    return { assunto: assunto, corpo: corpo, destinos: destinos };
  }

  function montarFaltaContratoWhats(cs) {
    var um = cs.length === 1;
    var mesmaPessoa = cs.every(function (c) { return c.cpf && c.cpf === cs[0].cpf; });

    var quem = (um || mesmaPessoa)
      ? primeiroNome(cs[0].nome)
      : cs.map(function (c) { return primeiroNome(c.nome); }).join(" e ");

    var texto =
      "Olá, " + quem + "! Tudo bem?\n\n" +
      "Recebi sua solicitação de distrato, mas não veio o contrato em anexo no e-mail.\n\n" +
      "Para dar andamento, preciso que me envie:\n" +
      "1. O contrato de compra e venda (PDF assinado);\n" +
      "2. Comprovantes de pagamento, se tiver.\n\n" +
      "Pode responder o próprio e-mail ou mandar por aqui mesmo. Qualquer dúvida, me chama.";

    return { texto: texto, tel: telDigitos(cs[0]), telFmt: txt(cs[0].telefone) };
  }

  /* ---------- Modal standalone: Falta contrato (sem ficha) ---------- */
  function abrirFaltaContrato() {
    var html =
      '<div class="bloco"><h3>Nome do cliente</h3>' +
        '<input type="text" class="assunto" id="fcNome" placeholder="Ex.: João da Silva" /></div>' +
      '<div class="bloco"><h3>E-mail do cliente</h3>' +
        '<input type="text" class="assunto" id="fcEmail" placeholder="Ex.: joao@email.com" /></div>' +
      '<div id="fcSaida"></div>';

    abrirModal("Falta contrato", "", html, "");
    renderFaltaContrato();

    var corpo = $("mdCorpo");
    if (corpo) corpo.addEventListener("input", function (e) {
      if (e.target.id === "fcNome" || e.target.id === "fcEmail") renderFaltaContrato();
    });
  }

  function renderFaltaContrato() {
    var saida = $("fcSaida");
    if (!saida) return;

    var nome = txt($("fcNome") ? $("fcNome").value : "");
    var email = txt($("fcEmail") ? $("fcEmail").value : "");

    var saudacao = nome
      ? "Prezado(a) " + nomeProprio(nome) + ","
      : "Prezado(a),";

    var corpo =
      saudacao + "\n\n" +
      "Recebemos sua solicitação de distrato, porém não identificamos o contrato em anexo no e-mail.\n\n" +
      "Para que possamos dar andamento ao processo, pedimos que envie em resposta a este e-mail:\n\n" +
      "1. O contrato de compra e venda (PDF assinado);\n" +
      "2. Comprovantes de pagamento, se houver.\n\n" +
      "Assim que recebermos a documentação, daremos sequência ao seu pedido.\n\n" +
      "Qualquer dúvida, é só responder este e-mail.\n\n" +
      "Atenciosamente,";

    var assunto = "Re: Solicitação de distrato" +
      (nome ? " — " + nomeProprio(nome) : "") +
      " — falta contrato em anexo";

    saida.innerHTML =
      '<div class="bloco"><h3>Assunto</h3>' +
        '<input type="text" class="assunto" id="fcAssunto" value="' + esc(assunto) + '" /></div>' +
      '<div class="bloco"><h3>Corpo do e-mail</h3>' +
        '<textarea class="codigo email" id="fcCorpo">' + esc(corpo) + '</textarea></div>';

    $("mdRodape").innerHTML =
      '<button type="button" class="btn" data-fechar>Fechar</button>' +
      (email ? '<button type="button" class="btn" data-acao="copiar-fc-email">Copiar e-mail</button>' : "") +
      '<button type="button" class="btn" data-acao="copiar-fc-assunto">Copiar assunto</button>' +
      '<button type="button" class="btn btn-primary" data-acao="copiar-fc-corpo">Copiar corpo</button>';
  }

  /* ---------- Cláusulas do distrato ----------
     Não há mais cláusula automática de prazo de pagamento: o distrato só
     recebe o que estiver escrito no campo "Cláusula extra" da ficha.
     Uma linha do campo = um parágrafo no documento. */
  function clausulasDoDistrato(c) {
    var lista = [];
    txt(c.clausulaExtra).split("\n").forEach(function (linha) {
      linha = linha.trim();
      if (linha) lista.push(linha);
    });
    return lista;
  }

  /* ---------- Protocolo e link de WhatsApp do atendimento ----------
     O número muda conforme a empresa da ficha. Troque aqui se mudar. */
  // o número de cada empresa mora em EMPRESAS, no topo do arquivo
  function whatsappDe(x) { return empresaDe(x).whatsapp || ""; }

  // protocolo fixo por ficha: sai do número da proposta que está no id
  function protocoloDe(c) {
    var num = (String(c.id).match(/\d{4,}/) || [])[0];
    if (num) return "DIST-" + num;
    var h = 0, s = String(c.id);
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000000;
    return "DIST-" + String(h).padStart(6, "0");
  }

  // link que o cliente clica: já abre a conversa com a mensagem escrita,
  // identificando quem é, o imóvel e o protocolo
  function linkWhatsCliente(c) {
    var numero = whatsappDe(c);
    if (!numero) return "";
    var imovel = [c.empreendimento, unidadeDistrato(c), cotaDistrato(c)].filter(Boolean).join(", ");
    var texto =
      "Olá! Sou " + nomeProprio(c.nome) + (c.cpf ? ", CPF " + c.cpf : "") + ". " +
      "Protocolo " + protocoloDe(c) + " — " + imovel + ". " +
      "Gostaria de dar sequência ao meu reembolso.";
    return "https://wa.me/" + numero + "?text=" + encodeURIComponent(texto);
  }

  var emailSel = null;       // {id: true} enquanto o painel de mensagem está aberto
  var emailModo = "email";   // "email" | "whatsapp" | "aviso" | "falta-contrato"
  var emailCorrigido = false; // reenvio: troca o texto para "termo corrigido"

  // "o Termo de Distrato" / "os 2 Termos de Distrato corrigidos" etc.
  function termoTexto(qtd, comArtigo) {
    var um = qtd === 1;
    var corpo = um
      ? "Termo de Distrato" + (emailCorrigido ? " corrigido" : "")
      : qtd + " Termos de Distrato" + (emailCorrigido ? " corrigidos" : "");
    if (!comArtigo) return corpo;
    return (um ? "o " : "os ") + corpo;
  }

  function abrirEmail(ids) {
    var sel = {};
    (ids || []).forEach(function (id) { sel[id] = true; });

    var lista = listaPorStatus().map(function (c) {
      return '<label class="pick"><input type="checkbox" data-pick="' + esc(c.id) + '"' + (sel[c.id] ? " checked" : "") + " />" +
        "<span><b>" + esc(c.nome || c.id) + "</b><small>" + esc([c.empresa, c.empreendimento, rs(c.valorPago)].filter(Boolean).join(" · ")) + "</small></span></label>";
    }).join("");

    abrirModal("Gerar mensagem", "",
      '<div class="bloco"><h3>Distratos que vão nesta mensagem</h3><div class="picks">' + lista + "</div></div>" +
      '<div id="emailSaida"></div>', "");

    emailCorrigido = false;   // cada painel abre como envio normal
    emailSel = sel;   // só depois de abrirModal, que zera o modo mensagem
    renderEmail();
  }

  function renderEmail() {
    var saida = $("emailSaida");
    if (!saida || !emailSel) return;

    var escolhidos = listaCompleta().filter(function (c) { return emailSel[c.id]; });
    if (!escolhidos.length) {
      saida.innerHTML = '<p class="aviso">Marque pelo menos um distrato acima.</p>';
      $("mdRodape").innerHTML = '<button type="button" class="btn" data-fechar>Fechar</button>';
      return;
    }

    var abas = '<div class="abas">' +
      '<button type="button" class="aba' + (emailModo === "email" ? " ativa" : "") + '" data-modo="email">E-mail</button>' +
      '<button type="button" class="aba' + (emailModo === "whatsapp" ? " ativa" : "") + '" data-modo="whatsapp">WhatsApp</button>' +
      '<button type="button" class="aba' + (emailModo === "aviso" ? " ativa" : "") + '" data-modo="aviso">Avisei por e-mail</button>' +
      '<label class="corrigido"><input type="checkbox" id="chkCorrigido"' + (emailCorrigido ? " checked" : "") + " />" +
        "<span>Termo corrigido (reenvio)</span></label>" +
      "</div>";

    if (emailModo === "whatsapp" || emailModo === "aviso") {
      var wa = emailModo === "aviso" ? montarAviso(escolhidos) : montarWhats(escolhidos);
      saida.innerHTML = abas +
        '<div class="bloco"><h3>' + (emailModo === "aviso" ? "Aviso de que o termo foi por e-mail" : "Mensagem de WhatsApp") + "</h3>" +
          '<textarea class="codigo email" id="emWhats">' + esc(wa.texto) + "</textarea>" +
          '<p class="aviso">' + (wa.tel
            ? "Abre a conversa com " + esc(wa.telFmt) + " e a mensagem já vai escrita — você só confere e envia."
            : "Sem telefone nesta ficha. Copie a mensagem e cole no WhatsApp.") + "</p>" +
        "</div>";
      $("mdRodape").innerHTML =
        '<button type="button" class="btn" data-fechar>Fechar</button>' +
        (wa.tel ? '<button type="button" class="btn" data-acao="abrir-whats" data-tel="' + esc(wa.tel) + '">Abrir no WhatsApp</button>' : "") +
        '<button type="button" class="btn btn-primary" data-acao="copiar-whats">Copiar mensagem</button>';
      return;
    }

    var em = montarEmail(escolhidos);
    var destinos = em.destinos;
    saida.innerHTML = abas +
      (destinos.length
        ? '<div class="bloco"><h3>Para</h3><input type="text" class="assunto" id="emPara" value="' + esc(destinos.join("; ")) + '" /></div>'
        : "") +
      '<div class="bloco"><h3>Assunto</h3><input type="text" class="assunto" id="emAssunto" value="' + esc(em.assunto) + '" /></div>' +
      '<div class="bloco"><h3>Corpo do e-mail</h3><textarea class="codigo email" id="emCorpo">' + esc(em.corpo) + "</textarea></div>" +
      (escolhidos.length === 1
        ? '<div class="bloco"><h3>Link do WhatsApp com protocolo ' + esc(protocoloDe(escolhidos[0])) + "</h3>" +
            (linkWhatsCliente(escolhidos[0])
              ? '<input type="text" class="assunto" id="emLink" value="' + esc(linkWhatsCliente(escolhidos[0])) + '" />' +
                '<p class="aviso">Cole no e-mail. O cliente clica e a conversa já abre com o nome, o CPF e o protocolo escritos.</p>'
              : '<p class="aviso">Sem número de WhatsApp cadastrado para ' + esc(escolhidos[0].empresa) +
                " — preencher em EMPRESAS, no topo do app.js.</p>") +
          "</div>"
        : "");
    $("mdRodape").innerHTML =
      '<button type="button" class="btn" data-fechar>Fechar</button>' +
      (destinos.length ? '<button type="button" class="btn" data-acao="copiar-para">Copiar e-mail</button>' : "") +
      '<button type="button" class="btn" data-acao="copiar-assunto">Copiar assunto</button>' +
      (escolhidos.length === 1 && linkWhatsCliente(escolhidos[0])
        ? '<button type="button" class="btn" data-acao="copiar-link">Copiar link</button>' : "") +
      '<button type="button" class="btn btn-primary" data-acao="copiar-corpo">Copiar corpo</button>';
  }

  /* ---------- Comprovante de reembolso (ferramentas GAV / WAM) ---------- */
  function pastaComprovante(empresa) {
    return empresaDe(empresa).comprovante;
  }
  // vocabulário do comprovante (as ferramentas GAV/WAM usam outros rótulos)
  var FORMA_COMPROVANTE = {
    "Reembolso": "PIX",
    "Estorno Cartão": "Estorno no cartão",
    "Estorno PIX": "Estorno via PIX",
    "Estorno TED": "Estorno TED",
    "Reembolso + Estorno": "PIX",
    "Reembolso + Estorno Cartão": "PIX",
    "Cheque": "Transferência bancária"
  };

  function enfileirarComprovante(c, dados, lista) {
    try {
      localStorage.setItem("comprovante-prefill", JSON.stringify({
        empresa: c.empresa,
        cliente: c.nome,
        cpf: c.cpf,
        empreendimento: c.empreendimento,
        cota: (lista || [c]).map(cotaDistrato).join(" e "),
        valor: moeda(dados.valor),
        forma: FORMA_COMPROVANTE[dados.forma] || "PIX",
        chavePix: dados.pix || c.pix || "",
        protocolo: ""
      }));
    } catch (e) {}
  }

  function abrirComprovante(empresa) {
    var pasta = pastaComprovante(empresa);
    try {
      if (window.top !== window.self) {
        window.top.location.href = "../../index.html#tool/" + pasta;
        return;
      }
    } catch (e) { /* sem acesso ao topo: abre no próprio quadro */ }
    location.href = "../" + pasta + "/index.html";
  }

  /* ---------- Criar reembolso ---------- */
  // descrição curta do imóvel de uma cota
  function imovelCurto(c) {
    return [c.empreendimento, blocoRotulado(c), c.apartamento ? "Apto " + c.apartamento : "", c.cota ? "Cota " + c.cota : ""]
      .filter(Boolean).join(" · ");
  }

  function formReembolso(ids) {
    var lista = (typeof ids === "string" ? [ids] : ids || [])
      .map(acharCliente).filter(Boolean);
    if (!lista.length) return;

    var c = lista[0];
    var imovel = lista.map(imovelCurto).join("  +  ");
    var soma = lista.reduce(function (s, x) { return s + (num(x.valorPago) || 0); }, 0);
    var somaOvr = reembolsoDoConjunto(lista);
    if (somaOvr) soma = somaOvr;

    var formas = ["Reembolso", "Estorno Cartão", "Estorno PIX", "Cheque"];
    var atual = formaReembolso(c);

    abrirModal(lista.length > 1 ? "Criar reembolso (" + lista.length + " cotas)" : "Criar reembolso", c.empresa,
      '<form id="formReemb" autocomplete="off"><div class="form-grid">' +
        '<label class="campo full"><span>Cliente</span><input type="text" value="' + esc(c.nome) + '" disabled /></label>' +
        (lista.length > 1
          ? '<label class="campo full"><span>Cotas incluídas</span><input type="text" value="' + esc(imovel) + '" disabled /></label>'
          : "") +
        '<label class="campo"><span>Valor reembolsado (R$)</span><input type="text" name="valor" value="' + esc(moeda(soma)) + '" /></label>' +
        '<label class="campo"><span>Data</span><input type="date" name="data" value="' + esc(hojeISO()) + '" /></label>' +
        '<label class="campo"><span>Forma</span><select name="forma">' +
          formas.map(function (f) { return '<option' + (f === atual ? " selected" : "") + ">" + f + "</option>"; }).join("") +
        "</select></label>" +
        '<label class="campo"><span>Chave PIX <small>(se houver)</small></span><input type="text" name="pix" value="' + esc(c.pix) + '" /></label>' +
        '<label class="campo full"><span>Observação</span><input type="text" name="obs" placeholder="nº do comprovante, quem autorizou, etc." /></label>' +
      "</div></form>" +
      '<p class="aviso">Fica salvo na aba <b>Reembolsos</b> e na ficha do cliente. Só sai se você clicar em Excluir.</p>' +
      '<div class="bloco"><h3>Para colar no comprovante ' + esc(c.empresa) + "</h3>" +
        '<textarea class="codigo" id="reembCola" style="min-height:150px"></textarea></div>',
      '<button type="button" class="btn" data-fechar>Cancelar</button>' +
      '<button type="button" class="btn" data-acao="copiar-cola">Copiar dados</button>' +
      '<button type="button" class="btn" data-acao="salvar-reembolso" data-ids="' + esc(lista.map(function(x){return x.id;}).join("|")) + '" data-imovel="' + esc(imovel) + '">Salvar</button>' +
      '<button type="button" class="btn btn-primary" data-acao="salvar-reembolso" data-abrir="1" data-ids="' + esc(lista.map(function(x){return x.id;}).join("|")) + '" data-imovel="' + esc(imovel) + '">Salvar e abrir comprovante</button>');

    atualizarCola(c, lista);
    $("formReemb").addEventListener("input", function () { atualizarCola(c, lista); });
    $("formReemb").addEventListener("change", function () { atualizarCola(c, lista); });
  }

  // o comprovante GAV/WAM não aceita dados por fora, então deixo os campos
  // prontos na ordem do formulário dele para copiar e colar
  function atualizarCola(c, lista) {
    var f = $("formReemb"), cola = $("reembCola");
    if (!f || !cola) return;
    function v(n) { var el = f.querySelector('[name="' + n + '"]'); return el ? el.value.trim() : ""; }
    cola.value =
      "Cliente: " + c.nome + "\n" +
      "CPF: " + c.cpf + "\n" +
      "Empreendimento: " + c.empreendimento + "\n" +
      "Cota: " + (lista || [c]).map(cotaDistrato).join(" e ") + "\n" +
      "Valor: " + v("valor") + "\n" +
      "Forma: " + (FORMA_COMPROVANTE[v("forma")] || "PIX") + "\n" +
      "Chave PIX: " + v("pix");
  }

  function salvarFormReembolso(idsTxt, imovel, abrir) {
    var lista = String(idsTxt || "").split("|").map(acharCliente).filter(Boolean);
    if (!lista.length) return;
    var c = lista[0], clienteId = c.id;
    var f = $("formReemb");
    function v(n) { var el = f.querySelector('[name="' + n + '"]'); return el ? el.value.trim() : ""; }

    var valor = num(v("valor"));
    if (valor === null || valor <= 0) { alert("Informe o valor do reembolso."); return; }

    var reg = {
      id: novoIdReembolso(),
      clienteId: clienteId,
      clienteIds: lista.map(function (x) { return x.id; }),
      cliente: c.nome,
      empresa: c.empresa,
      imovel: imovel,
      valor: valor,
      data: v("data") || hojeISO(),
      forma: v("forma") || "Reembolso",
      pix: v("pix"),
      obs: v("obs")
    };
    salvarReembolso(reg);
    renderTudo();
    if (abrir) { enfileirarComprovante(c, reg, lista); abrirComprovante(c.empresa); return; }
    verCliente(clienteId);
  }

  /* ---------- Exportar clientes.js ---------- */
  function exportar() {
    var l = listaCompleta().map(function (c) {
      return {
        id: c.id, nome: c.nome, cpf: c.cpf, rg: c.rg,
        nacionalidade: c.nacionalidade, estadoCivil: c.estadoCivil,
        conjuge: c.conjuge,
        empreendimento: c.empreendimento, bloco: c.bloco, apartamento: c.apartamento, andar: c.andar,
        cota: c.cota, fracao: c.fracao, localizacao: c.localizacao,
        empresa: c.empresa, razaoSocial: c.razaoSocial, cnpj: c.cnpj,
        valorPago: c.valorPago, valorTotal: c.valorTotal, corretagem: c.corretagem, sinal: c.sinal,
        parcelas: c.parcelas, arquivos: c.arquivos,
        formaPagamentoEntrada: c.formaPagamentoEntrada, formaReembolso: c.formaReembolso, dataAssinatura: c.dataAssinatura, telefone: c.telefone, email: c.email,
        endereco: c.endereco, profissao: c.profissao, valorReembolso: c.valorReembolso,
        pix: c.pix, clausulaExtra: c.clausulaExtra, assinaturaEmpresa: c.assinaturaEmpresa, referenciaValor: c.referenciaValor, observacoes: c.observacoes
      };
    });
    var codigo = "window.CLIENTES = " + JSON.stringify(l, null, 2) + ";\n";

    abrirModal("Exportar clientes.js", "",
      '<p class="aviso">Copie o código abaixo e cole em <b>ferramentas/contratos/clientes.js</b> ' +
      "(substituindo a linha <code>window.CLIENTES = [...]</code>). Assim as edições feitas aqui " +
      "passam a valer em qualquer computador, não só neste navegador.</p>" +
      '<textarea class="codigo" id="codigoExport" readonly>' + esc(codigo) + "</textarea>",
      '<button type="button" class="btn" data-fechar>Fechar</button>' +
      '<button type="button" class="btn btn-primary" data-acao="copiar">Copiar código</button>');
  }

  /* ---------- Gerar distrato (preenche o Termo de Distrato) ---------- */

  // Documento base do Termo de Distrato (cópia do modelo), usado só como
  // reserva quando ainda não existe nada salvo na ferramenta de distrato.
  function docBase(empresa) {
    var pagadora = empresaDe(empresa).pagadora;
    var logo = empresaDe(empresa).logo;
    return '' +
'<div class="doc-logo" id="docLogo" contenteditable="false"><img src="' + logo + '" alt="" id="docLogoImg" /></div>' +
'<hr class="doc-rule" />' +
'<h1 class="doc-title">TERMO DE DISTRATO AO CONTRATO PARTICULAR DE PROMESSA DE VENDA E COMPRA DE UNIDADE IMOBILIÁRIA.</h1>' +
'<p class="doc-p">Por este instrumento eu <b id="pv_nome" class="up">NOME DO CLIENTE</b>, <span id="pv_nac">brasileiro(a)</span>, <span id="pv_ec">Solteiro(a)</span>, titular da CI/RG <b id="pv_rg">—</b> e do CPF: <b id="pv_cpf">—</b><span id="pv_conjuge"></span> <span id="pv_verbo">manifesto</span> de livre e espontânea vontade, propor o distrato/desistência do negócio veiculado pela PROPOSTA DE PROMESSA DE VENDA E COMPRA DE UNIDADE IMOBILIÁRIA, relativa à aquisição de uma fração de <b id="pv_fracao">1/52</b> do <span id="pv_imoveis"><b>Apartamento 622</b>, nominado <b>Cota 21</b>,</span> do Edifício <b id="pv_edificio">AREYA BARRA RESORT</b>, localizado em <b id="pv_local">ALAGOAS</b>, de propriedade da empresa <b id="pv_empresa">—</b>, inscrita no CNPJ sob o nº <b id="pv_cnpj">—</b>.</p>' +
'<div class="doc-opcoes">' +
'<div class="doc-opcao" id="op_estorno"><span>( <b class="mark" id="ck_estorno">&nbsp;</b> ) Estorno Cartão</span><span>R$ <span id="val_estorno">XXXX,00</span></span></div>' +
'<div class="doc-opcao" id="op_reemb"><span>( <b class="mark" id="ck_reemb">X</b> ) Reembolso</span><span>R$ <span id="val_reemb">1.000,00</span></span></div>' +
'<div class="doc-opcao" id="op_cheque"><span>( <b class="mark" id="ck_cheque">&nbsp;</b> ) Cheque</span><span>R$ <span id="val_cheque">XXXX,00</span></span></div>' +
'</div>' +
'<p class="doc-p doc-p--bold">' + pagadora + ' compromete-se ainda a efetuar <span id="pv_meio">a devolução por transferência bancária</span><span id="pv_rotvalor"> no valor de R$ </span><span id="pv_valor">1.000,00</span> (<span id="pv_extenso">mil reais</span>) <span id="pv_refvalor">referente ao sinal de proposta</span>.</p>' +
'<p class="doc-p" id="linhaCobrancas" hidden><strong>Comprometemos também em efetuar o cancelamento de quaisquer cobranças futuras referente as parcelas firmadas em contrato.</strong></p>' +
'<p class="doc-p">Sendo essa a expressão final de minha vontade assino o presente distrato em 02 (duas) vias de igual teor, em conjunto, e com a concordância da empresa, razão pela qual as partes conferem entre si ampla, plena e irrevogável quitação, declarando-se livres e desimpedidas de qualquer obrigação em razão do aqui acordado.</p>' +
'<p class="doc-p" id="pv_data">__/__/____.</p>' +
'<p class="doc-p doc-pix" id="linhaPix"><strong>Chave PIX para reembolso:</strong> <span id="pv_pix" class="pix-valor"></span></p>' +
'<div id="linhaBanco" class="doc-banco">' +
'<p class="doc-p"><strong>Dados bancários para reembolso via TED:</strong></p>' +
'<p class="doc-p">Banco: ______________________________</p>' +
'<p class="doc-p">Agência: _____________________________</p>' +
'<p class="doc-p">Conta: _______________________________</p>' +
'<p class="doc-p">Titular: ______________________________</p>' +
'<p class="doc-p">CPF/CNPJ: ____________________________</p>' +
'</div>' +
'<div class="doc-assinaturas" id="docAssinaturas">' +
'<div class="doc-assinatura"><div style="text-align:center;margin:0 0 4px;color:#000;font-size:11pt;line-height:1;letter-spacing:-1px">──────────────────────────────────────────</div><div class="doc-assinatura__nome up" id="pv_nome_ass">NOME DO CLIENTE</div></div>' +
'<div class="doc-assinatura" id="assConjuge" hidden><div style="text-align:center;margin:0 0 4px;color:#000;font-size:11pt;line-height:1;letter-spacing:-1px">──────────────────────────────────────────</div><div class="doc-assinatura__nome up" id="pv_nome_conj_ass">CÔNJUGE</div></div>' +
'<div class="doc-assinatura" id="assEmpresa" hidden><div style="text-align:center;margin:0 0 4px;color:#000;font-size:11pt;line-height:1;letter-spacing:-1px">──────────────────────────────────────────</div><div class="doc-assinatura__nome up" id="pv_nome_empresa_ass">EMPRESA</div></div>' +
'</div>' +
'<p class="doc-rodape">Este Quadro-Resumo obedece ao artigo 35-A da Lei Federal nº 4.591/1964 e integra o presente Contrato para todos os fins e efeitos.</p>';
  }

  function estadoCivilSelect(v) {
    var s = semAcento(v);
    if (/uniao/.test(s)) return "União estável";
    if (/casad/.test(s)) return "Casado(a)";
    if (/divorc|separad/.test(s)) return "Divorciado(a)";
    if (/viuv/.test(s)) return "Viúvo(a)";
    return "Solteiro(a)";
  }
  /* Resume a forma de pagamento num rotulo curto. O campo
     formaPagamentoEntrada e texto corrido e longo demais pro card, mas e
     justamente o que falta ver no print que vai pro WhatsApp. Aqui sai so a
     lista de instrumentos, na ordem em que aparecem no texto, de modo que o
     PRINCIPAL vem primeiro - igual a regra do reembolso.
     A ordem dos padroes importa: os especificos consomem o trecho antes que
     um generico o reaproveite ("cartao VISA DEBITO" nao pode virar cartao de
     credito tambem). O trecho casado vira espacos, nao e removido, pra nao
     deslocar as posicoes ja encontradas. */
  var INSTRUMENTOS = [
    [/cartao(\s+(de|do|da|visa|master(card)?|elo|cielo|rede|hiper|amex))*\s+debito|(visa|master(card)?|elo)\s*debito|debito\s*(visa|master(card)?|elo|cielo|rede)|\b1x\s*debito/, "Cartão de débito"],
    [/credito\s*recorrente|recorrente/, "Crédito recorrente"],
    [/cartao|credito|visa|master(card)?|elo|amex|hiper/, "Cartão de crédito"],
    [/debito\s*(em\s*conta|automatico|autorizado)/, "Débito em conta"],
    [/pix/, "PIX"],
    [/boleto/, "Boleto"],
    [/deposito|transferencia|\bted\b|\bdoc\b/, "Depósito/TED"],
    [/cheque/, "Cheque"],
    [/dinheiro|especie/, "Dinheiro"],
    // "debito" solto, sem dizer se e cartao ou conta: fica no rotulo neutro
    [/\bdebito\b/, "Débito"]
  ];
  function instrumentosPagamento(c) {
    var s = semAcento(c.formaPagamentoEntrada);
    if (!s) return "";
    var achados = [];
    INSTRUMENTOS.forEach(function (par) {
      var re = new RegExp(par[0].source, "g"), m;
      while ((m = re.exec(s))) {
        achados.push({ pos: m.index, rot: par[1] });
        s = s.slice(0, m.index) + m[0].replace(/./g, " ") + s.slice(m.index + m[0].length);
      }
    });
    achados.sort(function (a, b) { return a.pos - b.pos; });
    var vistos = [];
    achados.forEach(function (a) { if (vistos.indexOf(a.rot) < 0) vistos.push(a.rot); });
    if (vistos.length > 3) return vistos.slice(0, 3).join(" + ") + " +…";
    return vistos.join(" + ");
  }

  // normalmente sai da forma de pagamento da entrada, mas o campo
  // formaReembolso da ficha manda quando estiver preenchido (pagamento misto)
  function formaReembolso(c) {
    var manual = txt(c.formaReembolso);
    if (/reembolso/i.test(manual) && /estorno/i.test(manual)) return "Reembolso + Estorno";
    if (/estorno.*ted/i.test(manual)) return "Estorno TED";
    if (/estorno.*pix/i.test(manual)) return "Estorno PIX";
    if (/estorno/i.test(manual)) return "Estorno Cartão";
    if (/cheque/i.test(manual)) return "Cheque";
    if (/reembolso/i.test(manual)) return "Reembolso";

    var s = semAcento(c.formaPagamentoEntrada);
    if (/cheque/.test(s)) return "Cheque";
    // o que decide é o INSTRUMENTO PRINCIPAL (o 1º pagamento, antes do "+"),
    // não o "recorrente" que vem depois. Cartão principal -> estorno;
    // depósito/TED/PIX/débito principal -> devolução por transferência.
    var principal = s.split("+")[0];
    // cartão vem ANTES de "debito": "cartão de débito" é cartão, logo estorno.
    // "débito em conta"/"débito automático" não é cartão — esse sim vira reembolso.
    if (/cartao|credito|visa|master|elo|amex|hiper/.test(principal)) return "Estorno Cartão";
    if (/deposit|transfer|ted|doc|pix|boleto|debito/.test(principal)) return "Reembolso";
    // sem instrumento claro no início: cai para o que houver
    if (/cartao|credito/.test(s)) return "Estorno Cartão";
    return "Reembolso";
  }
  // a cota/unidade nem sempre é número (ex.: "Cota SP/I") — leva o rótulo na frente
  // a não ser que o próprio valor já venha com ele
  function blocoRotulado(c) {
    var b = txt(c.bloco);
    if (!b) return "";
    return /^(bloco|torre|quadra)\b/i.test(b) ? b : "Bloco " + b;
  }
  function andarRotulado(c) {
    var a = txt(c.andar);
    if (!a) return "";
    if (/^t$/i.test(a)) return "térreo";
    if (/^\d+$/.test(a)) return a + "º andar";
    return a;   // já vem escrito, ex.: "2º pavimento"
  }
  // o modelo do distrato não tem campo de bloco nem de andar: os dois vão
  // junto da unidade, que é texto livre —> "Apartamento 103, 1º andar, Bloco A1"
  // se a devolução é estorno mas o pagamento foi no débito, a frase do documento
  // tem que dizer débito — o modelo do distrato traz "cartão de crédito" fixo
  function meioDoEstorno(c) {
    if (formaReembolso(c) !== "Estorno Cartão") return "";
    var s = semAcento(c.formaPagamentoEntrada);
    if (/debito/.test(s) && !/credito/.test(s)) return "o estorno no cartão de débito";
    return "";
  }

  function unidadeDistrato(c) {
    var ap = txt(c.apartamento);
    var bl = blocoRotulado(c);
    var an = andarRotulado(c);
    if (!ap) return [an, bl].filter(Boolean).join(", ");
    var u = /^(apartamento|apto|unidade|uh)\b/i.test(ap) ? ap : "Apartamento " + ap;
    return [u, an, bl].filter(Boolean).join(", ");
  }
  function cotaDistrato(c) {
    if (!c.cota) return "";
    return /^cota\b/i.test(c.cota) ? c.cota : "Cota " + c.cota;
  }

  // abre a URL numa aba nova SEM tirar o foco da atual (simula Ctrl/Cmd+clique)
  function abrirEmSegundoPlano(url) {
    var a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener";
    document.body.appendChild(a);
    a.dispatchEvent(new MouseEvent("click", {
      bubbles: true, cancelable: true, view: window,
      ctrlKey: true, metaKey: true   // ctrl no Windows, cmd no Mac -> abre atrás
    }));
    document.body.removeChild(a);
  }

  // ---------------------------------------------------------------
  // Modelo Laghetto Golden: o termo em quadro-geral que a Laghetto
  // assina de verdade, com seções A a D, deduções e dados bancários.
  // A ficha entra nesse caminho quando traz modeloDistrato "golden".
  // ---------------------------------------------------------------
  var GOLDEN_PASTA = "termo-distrato-laghetto-golden";
  var GOLDEN_CHAVE = "termo-distrato-laghetto-golden-v1";

  function usaGolden(c) {
    return String(c && c.modeloDistrato || "").toLowerCase() === "golden";
  }

  function soNumero(v) { return String(v == null ? "" : v).replace(/\D/g, ""); }

  // "R$ 1.234,56" -> "1.234,56"; vazio continua vazio
  function valorSimples(v) {
    var n = num(v);
    return n === null ? "" : moeda(n);
  }

  function gerarDistratoGolden(c, novaGuia) {
    var g = c.golden || {};

    // o cônjuge entra aqui mesmo com a regra geral de deixar fora das fichas:
    // no modelo Golden ele é anuente e o quadro-geral tem lugar pra ele.
    var temConj = !!(g.conjugeNome || (c.conjuge && c.conjuge.nome));

    var campos = {
      f_nome: (c.nome || "").toUpperCase(),
      f_nasc: g.nascimento || "",
      f_nac: "BRASILEIRO (A)",
      f_ec: (c.estadoCivil || "").toUpperCase(),
      f_prof: (c.profissao || "").toUpperCase(),
      f_rg: c.rg || "",
      f_cpf: c.cpf || "",

      f_temConj: temConj,
      f_conj: (g.conjugeNome || (c.conjuge && c.conjuge.nome) || "").toUpperCase(),
      f_conj_prof: (g.conjugeProfissao || "").toUpperCase(),
      f_conj_cpf: g.conjugeCpf || (c.conjuge && c.conjuge.cpf) || "",
      f_conj_nasc: g.conjugeNascimento || "",
      f_conj_rg: g.conjugeRg || (c.conjuge && c.conjuge.rg) || "",

      f_end: g.endereco || c.endereco || "",
      f_bairro: g.bairro || "",
      f_cep: g.cep || "",
      f_cidade: g.cidade || "",
      f_uf: g.uf || "",
      f_tel: c.telefone || "",
      f_email: c.email || "",

      f_razao: (c.razaoSocial || "").toUpperCase(),
      f_cnpj: c.cnpj || "",

      f_unidade: g.unidade || [c.bloco, c.apartamento, c.cota].filter(Boolean).join("/"),
      f_emp: c.empreendimento || "",
      f_ncontrato: g.numeroContrato || "",
      f_dcontrato: g.dataContrato || dataBR(c.dataAssinatura) || "",

      f_pago: valorSimples(c.valorPago),
      f_qtdpagas: g.parcelasPagas == null ? "" : String(g.parcelasPagas),
      f_taxa: valorSimples(g.taxaAdm) || "0,00",
      f_fruicao: valorSimples(g.fruicao) || "0,00",
      f_iptu: valorSimples(g.iptu) || "0,00",
      f_cond: valorSimples(g.condominio) || "0,00",
      f_restituido: valorSimples(g.jaRestituido),

      f_forma: g.formaD || "restituicao",
      f_qtdreceber: g.parcelasAReceber == null ? "1" : String(g.parcelasAReceber),
      f_vparcela: valorSimples(c.valorReembolso) || valorSimples(c.valorPago),
      f_tipoconta: g.tipoConta || "",
      f_pessoa: g.pessoa || "fisica",
      f_banco: g.banco || "",
      f_ag: g.agencia || "",
      f_conta: g.conta || "",
      f_dig: g.digito || "",
      f_terceiro: !!g.titularTerceiro,
      f_titular: g.titular || c.nome || "",
      f_titcpf: g.titularCpf || soNumero(c.cpf),
      f_pix: c.pix || "",

      f_cidadeass: g.cidadeAssinatura || "Gramado - RS",
      f_data: g.dataAssinaturaTermo || hojeISO(),
      f_foro: g.foro || "Porto Alegre – RS",
      f_repvend: g.representante || "",
      f_assEmpresa: c.assinaturaEmpresa || "",
      f_clausula: c.clausulaExtra || "",
      f_t1: g.testemunha1 || "Ayslan Nunes de Araujo",
      f_t1cpf: g.testemunha1Cpf || "401.634.798-01",
      f_t2: g.testemunha2 || "Adriele Goncalves Tozzi",
      f_t2cpf: g.testemunha2Cpf || "038.320.530-18"
    };

    try {
      // sem "edicoes": o documento sai do modelo limpo, sem sobra de outro cliente
      localStorage.setItem(GOLDEN_CHAVE, JSON.stringify({ campos: campos }));
    } catch (e) {
      alert("Não consegui gravar os dados no navegador. Abra o distrato e preencha à mão.");
      return;
    }

    if (novaGuia) { abrirEmSegundoPlano("../" + GOLDEN_PASTA + "/index.html"); return; }
    try {
      if (window.top !== window.self) {
        window.top.location.href = "../../index.html#tool/" + GOLDEN_PASTA;
        return;
      }
    } catch (e) { /* sem acesso ao topo */ }
    location.href = "../" + GOLDEN_PASTA + "/index.html";
  }

  function hojeISO() {
    var d = new Date();
    return d.getFullYear() + "-" +
      String(d.getMonth() + 1).padStart(2, "0") + "-" +
      String(d.getDate()).padStart(2, "0");
  }

  function gerarDistrato(id, novaGuia) {
    var c = acharCliente(id);
    if (!c) return;

    if (usaGolden(c)) { gerarDistratoGolden(c, novaGuia); return; }

    var chave = empresaDe(c).chave;
    var pasta = empresaDe(c).pasta;

    var valorNum = num(c.valorPago);
    // valorReembolso manda no distrato quando preenchido: serve pros casos em que
    // parte do que foi pago não volta pro cliente (fica retida noutra cota, p.ex.).
    var valorOvr = num(c.valorReembolso);
    if (valorOvr) valorNum = valorOvr;
    var valorStr = valorNum === null ? "" : moeda(valorNum);
    var extenso = valorNum === null ? "" : valorPorExtenso(valorNum);
    var forma = formaReembolso(c);
    var temConj = !!c.conjuge.nome;
    var ec = estadoCivilSelect(c.estadoCivil);
    if (temConj && ec !== "Casado(a)" && ec !== "União estável") ec = "Casado(a)";

    // limpa localStorage antigo pra nunca reutilizar HTML editado
    try { localStorage.removeItem(chave); } catch (e) {}

    var campos = {
      f_nome: c.nome,
      f_nac: c.nacionalidade || "brasileiro(a)",
      f_ec: ec,
      f_rg: c.rg,
      f_cpf: c.cpf,
      f_fracao: c.fracao || "",
      f_unidade: unidadeDistrato(c),
      f_cota: cotaDistrato(c),
      f_local: c.localizacao,
      f_edificio: c.empreendimento,
      f_empresa: c.razaoSocial,
      f_cnpj: c.cnpj,
      f_assEmpresa: c.assinaturaEmpresa || "",
      f_refvalor: c.referenciaValor || "",
      f_forma: forma,
      f_valor: valorStr,
      f_extenso: extenso,
      f_pix: "",
      f_conj_nome: c.conjuge.nome,
      f_conj_nac: "brasileiro(a)",
      f_conj_rg: c.conjuge.rg,
      f_conj_cpf: c.conjuge.cpf,
      f_logo_align: "right",
      f_logo_size: "62",
      f_logo_top: "0",
      f_logo_bottom: "6"
    };

    // Campos extras para modo misto (Reembolso + Estorno)
    // Estratégia: identifica a porção de cartão de CRÉDITO (estorno) e
    // calcula reembolso = valorPago − estorno. Aceita 2 formatos de ficha:
    //   - parcelas: [{ tipo, qtd, valor, forma, vencimento }] — formato antigo
    //   - entradas: [{ descricao, valor }] — formato novo (a forma é extraída da descricao)
    if (forma === "Reembolso + Estorno") {
      // Normaliza tudo pra um array uniforme { qtd, valor, forma }
      var itens = [];
      if (c.parcelas && c.parcelas.length) {
        itens = c.parcelas.map(function (p) {
          return { qtd: p.qtd || 1, valor: p.valor || 0, forma: p.forma || "" };
        });
      } else if (c.entradas && c.entradas.length) {
        itens = c.entradas.map(function (e) {
          // Descobre qtd a partir de "3x R$ 100" na descrição, mas o valor
          // unitário SEMPRE sai de e.valor (que já é numérico e correto).
          // Assim "1x R$ 9.200" com e.valor=9200 dá qtd=1, valor=9200 (não 9,20).
          var m = String(e.descricao || "").match(/(\d+)\s*x\s*R?\$?\s*[\d.,]+/i);
          var qtd = m ? parseInt(m[1], 10) : 1;
          var valorTotal = e.valor || 0;
          var valorUn = qtd > 0 ? valorTotal / qtd : valorTotal;
          return { qtd: qtd, valor: valorUn, forma: e.descricao || "" };
        });
      }

      var cartaoCredTotal = 0, meioReemb = "", qtdParc = 0, valParc = 0;
      for (var pi = 0; pi < itens.length; pi++) {
        var pp = itens[pi];
        var pf = semAcento(pp.forma || "");
        // crédito vai pro estorno; débito NÃO (débito = reembolso)
        // "recorrente" via GALAX/CREDAV também é cartão de crédito
        var ehCredito = (/credito|cartao\s+credito|recorrente|credav|galax/.test(pf) && !/debito/.test(pf));
        if (ehCredito) {
          cartaoCredTotal += (pp.qtd || 1) * (pp.valor || 0);
          qtdParc += (pp.qtd || 0);
          valParc = pp.valor || 0;
        } else if (!meioReemb) {
          // deduz o "meio" pelo 1º pagamento não-crédito
          if (/pix/.test(pf)) meioReemb = "PIX";
          else if (/ted/.test(pf)) meioReemb = "TED";
          else if (/deposit/.test(pf)) meioReemb = "depósito";
          else if (/boleto|debito/.test(pf)) meioReemb = "TED/DOC/depósito";
        }
      }
      var reembTotal = (valorNum || 0) - cartaoCredTotal;
      if (reembTotal < 0) reembTotal = 0;
      campos.f_valor_reemb = reembTotal ? moeda(reembTotal) : "";
      campos.f_meio_reemb = meioReemb || "PIX";
      campos.f_qtd_parcelas = qtdParc ? String(qtdParc) : "";
      campos.f_valor_parcela = valParc ? moeda(valParc) : "";
    }

    var htmlBase = docBase(c.empresa);
    var docHTML = preencherDoc(htmlBase, campos, temConj, clausulasDoDistrato(c), meioDoEstorno(c));

    try {
      localStorage.setItem(chave, JSON.stringify({ campos: campos, temConj: temConj, docHTML: docHTML, imoveisExtra: [] }));
    } catch (e) {
      alert("Não consegui gravar os dados no navegador. Abra o distrato e preencha à mão.");
      return;
    }

    // nova guia: abre ATRÁS (segundo plano) e mantém você na lista
    if (novaGuia) {
      abrirEmSegundoPlano("../" + pasta + "/index.html");
      return;
    }

    // navega para a ferramenta de distrato (dentro do app, se estiver no app)
    try {
      if (window.top !== window.self) {
        window.top.location.href = "../../index.html#tool/" + pasta;
        return;
      }
    } catch (e) { /* sem acesso ao topo: abre no próprio quadro */ }
    location.href = "../" + pasta + "/index.html";
  }

  // Distrato para grupo de contratos (múltiplos imóveis)
  function gerarDistratoGrupo(ids) {
    var clientes = ids.map(function (id) { return acharCliente(id); }).filter(Boolean);
    if (!clientes.length) return;

    // usa o primeiro contrato como base para dados pessoais
    var c = clientes[0];
    var chave = empresaDe(c).chave;
    var pasta = empresaDe(c).pasta;

    // soma valorPago de todos
    var valorTotal = clientes.reduce(function (s, cl) { return s + (num(cl.valorPago) || 0); }, 0);
    // se alguma das fichas do grupo define valorReembolso, ele substitui a soma
    for (var vi = 0; vi < clientes.length; vi++) {
      var vOvr = num(clientes[vi].valorReembolso);
      if (vOvr) { valorTotal = vOvr; break; }
    }
    var valorStr = valorTotal === 0 ? "" : moeda(valorTotal);
    var extenso = valorTotal === 0 ? "" : valorPorExtenso(valorTotal);
    var forma = formaReembolso(c);
    var temConj = !!c.conjuge.nome;
    var ec = estadoCivilSelect(c.estadoCivil);
    if (temConj && ec !== "Casado(a)" && ec !== "União estável") ec = "Casado(a)";

    // imóvel principal = primeiro contrato, extras = restantes
    var imoveisExtra = [];
    for (var i = 1; i < clientes.length; i++) {
      imoveisExtra.push({
        unidade: unidadeDistrato(clientes[i]),
        cota: cotaDistrato(clientes[i])
      });
    }

    // limpa localStorage antigo pra nunca reutilizar HTML editado
    try { localStorage.removeItem(chave); } catch (e) {}

    var campos = {
      f_nome: c.nome,
      f_nac: c.nacionalidade || "brasileiro(a)",
      f_ec: ec,
      f_rg: c.rg,
      f_cpf: c.cpf,
      f_fracao: c.fracao || "",
      f_unidade: unidadeDistrato(c),
      f_cota: cotaDistrato(c),
      f_local: c.localizacao,
      f_edificio: c.empreendimento,
      f_empresa: c.razaoSocial,
      f_cnpj: c.cnpj,
      f_assEmpresa: c.assinaturaEmpresa || "",
      f_refvalor: c.referenciaValor || "",
      f_forma: forma,
      f_valor: valorStr,
      f_extenso: extenso,
      f_pix: "",
      f_conj_nome: c.conjuge.nome,
      f_conj_nac: "brasileiro(a)",
      f_conj_rg: c.conjuge.rg,
      f_conj_cpf: c.conjuge.cpf,
      f_logo_align: "right",
      f_logo_size: "62",
      f_logo_top: "0",
      f_logo_bottom: "6",
      _imoveisExtra: imoveisExtra
    };

    if (forma === "Reembolso + Estorno") {
      var cartaoCredTotalG = 0, meioReembG = "", qtdParcG = 0, valParcG = 0;
      for (var ci = 0; ci < clientes.length; ci++) {
        var cl = clientes[ci];
        var itensG = (cl.entradas || []).map(function (e) {
          var m = String(e.descricao || "").match(/(\d+)\s*x\s*R?\$?\s*[\d.,]+/i);
          var qtd = m ? parseInt(m[1], 10) : 1;
          return { qtd: qtd, valor: (e.valor || 0) / (qtd > 0 ? qtd : 1), forma: e.descricao || "" };
        });
        for (var pi = 0; pi < itensG.length; pi++) {
          var pp = itensG[pi];
          var pf = semAcento(pp.forma || "");
          var ehCredito = (/credito|cartao\s+credito|recorrente|credav|galax/.test(pf) && !/debito/.test(pf));
          if (ehCredito) {
            cartaoCredTotalG += (pp.qtd || 1) * (pp.valor || 0);
            qtdParcG += (pp.qtd || 0);
            valParcG = pp.valor || 0;
          } else if (!meioReembG) {
            if (/pix/.test(pf)) meioReembG = "PIX";
            else if (/ted/.test(pf)) meioReembG = "TED";
            else if (/deposit/.test(pf)) meioReembG = "depósito";
            else if (/boleto|debito/.test(pf)) meioReembG = "TED/DOC/depósito";
          }
        }
      }
      var reembTotalG = valorTotal - cartaoCredTotalG;
      if (reembTotalG < 0) reembTotalG = 0;
      campos.f_valor_reemb = reembTotalG ? moeda(reembTotalG) : "";
      campos.f_meio_reemb = meioReembG || "PIX";
      campos.f_qtd_parcelas = qtdParcG ? String(qtdParcG) : "";
      campos.f_valor_parcela = valParcG ? moeda(valParcG) : "";
    }

    var clausulas = clausulasDoDistrato(c);
    var meio = meioDoEstorno(c);
    // sempre usa template novo (docBase) pra garantir que pv_imoveis existe
    var docHTML = preencherDoc(docBase(c.empresa), campos, temConj, clausulas, meio);

    try {
      localStorage.setItem(chave, JSON.stringify({
        campos: campos,
        temConj: temConj,
        docHTML: docHTML,
        imoveisExtra: imoveisExtra
      }));
    } catch (e) {
      alert("Não consegui gravar os dados no navegador. Abra o distrato e preencha à mão.");
      return;
    }

    // navega para a ferramenta de distrato
    try {
      if (window.top !== window.self) {
        window.top.location.href = "../../index.html#tool/" + pasta;
        return;
      }
    } catch (e) {}
    location.href = "../" + pasta + "/index.html";
  }

  // Repete no HTML do documento o que a ferramenta de distrato faz ao preencher.
  function preencherDoc(html, f, temConj, clausula, meio) {
    var doc = new DOMParser().parseFromString('<div id="__wrap">' + html + "</div>", "text/html");
    var box = doc.getElementById("__wrap");
    if (!box) return html;

    function set(id, v) { var el = box.querySelector("#" + id); if (el) el.textContent = v; }
    function ou(v, alt) { v = txt(v); return v === "" ? alt : v; }

    var nome = ou(f.f_nome, "NOME DO CLIENTE");
    set("pv_nome", nome);
    set("pv_nome_ass", nome);
    set("pv_nac", ou(f.f_nac, "brasileiro(a)"));
    set("pv_ec", ou(f.f_ec, "Solteiro(a)"));
    set("pv_rg", ou(f.f_rg, "—"));
    set("pv_cpf", ou(f.f_cpf, "—"));
    set("pv_fracao", ou(f.f_fracao, "—"));

    // pv_imoveis: span que contém unidade(s) + cota(s)
    var spanIm = box.querySelector("#pv_imoveis");
    if (spanIm) {
      var u1 = ou(f.f_unidade, "—"), c1 = ou(f.f_cota, "—");
      var extras = f._imoveisExtra || [];
      if (extras.length === 0) {
        spanIm.innerHTML = "<b>" + esc(u1) + "</b>, nominado <b>" + esc(c1) + "</b>,";
      } else {
        var todos = [{ unidade: u1, cota: c1 }].concat(extras);
        var partes = [];
        for (var pi = 0; pi < todos.length; pi++) {
          partes.push("<b>" + esc(todos[pi].unidade || "—") + "</b> (<b>" + esc(todos[pi].cota || "—") + "</b>)");
        }
        var joined;
        if (partes.length === 2) joined = partes[0] + " e " + partes[1];
        else joined = partes.slice(0, -1).join(", ") + " e " + partes[partes.length - 1];
        spanIm.innerHTML = joined + ",";
      }
    } else {
      // fallback: template antigo com pv_unidade / pv_cota separados
      set("pv_unidade", ou(f.f_unidade, "—"));
      set("pv_cota", ou(f.f_cota, "—"));
    }

    set("pv_edificio", ou(f.f_edificio, "—"));
    set("pv_local", ou(f.f_local, "—"));
    set("pv_empresa", ou(f.f_empresa, "—"));
    set("pv_cnpj", ou(f.f_cnpj, "—"));
    set("pv_pix", txt(f.f_pix));
    set("pv_data", dataBR(hojeISO()) + ".");

    var spanConj = box.querySelector("#pv_conjuge");
    /* A que o valor se refere. O modelo nasceu dizendo "referente ao sinal
       de proposta", o que é falso em toda ficha onde o cliente pagou
       parcelas além do sinal. A ficha pode sobrescrever a frase. */
    if (txt(f.f_refvalor)) set("pv_refvalor", txt(f.f_refvalor));

    /* Assinatura da empresa: só sai quando a ficha diz QUEM assina.
       Distrato é bilateral, mas o modelo nasceu só com o cliente — então
       isso entra ficha a ficha, quando pedido, e não em todo documento. */
    var assEmp = box.querySelector("#assEmpresa");
    if (assEmp) {
      var qEmp = txt(f.f_assEmpresa);
      if (qEmp) { set("pv_nome_empresa_ass", qEmp); assEmp.removeAttribute("hidden"); }
      else { assEmp.setAttribute("hidden", ""); }
    }

    var assConj = box.querySelector("#assConjuge");
    if (temConj) {
      if (spanConj) {
        spanConj.innerHTML = ", e <b class='up'>" + esc(ou(f.f_conj_nome, "NOME DO CÔNJUGE")) + "</b>, " +
          esc(ou(f.f_conj_nac, "brasileiro(a)")) + ", " + esc(ou(f.f_ec, "Casado(a)")) +
          ", titular da CI/RG <b>" + esc(ou(f.f_conj_rg, "—")) + "</b> e do CPF: <b>" + esc(ou(f.f_conj_cpf, "—")) + "</b>";
      }
      set("pv_verbo", "manifestamos");
      set("pv_nome_conj_ass", ou(f.f_conj_nome, "NOME DO CÔNJUGE"));
      if (assConj) assConj.removeAttribute("hidden");
    } else {
      if (spanConj) spanConj.innerHTML = "";
      set("pv_verbo", "manifesto");
      if (assConj) assConj.setAttribute("hidden", "");
    }

    var valorStr = txt(f.f_valor) || "0,00";
    set("pv_valor", valorStr);
    set("pv_extenso", ou(f.f_extenso, "—"));

    var MEIOS = {
      "Reembolso": "a devolução por transferência bancária",
      "Estorno TED": "a devolução por transferência bancária (TED)",
      "Estorno Cartão": "o estorno no cartão de crédito",
      "Cheque": "a devolução por cheque"
    };
    if (f.f_forma === "Reembolso + Estorno" && f.f_valor_reemb) {
      var meioReembTxt = f.f_meio_reemb || "PIX";
      var estornoVal = moeda((parseFloat(String(valorStr).replace(/\./g,"").replace(",",".")) || 0) - (parseFloat(String(f.f_valor_reemb).replace(/\./g,"").replace(",",".")) || 0));
      set("pv_meio",
        "a devolução por transferência bancária " + meioReembTxt + " no valor de R$ " + f.f_valor_reemb +
        ", bem como o cancelamento e estorno formal das operações lançadas nos cartões de crédito" +
        " no valor de R$ " + estornoVal + ", totalizando");
      // sem o "no", senão o documento sai com "totalizando o valor no valor de"
      set("pv_rotvalor", " o valor de R$ ");
    } else {
      set("pv_meio", txt(meio) || MEIOS[f.f_forma] || MEIOS["Reembolso"]);
      set("pv_rotvalor", " no valor de R$ ");
    }

    var linhaPix = box.querySelector("#linhaPix");
    var linhaBanco = box.querySelector("#linhaBanco");
    if (linhaPix) {
      if (f.f_forma === "Estorno Cartão" || f.f_forma === "Estorno TED") { linhaPix.style.display = "none"; linhaPix.setAttribute("hidden", ""); }
      else { linhaPix.style.display = ""; linhaPix.removeAttribute("hidden"); }
    }
    if (linhaBanco) {
      if (f.f_forma === "Estorno TED") { linhaBanco.style.display = ""; linhaBanco.removeAttribute("hidden"); }
      else { linhaBanco.style.display = "none"; linhaBanco.setAttribute("hidden", ""); }
    }

    ["estorno", "reemb", "cheque"].forEach(function (k) {
      set("ck_" + k, " ");
      set("val_" + k, "XXXX,00");
      var op = box.querySelector("#op_" + k);
      if (op) op.classList.remove("ativa");
    });
    if (f.f_forma === "Reembolso + Estorno" && f.f_valor_reemb) {
      set("ck_estorno", "X");
      set("val_estorno", moeda((parseFloat(String(valorStr).replace(/\./g,"").replace(",",".")) || 0) -
        (parseFloat(String(f.f_valor_reemb).replace(/\./g,"").replace(",",".")) || 0)));
      var opE = box.querySelector("#op_estorno");
      if (opE) opE.classList.add("ativa");
      set("ck_reemb", "X");
      set("val_reemb", f.f_valor_reemb);
      var opR = box.querySelector("#op_reemb");
      if (opR) opR.classList.add("ativa");
    } else {
      var k = f.f_forma === "Estorno Cartão" ? "estorno" : (f.f_forma === "Cheque" ? "cheque" : "reemb");
      set("ck_" + k, "X");
      set("val_" + k, valorStr);
      var op = box.querySelector("#op_" + k);
      if (op) op.classList.add("ativa");
    }

    if (f.f_forma === "Estorno TED") {
      var opReemb = box.querySelector("#op_reemb");
      if (opReemb) opReemb.innerHTML = opReemb.innerHTML.replace("Reembolso", "Reembolso TED");
    }
    if (f.f_forma === "Estorno PIX") {
      var opReembP = box.querySelector("#op_reemb");
      if (opReembP) opReembP.innerHTML = opReembP.innerHTML.replace("Reembolso", "Estorno PIX");
    }

    aplicarClausula(box, doc, clausula);

    var resultado = box.innerHTML;
    // Quando campo vazio (ficou "—"), reescreve o trecho pra ficar limpo
    resultado = resultado.replace(/titular da CI\/RG <b[^>]*>—<\/b> e do CPF:/g, "titular do CPF:");
    resultado = resultado.replace(/ do Edifício <b[^>]*>—<\/b>,/g, ",");
    resultado = resultado.replace(/ localizado em <b[^>]*>—<\/b>,/g, "");
    resultado = resultado.replace(/ de propriedade da empresa <b[^>]*>—<\/b>, inscrita no CNPJ sob o nº <b[^>]*>—<\/b>/g, "");
    resultado = resultado.replace(/ do <span[^>]*>(?:<b[^>]*>—<\/b>(?:, nominado |[^<])*)+<\/span>/g, "");
    // fração vazia: remove "de uma fração de —"
    resultado = resultado.replace(/ de uma fração de <b[^>]*>—<\/b>/g, "");
    // span pv_imoveis com qualquer "—" dentro: remove o trecho inteiro
    resultado = resultado.replace(/<span[^>]*id="pv_imoveis"[^>]*>[\s\S]*?<\/span>/g, function(m) {
      return m.indexOf("—") !== -1 ? "" : m;
    });
    resultado = resultado.replace(/,\s*,/g, ",");
    resultado = resultado.replace(/,\s*\./g, ".");
    resultado = resultado.replace(/\s{2,}/g, " ");
    return resultado;
  }

  // cláusulas entram como parágrafos logo abaixo do valor.
  // Regera do zero a cada geração, então nunca duplica nem deixa texto órfão.
  function aplicarClausula(box, doc, clausulas) {
    var lista = (clausulas || []).filter(function (t) { return txt(t); });

    Array.prototype.forEach.call(box.querySelectorAll("[id^='pv_clausula']"), function (el) {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
    if (!lista.length) return;

    var pValor = box.querySelector("#pv_valor");
    while (pValor && pValor.tagName !== "P") pValor = pValor.parentNode;
    if (!pValor || !pValor.parentNode) return;

    var depois = pValor.nextSibling;
    lista.forEach(function (texto, i) {
      var p = doc.createElement("p");
      p.className = "doc-p doc-p--bold";
      p.id = "pv_clausula" + (i ? i + 1 : "");
      p.textContent = txt(texto);
      pValor.parentNode.insertBefore(p, depois);
    });
  }

  /* ---------- Eventos ---------- */
  $("grid").addEventListener("click", function (e) {
    // excluir reembolso direto no card da aba Reembolsos
    var delR = e.target.closest("[data-excluir-reemb]");
    if (delR) {
      if (!confirm("Excluir este registro de reembolso?")) return;
      excluirReembolso(delR.getAttribute("data-excluir-reemb"));
      renderTudo();
      return;
    }
    var compBt = e.target.closest("[data-acao='abrir-comprovante']");
    if (compBt) {
      var alvo = null, idR = compBt.getAttribute("data-reemb");
      reembolsos().forEach(function (r) { if (r.id === idR) alvo = r; });
      if (alvo) {
        var cl = acharCliente(alvo.clienteId);
        if (cl) enfileirarComprovante(cl, alvo);
      }
      abrirComprovante(compBt.getAttribute("data-empresa"));
      return;
    }
    // marcar/desmarcar um estado em todos os contratos de uma pessoa
    var ESTADOS_GRUPO = [
      ["data-confirmado-grupo", "data-conf", marcarConfirmado],
      ["data-assinado-grupo", "data-asg", marcarAssinado],
      ["data-enviado-grupo", "data-env", marcarEnviado],
      ["data-pago-grupo", "data-pg", marcarPago]
    ];
    for (var ie = 0; ie < ESTADOS_GRUPO.length; ie++) {
      var bt = e.target.closest("[" + ESTADOS_GRUPO[ie][0] + "]");
      if (!bt) continue;
      var liga = bt.getAttribute(ESTADOS_GRUPO[ie][1]) === "0";
      var marcar = ESTADOS_GRUPO[ie][2];
      bt.getAttribute(ESTADOS_GRUPO[ie][0]).split("|").forEach(function (id) { marcar(id, liga); });
      renderTudo();
      return;
    }
    // arquivar/reabrir todos os contratos de uma pessoa de uma vez
    var arqGr = e.target.closest("[data-arquivar-grupo]");
    if (arqGr) {
      var arquivaGr = arqGr.getAttribute("data-arq") === "0";
      arqGr.getAttribute("data-arquivar-grupo").split("|").forEach(function (id) {
        arquivar(id, arquivaGr);
      });
      renderTudo();
      return;
    }
    // arquivar/reabrir direto no card, sem abrir a ficha
    var arqBt = e.target.closest("[data-arquivar]");
    if (arqBt) {
      arquivar(arqBt.getAttribute("data-arquivar"), arqBt.getAttribute("data-arq") === "0");
      renderTudo();
      return;
    }
    // confirmar/desmarcar valor
    var cfBt = e.target.closest("[data-confirmado]");
    if (cfBt) {
      e.stopPropagation();
      marcarConfirmado(cfBt.getAttribute("data-confirmado"), cfBt.getAttribute("data-conf") === "0");
      renderTudo();
      return;
    }
    // marcar/desmarcar pago
    var pgBt = e.target.closest("[data-pago]");
    if (pgBt) {
      e.stopPropagation();
      marcarPago(pgBt.getAttribute("data-pago"), pgBt.getAttribute("data-pg") === "0");
      renderTudo();
      return;
    }
    // marcar/desmarcar assinado
    var asBt = e.target.closest("[data-assinado]");
    if (asBt) {
      e.stopPropagation();
      marcarAssinado(asBt.getAttribute("data-assinado"), asBt.getAttribute("data-asg") === "0");
      renderTudo();
      return;
    }
    // marcar/desmarcar enviado
    var evBt = e.target.closest("[data-enviado]");
    if (evBt) {
      e.stopPropagation();
      marcarEnviado(evBt.getAttribute("data-enviado"), evBt.getAttribute("data-env") === "0");
      renderTudo();
      return;
    }
    var bt = e.target.closest("[data-acao='email-grupo']");
    if (bt) { abrirEmail(bt.getAttribute("data-ids").split("|")); return; }

    var rb = e.target.closest("[data-acao='reembolso-grupo']");
    if (rb) { formReembolso(rb.getAttribute("data-ids").split("|")); return; }

    var pg = e.target.closest("[data-print-grupo]");
    if (pg) { printGrupo(pg, pg.getAttribute("data-print-grupo")); return; }

    var dg = e.target.closest("[data-acao='distrato-grupo']");
    if (dg) { gerarDistratoGrupo(dg.getAttribute("data-ids").split("|")); return; }

    // botões de ação da própria caixa (não abrem a ficha)
    var acaoBt = e.target.closest(".ficha__botoes [data-acao]");
    if (acaoBt) {
      var ac = acaoBt.getAttribute("data-acao"), idc = acaoBt.getAttribute("data-id");
      if (ac === "print-card") { e.stopPropagation(); printCard(idc); return; }
      if (ac === "distrato") gerarDistrato(idc, acaoBt.getAttribute("data-nova") === "1");
      else if (ac === "email") abrirEmail([idc]);
      else if (ac === "novo-reembolso") formReembolso(idc);
      else if (ac === "ver-contrato") {
        var cli = acharCliente(idc), pdf = cli ? contratoDe(cli) : "";
        if (pdf) window.open(pdf, "_blank");
      }
      return;
    }

    var card = e.target.closest(".ficha");
    if (card) verCliente(card.getAttribute("data-id"));
  });

  // teclado: Enter/Espaço abre a ficha (o card não é mais um <button>)
  $("grid").addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var card = e.target.closest ? e.target.closest(".ficha") : null;
    if (!card || e.target !== card) return;
    e.preventDefault();
    verCliente(card.getAttribute("data-id"));
  });

  $("busca").addEventListener("input", function () { termo = this.value; renderGrid(); });

  $("filtroData").addEventListener("change", function () { filtroData = this.value; renderGrid(); });

  /* Os chips de empresa saem da tabela EMPRESAS, nao de uma lista escrita
     a mao no HTML: empresa nova aparece no filtro sozinha. */
  (function montarChipsEmpresa() {
    var caixa = $("chipsEmpresa");
    Object.keys(EMPRESAS).forEach(function (k) {
      var rot = EMPRESAS[k].rotulo;
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.setAttribute("data-empresa", rot);
      b.textContent = rot;
      caixa.appendChild(b);
    });
  })();

  $("chipsEmpresa").addEventListener("click", function (e) {
    var chip = e.target.closest(".chip");
    if (!chip) return;
    filtroEmpresa = chip.getAttribute("data-empresa");
    Array.prototype.forEach.call(this.querySelectorAll(".chip"), function (c) {
      c.classList.toggle("ativo", c === chip);
    });
    renderGrid();
  });

  $("chipsStatus").addEventListener("click", function (e) {
    var chip = e.target.closest(".chip");
    if (!chip) return;
    filtroStatus = chip.getAttribute("data-status");
    Array.prototype.forEach.call(this.querySelectorAll(".chip"), function (c) {
      c.classList.toggle("ativo", c === chip);
    });
    renderTudo();
  });

  $("btnNovo").addEventListener("click", function () { editarCliente(null, true); });
  $("btnEmail").addEventListener("click", function () { abrirEmail([]); });
  $("btnFaltaContrato").addEventListener("click", abrirFaltaContrato);

  $("btnReabrirTodos").addEventListener("click", function () {
    var n = Object.keys(store.arquivados || {}).length;
    if (!n) return;
    if (!confirm("Reabrir os " + n + " contratos arquivados?")) return;
    store.arquivados = {};
    gravarStore(store);
    filtroStatus = "ativos";
    Array.prototype.forEach.call($("chipsStatus").querySelectorAll(".chip"), function (c) {
      c.classList.toggle("ativo", c.getAttribute("data-status") === "ativos");
    });
    renderTudo();
  });
  $("btnExportar").addEventListener("click", exportar);

  $("modal").addEventListener("click", function (e) {
    if (e.target.closest("[data-fechar]")) { fecharModal(); return; }

    var delR = e.target.closest("[data-excluir-reemb]");
    if (delR) {
      if (!confirm("Excluir este registro de reembolso?")) return;
      var idCliente = $("mdRodape").querySelector("[data-id]");
      idCliente = idCliente ? idCliente.getAttribute("data-id") : null;
      excluirReembolso(delR.getAttribute("data-excluir-reemb"));
      renderTudo();
      if (idCliente) verCliente(idCliente);
      return;
    }

    var aba = e.target.closest("[data-modo]");
    if (aba) { emailModo = aba.getAttribute("data-modo"); renderEmail(); return; }

    var b = e.target.closest("[data-acao]");
    if (!b) return;
    var acao = b.getAttribute("data-acao");
    var id = b.getAttribute("data-id");

    if (acao === "editar") editarCliente(id, false);
    else if (acao === "ver-ficha") verCliente(id);
    else if (acao === "salvar") salvarEdicao(b.getAttribute("data-criando") === "1");
    else if (acao === "distrato") gerarDistrato(id, b.getAttribute("data-nova") === "1");
    else if (acao === "email") abrirEmail([id]);
    else if (acao === "novo-reembolso") formReembolso(b.getAttribute("data-ids") || id);
    else if (acao === "salvar-reembolso") salvarFormReembolso(b.getAttribute("data-ids"), b.getAttribute("data-imovel"), b.getAttribute("data-abrir") === "1");
    else if (acao === "copiar-cola") copiarDe("reembCola", b, "Copiar dados");
    else if (acao === "abrir-comprovante") abrirComprovante(b.getAttribute("data-empresa"));
    else if (acao === "arquivar" || acao === "desarquivar") {
      arquivar(id, acao === "arquivar");
      renderTudo();
      verCliente(id);
    }
    else if (acao === "copiar") copiarDe("codigoExport", b, "Copiar código");
    else if (acao === "copiar-para") copiarDe("emPara", b, "Copiar e-mail");
    else if (acao === "copiar-assunto") copiarDe("emAssunto", b, "Copiar assunto");
    else if (acao === "copiar-link") copiarDe("emLink", b, "Copiar link");
    else if (acao === "copiar-corpo") copiarDe("emCorpo", b, "Copiar corpo");
    else if (acao === "copiar-whats") copiarDe("emWhats", b, "Copiar mensagem");
    else if (acao === "copiar-fc-email") copiarDe("fcEmail", b, "Copiar e-mail");
    else if (acao === "copiar-fc-assunto") copiarDe("fcAssunto", b, "Copiar assunto");
    else if (acao === "copiar-fc-corpo") copiarDe("fcCorpo", b, "Copiar corpo");
    else if (acao === "abrir-whats") {
      // abre a conversa com o texto pronto — quem envia é você, dentro do WhatsApp
      var msg = $("emWhats") ? $("emWhats").value : "";
      window.open("https://wa.me/" + b.getAttribute("data-tel") + "?text=" + encodeURIComponent(msg), "_blank");
    }
    else if (acao === "excluir") {
      if (!confirm("Excluir este cliente? (ele foi criado aqui, não está no clientes.js)")) return;
      store.novos = store.novos.filter(function (c) { return c.id !== id; });
      gravarStore(store); fecharModal(); renderTudo();
    } else if (acao === "restaurar") {
      if (!confirm("Desfazer as edições feitas aqui e voltar aos dados do clientes.js?")) return;
      delete store.edits[id];
      gravarStore(store); renderTudo(); verCliente(id);
    }
  });

  // marcar/desmarcar quais distratos entram no e-mail
  $("modal").addEventListener("change", function (e) {
    var cb = e.target;
    if (cb && cb.id === "chkCorrigido") { emailCorrigido = cb.checked; renderEmail(); return; }
    if (!emailSel || !cb.getAttribute || !cb.getAttribute("data-pick")) return;
    var id = cb.getAttribute("data-pick");
    if (cb.checked) emailSel[id] = true; else delete emailSel[id];
    renderEmail();
  });

  function copiarDe(idCampo, botao, textoOriginal) {
    var el = $(idCampo);
    if (!el) return;
    el.focus();
    el.select();
    if (el.setSelectionRange) el.setSelectionRange(0, 999999);
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (err) {}
    botao.textContent = ok ? "Copiado!" : "Selecione e copie (Ctrl+C)";
    setTimeout(function () { botao.textContent = textoOriginal; }, 2500);
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !$("modal").hidden) fecharModal();
  });

  /* ---------- Início ---------- */
  function renderTudo() { renderAvisoDuplicatas(); renderResumo(); renderGrid(); }
  renderTudo();
})();
