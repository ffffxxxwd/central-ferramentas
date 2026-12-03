/* ============================================================
   Termo de Distrato — modelo Laghetto Golden
   O formulário alimenta o documento; o documento também pode ser
   editado à mão. Nada sai da máquina: tudo fica em localStorage.
   ============================================================ */
(function () {
  "use strict";

  var CHAVE = "termo-distrato-laghetto-golden-v1";
  var $ = function (id) { return document.getElementById(id); };
  var form = $("form");
  var palco = $("palco");

  /* ---------- máscaras ---------- */

  function soNum(v) { return String(v || "").replace(/\D/g, ""); }

  function mCPF(v) {
    v = soNum(v).slice(0, 11);
    if (v.length > 9) return v.replace(/(\d{3})(\d{3})(\d{3})(\d{1,2})/, "$1.$2.$3-$4");
    if (v.length > 6) return v.replace(/(\d{3})(\d{3})(\d{1,3})/, "$1.$2.$3");
    if (v.length > 3) return v.replace(/(\d{3})(\d{1,3})/, "$1.$2");
    return v;
  }
  function mCNPJ(v) {
    v = soNum(v).slice(0, 14);
    if (v.length > 12) return v.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{1,2})/, "$1.$2.$3/$4-$5");
    if (v.length > 8) return v.replace(/(\d{2})(\d{3})(\d{3})(\d{1,4})/, "$1.$2.$3/$4");
    if (v.length > 5) return v.replace(/(\d{2})(\d{3})(\d{1,3})/, "$1.$2.$3");
    if (v.length > 2) return v.replace(/(\d{2})(\d{1,3})/, "$1.$2");
    return v;
  }
  function mCEP(v) {
    v = soNum(v).slice(0, 8);
    return v.length > 5 ? v.replace(/(\d{5})(\d{1,3})/, "$1-$2") : v;
  }
  /* dinheiro monta da direita pra esquerda: digita só número */
  function mDinheiro(v) {
    v = soNum(v).slice(0, 12);
    if (!v) return "";
    while (v.length < 3) v = "0" + v;
    return v.slice(0, -2).replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + v.slice(-2);
  }
  var MASC = { cpf: mCPF, cnpj: mCNPJ, cep: mCEP, dinheiro: mDinheiro };

  function num(txt) {
    var s = String(txt || "").replace(/\./g, "").replace(",", ".");
    var n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  }
  function moeda(n) {
    return n.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d),)/g, ".");
  }

  /* ---------- pintar o documento ---------- */

  function escapar(s) {
    return String(s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function texto(id, v) {
    var el = $(id);
    if (el) el.textContent = v == null ? "" : String(v);
  }

  function marca(id, ligado) {
    var el = $(id);
    if (el) el.textContent = ligado ? "X" : " ";
  }

  function pintar() {
    // campos simples, ligados pelo data-doc
    Array.prototype.forEach.call(form.querySelectorAll("[data-doc]"), function (el) {
      texto(el.getAttribute("data-doc"), el.value.trim());
    });

    // valores em dinheiro ganham o R$ na frente
    var pago = num($("f_pago").value);
    var taxa = num($("f_taxa").value);
    var frui = num($("f_fruicao").value);
    var iptu = num($("f_iptu").value);
    var cond = num($("f_cond").value);
    // num segundo distrato parte do saldo já voltou: abate, mas não é dedução
    var jaRest = num($("f_restituido").value);
    var saldo = pago - taxa - frui - iptu - cond - jaRest;
    if (saldo < 0) saldo = 0;

    texto("d_pago", "R$ " + moeda(pago));
    texto("d_taxa", "R$ " + moeda(taxa));
    texto("d_fruicao", "R$ " + moeda(frui));
    texto("d_iptu", "R$ " + moeda(iptu));
    texto("d_cond", "R$ " + moeda(cond));
    texto("d_restituido", "R$ " + moeda(jaRest));
    $("linhaRestituido").style.display = jaRest > 0 ? "" : "none";
    texto("d_saldo", "R$ " + moeda(saldo));
    texto("d_saldo2", "R$ " + moeda(saldo));
    texto("d_vparcela", "R$ " + moeda(num($("f_vparcela").value)));
    $("dicaSaldo").textContent = "Saldo a receber: R$ " + moeda(saldo) +
      (jaRest > 0 ? " (pago menos deduções e menos o já restituído)." : " (pago menos deduções).");

    // forma de recebimento
    var forma = $("f_forma").value;
    marca("ck_rest", forma === "restituicao");
    marca("ck_conf", forma === "confissao");
    marca("ck_sem", forma === "sem");

    var pessoa = $("f_pessoa").value;
    marca("ck_pf", pessoa === "fisica");
    marca("ck_pj", pessoa === "juridica");

    var tipo = $("f_tipoconta").value;
    marca("ck_cc", tipo === "corrente");
    marca("ck_poup", tipo === "poupanca");
    marca("ck_terc", $("f_terceiro").checked);

    // à vista: a nota do INCC não faz sentido com uma parcela só
    var qtd = soNum($("f_qtdreceber").value);
    var aVista = qtd === "1" || qtd === "01";
    var nota = $("d_nota");
    if (nota) {
      nota.innerHTML = aVista
        ? 'Pagamento em <b>parcela única</b>, à vista, com vencimento em até <b>90 dias</b> posterior à data de recebimento deste instrumento devidamente assinado e com firma reconhecida.'
        : 'Parcelas a receber corrigidas mensalmente pelo INCC, com o primeiro vencimento em até <b>90 dias</b> posterior à data de recebimento deste instrumento devidamente assinado e com firma reconhecida.';
    }

    // cônjuge
    var temConj = $("f_temConj").checked;
    $("boxConj").hidden = !temConj;
    var assConj = $("assConj");
    if (assConj) assConj.style.visibility = temConj ? "" : "hidden";
    if (!temConj) {
      ["d_conj", "d_conj_prof", "d_conj_cpf", "d_conj_nasc", "d_conj_rg"].forEach(function (id) { texto(id, ""); });
    }
    texto("d_conj2", temConj ? $("f_conj").value.trim() : "");

    // assinaturas já aplicadas do lado do escritório
    document.body.classList.toggle("sem-firmas", !$("f_firmas").checked);

    // repetições entre as duas folhas
    texto("d_nome2", $("f_nome").value.trim());
    // a assinatura da empresa manda; vazia, repete a razão social do quadro B
    var assEmp = $("f_assEmpresa").value.trim();
    texto("d_razao2", assEmp || $("f_razao").value.trim());

    // cláusula adicional: cada linha vira um parágrafo, a primeira numerada
    var cl = $("f_clausula").value.trim();
    var caixa = $("d_clausula");
    if (caixa) {
      if (!cl) {
        caixa.innerHTML = "";
      } else {
        caixa.innerHTML = cl.split(/\n+/).map(function (linha, i) {
          var texto = linha.trim();
          if (!texto) return "";
          var rotulo = i === 0 ? "<b>CLÁUSULA QUARTA</b> – " : "";
          return '<p class="doc-p">' + rotulo + escapar(texto) + "</p>";
        }).join("");
      }
    }

    // cidade e data do fecho
    var d = $("f_data").value;
    var dataExt = "";
    if (d) {
      var p = d.split("-");
      var MES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho",
                 "Agosto","Setembro","Outubro","Novembro","Dezembro"];
      dataExt = parseInt(p[2], 10) + " de " + MES[parseInt(p[1], 10) - 1] + " de " + p[0];
    }
    texto("d_local", ($("f_cidadeass").value.trim() + (dataExt ? ", " + dataExt : "")).replace(/^, /, "") + ".");
  }

  /* ---------- guardar e recuperar ---------- */

  function salvar() {
    var dados = { campos: {}, edicoes: {} };
    Array.prototype.forEach.call(form.querySelectorAll("input, select"), function (el) {
      dados.campos[el.id] = el.type === "checkbox" ? el.checked : el.value;
    });
    if (document.body.classList.contains("tem-edicao")) {
      Array.prototype.forEach.call(palco.querySelectorAll(".folha"), function (f, i) {
        dados.edicoes["folha" + i] = f.innerHTML;
      });
    }
    try { localStorage.setItem(CHAVE, JSON.stringify(dados)); } catch (e) {}
  }

  function recuperar() {
    var bruto;
    try { bruto = localStorage.getItem(CHAVE); } catch (e) { return false; }
    if (!bruto) return false;
    var dados;
    try { dados = JSON.parse(bruto); } catch (e) { return false; }

    Object.keys(dados.campos || {}).forEach(function (id) {
      var el = $(id);
      if (!el) return;
      if (el.type === "checkbox") el.checked = !!dados.campos[id];
      else el.value = dados.campos[id];
    });

    var folhas = palco.querySelectorAll(".folha");
    var temEd = false;
    Object.keys(dados.edicoes || {}).forEach(function (k) {
      var i = parseInt(k.replace("folha", ""), 10);
      if (folhas[i]) { folhas[i].innerHTML = dados.edicoes[k]; temEd = true; }
    });
    if (temEd) document.body.classList.add("tem-edicao");
    return true;
  }

  /* ---------- ligações ---------- */

  form.addEventListener("input", function (ev) {
    var m = ev.target.getAttribute && ev.target.getAttribute("data-mascara");
    if (m && MASC[m]) ev.target.value = MASC[m](ev.target.value);
    if (!document.body.classList.contains("tem-edicao")) pintar();
    salvar();
  });
  form.addEventListener("change", function () {
    if (!document.body.classList.contains("tem-edicao")) pintar();
    salvar();
  });
  form.addEventListener("submit", function (e) { e.preventDefault(); });

  /* ---------- botões ---------- */

  $("btnEdit").addEventListener("click", function () {
    var ligado = document.body.classList.toggle("editando");
    this.setAttribute("aria-pressed", ligado ? "true" : "false");
    Array.prototype.forEach.call(palco.querySelectorAll(".folha__corpo"), function (c) {
      c.setAttribute("contenteditable", ligado ? "true" : "false");
    });
    if (!ligado) { document.body.classList.add("tem-edicao"); salvar(); }
  });

  palco.addEventListener("input", function () {
    if (document.body.classList.contains("editando")) {
      document.body.classList.add("tem-edicao");
      salvar();
    }
  });

  $("btnBase").addEventListener("click", function () {
    if (!confirm("Desfaz as edições feitas no texto do documento. Os dados do formulário ficam. Continuar?")) return;
    document.body.classList.remove("tem-edicao", "editando");
    $("btnEdit").setAttribute("aria-pressed", "false");
    try {
      var d = JSON.parse(localStorage.getItem(CHAVE) || "{}");
      delete d.edicoes;
      localStorage.setItem(CHAVE, JSON.stringify(d));
    } catch (e) {}
    location.reload();
  });

  $("btnLimpar").addEventListener("click", function () {
    if (!confirm("Limpa o formulário inteiro e volta o documento ao modelo. Continuar?")) return;
    try { localStorage.removeItem(CHAVE); } catch (e) {}
    location.reload();
  });

  /* O nome sugerido no "Salvar como PDF" sai do título da página: troca
     antes de imprimir e devolve depois. Mesmo esquema dos outros termos. */
  function nomeDoArquivo() {
    var nome = $("f_nome").value.trim().replace(/\s+/g, " ");
    // caixa de título: NOME DO CLIENTE -> Nome do Cliente
    nome = nome.toLowerCase().replace(/(^|[\s'-])([a-zà-ÿ])/g, function (_, antes, letra) {
      return antes + letra.toUpperCase();
    });
    // de/da/do/dos/das/e ficam minúsculos, menos no começo
    nome = nome.replace(/\s(De|Da|Do|Dos|Das|E)\b/g, function (m) { return m.toLowerCase(); });
    nome = nome.replace(/[\\/:*?"<>|]/g, "");   // o sistema de arquivos não aceita

    var d = $("f_data").value;                 // aaaa-mm-dd
    var dataBR = "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      var p = d.split("-");
      dataBR = p[2] + "-" + p[1] + "-" + p[0];
    }
    var partes = ["Distrato"];
    if (nome) partes.push(nome);
    if (dataBR) partes.push(dataBR);
    return partes.join(" - ");
  }

  /* O navegador tira o nome do "Salvar como PDF" do título da página do
     TOPO. Como a ferramenta roda dentro de um iframe no hub, trocar só o
     título daqui não adianta: o arquivo saía "Central de Ferramentas.pdf".
     Troca nos dois e devolve depois. */
  function trocarTitulo(novo) {
    var guardados = [[document, document.title]];
    document.title = novo;
    try {
      if (window.top !== window.self && window.top.document) {
        guardados.push([window.top.document, window.top.document.title]);
        window.top.document.title = novo;
      }
    } catch (e) { /* outra origem: sem acesso, segue só com o de dentro */ }
    return function () {
      guardados.forEach(function (par) {
        try { par[0].title = par[1]; } catch (e) {}
      });
    };
  }

  $("btnPdf").addEventListener("click", function () {
    if (document.body.classList.contains("editando")) $("btnEdit").click();

    var devolver = trocarTitulo(nomeDoArquivo());
    var restaurar = function () {
      devolver();
      window.removeEventListener("afterprint", restaurar);
    };
    window.addEventListener("afterprint", restaurar);
    setTimeout(restaurar, 60000);   // rede de segurança, se o afterprint não disparar
    window.print();
  });

  var btnCaber = $("btnCaber");
  function escala() {
    if (!palco.classList.contains("caber")) return;
    var disp = palco.clientWidth - 8;
    var larg = 210 * 3.7795;             // 210mm em px
    palco.style.setProperty("--escala", Math.min(1, disp / larg).toFixed(3));
  }
  btnCaber.addEventListener("click", function () {
    var on = palco.classList.toggle("caber");
    this.setAttribute("aria-pressed", on ? "true" : "false");
    if (on) escala(); else palco.style.removeProperty("--escala");
  });
  window.addEventListener("resize", escala);

  /* ---------- início ---------- */

  // carimba as imagens pra nao pegar versao velha do cache
  Array.prototype.forEach.call(document.querySelectorAll("img[data-carimbo]"), function (img) {
    var base = img.getAttribute("src").split("?")[0];
    img.setAttribute("src", base + "?t=" + (window.__t || ""));
  });

  // Assinatura que ainda nao existe no disco some em vez de virar icone
  // quebrado: basta soltar o PNG na pasta images que ela aparece sozinha.
  Array.prototype.forEach.call(document.querySelectorAll(".ass__firma, .rubrica__firma"), function (img) {
    img.addEventListener("error", function () { img.style.display = "none"; });
    if (img.complete && !img.naturalWidth) img.style.display = "none";
  });


  if (!recuperar()) {
    var hoje = new Date();
    $("f_data").value = hoje.getFullYear() + "-" +
      String(hoje.getMonth() + 1).padStart(2, "0") + "-" +
      String(hoje.getDate()).padStart(2, "0");
  }
  if (!document.body.classList.contains("tem-edicao")) pintar();
})();
